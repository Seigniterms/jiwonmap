interface SearchBarProps {
  defaultQuery?: string;
}

export function SearchBar({ defaultQuery }: SearchBarProps) {
  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <label className="text-sm font-medium text-zinc-700 dark:text-zinc-200" htmlFor="query">
        검색
      </label>
      <input
        id="query"
        name="query"
        defaultValue={defaultQuery}
        placeholder="지원사업/혜택 제목을 검색하세요"
        className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-900 shadow-sm outline-none ring-0 placeholder:text-zinc-400 focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500"
      />
    </div>
  );
}


