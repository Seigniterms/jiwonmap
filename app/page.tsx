import Link from 'next/link';

import { FilterBar } from '@/components/FilterBar';
import { ItemCard, type ItemCardItem } from '@/components/ItemCard';
import { SearchBar } from '@/components/SearchBar';
import { DATABASE_URL_MISSING_HINT } from '@/lib/config/messages';
import { prisma } from '@/lib/db/client';
import { buildItemListQueryState } from '@/lib/items/list-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!process.env.DATABASE_URL) {
    return (
      <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h1 className="text-lg font-semibold">DATABASE_URL이 설정되지 않았습니다</h1>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {DATABASE_URL_MISSING_HINT}
            </p>

            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
              <li>
                <code className="font-mono">docs/env.sample</code>을 참고해 루트에{' '}
                <code className="font-mono">.env.local</code> 생성
              </li>
              <li>
                <code className="font-mono">DATABASE_URL</code>에 Postgres 연결 문자열 입력
              </li>
              <li>
                개발 서버 재시작: <code className="font-mono">pnpm dev</code>
              </li>
            </ol>

            <div className="mt-6">
              <Link
                href="https://neon.tech/docs/connect/connect-from-any-app"
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-50"
              >
                예시: Neon 연결 문자열 확인
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const sp = await searchParams;
  const { query, source, region, category, status, page, pageSize, skip, take, where } =
    buildItemListQueryState(sp);

  let total: number;
  let items: ItemCardItem[];

  try {
    const [totalResult, itemsResult] = await Promise.all([
      prisma.item.count({ where }),
      prisma.item.findMany({
        where,
        select: {
          id: true,
          title: true,
          summary: true,
          agencyName: true,
          applyStart: true,
          applyEnd: true,
          status: true,
          detailUrl: true,
          sources: { select: { source: true } },
        },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
    ]);
    total = totalResult;
    items = itemsResult;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isDev = process.env.NODE_ENV === 'development';
    return (
      <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950/50">
            <h1 className="text-lg font-semibold text-red-800 dark:text-red-200">
              데이터베이스 연결 오류
            </h1>
            <p className="mt-2 text-sm text-red-700 dark:text-red-300">
              DB에 연결할 수 없습니다. Vercel 대시보드에서{' '}
              <code className="font-mono">DATABASE_URL</code> 환경 변수를 확인하세요.
            </p>
            {isDev && (
              <pre className="mt-4 overflow-auto rounded-lg bg-red-100 p-3 text-xs text-red-900 dark:bg-red-950 dark:text-red-100">
                {message}
              </pre>
            )}
            <p className="mt-4 text-sm text-red-600 dark:text-red-400">
              Neon/Supabase 사용 시: 서버리스용 <strong>풀링(pooled)</strong> 연결 문자열을
              사용해야 합니다. (예: <code className="font-mono">?pgbouncer=true</code>)
            </p>
            <form action="/" method="get" className="mt-6">
              <button
                type="submit"
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
              >
                다시 시도
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const buildUrl = (nextPage: number) => {
    const params = new URLSearchParams();
    if (query) params.set('query', query);
    if (source) params.set('source', source);
    if (status) params.set('status', status);
    if (region) params.set('region', region);
    if (category) params.set('category', category);
    params.set('page', String(nextPage));
    return `/?${params.toString()}`;
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white/70 backdrop-blur dark:border-zinc-900 dark:bg-black/50">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex flex-col">
            <h1 className="text-lg font-semibold">지원맵</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              정부지원사업(공고/혜택)을 한 곳에서 검색합니다
            </p>
          </div>
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            총 <span className="font-semibold text-zinc-900 dark:text-zinc-50">{total}</span>건
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <form method="get" className="space-y-4">
            <SearchBar defaultQuery={query} />
            <FilterBar
              defaultSource={source}
              defaultStatus={status}
              defaultRegion={region}
              defaultCategory={category}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                검색
              </button>
              <Link
                href="/"
                className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
              >
                초기화
              </Link>
              <span className="text-sm text-zinc-600 dark:text-zinc-400">
                페이지 {page} / {totalPages}
              </span>
            </div>
          </form>
        </section>

        <section className="mt-6 grid gap-4">
          {items.length > 0 ? (
            items.map((item) => <ItemCard key={item.id} item={item} />)
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              조건에 맞는 데이터가 없습니다. 다른 검색 조건을 시도해보세요.
            </div>
          )}
        </section>

        <nav className="mt-8 flex items-center justify-between">
          {page > 1 ? (
            <Link
              href={buildUrl(page - 1)}
              className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
            >
              ← 이전
            </Link>
          ) : (
            <span />
          )}
          {page < totalPages ? (
            <Link
              href={buildUrl(page + 1)}
              className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
            >
              다음 →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </main>
    </div>
  );
}
