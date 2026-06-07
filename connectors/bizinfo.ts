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

function extractItems(payload: UnknownRecord): UnknownRecord[] {
  const candidates: unknown[] = [];

  const jsonArray = payload['jsonArray'];
  if (Array.isArray(jsonArray)) candidates.push(...jsonArray);

  const direct = payload['items'];
  if (Array.isArray(direct)) candidates.push(...direct);

  const resp = payload['response'] as UnknownRecord | undefined;
  const body = resp?.['body'] as UnknownRecord | undefined;
  const items = body?.['items'] as UnknownRecord | undefined;
  const item = items?.['item'];
  if (Array.isArray(item)) candidates.push(...item);

  return candidates.filter((x): x is UnknownRecord => typeof x === 'object' && x !== null);
}

function isActiveSince(item: UnknownRecord, since?: Date): boolean {
  if (!since) return true;
  const applyPeriod = pickString(item, ['reqstBeginEndDe', 'applyPeriod', 'reqstPeriod', 'reqstBeginEndDeNm']);
  if (!applyPeriod) return false;
  const { start, end } = parseDateRange(applyPeriod);
  if (end) return end.getTime() >= since.getTime();
  if (start) return start.getTime() >= since.getTime();
  return /상시/.test(applyPeriod);
}

export class BizinfoConnector extends BaseConnector {
  source = 'BIZINFO' as const;

  async *fetchAll(params: { since?: Date } = {}): AsyncGenerator<RawRecord> {
    const apiKey = process.env.BIZINFO_API_KEY;
    if (!apiKey) throw new Error('BIZINFO_API_KEY is not set');

    const pageUnit = 100;
    let pageIndex = 1;

    // PRD: 최대 500건 제한 표기가 있어 안전하게 루프 가드
    const maxPages = 50;

    while (pageIndex <= maxPages) {
      const url = new URL('https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do');
      url.searchParams.set('crtfcKey', decodeURIComponent(apiKey));
      url.searchParams.set('dataType', 'json');
      url.searchParams.set('pageIndex', String(pageIndex));
      url.searchParams.set('pageUnit', String(pageUnit));

      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`BIZINFO fetch failed: ${res.status} ${res.statusText}`);
      }

      const json = (await res.json()) as UnknownRecord;
      const items = extractItems(json);
      if (items.length === 0) break;

      let activeOnPage = 0;
      for (const item of items) {
        if (!isActiveSince(item, params.since)) continue;
        activeOnPage += 1;

        const sourceItemId =
          pickString(item, ['pblancId', 'pblancIdntfcNo', 'id']) ??
          `${pageIndex}-${Math.random().toString(36).slice(2)}`;

        yield {
          source: this.source,
          sourceItemId,
          fetchedAt: new Date(),
          payload: item,
        };
      }

      if (params.since && activeOnPage === 0) break;
      if (items.length < pageUnit) break;
      pageIndex += 1;
    }
  }

  normalize(raw: RawRecord): NormalizedItem {
    const payload = raw.payload as UnknownRecord;

    const title = pickString(payload, ['pblancNm', 'pblancTitle', 'title', 'bizTitle']) ?? '제목 없음';
    const summary = pickString(payload, ['pblancSumry', 'summary', 'subTitle', 'cont']);
    const detailUrl = pickString(payload, ['pblancUrl', 'detailUrl', 'url']);
    const applyPeriod = pickString(payload, ['reqstBeginEndDe', 'applyPeriod', 'reqstPeriod', 'reqstBeginEndDeNm']);
    const agencyNameRaw = pickString(payload, ['jrsdInsttNm', 'agencyName', 'insttNm']);

    const { start: applyStart, end: applyEnd } = applyPeriod
      ? parseDateRange(applyPeriod)
      : {};

    const fingerprint = this.generateFingerprint(title, agencyNameRaw, applyPeriod);

    // 모집 상태(간단): 상시 키워드면 ALWAYS, 종료일이 과거면 CLOSED, 그 외 OPEN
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

