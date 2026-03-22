import { createHash } from 'node:crypto';

import type { NormalizedItem } from '../../types/index.ts';

import { normalizeForFingerprint } from './normalize.ts';

export function sha1Hex(input: string): string {
  return createHash('sha1').update(input).digest('hex');
}

export function makeFingerprint(parts: Array<string | undefined | null>): string {
  const normalized = parts
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => normalizeForFingerprint(p))
    .filter(Boolean)
    .join('|');

  return sha1Hex(normalized);
}

function dateKey(date?: Date): string | undefined {
  return date ? date.toISOString().slice(0, 10) : undefined;
}

export function makeNormalizedItemFingerprint(
  item: Pick<NormalizedItem, 'fingerprint' | 'title' | 'agencyName' | 'applyStart' | 'applyEnd' | 'status'>
): string {
  if (item.fingerprint) return item.fingerprint;

  const applyPeriod =
    item.status === 'ALWAYS'
      ? 'ALWAYS'
      : [dateKey(item.applyStart), dateKey(item.applyEnd)].filter(Boolean).join('~') || undefined;

  return makeFingerprint([item.title, item.agencyName, applyPeriod]);
}

