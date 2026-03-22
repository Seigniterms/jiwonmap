# PROJECT KNOWLEDGE BASE

**Generated:** 2026-03-23
**Commit:** 867c44f
**Branch:** main

## OVERVIEW
JiwonMap is a Next.js 16 App Router service that aggregates government support programs, normalizes raw source data, stores it in Postgres via Prisma, and exposes both a searchable UI and JSON APIs.

## STRUCTURE
```text
jiwonmap/
├── app/          # App Router pages plus thin API route handlers
├── connectors/   # Source-specific fetch + normalize implementations
├── lib/          # Shared DB, dedup, normalization, fingerprint logic
├── prisma/       # Schema contract for items, raw payloads, sources, dedup groups
├── scripts/      # Ingest orchestration and script-only env loading
├── tests/        # Root-level node:test coverage for ingest path
└── docs/         # PRD, env sample, design notes
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Main UI list/search | `app/page.tsx` | Server component; builds Prisma filters and renders search results |
| Item detail flow | `app/items/[id]/page.tsx` | Redirects duplicates to canonical item IDs |
| JSON list/detail APIs | `app/api/items/route.ts`, `app/api/items/[id]/route.ts` | Thin handlers around Prisma queries |
| Manual ingest trigger | `app/api/admin/ingest/route.ts` | Bearer auth with `ADMIN_SECRET`; delegates to `runIngest()` |
| Ingest pipeline | `scripts/ingest.ts` | Connectors -> normalize -> upsert -> dedup transaction |
| DB access | `lib/db/client.ts` | Single Prisma client entrypoint; Neon adapter auto-detected |
| Normalized contract | `types/index.ts` | `Connector`, `RawRecord`, `NormalizedItem` are the shared schema |
| Fingerprint + cleanup | `lib/utils/normalize.ts`, `lib/utils/fingerprint.ts` | Shared by connectors and dedup logic |
| Dedup rules | `lib/dedup/grouping.ts`, `lib/dedup/matcher.ts` | `grouping.ts` is active pipeline logic; `matcher.ts` is intentionally inactive |
| Data model | `prisma/schema.prisma` | Canonical/duplicate relationship and source mappings live here |
| Test entrypoint | `tests/ingest-script.test.mjs` | Node built-in test runner; no `pnpm test` script yet |

## CODE MAP
| Symbol | Type | Location | Refs | Role |
|--------|------|----------|------|------|
| `Home` | page | `app/page.tsx` | page route | Main list/search UI with Prisma filtering |
| `ItemDetailPage` | page | `app/items/[id]/page.tsx` | page route | Canonical redirect + duplicate display |
| `GET` | route | `app/api/items/route.ts` | route export | Filtered item list JSON |
| `GET` | route | `app/api/items/[id]/route.ts` | route export | Canonicalized item detail JSON |
| `POST` | route | `app/api/admin/ingest/route.ts` | route export | Authenticated ingest trigger |
| `runIngest` | function | `scripts/ingest.ts` | API + CLI | Primary data ingestion orchestrator |
| `BaseConnector` | class | `connectors/base.ts` | 2 subclasses | Shared connector contract + helpers |
| `BizinfoConnector` | class | `connectors/bizinfo.ts` | ingest | Bizinfo pagination + field mapping |
| `Gov24Connector` | class | `connectors/gov24.ts` | ingest | Gov24 pagination + serviceKey normalization |
| `upsertDedupGroupForItem` | function | `lib/dedup/grouping.ts` | ingest | Canonical item assignment + dedup group upsert |
| `prisma` | client | `lib/db/client.ts` | app + api + scripts | Singleton Prisma access point |

## CONVENTIONS
- Use `pnpm`; there is no secondary package layout despite `pnpm-workspace.yaml`.
- Any page or route that touches Prisma declares `export const runtime = 'nodejs'`.
- Internal app imports use `@/*`; standalone scripts/connectors often keep explicit `.ts` extensions.
- Query filters are built by pushing clauses into `const and: Prisma.ItemWhereInput[]` and wrapping with `{ AND: and }`.
- `canonicalId: null` means the representative item; duplicates point at a canonical item ID.
- Standalone scripts must load env explicitly via `scripts/load-env.ts`; Next.js env loading does not cover `pnpm ingest`.
- Tailwind is v4 style: PostCSS plugin plus `@import "tailwindcss"`; do not assume v3 directives.
- Tests live in `tests/` and use `node:test`; there is no configured Jest/Vitest layer.

## ANTI-PATTERNS (THIS PROJECT)
- Do not set `canonicalId` manually during ingest updates; `lib/dedup/grouping.ts` owns canonical assignment.
- Do not add DB code without `runtime = 'nodejs'`; Edge runtime breaks Prisma/Neon usage here.
- Do not treat `.env` as the Bizinfo source of truth; design docs define `.env.local` as the local secret source.
- Do not remove `decodeURIComponent()` from source API keys without checking the connector contract; Gov24 requires it, and Bizinfo currently also decodes before query param insertion.
- Do not assume all Prisma `SourceType` enum values are fully wired in the app; `MSS_BIZ` exists in schema but not in the UI/type contract.
- Do not keep ad hoc backup schemas under `prisma/`; `prisma/schema.prisma` is the live contract.

## UNIQUE STYLES
- UI copy and inline comments are mixed Korean/English; preserve existing domain terms such as `상시`, `모집중`, `canonical`.
- Error responses for missing `DATABASE_URL` include a concrete `hint` instead of a bare 500.
- Ingest logging follows `[ingest] key=value` messages for long-running progress.
- The app is backend-first: pages are mostly views over the ingest + dedup pipeline, not a heavy client-side UI.

## COMMANDS
```bash
pnpm install
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm type-check
pnpm db:generate
pnpm db:migrate
pnpm db:studio
pnpm ingest
INGEST_LIMIT_PER_SOURCE=10 pnpm ingest
node --test tests/ingest-script.test.mjs
```

## NOTES
- `pnpm build` already runs `prisma generate` before `next build`.
- `postinstall` also runs `prisma generate`; generated client drift is usually fixed by reinstall or `pnpm db:generate`.
- There is no CI workflow in the repo right now; validation is local/manual.
- `/api/admin/ingest` and `pnpm ingest` share the same pipeline through `runIngest()`.
