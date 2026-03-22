import { BaseConnector } from './base.ts';

import type { RawRecord, NormalizedItem } from '../types/index.ts';
import { parseDateRange, normalizeAgencyName } from '../lib/utils/normalize.ts';

type UnknownRecord = Record<string, unknown>;

function pickString(obj: UnknownRecord, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
  }
  return undefined;
}

function extractDataArray(payload: UnknownRecord): UnknownRecord[] {
  // odcloud 응답은 보통 { data: [], totalCount, page, perPage } 형태
  const data = payload['data'];
  if (Array.isArray(data)) return data.filter((x): x is UnknownRecord => typeof x === 'object' && x !== null);
  return [];
}

function getTotalCount(payload: UnknownRecord): number | undefined {
  const v = payload['totalCount'];
  return typeof v === 'number' ? v : undefined;
}

export class Gov24Connector extends BaseConnector {
  source = 'GOV24' as const;

  async *fetchAll(): AsyncGenerator<RawRecord> {
    const apiKey = process.env.GOV24_API_KEY;
    if (!apiKey) throw new Error('GOV24_API_KEY is not set');

    const perPage = 100;
    let page = 1;
    let fetched = 0;
    let total: number | undefined;

    while (true) {
      const url = new URL('https://api.odcloud.kr/api/gov24/v3/serviceList');
      url.searchParams.set('page', String(page));
      url.searchParams.set('perPage', String(perPage));
      // data.go.kr에서 발급한 serviceKey는 종종 URL-인코딩된 문자열이므로, decode 후 설정해 이중 인코딩을 방지합니다.
      url.searchParams.set('serviceKey', decodeURIComponent(apiKey));

      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`GOV24 fetch failed: ${res.status} ${res.statusText}`);
      }

      const json = (await res.json()) as UnknownRecord;
      const items = extractDataArray(json);
      if (items.length === 0) break;

      if (total === undefined) total = getTotalCount(json);

      for (const item of items) {
        const sourceItemId =
          pickString(item, ['서비스ID', 'serviceId', 'id', '서비스아이디']) ??
          `${page}-${Math.random().toString(36).slice(2)}`;

        yield {
          source: this.source,
          sourceItemId,
          fetchedAt: new Date(),
          payload: item,
        };
      }

      fetched += items.length;
      if (total !== undefined && fetched >= total) break;
      if (items.length < perPage) break;

      page += 1;
    }
  }

  normalize(raw: RawRecord): NormalizedItem {
    const payload = raw.payload as UnknownRecord;

    const title =
      pickString(payload, ['서비스명', 'serviceName', 'title', '서비스']) ??
      '제목 없음';
    const summary = pickString(payload, ['서비스설명', 'summary', '서비스개요', '설명']);
    const detailUrl = pickString(payload, ['상세URL', 'detailUrl', '서비스상세URL', 'url']);

    // GOV24는 신청기간이 상시/조건부인 경우가 많아, 기간 필드는 있으면 파싱만 수행
    const applyPeriod = pickString(payload, ['신청기간', 'applyPeriod', '기간']);
    const { start: applyStart, end: applyEnd } = applyPeriod ? parseDateRange(applyPeriod) : {};

    const agencyNameRaw = pickString(payload, ['소관기관', '기관명', 'agencyName', '부처명']);

    const fingerprint = this.generateFingerprint(title, agencyNameRaw, applyPeriod);

    let status: NormalizedItem['status'] | undefined;
    if (applyPeriod && /상시/.test(applyPeriod)) status = 'ALWAYS';
    else if (applyEnd && applyEnd.getTime() < Date.now()) status = 'CLOSED';
    else status = 'OPEN';

    return {
      title,
      summary,
      agencyName: agencyNameRaw ? normalizeAgencyName(agencyNameRaw) : undefined,
      applyStart,
      applyEnd,
      detailUrl,
      applyUrl: detailUrl,
      fingerprint,
      status,
      publishedAt: undefined,
      sourceUpdatedAt: undefined,
      regionTags: [],
      targetTags: [],
      attachments: [],
      canonicalId: undefined,
      body: undefined,
      categoryL1: undefined,
      categoryL2: undefined,
    };
  }
}


