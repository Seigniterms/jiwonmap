import Link from 'next/link';

import type { Item, ItemSource } from '@prisma/client';

export type ItemCardItem = Pick<
  Item,
  'id' | 'title' | 'summary' | 'agencyName' | 'applyStart' | 'applyEnd' | 'status' | 'detailUrl'
> & {
  sources: Pick<ItemSource, 'source'>[];
};

function formatDate(d?: Date | null): string {
  if (!d) return '';
  return d.toISOString().slice(0, 10);
}

function statusLabel(status?: Item['status'] | null): string {
  if (!status) return '미정';
  if (status === 'OPEN') return '모집중';
  if (status === 'CLOSED') return '마감';
  return '상시';
}

export function ItemCard({ item }: { item: ItemCardItem }) {
  const period =
    item.applyStart || item.applyEnd
      ? `${formatDate(item.applyStart)} ~ ${formatDate(item.applyEnd)}`
      : '기간 정보 없음';

  const sources = item.sources.map((s) => s.source).join(', ');

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href={`/items/${item.id}`}
            className="block truncate text-base font-semibold text-zinc-900 hover:underline dark:text-zinc-50"
            title={item.title}
          >
            {item.title}
          </Link>
          {item.summary ? (
            <p className="mt-2 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
              {item.summary}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
          {statusLabel(item.status)}
        </span>
      </div>

      <div className="mt-4 grid gap-1 text-sm text-zinc-700 dark:text-zinc-300">
        <div className="flex flex-wrap gap-x-2">
          <span className="text-zinc-500 dark:text-zinc-500">기관</span>
          <span className="truncate">{item.agencyName ?? '미정'}</span>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <span className="text-zinc-500 dark:text-zinc-500">기간</span>
          <span className="truncate">{period}</span>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <span className="text-zinc-500 dark:text-zinc-500">출처</span>
          <span className="truncate">{sources || '미정'}</span>
        </div>
      </div>

      {item.detailUrl ? (
        <div className="mt-4">
          <a
            href={item.detailUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-50"
          >
            원문 보기
          </a>
        </div>
      ) : null}
    </div>
  );
}


