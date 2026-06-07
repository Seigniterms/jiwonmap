import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { moduleUrl, runTsScript } from './test-helpers.mjs';

const matcherModuleUrl = moduleUrl('lib/dedup/matcher.ts');
const groupingModuleUrl = moduleUrl('lib/dedup/grouping.ts');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

test('matcher keeps 2-of-3 candidate threshold inactive but stable', () => {
  const result = runTsScript(`
    import { candidateMatch } from ${JSON.stringify(matcherModuleUrl)};

    const strong = candidateMatch(
      {
        title: '스마트공장 지원사업',
        agencyName: '중기부',
        applyStart: new Date('2025-03-01'),
        applyEnd: new Date('2025-03-31'),
        status: 'OPEN',
      },
      {
        title: '스마트공장 지원사업',
        agencyName: '중기부',
        applyStart: new Date('2025-03-01'),
        applyEnd: new Date('2025-03-31'),
        status: 'OPEN',
      }
    );

    const weak = candidateMatch(
      {
        title: '스마트공장 지원사업',
        agencyName: '중기부',
        applyStart: new Date('2025-03-01'),
        applyEnd: new Date('2025-03-31'),
        status: 'OPEN',
      },
      {
        title: '다른 사업',
        agencyName: '다른 기관',
        applyStart: new Date('2025-05-01'),
        applyEnd: new Date('2025-05-31'),
        status: 'OPEN',
      }
    );

    console.log(JSON.stringify({ strong, weak }));
  `);

  assert.equal(result.status, 0, result.stderr);

  const payload = JSON.parse(result.stdout.trim());
  assert.equal(payload.strong.isCandidate, true);
  assert.equal(payload.strong.confidence, 1);
  assert.equal(payload.weak.isCandidate, false);
  assert.equal(payload.weak.confidence, 0);
});

test('ingest pipeline uses grouping and does not import inactive matcher', () => {
  const ingestSource = fs.readFileSync(path.join(projectRoot, 'scripts/ingest.ts'), 'utf8');

  assert.match(ingestSource, /lib\/dedup\/grouping\.ts/);
  assert.doesNotMatch(ingestSource, /lib\/dedup\/matcher\.ts/);
});

test('grouping prefers exact URL matches over new self-canonical groups', () => {
  const result = runTsScript(`
    import type { Prisma } from '@prisma/client';
    import { upsertDedupGroupForItem } from ${JSON.stringify(groupingModuleUrl)};

    const updates = [];
    let upsertArgs;

    const prisma = {
      item: {
        findUnique: async () => ({ id: 'current-item', canonicalId: null, detailUrl: 'https://same', fingerprint: 'fp-a' }),
        findFirst: async () => ({ id: 'other-item', canonicalId: 'canon-1' }),
        update: async (args) => {
          updates.push(args);
          return { id: args.where.id };
        },
      },
      dedupGroup: {
        findUnique: async () => null,
        upsert: async (args) => {
          upsertArgs = args;
          return args;
        },
      },
    } as unknown as Prisma.TransactionClient;

    const output = await upsertDedupGroupForItem({
      prisma,
      itemId: 'current-item',
      fingerprint: 'fp-a',
      detailUrl: 'https://same',
    });

    console.log(JSON.stringify({ output, updates, upsertArgs }));
  `);

  assert.equal(result.status, 0, result.stderr);

  const payload = JSON.parse(result.stdout.trim());
  assert.deepEqual(payload.output, { canonicalItemId: 'canon-1', confidence: 1 });
  assert.equal(payload.updates[0].where.id, 'canon-1');
  assert.equal(payload.updates[0].data.canonicalId, null);
  assert.equal(payload.updates[1].where.id, 'current-item');
  assert.equal(payload.updates[1].data.canonicalId, 'canon-1');
  assert.equal(payload.upsertArgs.create.canonicalItemId, 'canon-1');
});

test('grouping reparents previous canonical chains when stronger canonical wins later', () => {
  const result = runTsScript(`
    import type { Prisma } from '@prisma/client';
    import { upsertDedupGroupForItem } from ${JSON.stringify(groupingModuleUrl)};

    const updates = [];
    const updateManyCalls = [];

    const prisma = {
      item: {
        findUnique: async () => ({ id: 'current-item', canonicalId: 'canon-old', detailUrl: 'https://new', fingerprint: 'fp-a' }),
        findFirst: async () => ({ id: 'canon-new', canonicalId: null }),
        update: async (args) => {
          updates.push(args);
          return { id: args.where.id };
        },
        updateMany: async (args) => {
          updateManyCalls.push(args);
          return { count: 2 };
        },
      },
      dedupGroup: {
        findUnique: async () => ({ canonicalItemId: 'canon-old', confidence: 0.7 }),
        upsert: async (args) => args,
      },
    } as unknown as Prisma.TransactionClient;

    const output = await upsertDedupGroupForItem({
      prisma,
      itemId: 'current-item',
      fingerprint: 'fp-a',
      detailUrl: 'https://new',
    });

    console.log(JSON.stringify({ output, updates, updateManyCalls }));
  `);

  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout.trim());
  assert.deepEqual(payload.output, { canonicalItemId: 'canon-new', confidence: 1 });
  assert.deepEqual(payload.updateManyCalls[0], {
    where: { canonicalId: 'canon-old' },
    data: { canonicalId: 'canon-new' },
  });
  assert.equal(payload.updates[0].where.id, 'canon-new');
  assert.equal(payload.updates[0].data.canonicalId, null);
  assert.equal(payload.updates[1].where.id, 'canon-old');
  assert.equal(payload.updates[1].data.canonicalId, 'canon-new');
  assert.equal(payload.updates[2].where.id, 'current-item');
  assert.equal(payload.updates[2].data.canonicalId, 'canon-new');
});

test('detail query resolves multi-hop canonical chains transitively', () => {
  const result = runTsScript(`
      import { resolveCanonicalItemId } from ${JSON.stringify(moduleUrl('lib/items/detail-query.ts'))};
      import { prisma } from ${JSON.stringify(moduleUrl('lib/db/client.ts'))};

      const map = {
        'dup-1': { id: 'dup-1', canonicalId: 'dup-2' },
        'dup-2': { id: 'dup-2', canonicalId: 'canon-1' },
        'canon-1': { id: 'canon-1', canonicalId: null },
      };

      Object.assign(prisma.item, {
        findUnique: async ({ where }) => map[where.id] ?? null,
      });

      console.log(JSON.stringify(await resolveCanonicalItemId('dup-1')));
    `);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), {
    requestedId: 'dup-1',
    canonicalId: 'canon-1',
  });
});
