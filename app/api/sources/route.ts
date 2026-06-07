import { NextResponse } from 'next/server.js';

import { DATABASE_URL_MISSING_HINT } from '../../../lib/config/messages.ts';
import { prisma } from '../../../lib/db/client.ts';
import { buildLiveSourceVisibilityWhere } from '../../../lib/items/list-query.ts';
import {
  LIVE_SOURCE_LABELS,
  LIVE_SOURCE_TYPES,
  type LiveSourceType,
} from '../../../lib/sources.ts';

const SOURCE_CONFIG_KEYS: Record<
  LiveSourceType,
  'BIZINFO_API_KEY' | 'KSTARTUP_API_KEY'
> = {
  BIZINFO: 'BIZINFO_API_KEY',
  KSTARTUP: 'KSTARTUP_API_KEY',
};

export const runtime = 'nodejs';

/**
 * GET /api/sources
 * 출처별 업데이트 시각 조회 API
 */
export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
        {
          error: 'DATABASE_URL is not set',
          hint: DATABASE_URL_MISSING_HINT,
        },
      { status: 500 }
    );
  }

  const sources: readonly LiveSourceType[] = LIVE_SOURCE_TYPES;

  const results = await Promise.all(
    sources.map(async (source) => {
      const last = await prisma.rawItem.aggregate({
        where: { source },
        _max: { fetchedAt: true },
      });

      const itemCount = await prisma.item.count({
        where: {
          canonicalId: null,
          ...buildLiveSourceVisibilityWhere(source),
        },
      });

      return {
        source,
        label: LIVE_SOURCE_LABELS[source],
        lastUpdated: last._max.fetchedAt,
        itemCount,
        keyConfigured: Boolean(process.env[SOURCE_CONFIG_KEYS[source]]),
      };
    })
  );

  return NextResponse.json({ sources: results });
}
