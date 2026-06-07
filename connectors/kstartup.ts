import { BaseConnector } from './base.ts';

import type { RawRecord, NormalizedItem } from '../types/index.ts';
import { normalizeAgencyName, parseDate } from '../lib/utils/normalize.ts';

type UnknownRecord = Record<string, unknown>;

function pickString(obj: UnknownRecord, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return undefined;
}

function stripHtml(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractItems(payload: UnknownRecord): UnknownRecord[] {
  const direct = payload['data'];
  if (Array.isArray(direct)) {
    return direct.filter((x): x is UnknownRecord => typeof x === 'object' && x !== null);
  }

  if (typeof direct === 'object' && direct !== null) {
    const nested = (direct as UnknownRecord)['data'];
    if (Array.isArray(nested)) {
      return nested.filter((x): x is UnknownRecord => typeof x === 'object' && x !== null);
    }
  }

  return [];
}

function getTotalCount(payload: UnknownRecord): number | undefined {
  const candidates = [payload['totalCount'], (payload['data'] as UnknownRecord | undefined)?.['totalCount']];
  for (const value of candidates) {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function isActiveSince(item: UnknownRecord, since?: Date): boolean {
  if (!since) return true;
  const start = parseDate(pickString(item, ['pbanc_rcpt_bgng_dt']) ?? '') ?? undefined;
  const end = parseDate(pickString(item, ['pbanc_rcpt_end_dt']) ?? '') ?? undefined;
  if (end) return end.getTime() >= since.getTime();
  if (start) return start.getTime() >= since.getTime();
  return false;
}

function splitTags(value?: string): string[] {
  if (!value) return [];
  return value
    .split(/[,/|·]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function joinBody(parts: Array<[string, string | undefined]>): string | undefined {
  const lines = parts
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${stripHtml(value ?? '')}`);

  return lines.length > 0 ? lines.join('\n') : undefined;
}

export class KStartupConnector extends BaseConnector {
  source = 'KSTARTUP' as const;

  async *fetchAll(params: { since?: Date } = {}): AsyncGenerator<RawRecord> {
    const apiKey = process.env.KSTARTUP_API_KEY;
    if (!apiKey) throw new Error('KSTARTUP_API_KEY is not set');

    const perPage = 100;
    let page = 1;
    let fetched = 0;
    let total: number | undefined;

    while (true) {
      const url = new URL(
        'https://apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01'
      );
      url.searchParams.set('serviceKey', decodeURIComponent(apiKey));
      url.searchParams.set('page', String(page));
      url.searchParams.set('perPage', String(perPage));
      url.searchParams.set('returnType', 'json');

      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`KSTARTUP fetch failed: ${res.status} ${res.statusText}`);
      }

      const json = (await res.json()) as UnknownRecord;
      const items = extractItems(json);
      if (items.length === 0) break;

      if (total === undefined) total = getTotalCount(json);

      let activeOnPage = 0;
      for (const [index, item] of items.entries()) {
        if (!isActiveSince(item, params.since)) continue;
        activeOnPage += 1;

        const title = pickString(item, ['biz_pbanc_nm', 'intg_pbanc_biz_nm']) ?? '제목 없음';
        const sourceItemId = pickString(item, ['pbanc_sn']) ?? `${page}-${index}-${title}`;

        yield {
          source: this.source,
          sourceItemId,
          fetchedAt: new Date(),
          payload: item,
        };
      }

      fetched += items.length;
      if (params.since && activeOnPage === 0) break;
      if (total !== undefined && fetched >= total) break;
      if (items.length < perPage) break;
      page += 1;
    }
  }

  normalize(raw: RawRecord): NormalizedItem {
    const payload = raw.payload as UnknownRecord;

    const title =
      pickString(payload, ['biz_pbanc_nm', 'intg_pbanc_biz_nm', 'title']) ?? '제목 없음';
    const summaryRaw = pickString(payload, ['pbanc_ctnt', 'aply_trgt_ctnt']);
    const applyStart = parseDate(pickString(payload, ['pbanc_rcpt_bgng_dt']) ?? '') ?? undefined;
    const applyEnd = parseDate(pickString(payload, ['pbanc_rcpt_end_dt']) ?? '') ?? undefined;
    const agencyNameRaw = pickString(payload, ['pbanc_ntrp_nm', 'sprv_inst', 'biz_prch_dprt_nm']);
    const detailUrl = pickString(payload, ['biz_aply_url', 'biz_gdnc_url', 'detl_pg_url']);
    const applyUrl = pickString(payload, ['detl_pg_url', 'biz_aply_url']);
    const category = pickString(payload, ['supt_biz_clsfc']);
    const region = pickString(payload, ['supt_regin']);
    const applyTarget = pickString(payload, ['aply_trgt', 'aply_trgt_ctnt']);
    const startupAge = pickString(payload, ['biz_enyy']);
    const targetAge = pickString(payload, ['biz_trgt_age']);
    const recruitStatus = pickString(payload, ['rcrt_prgs_yn']);
    const periodKey = [pickString(payload, ['pbanc_rcpt_bgng_dt']), pickString(payload, ['pbanc_rcpt_end_dt'])]
      .filter(Boolean)
      .join('~');

    let status: NormalizedItem['status'];
    if (recruitStatus === 'N') status = 'CLOSED';
    else if (applyEnd && applyEnd.getTime() < Date.now()) status = 'CLOSED';
    else status = 'OPEN';

    return {
      title,
      summary: summaryRaw ? stripHtml(summaryRaw) : undefined,
      body: joinBody([
        ['사업개요', pickString(payload, ['pbanc_ctnt'])],
        ['신청대상', pickString(payload, ['aply_trgt_ctnt', 'aply_trgt'])],
        ['신청방법(온라인)', pickString(payload, ['aply_mthd_onli_rcpt_istc'])],
        ['신청방법(방문)', pickString(payload, ['aply_mthd_vst_rcpt_istc'])],
        ['신청방법(우편)', pickString(payload, ['aply_mthd_pssr_rcpt_istc'])],
        ['신청방법(팩스)', pickString(payload, ['aply_mthd_fax_rcpt_istc'])],
        ['신청방법(기타)', pickString(payload, ['aply_mthd_etc_istc'])],
        ['문의처', pickString(payload, ['prch_cnpl_no'])],
      ]),
      categoryL1: category,
      agencyName: agencyNameRaw ? normalizeAgencyName(agencyNameRaw) : undefined,
      applyStart,
      applyEnd,
      detailUrl,
      applyUrl,
      fingerprint: this.generateFingerprint(title, agencyNameRaw, periodKey),
      status,
      publishedAt: undefined,
      sourceUpdatedAt: undefined,
      regionTags: splitTags(region),
      targetTags: [applyTarget, startupAge, targetAge].flatMap(splitTags),
      attachments: [],
      canonicalId: undefined,
      categoryL2: undefined,
    };
  }
}
