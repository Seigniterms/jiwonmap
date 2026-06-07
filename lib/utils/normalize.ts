/**
 * 데이터 정규화 유틸리티
 * - 제목/기관명/기간 문자열 정리
 * - 간단한 날짜 파싱
 */

export function normalizeWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

export function stripCommonPrefixes(input: string): string {
  // [공고], (공고), 공고:, 모집, 안내 등 흔한 접두어 제거
  return input
    .replace(/^\s*[\[\(]?\s*(공고|모집|안내)\s*[\]\)]?\s*/g, '')
    .replace(/^\s*(공고|모집|안내)\s*[:\-]\s*/g, '');
}

export function normalizeTitle(input: string): string {
  return stripCommonPrefixes(normalizeWhitespace(input))
    .replace(/^\s*(제?\s*\d+\s*(회|차))\s*/g, '') // 제1회, 2차 등 회차 제거
    .trim();
}

export function normalizeAgencyName(input: string): string {
  return normalizeWhitespace(input)
    .replace(/\s*\(.*?\)\s*/g, ' ') // 괄호 부가정보 제거
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeForFingerprint(input: string): string {
  // fingerprint용: 케이스 통일 + 공백/특수문자 축약
  return normalizeTitle(input)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[~·•`'".,!?(){}\[\]<>/\\|:;@#$%^&*_+=-]/g, '');
}

export function parseDate(input: string): Date | null {
  const s = input.trim();

  // YYYYMMDD
  const ymdCompact = s.match(/(\d{4})(\d{2})(\d{2})/);
  if (ymdCompact) {
    const [, y, m, d] = ymdCompact;
    const iso = `${y}-${m}-${d}`;
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD
  const ymd = s.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (ymd) {
    const [, y, mRaw, dRaw] = ymd;
    const m = mRaw.padStart(2, '0');
    const d = dRaw.padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  return null;
}

export function parseDateRange(input: string): { start?: Date; end?: Date } {
  const s = input.trim();
  if (!s) return {};

  // 상시/상시접수 등의 표현
  if (/상시/.test(s)) return {};

  // 날짜 내부의 하이픈(YYYY-MM-DD)은 보존하고, 범위 구분자만 분리합니다.
  // 지원 구분자: ~, –, —, 양쪽 공백이 있는 " - "
  const parts = s.split(/\s*(?:~|–|—|\s-\s)\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const start = parseDate(parts[0]) ?? undefined;
    const end = parseDate(parts[1]) ?? undefined;
    return { start, end };
  }

  // 하나만 있는 경우
  const one = parseDate(s);
  return one ? { start: one } : {};
}

