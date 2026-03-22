import { NextRequest, NextResponse } from 'next/server.js';

import { DATABASE_URL_MISSING_HINT } from '../../../../lib/config/messages.ts';
import {
  getCanonicalItemWithDuplicates,
  resolveCanonicalItemId,
} from '../../../../lib/items/detail-query.ts';

export const runtime = 'nodejs';

/**
 * GET /api/items/[id]
 * 공고 상세 조회 API
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
        {
          error: 'DATABASE_URL is not set',
          hint: DATABASE_URL_MISSING_HINT,
        },
      { status: 500 }
    );
  }

  const { id } = await params;

  const resolved = await resolveCanonicalItemId(id);

  if (!resolved) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const canonical = await getCanonicalItemWithDuplicates(resolved.canonicalId);

  if (!canonical) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({
    requestedId: resolved.requestedId,
    canonicalId: resolved.canonicalId,
    item: canonical,
    duplicates: canonical.duplicates,
  });
}
