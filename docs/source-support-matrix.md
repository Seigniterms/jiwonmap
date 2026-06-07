# Source Support Matrix

현재 저장소 기준에서 실제로 end-to-end 지원되는 소스와, 문서/스키마에만 남아 있는 소스를 구분한 표입니다.

| Source | Status | Schema | Runtime type contract | UI exposed | API exposed | Connector | Notes |
|--------|--------|--------|-----------------------|------------|-------------|-----------|-------|
| `BIZINFO` | live | yes | yes | yes | yes | yes | `connectors/bizinfo.ts`로 수집되고 UI/API에 노출됨 |
| `GOV24` | partial | yes | yes | no | no | yes | `connectors/gov24.ts`는 있으나 유효한 보조금24 service key 검증 전까지 ingest/UI/API 노출 제외 |
| `KSTARTUP` | live | yes | yes | yes | yes | yes | `connectors/kstartup.ts`로 수집되고 UI/API에 노출됨 |
| `SME24` | partial | yes | no | no | no | no | LINK형 API라 공고정보 연계 API 가이드와 샘플 호출 검증 전까지 runtime 구현/노출 보류 |
| `MSS_BIZ` | implemented-gated | yes | yes | no | no | yes | `connectors/mss-biz.ts` 커넥터는 있으나 XML 필드 매핑, 개발계정 100건, 운영 심의승인 제약으로 ingest/UI/API 노출은 보류 |

## Classification Rules

- `live`: 커넥터, 수집 파이프라인, UI/API 노출이 모두 연결된 상태
- `partial`: 문서/스키마/계획에는 남아 있지만 end-to-end 구현이 없는 상태
- `implemented-gated`: 커넥터는 구현됐지만 운영 승인/쿼터/검증 제약으로 사용자-facing 노출을 막아둔 상태
- `schema-only`: DB enum 등에만 존재하고 앱 표면에는 노출되지 않는 상태

## Current Policy

- 앱과 API는 `BIZINFO`, `KSTARTUP`만 live source로 취급한다.
- 새 소스를 추가할 때는 schema만 먼저 늘리지 말고, connector -> ingest -> UI/API -> docs -> tests를 함께 맞춘다.
- `GOV24`, `MSS_BIZ`, `SME24`는 운영 검증 전까지 ingest 및 live source 노출 대상에 포함하지 않는다.
