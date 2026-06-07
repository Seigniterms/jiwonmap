import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const ingestModuleUrl = pathToFileURL(path.join(projectRoot, 'scripts/ingest.ts')).href;
const bizinfoModuleUrl = pathToFileURL(path.join(projectRoot, 'connectors/bizinfo.ts')).href;

function runTsScript(source, env) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jiwonmap-test-'));
  const scriptPath = path.join(tempDir, 'script.ts');
  fs.writeFileSync(scriptPath, source, 'utf8');

  const result = spawnSync('pnpm', ['exec', 'ts-node-esm', scriptPath], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
  });

  fs.rmSync(tempDir, { recursive: true, force: true });
  return result;
}

test('ingest script reaches runtime validation instead of module resolution failure', () => {
  const env = {
    ...process.env,
    BIZINFO_API_KEY: '',
    GOV24_API_KEY: '',
    KSTARTUP_API_KEY: '',
  };
  delete env.ADMIN_SECRET;

  const result = spawnSync('pnpm', ['ingest'], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
  });

  const output = `${result.stdout}\n${result.stderr}`;

  assert.equal(result.status, 0);
  assert.doesNotMatch(output, /ERR_MODULE_NOT_FOUND/);
});

test('ingest script loads API keys from env file when imported', () => {
  const env = { ...process.env };
  delete env.BIZINFO_API_KEY;
  delete env.GOV24_API_KEY;

  const result = runTsScript(
    `
      import ${JSON.stringify(ingestModuleUrl)};
      console.log(process.env.BIZINFO_API_KEY ? 'set' : 'unset');
      console.log(process.env.GOV24_API_KEY ? 'set' : 'unset');
    `,
    env
  );

  const output = `${result.stdout}\n${result.stderr}`;

  assert.equal(result.status, 0);
  assert.match(output, /\bset\b/);
  assert.doesNotMatch(output, /\bunset\b/);
});

test('bizinfo connector reads current jsonArray response shape', () => {
  const env = { ...process.env, BIZINFO_API_KEY: 'dummy-key' };

  const result = runTsScript(
    `
      import { BizinfoConnector } from ${JSON.stringify(bizinfoModuleUrl)};

      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            jsonArray: [{ pblancId: 'PBLN_1', pblancNm: '테스트 공고' }],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );

      const connector = new BizinfoConnector();
      const records = [];

      for await (const record of connector.fetchAll()) {
        records.push(record);
      }

      console.log(JSON.stringify({ count: records.length, firstId: records[0]?.sourceItemId ?? null }));
    `,
    env
  );

  const output = `${result.stdout}\n${result.stderr}`;

  assert.equal(result.status, 0);
  assert.match(output, /"count":1/);
  assert.match(output, /"firstId":"PBLN_1"/);
});

test('ingest runtime includes only active BIZINFO and KSTARTUP sources', () => {
  const env = {
    ...process.env,
    BIZINFO_API_KEY: 'dummy-bizinfo',
    KSTARTUP_API_KEY: 'dummy-kstartup',
    GOV24_API_KEY: 'dummy-gov24',
    MSS_BIZ_API_KEY: 'dummy-mss',
  };

  const result = runTsScript(
    `
      import { runIngest } from ${JSON.stringify(ingestModuleUrl)};

      globalThis.fetch = async (url) => {
        const href = String(url);
        if (href.includes('bizinfo.go.kr')) {
          return new Response(JSON.stringify({ jsonArray: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (href.includes('apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01')) {
          return new Response(JSON.stringify({ data: { data: [] }, totalCount: 0 }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }

        throw new Error('unexpected fetch: ' + href);
      };

      const result = await runIngest();
      console.log(JSON.stringify(result.sources.map((source) => source.source)));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim().split('\n').at(-1)), [
    'BIZINFO',
    'KSTARTUP',
  ]);
});

test('ingest filters BIZINFO and KSTARTUP to records active in the last month', () => {
  const env = {
    ...process.env,
    BIZINFO_API_KEY: 'dummy-bizinfo',
    KSTARTUP_API_KEY: 'dummy-kstartup',
  };

  const result = runTsScript(
    `
      import { runIngest } from ${JSON.stringify(ingestModuleUrl)};
      import { prisma } from ${JSON.stringify(pathToFileURL(path.join(projectRoot, 'lib/db/client.ts')).href)};

      const saved = [];
      const tx = {
        rawItem: {
          create: async ({ data }) => {
            saved.push({ source: data.source, sourceItemId: data.sourceItemId });
            return { id: 'raw-' + saved.length };
          },
        },
        itemSource: {
          upsert: async ({ create }) => ({ itemId: create.source + '-' + create.sourceItemId }),
        },
        item: {
          update: async () => ({ id: 'updated' }),
          updateMany: async () => ({ count: 0 }),
          findUnique: async ({ where }) => ({ id: where.id, canonicalId: null, detailUrl: null, fingerprint: 'fp' }),
          findFirst: async () => null,
        },
        dedupGroup: {
          findUnique: async () => null,
          upsert: async () => ({}),
        },
      };

      Object.assign(prisma, {
        $transaction: async (callback) => callback(tx),
      });

      globalThis.fetch = async (url) => {
        const href = String(url);
        if (href.includes('bizinfo.go.kr')) {
          return new Response(JSON.stringify({
            jsonArray: [
              {
                pblancId: 'B-OLD',
                pblancNm: '오래된 기업마당 공고',
                reqstBeginEndDe: '2026-04-01 ~ 2026-04-30',
                jrsdInsttNm: '기관',
              },
              {
                pblancId: 'B-RECENT',
                pblancNm: '최근 기업마당 공고',
                reqstBeginEndDe: '2026-05-20 ~ 2026-06-20',
                jrsdInsttNm: '기관',
              },
            ],
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }

        if (href.includes('apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01')) {
          return new Response(JSON.stringify({
            data: [
              {
                pbanc_sn: 'K-OLD',
                biz_pbanc_nm: '오래된 K-Startup 공고',
                pbanc_rcpt_bgng_dt: '20260401',
                pbanc_rcpt_end_dt: '20260430',
                pbanc_ntrp_nm: '기관',
              },
              {
                pbanc_sn: 'K-RECENT',
                biz_pbanc_nm: '최근 K-Startup 공고',
                pbanc_rcpt_bgng_dt: '20260520',
                pbanc_rcpt_end_dt: '20260620',
                pbanc_ntrp_nm: '기관',
              },
            ],
            totalCount: 2,
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }

        throw new Error('unexpected fetch: ' + href);
      };

      const result = await runIngest({ since: new Date('2026-05-07T00:00:00.000Z') });
      console.log(JSON.stringify({ result, saved }));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.deepEqual(payload.result.sources.map((entry) => [entry.source, entry.processed]), [
    ['BIZINFO', 1],
    ['KSTARTUP', 1],
  ]);
  assert.deepEqual(payload.saved.map((entry) => entry.sourceItemId), ['B-RECENT', 'K-RECENT']);
});
