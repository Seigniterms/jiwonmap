import { LIVE_SOURCE_TYPES, type LiveSourceType } from '../sources.ts';
import type { ItemStatus, Prisma } from '@prisma/client';

export const ITEM_PAGE_SIZE = 20;
export const ITEM_STATUSES: ItemStatus[] = ['OPEN', 'CLOSED', 'ALWAYS'];

type SearchParamRecord = Record<string, string | string[] | undefined>;
type SearchParamSource = SearchParamRecord | URLSearchParams;

function parsePage(value: string | undefined): number {
  const parsed = Number(value ?? '1');
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(Math.trunc(parsed), 1);
}

export interface ItemListQueryState {
  query: string;
  source?: LiveSourceType;
  region?: string;
  category?: string;
  status?: ItemStatus;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  where: Prisma.ItemWhereInput;
}

export function buildLiveSourceVisibilityWhere(source: LiveSourceType): Prisma.ItemWhereInput {
  return {
    OR: [
      { sources: { some: { source } } },
      { duplicates: { some: { sources: { some: { source } } } } },
    ],
  };
}

function getString(source: SearchParamSource, key: string): string | undefined {
  if (source instanceof URLSearchParams) {
    return source.get(key) ?? undefined;
  }

  const value = source[key];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

export function buildItemListQueryState(source: SearchParamSource): ItemListQueryState {
  const query = getString(source, 'query') ?? '';
  const sourceRaw = getString(source, 'source');
  const liveSource =
    sourceRaw && LIVE_SOURCE_TYPES.includes(sourceRaw as LiveSourceType)
      ? (sourceRaw as LiveSourceType)
      : undefined;
  const region = getString(source, 'region') || undefined;
  const category = getString(source, 'category') || undefined;
  const statusRaw = getString(source, 'status');
  const status =
    statusRaw && ITEM_STATUSES.includes(statusRaw as ItemStatus)
      ? (statusRaw as ItemStatus)
      : undefined;
  const page = parsePage(getString(source, 'page'));

  const and: Prisma.ItemWhereInput[] = [{ canonicalId: null }];

  if (query) {
    and.push({
      OR: [
        { title: { contains: query, mode: 'insensitive' } },
        { summary: { contains: query, mode: 'insensitive' } },
      ],
    });
  }

  if (liveSource) {
    and.push(buildLiveSourceVisibilityWhere(liveSource));
  }

  if (region) {
    and.push({ regionTags: { array_contains: region } });
  }

  if (category) {
    and.push({ OR: [{ categoryL1: category }, { categoryL2: category }] });
  }

  if (status) {
    and.push({ status });
  }

  const skip = (page - 1) * ITEM_PAGE_SIZE;

  return {
    query,
    source: liveSource,
    region,
    category,
    status,
    page,
    pageSize: ITEM_PAGE_SIZE,
    skip,
    take: ITEM_PAGE_SIZE,
    where: { AND: and },
  };
}
