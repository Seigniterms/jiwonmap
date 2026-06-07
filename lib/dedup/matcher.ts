import type { NormalizedItem } from '../../types/index.ts';
import { normalizeForFingerprint } from '../utils/normalize.ts';

/**
 * Reference-only candidate scoring helpers.
 *
 * The active ingest pipeline uses grouping.ts with exact detailUrl and
 * fingerprint grouping. These helpers are intentionally not called during
 * ingest until candidate review/false-positive handling is designed.
 */

export function isSameUrl(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return a.trim() === b.trim();
}

function dateKey(d?: Date): string {
  if (!d) return '';
  // YYYY-MM-DD
  return d.toISOString().slice(0, 10);
}

export function applyPeriodKey(item: Pick<NormalizedItem, 'applyStart' | 'applyEnd' | 'status'>): string {
  if (item.status === 'ALWAYS') return 'ALWAYS';
  const start = dateKey(item.applyStart);
  const end = dateKey(item.applyEnd);
  if (!start && !end) return '';
  return `${start}~${end}`;
}

export function normalizedTitleKey(title: string): string {
  return normalizeForFingerprint(title);
}

export function normalizedAgencyKey(agency?: string): string {
  return agency ? normalizeForFingerprint(agency) : '';
}

/**
 * PRD의 MVP용 “안전한” 규칙 기반 중복 후보 판정
 * - title + agency + apply period가 모두 동일하면 높은 확신
 * - 일부만 맞으면 후보(낮은 확신)
 */
export function candidateMatch(
  a: Pick<NormalizedItem, 'title' | 'agencyName' | 'applyStart' | 'applyEnd' | 'status'>,
  b: Pick<NormalizedItem, 'title' | 'agencyName' | 'applyStart' | 'applyEnd' | 'status'>
): { isCandidate: boolean; confidence: number } {
  const titleA = normalizedTitleKey(a.title);
  const titleB = normalizedTitleKey(b.title);
  const agencyA = normalizedAgencyKey(a.agencyName);
  const agencyB = normalizedAgencyKey(b.agencyName);
  const periodA = applyPeriodKey(a);
  const periodB = applyPeriodKey(b);

  let score = 0;
  let max = 0;

  max += 1;
  if (titleA && titleA === titleB) score += 1;

  max += 1;
  if (agencyA && agencyA === agencyB) score += 1;

  max += 1;
  if (periodA && periodA === periodB) score += 1;

  const confidence = max === 0 ? 0 : score / max;
  const isCandidate = confidence >= 0.66; // 2/3 이상이면 후보로 간주

  return { isCandidate, confidence };
}
