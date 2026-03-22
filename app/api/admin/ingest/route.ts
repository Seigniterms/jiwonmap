import { NextRequest, NextResponse } from 'next/server.js';

import { DATABASE_URL_MISSING_HINT } from '../../../../lib/config/messages.ts';
import { runIngest } from '../../../../scripts/ingest.ts';

export const runtime = 'nodejs';

/**
 * POST /api/admin/ingest
 * 수동 동기화 트리거 API
 * 
 * Headers:
 * - Authorization: Bearer {ADMIN_SECRET}
 */
export async function POST(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
        {
          error: 'DATABASE_URL is not set',
          hint: DATABASE_URL_MISSING_HINT,
        },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get('authorization');
  const adminSecret = process.env.ADMIN_SECRET;

  if (!adminSecret) {
    return NextResponse.json(
      { error: 'Admin secret not configured' },
      { status: 500 }
    );
  }

  if (authHeader !== `Bearer ${adminSecret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const limitPerSourceParam = request.nextUrl.searchParams.get('limitPerSource');
  const limitPerSource = limitPerSourceParam ? Number(limitPerSourceParam) : undefined;

  const result = await runIngest({
    limitPerSource: Number.isFinite(limitPerSource) ? limitPerSource : undefined,
  });

  return NextResponse.json({
    message: result.ok ? 'Ingest completed' : 'Ingest completed with failures',
    timestamp: new Date().toISOString(),
    limitPerSource: result.limitPerSource,
    ok: result.ok,
    startedAt: result.startedAt,
    finishedAt: result.finishedAt,
    sources: result.sources,
  });
}
