import { prisma } from '../db/client.ts';

export async function resolveCanonicalItemId(id: string): Promise<{ requestedId: string; canonicalId: string } | null> {
  let currentId = id;
  const visited = new Set<string>();
  let requestedId: string | null = null;

  while (true) {
    if (visited.has(currentId)) return null;
    visited.add(currentId);

    const item = await prisma.item.findUnique({
      where: { id: currentId },
      select: { id: true, canonicalId: true },
    });

    if (!item) return null;
    requestedId ??= item.id;

    if (!item.canonicalId) {
      return {
        requestedId,
        canonicalId: item.id,
      };
    }

    currentId = item.canonicalId;
  }
}

export async function getCanonicalItemWithDuplicates(canonicalId: string) {
  return prisma.item.findUnique({
    where: { id: canonicalId },
    include: {
      sources: true,
      duplicates: {
        include: { sources: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
}
