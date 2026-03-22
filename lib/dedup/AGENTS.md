# DEDUP KNOWLEDGE BASE

## OVERVIEW
`lib/dedup/` contains the project-specific duplicate handling rules: how canonical items are chosen, how duplicate groups are stored, and which matching heuristics are live versus explicitly inactive.

## STRUCTURE
```text
lib/dedup/
├── grouping.ts   # Active DB persistence and canonical assignment
└── matcher.ts    # Candidate scoring helpers kept inactive for now
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Understand canonical assignment | `lib/dedup/grouping.ts` | Live ingest path; updates `Item.canonicalId` and `DedupGroup` |
| Understand inactive matcher rules | `lib/dedup/matcher.ts` | PRD-style title/agency/period scoring kept out of ingest |
| Find normalized inputs | `lib/utils/normalize.ts` | Fingerprint normalization and date parsing feed dedup |
| Find hash construction | `lib/utils/fingerprint.ts` | Fingerprint is the durable dedup key |
| See pipeline caller | `scripts/ingest.ts` | `upsertDedupGroupForItem()` is called after every item upsert |
| See schema contract | `prisma/schema.prisma` | `canonicalId`, `DedupGroup.fingerprint`, relation mappings |

## CONVENTIONS
- URL exact match wins first and yields confidence `1.0`.
- If a `DedupGroup` already exists for the fingerprint, reuse its canonical item.
- If no prior match exists, the current item becomes canonical by setting its own `canonicalId` to `null`.
- Canonical representatives are always stored as `canonicalId: null`; non-canonical items point at the representative.
- Fingerprints come from normalized item data through `makeNormalizedItemFingerprint()` in `lib/utils/fingerprint.ts`.
- `matcher.ts` uses a 2-of-3 threshold (`>= 0.66`) across title, agency, and apply period, but it is intentionally inactive in the live ingest pipeline.

## ANTI-PATTERNS
- Do not write to `canonicalId` from connector code or direct item upserts; only dedup logic should own that field.
- Do not change fingerprint normalization casually; it is the cross-source grouping key and affects historical grouping behavior.
- Do not assume `matcher.ts` is live just because it exists; wire it intentionally if you promote candidate scoring into ingest.
- Do not bypass the transaction boundary in `scripts/ingest.ts`; raw item, item source, item update, and dedup upsert are meant to stay grouped.

## NOTES
- The PRD explicitly prefers safe MVP grouping over aggressive auto-merge.
- The live path is `connector.normalize()` -> `makeNormalizedItemFingerprint()` -> `upsertDedupGroupForItem()`.
- This directory has no direct test coverage yet; treat behavior changes here as high risk.
