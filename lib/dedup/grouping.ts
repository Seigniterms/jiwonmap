import type { Prisma, PrismaClient } from '@prisma/client';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

/**
 * 중복 그룹핑을 DB에 반영합니다.
 *
 * 규칙 (PRD 6장):
 * 1) detailUrl 완전 동일 → 무조건 동일 그룹 (confidence=1.0)
 * 2) source 고유 ID 동일 → ItemSource 유니크로 자연스럽게 해결
 * 3) fingerprint(제목+기관+기간) 기반 → 후보 그룹 (confidence=0.66~0.9)
 */
export async function upsertDedupGroupForItem(params: {
  prisma: PrismaLike;
  itemId: string;
  fingerprint: string;
  detailUrl?: string | null;
  confidence?: number;
}): Promise<{ canonicalItemId: string; confidence: number }> {
  const { prisma, itemId, fingerprint } = params;

  // 0) 현재 아이템 정보 보강
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true, canonicalId: true, detailUrl: true, fingerprint: true },
  });
  if (!item) throw new Error(`Item not found: ${itemId}`);

  const detailUrl = params.detailUrl ?? item.detailUrl;

  // 1) URL 완전 동일이면 기존 그룹(대표)을 그대로 사용
  let canonicalItemId: string | null = null;
  let confidence = 0.7;
  let previousCanonicalItemId: string | null = item.canonicalId ?? null;

  if (detailUrl) {
    const other = await prisma.item.findFirst({
      where: {
        detailUrl,
        NOT: { id: itemId },
      },
      select: { id: true, canonicalId: true },
    });

    if (other) {
      canonicalItemId = other.canonicalId ?? other.id;
      confidence = 1.0;
    }
  }

  // 2) fingerprint 그룹이 있으면 사용
  if (!canonicalItemId) {
    const existingGroup = await prisma.dedupGroup.findUnique({
      where: { fingerprint },
      select: { canonicalItemId: true, confidence: true },
    });
    if (existingGroup) {
      canonicalItemId = existingGroup.canonicalItemId;
      previousCanonicalItemId = existingGroup.canonicalItemId;
      confidence = existingGroup.confidence ?? confidence;
    }
  }

  // 3) 없으면 자기 자신이 대표
  if (!canonicalItemId) canonicalItemId = itemId;

  // 대표는 자기 자신을 바라보도록 정리
  await prisma.item.update({
    where: { id: canonicalItemId },
    data: { canonicalId: null },
  });

  if (previousCanonicalItemId && previousCanonicalItemId !== canonicalItemId) {
    await prisma.item.updateMany({
      where: { canonicalId: previousCanonicalItemId },
      data: { canonicalId: canonicalItemId },
    });

    await prisma.item.update({
      where: { id: previousCanonicalItemId },
      data: { canonicalId: canonicalItemId },
    });
  }

  // 현재 아이템 canonical 지정
  await prisma.item.update({
    where: { id: itemId },
    data: { canonicalId: itemId === canonicalItemId ? null : canonicalItemId },
  });

  // 그룹 업서트 (fingerprint 유니크)
  const finalConfidence = params.confidence ?? confidence;
  await prisma.dedupGroup.upsert({
    where: { fingerprint },
    create: {
      fingerprint,
      canonicalItemId,
      confidence: finalConfidence,
    },
    update: {
      // URL 매칭으로 더 강한 대표가 결정됐을 수 있어 canonical을 갱신
      canonicalItemId,
      confidence: finalConfidence,
    },
  });

  return { canonicalItemId, confidence: finalConfidence };
}

