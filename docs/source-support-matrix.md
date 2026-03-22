# Source Support Matrix

현재 저장소 기준에서 실제로 end-to-end 지원되는 소스와, 문서/스키마에만 남아 있는 소스를 구분한 표입니다.

| Source | Status | Schema | Runtime type contract | UI exposed | API exposed | Connector | Notes |
|--------|--------|--------|-----------------------|------------|-------------|-----------|-------|
| `BIZINFO` | live | yes | yes | yes | yes | yes | `connectors/bizinfo.ts`로 수집되고 UI/API에 노출됨 |
| `GOV24` | live | yes | yes | yes | yes | yes | `connectors/gov24.ts`로 수집되고 UI/API에 노출됨 |
| `KSTARTUP` | partial | yes | no | no | no | no | PRD/README에 계획이 남아 있지만 실제 커넥터와 runtime wiring은 없음 |
| `SME24` | partial | yes | no | no | no | no | 옵션 소스로 문서에만 남아 있고 runtime 구현은 없음 |
| `MSS_BIZ` | schema-only | yes | no | no | no | no | Prisma `SourceType` enum에만 존재 |

## Classification Rules

- `live`: 커넥터, 수집 파이프라인, UI/API 노출이 모두 연결된 상태
- `partial`: 문서/스키마/계획에는 남아 있지만 end-to-end 구현이 없는 상태
- `schema-only`: DB enum 등에만 존재하고 앱 표면에는 노출되지 않는 상태

## Current Policy

- 앱과 API는 `BIZINFO`, `GOV24`만 live source로 취급한다.
- 새 소스를 추가할 때는 schema만 먼저 늘리지 말고, connector -> ingest -> UI/API -> docs -> tests를 함께 맞춘다.
- `MSS_BIZ`, `KSTARTUP`, `SME24`는 실제 구현 전까지 live source로 노출하지 않는다.
