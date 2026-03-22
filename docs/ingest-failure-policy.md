# Ingest Failure Policy

## Current Runtime Policy

- `runIngest()`는 source별 결과를 모두 수집하고 `ok`, `startedAt`, `finishedAt`, `sources[]` 요약을 반환한다.
- 한 source가 실패해도 다른 source 처리는 계속 진행한다.
- source 단위 실패는 `status: "failed"`와 `error` 메시지로 요약된다.
- `/api/admin/ingest`는 전체 실패 대신 `Ingest completed with failures` 메시지와 source별 결과를 반환한다.

## Operator Expectations

- partial failure는 정상적인 운영 시나리오로 취급한다.
- `ok: false`이면 source별 `error`와 `processed` 수를 먼저 확인한다.
- 실패 원인을 확인한 뒤 같은 source를 다시 점검하거나 `limitPerSource`를 낮춰 재실행한다.

## Recovery Workflow

1. `/api/admin/ingest` 응답 또는 CLI 로그에서 실패한 `source`를 확인한다.
2. 해당 source의 API key와 upstream 응답 형식을 확인한다.
3. 필요하면 `INGEST_LIMIT_PER_SOURCE=1 pnpm ingest` 같은 작은 실행으로 재현한다.
4. 원인 수정 후 전체 ingest를 다시 실행한다.
