import test from 'node:test';
import assert from 'node:assert/strict';

import { moduleUrl, runTsScript } from './test-helpers.mjs';

const normalizeModuleUrl = moduleUrl('lib/utils/normalize.ts');

test('normalize utils keep title, agency, and date parsing stable', () => {
  const result = runTsScript(`
    import {
      normalizeTitle,
      normalizeAgencyName,
      normalizeForFingerprint,
      parseDate,
      parseDateRange,
    } from ${JSON.stringify(normalizeModuleUrl)};

    console.log(JSON.stringify({
      title: normalizeTitle('[공고] 제2차  테스트 지원사업'),
      agency: normalizeAgencyName('중소벤처기업부 (본부)'),
      fingerprint: normalizeForFingerprint('  테스트·지원 사업 '),
      compactDate: parseDate('20250301')?.toISOString().slice(0, 10) ?? null,
      ranged: {
        start: parseDateRange('2025.03.01 ~ 2025.03.31').start?.toISOString().slice(0, 10) ?? null,
        end: parseDateRange('2025.03.01 ~ 2025.03.31').end?.toISOString().slice(0, 10) ?? null,
      },
      isoRanged: {
        start: parseDateRange('2025-03-01 ~ 2025-03-31').start?.toISOString().slice(0, 10) ?? null,
        end: parseDateRange('2025-03-01 ~ 2025-03-31').end?.toISOString().slice(0, 10) ?? null,
      },
      compactRanged: {
        start: parseDateRange('20250301 ~ 20250331').start?.toISOString().slice(0, 10) ?? null,
        end: parseDateRange('20250301 ~ 20250331').end?.toISOString().slice(0, 10) ?? null,
      },
      spacedDashRanged: {
        start: parseDateRange('2025-03-01 - 2025-03-31').start?.toISOString().slice(0, 10) ?? null,
        end: parseDateRange('2025-03-01 - 2025-03-31').end?.toISOString().slice(0, 10) ?? null,
      },
      enDashRanged: {
        start: parseDateRange('2025-03-01 – 2025-03-31').start?.toISOString().slice(0, 10) ?? null,
        end: parseDateRange('2025-03-01 – 2025-03-31').end?.toISOString().slice(0, 10) ?? null,
      },
      always: parseDateRange('상시접수'),
    }));
  `);

  assert.equal(result.status, 0, result.stderr);

  const payload = JSON.parse(result.stdout.trim());
  assert.equal(payload.title, '테스트 지원사업');
  assert.equal(payload.agency, '중소벤처기업부');
  assert.equal(payload.fingerprint, '테스트지원사업');
  assert.equal(payload.compactDate, '2025-03-01');
  assert.deepEqual(payload.ranged, { start: '2025-03-01', end: '2025-03-31' });
  assert.deepEqual(payload.isoRanged, { start: '2025-03-01', end: '2025-03-31' });
  assert.deepEqual(payload.compactRanged, { start: '2025-03-01', end: '2025-03-31' });
  assert.deepEqual(payload.spacedDashRanged, { start: '2025-03-01', end: '2025-03-31' });
  assert.deepEqual(payload.enDashRanged, { start: '2025-03-01', end: '2025-03-31' });
  assert.deepEqual(payload.always, {});
});
