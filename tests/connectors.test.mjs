import test from 'node:test';
import assert from 'node:assert/strict';

import { moduleUrl, runTsScript } from './test-helpers.mjs';

const gov24ModuleUrl = moduleUrl('connectors/gov24.ts');
const bizinfoModuleUrl = moduleUrl('connectors/bizinfo.ts');
const kstartupModuleUrl = moduleUrl('connectors/kstartup.ts');
const mssBizModuleUrl = moduleUrl('connectors/mss-biz.ts');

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
          applyPeriod: '2099-03-01 ~ 2099-03-31',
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

test('kstartup connector reads announcement response shape and normalizes core fields', () => {
  const env = { ...process.env, KSTARTUP_API_KEY: 'encoded-key' };

  const result = runTsScript(
    `
      import { KStartupConnector } from ${JSON.stringify(kstartupModuleUrl)};

      globalThis.fetch = async (url) => {
        console.log(String(url));

        return new Response(
          JSON.stringify({
            data: {
              data: [{
                pbanc_sn: 'KS_1',
                biz_pbanc_nm: 'K-Startup 테스트 공고',
                pbanc_ctnt: '<p>사업 개요</p>',
                pbanc_rcpt_bgng_dt: '20990101',
                pbanc_rcpt_end_dt: '20990131',
                pbanc_ntrp_nm: '창업진흥원',
                biz_aply_url: 'https://example.test/detail',
                detl_pg_url: 'https://example.test/apply',
                supt_biz_clsfc: '사업화',
                supt_regin: '서울, 전국',
                aply_trgt: '예비창업자',
                biz_enyy: '7년미만',
                rcrt_prgs_yn: 'Y',
              }],
            },
            totalCount: 1,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      };

      const connector = new KStartupConnector();
      const records = [];

      for await (const record of connector.fetchAll()) {
        records.push(record);
      }

      const normalized = connector.normalize(records[0]);
      console.log(JSON.stringify({
        count: records.length,
        firstId: records[0]?.sourceItemId ?? null,
        title: normalized.title,
        status: normalized.status,
        categoryL1: normalized.categoryL1,
        regionTags: normalized.regionTags,
        targetTags: normalized.targetTags,
        detailUrl: normalized.detailUrl,
        applyUrl: normalized.applyUrl,
        fingerprint: Boolean(normalized.fingerprint),
      }));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01'));
  assert.match(result.stdout, /returnType=json/);
  const payload = JSON.parse(result.stdout.trim().split('\n').find((line) => line.startsWith('{')));
  assert.deepEqual(payload, {
    count: 1,
    firstId: 'KS_1',
    title: 'K-Startup 테스트 공고',
    status: 'OPEN',
    categoryL1: '사업화',
    regionTags: ['서울', '전국'],
    targetTags: ['예비창업자', '7년미만'],
    detailUrl: 'https://example.test/detail',
    applyUrl: 'https://example.test/apply',
    fingerprint: true,
  });
});

test('mss biz connector parses xml response and normalizes attachments', () => {
  const env = { ...process.env, MSS_BIZ_API_KEY: 'encoded-key' };

  const result = runTsScript(
    `
      import { MssBizConnector } from ${JSON.stringify(mssBizModuleUrl)};

      globalThis.fetch = async (url) => {
        console.log(String(url));

        return new Response(
          \`<?xml version="1.0" encoding="UTF-8"?>
          <response>
            <header><resultCode>00</resultCode><resultMsg>OK</resultMsg></header>
            <body>
              <items>
                <item>
                  <itemId>MB_1</itemId>
                  <title>MSS 테스트 공고</title>
                  <writerPosition>정보화담당관실</writerPosition>
                  <writerName>홍길동</writerName>
                  <viewUrl>https://example.test/mss</viewUrl>
                  <fileName>첨부.pdf</fileName>
                  <fileUrl>https://example.test/file.pdf</fileUrl>
                  <dataContents>본문</dataContents>
                  <applicationStartDate>2099-02-01</applicationStartDate>
                  <applicationEndDate>2099-02-28</applicationEndDate>
                </item>
              </items>
              <numOfRows>10</numOfRows>
              <pageNo>1</pageNo>
              <totalCount>1</totalCount>
            </body>
          </response>\`,
          {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          }
        );
      };

      const connector = new MssBizConnector();
      const records = [];

      for await (const record of connector.fetchAll()) {
        records.push(record);
      }

      const normalized = connector.normalize(records[0]);
      console.log(JSON.stringify({
        count: records.length,
        firstId: records[0]?.sourceItemId ?? null,
        title: normalized.title,
        status: normalized.status,
        agencyName: normalized.agencyName,
        detailUrl: normalized.detailUrl,
        attachments: normalized.attachments,
        fingerprint: Boolean(normalized.fingerprint),
      }));
    `,
    env
  );

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('apis.data.go.kr/1421000/mssBizService_v2/getbizList_v2'));
  assert.match(result.stdout, /numOfRows=10/);
  const payload = JSON.parse(result.stdout.trim().split('\n').find((line) => line.startsWith('{')));
  assert.deepEqual(payload, {
    count: 1,
    firstId: 'MB_1',
    title: 'MSS 테스트 공고',
    status: 'OPEN',
    agencyName: '정보화담당관실',
    detailUrl: 'https://example.test/mss',
    attachments: [{ name: '첨부.pdf', url: 'https://example.test/file.pdf' }],
    fingerprint: true,
  });
});
