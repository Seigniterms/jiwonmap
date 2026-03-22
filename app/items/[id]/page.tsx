import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { DATABASE_URL_MISSING_HINT } from '@/lib/config/messages';
import { getCanonicalItemWithDuplicates, resolveCanonicalItemId } from '@/lib/items/detail-query';

export const runtime = 'nodejs';

function formatDate(d?: Date | null): string {
  if (!d) return '';
  return d.toISOString().slice(0, 10);
}

function statusLabel(status?: string | null): string {
  if (!status) return '미정';
  if (status === 'OPEN') return '모집중';
  if (status === 'CLOSED') return '마감';
  return '상시';
}

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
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
            <div className="mt-6">
              <Link href="/" className="text-sm font-semibold hover:underline">
                ← 홈으로
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { id } = await params;

  const resolved = await resolveCanonicalItemId(id);

  if (!resolved) notFound();
  if (resolved.canonicalId !== resolved.requestedId) redirect(`/items/${resolved.canonicalId}`);

  const item = await getCanonicalItemWithDuplicates(resolved.canonicalId);

  if (!item) notFound();

  const period =
    item.applyStart || item.applyEnd
      ? `${formatDate(item.applyStart)} ~ ${formatDate(item.applyEnd)}`
      : '기간 정보 없음';

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white/70 backdrop-blur dark:border-zinc-900 dark:bg-black/50">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <Link
            href="/"
            className="text-sm font-semibold text-zinc-900 hover:underline dark:text-zinc-50"
          >
            ← 목록으로
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        <article className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-xl font-semibold leading-8">{item.title}</h1>
            <span className="shrink-0 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
              {statusLabel(item.status)}
            </span>
          </div>

          {item.summary ? (
            <p className="mt-3 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              {item.summary}
            </p>
          ) : null}

          <div className="mt-6 grid gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <div className="flex flex-wrap gap-x-2">
              <span className="text-zinc-500 dark:text-zinc-500">기관</span>
              <span>{item.agencyName ?? '미정'}</span>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <span className="text-zinc-500 dark:text-zinc-500">기간</span>
              <span>{period}</span>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <span className="text-zinc-500 dark:text-zinc-500">출처</span>
              <span>
                {item.sources.map((s) => s.source).join(', ') || '미정'}
              </span>
            </div>
          </div>

          {item.detailUrl ? (
            <div className="mt-6">
              <a
                href={item.detailUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-50"
              >
                원문 보기
              </a>
            </div>
          ) : null}
        </article>

        {item.duplicates.length > 0 ? (
          <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="text-base font-semibold">중복 후보 (다른 출처)</h2>
            <ul className="mt-4 space-y-3">
              {item.duplicates.map((d) => (
                <li
                  key={d.id}
                  className="rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800"
                >
                  <div className="font-semibold">{d.title}</div>
                  <div className="mt-1 text-zinc-600 dark:text-zinc-400">
                    출처: {d.sources.map((s) => s.source).join(', ') || '미정'}
                  </div>
                  {d.detailUrl ? (
                    <div className="mt-2">
                      <a
                        href={d.detailUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-50"
                      >
                        원문 보기
                      </a>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
