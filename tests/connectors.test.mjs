import test from 'node:test';
import assert from 'node:assert/strict';

import { moduleUrl, runTsScript } from './test-helpers.mjs';

const gov24ModuleUrl = moduleUrl('connectors/gov24.ts');
const bizinfoModuleUrl = moduleUrl('connectors/bizinfo.ts');

test('gov24 connector reads current data array response shape', () => {
  const env = { ...process.env, GOV24_API_KEY: 'encoded-key' };

  const result = runTsScript(
    `
      import { Gov24Connector } from ${JSON.stringify(gov24ModuleUrl)};

      globalThis.fetch = async (url) => {
        console.log(String(url));

        return new Response(
          JSON.stringify({
            data: [{ serviceId: 'SVC_1', serviceName: '테스트 서비스' }],
            totalCount: 1,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      };

      const connector = new Gov24Connector();
      const records = [];

      for await (const record of connector.fetchAll()) {
        records.push(record);
      }

      console.log(JSON.stringify({ count: records.length, firstId: records[0]?.sourceItemId ?? null }));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /serviceKey=encoded-key/);
  assert.match(result.stdout, /"count":1/);
  assert.match(result.stdout, /"firstId":"SVC_1"/);
});

test('connectors keep normalized fingerprint and status behavior stable', () => {
  const env = { ...process.env, BIZINFO_API_KEY: 'dummy', GOV24_API_KEY: 'dummy' };

  const result = runTsScript(
    `
      import { BizinfoConnector } from ${JSON.stringify(bizinfoModuleUrl)};
      import { Gov24Connector } from ${JSON.stringify(gov24ModuleUrl)};

      const bizinfo = new BizinfoConnector().normalize({
        source: 'BIZINFO',
        sourceItemId: 'B1',
        fetchedAt: new Date('2025-03-01'),
        payload: {
          pblancNm: '테스트 공고',
          reqstBeginEndDe: '상시 접수',
          jrsdInsttNm: '중소벤처기업부',
        },
      });

      const gov24 = new Gov24Connector().normalize({
        source: 'GOV24',
        sourceItemId: 'G1',
        fetchedAt: new Date('2025-03-01'),
        payload: {
          serviceName: '테스트 서비스',
          applyPeriod: '2025-03-01 ~ 2025-03-31',
          agencyName: '행정안전부',
        },
      });

      console.log(JSON.stringify({
        bizinfo: { status: bizinfo.status, fingerprint: Boolean(bizinfo.fingerprint) },
        gov24: { status: gov24.status, fingerprint: Boolean(gov24.fingerprint) },
      }));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);

  const payload = JSON.parse(result.stdout.trim());
  assert.deepEqual(payload, {
    bizinfo: { status: 'ALWAYS', fingerprint: true },
    gov24: { status: 'OPEN', fingerprint: true },
  });
});
