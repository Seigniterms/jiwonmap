import test from 'node:test';
import assert from 'node:assert/strict';

import { moduleUrl, runTsScript } from './test-helpers.mjs';

const itemsRouteUrl = moduleUrl('app/api/items/route.ts');
const itemDetailRouteUrl = moduleUrl('app/api/items/[id]/route.ts');
const adminIngestRouteUrl = moduleUrl('app/api/admin/ingest/route.ts');
const sourcesRouteUrl = moduleUrl('app/api/sources/route.ts');
const prismaClientUrl = moduleUrl('lib/db/client.ts');

test('items api ignores unsupported source filters and normalizes invalid page input', () => {
  const env = { ...process.env, DATABASE_URL: 'postgresql://example.test/db' };

  const result = runTsScript(
    `
      import { NextRequest } from 'next/server.js';
      import { GET } from ${JSON.stringify(itemsRouteUrl)};
      import { prisma } from ${JSON.stringify(prismaClientUrl)};

      Object.assign(prisma.item, {
        count: async ({ where }) => {
          console.log(JSON.stringify(where));
          return 0;
        },
        findMany: async () => [],
      });

      const request = new NextRequest('http://localhost:3000/api/items?source=GOV24&status=OPEN&page=abc');
      const response = await GET(request);
      console.log(JSON.stringify(await response.json()));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trim().split('\n');
  const where = JSON.parse(lines[0]);
  const body = JSON.parse(lines[1]);

  assert.equal(where.AND.some((entry) => entry.sources), false);
  assert.equal(body.filters.source, null);
  assert.equal(body.filters.status, 'OPEN');
  assert.equal(body.page, 1);
});

test('items api source filter keeps canonical rows visible through duplicate sources', () => {
  const env = { ...process.env, DATABASE_URL: 'postgresql://example.test/db' };

  const result = runTsScript(
    `
      import { NextRequest } from 'next/server.js';
      import { GET } from ${JSON.stringify(itemsRouteUrl)};
      import { prisma } from ${JSON.stringify(prismaClientUrl)};

      Object.assign(prisma.item, {
        count: async ({ where }) => {
          console.log(JSON.stringify(where));
          return 1;
        },
        findMany: async () => [{ id: 'canon-1', title: '대표 공고', sources: [{ source: 'BIZINFO' }] }],
      });

      const request = new NextRequest('http://localhost:3000/api/items?source=KSTARTUP');
      const response = await GET(request);
      console.log(JSON.stringify(await response.json()));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trim().split('\n');
  const where = JSON.parse(lines[0]);
  const sourceClause = where.AND.find((entry) => entry.OR);
  assert.deepEqual(sourceClause, {
    OR: [
      { sources: { some: { source: 'KSTARTUP' } } },
      { duplicates: { some: { sources: { some: { source: 'KSTARTUP' } } } } },
    ],
  });
});

test('detail api resolves duplicate ids through shared canonical lookup', () => {
  const env = { ...process.env, DATABASE_URL: 'postgresql://example.test/db' };

  const result = runTsScript(
    `
      import { NextRequest } from 'next/server.js';
      import { GET } from ${JSON.stringify(itemDetailRouteUrl)};
      import { prisma } from ${JSON.stringify(prismaClientUrl)};

      Object.assign(prisma.item, {
        findUnique: async (args) => {
          if (args.select) {
            if (args.where.id === 'dup-1') {
              return { id: 'dup-1', canonicalId: 'canon-1' };
            }

            return { id: 'canon-1', canonicalId: null };
          }

          return {
            id: 'canon-1',
            title: '대표 공고',
            sources: [{ source: 'BIZINFO' }],
            duplicates: [{ id: 'dup-1', sources: [{ source: 'GOV24' }] }],
          };
        },
      });

      const response = await GET(new NextRequest('http://localhost:3000/api/items/dup-1'), {
        params: Promise.resolve({ id: 'dup-1' }),
      });

      console.log(JSON.stringify(await response.json()));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);

  const body = JSON.parse(result.stdout.trim());
  assert.equal(body.requestedId, 'dup-1');
  assert.equal(body.canonicalId, 'canon-1');
  assert.equal(body.item.id, 'canon-1');
  assert.equal(body.duplicates[0].id, 'dup-1');
});

test('sources api returns per-source freshness and counts for live sources only', () => {
  const env = { ...process.env, DATABASE_URL: 'postgresql://example.test/db' };

  const result = runTsScript(
    `
      import { GET } from ${JSON.stringify(sourcesRouteUrl)};
      import { prisma } from ${JSON.stringify(prismaClientUrl)};

      let countCalls = 0;
      Object.assign(prisma.rawItem, {
        aggregate: async ({ where }) => ({ _max: { fetchedAt: where.source === 'BIZINFO' ? '2025-03-01T00:00:00.000Z' : null } }),
      });
      Object.assign(prisma.item, {
        count: async ({ where }) => {
          countCalls += 1;
          console.log(JSON.stringify(where));
          return countCalls;
        },
      });

      const response = await GET();
      console.log(JSON.stringify(await response.json()));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);

  const lines = result.stdout.trim().split('\n');
  const firstWhere = JSON.parse(lines[0]);
  const secondWhere = JSON.parse(lines[1]);
  const body = JSON.parse(lines[2]);
  assert.equal(body.sources.length, 2);
  assert.equal(body.sources.some((entry) => entry.source === 'GOV24'), false);
  assert.equal(body.sources.some((entry) => entry.source === 'MSS_BIZ'), false);
  assert.deepEqual(body.sources.map((entry) => entry.source), ['BIZINFO', 'KSTARTUP']);
  assert.deepEqual(firstWhere.OR, [
    { sources: { some: { source: 'BIZINFO' } } },
    { duplicates: { some: { sources: { some: { source: 'BIZINFO' } } } } },
  ]);
  assert.deepEqual(secondWhere.OR, [
    { sources: { some: { source: 'KSTARTUP' } } },
    { duplicates: { some: { sources: { some: { source: 'KSTARTUP' } } } } },
  ]);
});

test('admin ingest api rejects invalid bearer tokens before running ingest', () => {
  const env = {
    ...process.env,
    DATABASE_URL: 'postgresql://example.test/db',
    ADMIN_SECRET: 'top-secret',
  };

  const result = runTsScript(
    `
      import { NextRequest } from 'next/server.js';
      import { POST } from ${JSON.stringify(adminIngestRouteUrl)};

      const request = new NextRequest('http://localhost:3000/api/admin/ingest', {
        method: 'POST',
        headers: { authorization: 'Bearer wrong-secret' },
      });

      const response = await POST(request);
      console.log(response.status);
      console.log(JSON.stringify(await response.json()));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  const [status, body] = result.stdout.trim().split('\n');
  assert.equal(status, '401');
  assert.deepEqual(JSON.parse(body), { error: 'Unauthorized' });
});
