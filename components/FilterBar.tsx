import type { ItemStatus } from '@prisma/client';

import { LIVE_SOURCE_LABELS, type LiveSourceType } from '@/lib/sources';

interface FilterBarProps {
  defaultSource?: LiveSourceType;
  defaultStatus?: ItemStatus;
  defaultRegion?: string;
  defaultCategory?: string;
}

export function FilterBar({
  defaultSource,
  defaultStatus,
  defaultRegion,
  defaultCategory,
}: FilterBarProps) {
  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-700 dark:text-zinc-200" htmlFor="source">
          출처
        </label>
        <select
          id="source"
          name="source"
          defaultValue={defaultSource ?? ''}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
        >
          <option value="">전체</option>
          {Object.entries(LIVE_SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-700 dark:text-zinc-200" htmlFor="status">
          상태
        </label>
        <select
          id="status"
          name="status"
          defaultValue={defaultStatus ?? ''}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
        >
          <option value="">전체</option>
          <option value="OPEN">모집중</option>
          <option value="CLOSED">마감</option>
          <option value="ALWAYS">상시</option>
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-700 dark:text-zinc-200" htmlFor="region">
          지역
        </label>
        <input
          id="region"
          name="region"
          defaultValue={defaultRegion ?? ''}
          placeholder="예: 서울, 전국"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-zinc-700 dark:text-zinc-200" htmlFor="category">
          카테고리
        </label>
        <input
          id="category"
          name="category"
          defaultValue={defaultCategory ?? ''}
          placeholder="예: 금융, 기술"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
        />
      </div>
    </div>
  );
}

