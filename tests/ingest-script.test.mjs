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
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.BIZINFO_API_KEY;
  delete env.GOV24_API_KEY;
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
