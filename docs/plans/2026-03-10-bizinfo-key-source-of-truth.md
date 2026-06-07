# Bizinfo Key Source Of Truth Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** `BIZINFO_API_KEY`만 `.env.local` 한 곳에서 관리하고, 기업마당 공식 문서 기준으로 현재 Bizinfo 커넥터 계약이 최신 상태와 일치함을 확인한다.

**Architecture:** 이번 작업은 설정 정리가 핵심이다. 공식 문서상 Bizinfo API의 요청 URL과 필수 파라미터가 현재 구현과 같으므로, 애플리케이션 코드 변경은 기본적으로 하지 않는다. 대신 `BIZINFO_API_KEY`만 `.env.local`의 단일 원본으로 정리하고, 로컬 `.env`에서는 해당 키를 제거한다. 다른 환경 변수의 원본 위치는 이번 작업 범위에 포함하지 않는다.

**Tech Stack:** Next.js App Router, TypeScript, Node.js 환경 변수, Bizinfo 외부 API

---

### Task 1: 공식 문서와 현재 커넥터 계약 재확인

**Files:**
- Check: `connectors/bizinfo.ts`
- Check: `README.md`
- Check: `docs/env.sample`
- Check: `docs/plans/2026-03-10-bizinfo-key-source-of-truth-design.md`

**Step 1: 공식 문서 확인**

확인 URL: `https://www.bizinfo.go.kr/apiDetail.do?id=bizinfoApi`

기대값:
- 요청 URL이 `https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do`이다.
- 필수 파라미터가 `crtfcKey`이다.

**Step 2: 커넥터 구현 비교**

확인 코드:

```ts
const url = new URL('https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do');
url.searchParams.set('crtfcKey', decodeURIComponent(apiKey));
```

기대값:
- 엔드포인트가 공식 문서와 같다.
- `BIZINFO_API_KEY`가 `crtfcKey`로 매핑된다.

**Step 3: 코드 변경 필요 여부 결정**

기대값:
- 문서와 구현이 일치하면 `connectors/bizinfo.ts`는 수정하지 않는다.
- 문서와 불일치가 발견되면 여기서 멈추고 별도 TDD 기반 코드 변경 작업으로 전환한다.

### Task 2: `.env.local`을 단일 원본으로 정리

**Files:**
- Modify: `.env.local`
- Verify: `.gitignore`

**Step 1: `.env.local` 열기**

기대값:
- `BIZINFO_API_KEY`가 중복 선언되어 있으면 모두 확인한다.

**Step 2: 중복 선언 제거**

남겨둘 형태:

```env
BIZINFO_API_KEY="<existing-local-key>"
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."
GOV24_API_KEY="..."
ADMIN_SECRET="..."
```

주의:
- 실제 키 값은 새로 만들지 말고 기존 로컬 값을 유지한다.
- `BIZINFO_API_KEY`는 한 번만 남긴다.

**Step 3: 저장 후 재확인**

확인 방법:
- `.env.local`을 다시 읽어 `BIZINFO_API_KEY=`가 정확히 한 번만 보이는지 확인한다.

### Task 3: `.env`에서 Bizinfo 키 제거

**Files:**
- Modify: `.env`

**Step 1: `BIZINFO_API_KEY` 라인 제거**

제거 대상 예시:

```env
BIZINFO_API_KEY="<local-secret>"
```

**Step 2: 나머지 값 유지**

기대값:
- `DATABASE_URL`, `DIRECT_URL`, `GOV24_API_KEY`, `ADMIN_SECRET`는 그대로 둔다.
- `BIZINFO_API_KEY`만 제거한다.

**Step 3: 저장 후 재확인**

확인 방법:
- `.env`를 다시 읽어 `BIZINFO_API_KEY`가 존재하지 않는지 확인한다.

### Task 4: 최종 검증 및 보고

**Files:**
- Check: `.env`
- Check: `.env.local`
- Check: `connectors/bizinfo.ts`
- Check: `docs/env.sample`

**Step 1: 로컬 원본 정리 확인**

Run: `rg -n "BIZINFO_API_KEY" .env .env.local`

Expected:
- `.env.local`에서만 한 줄이 나온다.
- `.env`에서는 결과가 나오지 않는다.

**Step 2: 문서/코드 계약 유지 확인**

Run: `rg -n "crtfcKey|BIZINFO_API_KEY|bizinfoApi.do" connectors/bizinfo.ts README.md docs/env.sample`

Expected:
- 커넥터는 `crtfcKey`와 Bizinfo API URL을 유지한다.
- 문서 예시는 `BIZINFO_API_KEY` 이름을 유지한다.

**Step 3: 커밋 정책 준수**

기대값:
- 이 작업은 커밋하지 않는다.
- 사용자가 명시적으로 요청할 때만 별도 커밋 단계를 수행한다.

## 구현 메모

- 이번 작업은 설정 파일 정리이므로 자동화 테스트 추가 대상이 아니다.
- 만약 `connectors/bizinfo.ts`를 수정해야 하는 상황이 생기면, 그 시점부터는 TDD로 전환해 테스트를 먼저 추가한다.
- `.env.local` 단일 원본 정책은 이번 계획에서 `BIZINFO_API_KEY`에만 적용한다.
