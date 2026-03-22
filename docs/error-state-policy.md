# Error State Policy

## Database URL Missing

- UI pages and JSON APIs that require Prisma use the shared `DATABASE_URL_MISSING_HINT` message.
- This applies to:
  - `app/page.tsx`
  - `app/items/[id]/page.tsx`
  - `app/api/items/route.ts`
  - `app/api/items/[id]/route.ts`
  - `app/api/sources/route.ts`
  - `app/api/admin/ingest/route.ts`

## Not Found Behavior

- UI detail page: `app/items/[id]/page.tsx` uses Next.js `notFound()`.
- JSON detail API: `app/api/items/[id]/route.ts` returns `{ error: "Not found" }` with `404`.

## Duplicate Item Behavior

- UI detail page redirects duplicate IDs to the canonical item URL.
- JSON detail API resolves duplicate IDs to the canonical payload and returns both `requestedId` and `canonicalId`.

## Empty Results

- The main list page renders a user-facing empty state message when no items match filters.
- The list API still returns a normal `200` response with `items: []` and filter metadata.

## Admin/Auth Errors

- `/api/admin/ingest` returns:
  - `500` for missing `DATABASE_URL`
  - `500` for missing `ADMIN_SECRET`
  - `401` for invalid bearer tokens

## Health Endpoint

- `app/api/health/route.ts` is intentionally operational rather than user-facing.
- It reports `{ ok, hasUrl, count | error }` instead of using the shared UI/API hint format.
