# CONNECTORS KNOWLEDGE BASE

## OVERVIEW
`connectors/` is the external boundary: each file fetches one government source, extracts raw records, and normalizes them into the shared `NormalizedItem` contract.

## STRUCTURE
```text
connectors/
├── base.ts      # Abstract connector contract and shared helpers
├── bizinfo.ts   # Bizinfo pagination + response extraction
├── gov24.ts     # Gov24 pagination + response extraction
├── kstartup.ts  # K-Startup REST JSON pagination + response extraction
└── mss-biz.ts   # MSS REST XML pagination + response extraction
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add a new source | `connectors/base.ts` | Extend `BaseConnector`; keep `source`, `fetchAll()`, `normalize()` consistent |
| Match an existing implementation | `connectors/bizinfo.ts`, `connectors/gov24.ts` | Both show the expected file shape |
| Shared type contract | `types/index.ts` | `Connector`, `RawRecord`, `NormalizedItem` |
| Shared cleanup logic | `lib/utils/normalize.ts` | Reuse title/date/agency normalization before inventing connector-local rules |
| Fingerprint construction | `lib/utils/fingerprint.ts` | Used through `BaseConnector.generateFingerprint()` |
| Ingest consumer | `scripts/ingest.ts` | Shows how connector output is consumed downstream |

## CONVENTIONS
- New connectors extend `BaseConnector`; do not implement the interface from scratch unless the abstraction becomes a blocker.
- Keep helper parsers local to the connector file when they are source-specific (`pickString`, `extractItems`, `extractDataArray`).
- `fetchAll()` is an `AsyncGenerator<RawRecord>` and owns pagination.
- `normalize()` must return the shared shape even when fields are unavailable; prefer `undefined`, empty arrays, or explicit fallbacks over ad hoc property names.
- Fingerprints are generated from title + agency + period context through the shared helper, not connector-specific hashing.
- `source` values must stay aligned with `types/index.ts`, UI filters, and Prisma enums.

## SOURCE-SPECIFIC GOTCHAS
- `bizinfo.ts` reads `BIZINFO_API_KEY` and calls `https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do` with `crtfcKey`.
- `gov24.ts` reads `GOV24_API_KEY` and must `decodeURIComponent(apiKey)` before setting `serviceKey` to avoid double-encoding from data.go.kr-issued keys.
- `kstartup.ts` reads `KSTARTUP_API_KEY` and calls the 공공데이터포털 gateway with `returnType=json`.
- `mss-biz.ts` reads `MSS_BIZ_API_KEY` and parses XML from the 공공데이터포털 gateway; keep it UI/API-gated until quota and mapping are validated.
- Both connectors currently classify status with the same lightweight rule: `상시` -> `ALWAYS`, past end date -> `CLOSED`, else `OPEN`.
- Both connectors leave many normalized fields intentionally blank (`categoryL1`, `categoryL2`, attachments, body) rather than guessing.

## ANTI-PATTERNS
- Do not hardcode new normalized field names in a connector; evolve `NormalizedItem` first.
- Do not move shared normalization into connector-local code if the same cleanup applies across sources.
- Do not skip `sourceItemId` stability; random fallback IDs are last-resort only when the upstream payload has no stable identifier.
- Do not add connector-only env loading; script env bootstrap already lives in `scripts/load-env.ts`.
- Do not assume an enum entry in Prisma means a connector is user-facing; `SME24` is not implemented and `MSS_BIZ` remains gated.

## NOTES
- This directory is the safest template for future source expansion.
- When adding a source, update both runtime code and the user-facing source lists in `app/page.tsx`, `app/api/items/route.ts`, and `app/api/sources/route.ts`.
