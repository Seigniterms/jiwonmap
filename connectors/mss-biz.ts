import { XMLParser } from 'fast-xml-parser';

import { BaseConnector } from './base.ts';

import type { RawRecord, NormalizedItem } from '../types/index.ts';
import { normalizeAgencyName, parseDate } from '../lib/utils/normalize.ts';

type UnknownRecord = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
});

function pickString(obj: UnknownRecord, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return undefined;
}

function asRecord(value: unknown): UnknownRecord | undefined {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : undefined;
}

function asArray(value: unknown): UnknownRecord[] {
  if (Array.isArray(value)) {
    return value.filter((x): x is UnknownRecord => typeof x === 'object' && x !== null);
  }
  const record = asRecord(value);
  return record ? [record] : [];
}

function extractItems(parsed: UnknownRecord): UnknownRecord[] {
  const response = asRecord(parsed['response']) ?? parsed;
  const body = asRecord(response['body']);
  const items = asRecord(body?.['items']);
  return asArray(items?.['item']);
}

function getTotalCount(parsed: UnknownRecord): number | undefined {
  const response = asRecord(parsed['response']) ?? parsed;
  const body = asRecord(response['body']);
  const value = body?.['totalCount'];
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim()) {
    const parsedValue = Number(value);
    if (Number.isFinite(parsedValue)) return parsedValue;
  }
  return undefined;
}

function attachment(fileName?: string, fileUrl?: string): Record<string, unknown>[] {
  if (!fileName && !fileUrl) return [];
  return [{ name: fileName, url: fileUrl }].filter((item) => item.name || item.url);
}

export class MssBizConnector extends BaseConnector {
  source = 'MSS_BIZ' as const;

  async *fetchAll(): AsyncGenerator<RawRecord> {
    const apiKey = process.env.MSS_BIZ_API_KEY;
    if (!apiKey) throw new Error('MSS_BIZ_API_KEY is not set');

    const numOfRows = 10;
    let pageNo = 1;
    let fetched = 0;
    let total: number | undefined;

    while (true) {
      const url = new URL('https://apis.data.go.kr/1421000/mssBizService_v2/getbizList_v2');
      url.searchParams.set('serviceKey', decodeURIComponent(apiKey));
      url.searchParams.set('pageNo', String(pageNo));
      url.searchParams.set('numOfRows', String(numOfRows));

      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`MSS_BIZ fetch failed: ${res.status} ${res.statusText}`);
      }

      const xml = await res.text();
      const parsed = parser.parse(xml) as UnknownRecord;
      const items = extractItems(parsed);
      if (items.length === 0) break;

      if (total === undefined) total = getTotalCount(parsed);

      for (const [index, item] of items.entries()) {
        const title = pickString(item, ['title']) ?? '제목 없음';
        const sourceItemId = pickString(item, ['itemId']) ?? `${pageNo}-${index}-${title}`;

        yield {
          source: this.source,
          sourceItemId,
          fetchedAt: new Date(),
          payload: item,
        };
      }

      fetched += items.length;
      if (total !== undefined && fetched >= total) break;
      if (items.length < numOfRows) break;
      pageNo += 1;
    }
  }

  normalize(raw: RawRecord): NormalizedItem {
    const payload = raw.payload as UnknownRecord;

    const title = pickString(payload, ['title']) ?? '제목 없음';
    const body = pickString(payload, ['dataContents']);
    const applyStart = parseDate(pickString(payload, ['applicationStartDate']) ?? '') ?? undefined;
    const applyEnd = parseDate(pickString(payload, ['applicationEndDate']) ?? '') ?? undefined;
    const detailUrl = pickString(payload, ['viewUrl']);
    const fileName = pickString(payload, ['fileName']);
    const fileUrl = pickString(payload, ['fileUrl']);
    const writerPosition = pickString(payload, ['writerPosition']);
    const writerName = pickString(payload, ['writerName']);
    const agencyNameRaw = writerPosition || '중소벤처기업부';
    const periodKey = [
      pickString(payload, ['applicationStartDate']),
      pickString(payload, ['applicationEndDate']),
    ]
      .filter(Boolean)
      .join('~');

    const status: NormalizedItem['status'] =
      applyEnd && applyEnd.getTime() < Date.now() ? 'CLOSED' : 'OPEN';

    return {
      title,
      summary: body,
      body,
      agencyName: normalizeAgencyName(agencyNameRaw),
      applyStart,
      applyEnd,
      detailUrl,
      applyUrl: detailUrl,
      attachments: attachment(fileName, fileUrl),
      fingerprint: this.generateFingerprint(title, agencyNameRaw, periodKey),
      status,
      publishedAt: undefined,
      sourceUpdatedAt: undefined,
      regionTags: [],
      targetTags: writerName ? [writerName] : [],
      canonicalId: undefined,
      categoryL1: undefined,
      categoryL2: undefined,
    };
  }
}
