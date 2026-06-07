import type { SourceType as PrismaSourceType } from '@prisma/client';

/**
 * 커넥터 인터페이스 및 공통 타입 정의
 */

export type SourceType = PrismaSourceType;

export interface RawRecord {
  source: SourceType;
  sourceItemId: string;
  fetchedAt: Date;
  payload: Record<string, unknown>;
}

export interface NormalizedItem {
  id?: string; // UUID (생성 시)
  title: string;
  summary?: string;
  body?: string;
  categoryL1?: string;
  categoryL2?: string;
  regionTags?: string[];
  targetTags?: string[];
  agencyName?: string;
  applyStart?: Date;
  applyEnd?: Date;
  publishedAt?: Date;
  sourceUpdatedAt?: Date;
  detailUrl?: string;
  applyUrl?: string;
  attachments?: Record<string, unknown>[];
  status?: 'OPEN' | 'CLOSED' | 'ALWAYS';
  fingerprint?: string; // 중복 판별용 해시
  canonicalId?: string; // dedup group 대표 id
}

export interface Connector {
  source: SourceType;
  fetchAll(params: { since?: Date }): AsyncGenerator<RawRecord>;
  normalize(raw: RawRecord): NormalizedItem;
}

export interface ItemSource {
  itemId: string;
  source: SourceType;
  sourceItemId: string;
  sourceUrl?: string;
  rawId?: string;
}

export interface DedupGroup {
  id: string;
  fingerprint: string;
  canonicalItemId: string;
  confidence?: number; // 룰 기반 점수
}
