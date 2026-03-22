import { NextResponse } from 'next/server.js';

import { prisma } from '../../../lib/db/client.ts';

export const runtime = 'nodejs';

export async function GET() {
  const hasUrl = Boolean(process.env.DATABASE_URL);
  try {
    const count = await prisma.item.count({ where: { canonicalId: null } });
    return NextResponse.json({ ok: true, count, hasUrl });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg.slice(0, 300), hasUrl }, { status: 500 });
  }
}
