import './load-env.ts';

import { fileURLToPath } from 'node:url';

import { prisma } from '../lib/db/client.ts';
import { makeNormalizedItemFingerprint, sha1Hex } from '../lib/utils/fingerprint.ts';
import { upsertDedupGroupForItem } from '../lib/dedup/grouping.ts';
import { BizinfoConnector } from '../connectors/bizinfo.ts';
import { KStartupConnector } from '../connectors/kstartup.ts';
import type { Connector, RawRecord, NormalizedItem } from '../types/index.ts';

import type { ItemStatus, Prisma } from '@prisma/client';

export interface IngestSourceResult {
  source: Connector['source'];
  processed: number;
  status: 'success' | 'failed';
  error?: string;
}

export interface IngestRunResult {
  startedAt: string;
  finishedAt: string;
  limitPerSource: number | null;
  since: string | null;
  ok: boolean;
  sources: IngestSourceResult[];
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ error: 'non-serializable payload' });
  }
}

function normalizeToItemCreateData(n: NormalizedItem): Prisma.ItemCreateInput {
  const fingerprint = makeNormalizedItemFingerprint(n);

  return {
    title: n.title,
    summary: n.summary,
    body: n.body,
    categoryL1: n.categoryL1,
    categoryL2: n.categoryL2,
    regionTags: n.regionTags ?? [],
    targetTags: n.targetTags ?? [],
    agencyName: n.agencyName,
    applyStart: n.applyStart,
    applyEnd: n.applyEnd,
    publishedAt: n.publishedAt,
    detailUrl: n.detailUrl,
    applyUrl: n.applyUrl,
    attachments: (n.attachments ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
    status: n.status as ItemStatus | undefined,
    fingerprint,
  };
}

function normalizeToItemUpdateData(n: NormalizedItem): Prisma.ItemUpdateInput {
  const fingerprint = makeNormalizedItemFingerprint(n);

  return {
    title: n.title,
    summary: n.summary,
    body: n.body,
    categoryL1: n.categoryL1,
    categoryL2: n.categoryL2,
    regionTags: n.regionTags ?? [],
    targetTags: n.targetTags ?? [],
    agencyName: n.agencyName,
    applyStart: n.applyStart,
    applyEnd: n.applyEnd,
    publishedAt: n.publishedAt,
    detailUrl: n.detailUrl,
    applyUrl: n.applyUrl,
    attachments: (n.attachments ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
    status: n.status as ItemStatus | undefined,
    fingerprint,
    // canonicalId는 dedup 로직에서 관리하므로 여기서는 건드리지 않습니다.
  };
}

async function ingestOne(connector: Connector, record: RawRecord): Promise<void> {
  const normalized = connector.normalize(record);
  const payloadHash = sha1Hex(safeJsonStringify(record.payload));
  const createData = normalizeToItemCreateData(normalized);
  const updateData = normalizeToItemUpdateData(normalized);

  await prisma.$transaction(async (tx) => {
    const rawItem = await tx.rawItem.create({
      data: {
        source: record.source,
        sourceItemId: record.sourceItemId,
        fetchedAt: record.fetchedAt,
        payloadJson: record.payload as unknown as Prisma.InputJsonValue,
        payloadHash,
      },
      select: { id: true },
    });

    const itemSource = await tx.itemSource.upsert({
      where: {
        source_sourceItemId: {
          source: record.source,
          sourceItemId: record.sourceItemId,
        },
      },
      create: {
        source: record.source,
        sourceItemId: record.sourceItemId,
        sourceUrl: normalized.detailUrl,
        raw: { connect: { id: rawItem.id } },
        item: {
          create: createData,
        },
      },
      update: {
        sourceUrl: normalized.detailUrl,
        raw: { connect: { id: rawItem.id } },
      },
      select: {
        itemId: true,
      },
    });

    // ItemSource가 기존이면 Item을 별도로 업데이트
    await tx.item.update({
      where: { id: itemSource.itemId },
      data: updateData,
      select: { id: true },
    });

    await upsertDedupGroupForItem({
      prisma: tx,
      itemId: itemSource.itemId,
      fingerprint: createData.fingerprint ?? makeNormalizedItemFingerprint(normalized),
      detailUrl: normalized.detailUrl,
    });
  });
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function oneMonthAgo(): Date {
  const date = new Date();
  date.setMonth(date.getMonth() - 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function shouldIngestNormalizedItem(item: NormalizedItem, since: Date | null): boolean {
  if (!since) return true;
  if (item.applyEnd) return item.applyEnd.getTime() >= since.getTime();
  if (item.applyStart) return item.applyStart.getTime() >= since.getTime();
  return false;
}

export async function runIngest(params?: { limitPerSource?: number; since?: Date | null }): Promise<IngestRunResult> {
  const connectors: Connector[] = [
    new BizinfoConnector(),
    new KStartupConnector(),
  ];
  const limitPerSource = params?.limitPerSource;
  const since = params?.since === undefined ? oneMonthAgo() : params.since;
  const startedAt = new Date().toISOString();
  const results: IngestSourceResult[] = [];

  for (const connector of connectors) {
    let count = 0;
    console.log(
      `[ingest] start source=${connector.source} since=${since ? since.toISOString() : 'none'}`
    );

    try {
      for await (const record of connector.fetchAll({ since: since ?? undefined })) {
        const normalized = connector.normalize(record);
        if (!shouldIngestNormalizedItem(normalized, since)) continue;

        await ingestOne(connector, record);
        count += 1;

        if (count % 50 === 0) {
          console.log(`[ingest] source=${connector.source} processed=${count}`);
        }

        if (limitPerSource && count >= limitPerSource) break;
      }

      results.push({
        source: connector.source,
        processed: count,
        status: 'success',
      });
    } catch (err) {
      console.error(`[ingest] source=${connector.source} failed`, err);

      results.push({
        source: connector.source,
        processed: count,
        status: 'failed',
        error: toErrorMessage(err),
      });
    }

    console.log(`[ingest] done source=${connector.source} processed=${count}`);
  }

  const finishedAt = new Date().toISOString();

  return {
    startedAt,
    finishedAt,
    limitPerSource: limitPerSource ?? null,
    since: since ? since.toISOString() : null,
    ok: results.every((result) => result.status === 'success'),
    sources: results,
  };
}

async function main() {
  const limitArg = process.env.INGEST_LIMIT_PER_SOURCE;
  const limitPerSource = limitArg ? Number(limitArg) : undefined;
  const sinceDaysArg = process.env.INGEST_SINCE_DAYS;
  const sinceDays = sinceDaysArg ? Number(sinceDaysArg) : undefined;
  const since = Number.isFinite(sinceDays)
    ? new Date(Date.now() - Number(sinceDays) * 24 * 60 * 60 * 1000)
    : undefined;
  since?.setHours(0, 0, 0, 0);
  const result = await runIngest({
    limitPerSource: Number.isFinite(limitPerSource) ? limitPerSource : undefined,
    since,
  });
  console.log(`[ingest] summary ok=${result.ok} sources=${result.sources.length}`);
  await prisma.$disconnect();
}

// 실행 파일로 직접 호출된 경우에만 main 실행
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[ingest] fatal', err);
    process.exitCode = 1;
  });
}
