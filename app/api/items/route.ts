import { NextRequest, NextResponse } from 'next/server.js';

import { DATABASE_URL_MISSING_HINT } from '../../../lib/config/messages.ts';
import { prisma } from '../../../lib/db/client.ts';
import { buildItemListQueryState } from '../../../lib/items/list-query.ts';

export const runtime = 'nodejs';

/**
 * GET /api/items
 * 공고 목록 조회 API
 * 
 * Query Parameters:
 * - query: 검색어
 * - source: 출처 필터 (BIZINFO, GOV24)
 * - region: 지역 필터
 * - category: 카테고리 필터
 * - status: 상태 필터 (OPEN, CLOSED, ALWAYS)
 * - page: 페이지 번호
 */
export async function GET(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
        {
          error: 'DATABASE_URL is not set',
          hint: DATABASE_URL_MISSING_HINT,
        },
      { status: 500 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const { query, source, region, category, status, page, pageSize, skip, take, where } =
    buildItemListQueryState(searchParams);

  const [total, items] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      include: {
        sources: { select: { source: true } },
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      skip,
      take,
    }),
  ]);

  return NextResponse.json({
    items,
    total,
    page,
    pageSize,
    filters: {
      query,
      source: source ?? null,
      region,
      category,
      status: status ?? null,
    },
  });
}
