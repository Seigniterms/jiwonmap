# Bizinfo API Key Single Source Of Truth Design

## 목표

`BIZINFO_API_KEY`를 로컬 개발 환경에서 하나의 원본으로만 관리하고, 기업마당 공식 문서 기준으로 현재 커넥터 구현이 최신 명세와 일치하는지 확인한다.

## 현재 상태

- `connectors/bizinfo.ts`는 `BIZINFO_API_KEY`를 읽어 `crtfcKey` 요청 파라미터로 전달한다.
- 공식 기업마당 문서 기준 필수 파라미터는 여전히 `crtfcKey`이고, 호출 URL도 `https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do`로 유지되고 있다.
- 워크스페이스에는 `.env`와 `.env.local`이 모두 존재한다.
- `.env.local`에는 `BIZINFO_API_KEY`가 중복 선언되어 있다.
- `.env`에도 같은 키가 있어 로컬 비밀값의 원본이 분산되어 있다.

## 결정

### 1. `BIZINFO_API_KEY`의 단일 원본은 `.env.local`

실제 `BIZINFO_API_KEY` 값은 `.env.local`에만 둔다. 이 파일은 이미 `.gitignore`에 포함되어 있으므로 로컬 Bizinfo 키 관리 위치로 적절하다.

### 2. `.env`에서는 `BIZINFO_API_KEY`를 제거

`.env`가 로컬에 함께 존재하더라도, 이번 작업에서는 `BIZINFO_API_KEY`의 원본으로 사용하지 않는다. 이렇게 하면 Bizinfo 키가 둘 이상의 파일로 분산되지 않는다.

### 3. 커넥터 계약은 유지

공식 문서와 현재 구현이 일치하므로 `connectors/bizinfo.ts`의 엔드포인트와 `crtfcKey` 파라미터 사용 방식은 유지한다. 이번 작업의 핵심은 설정 정리이지 API 계약 변경이 아니다.

### 4. 예시 문서는 그대로 유지

`docs/env.sample`과 `README.md`의 `BIZINFO_API_KEY` 예시 이름은 계속 사용한다. 예시 파일은 실제 비밀값이 아닌 설정 키 이름과 배치 가이드만 제공한다.

## 대안 검토

### 대안 A: `.env`와 `.env.local`을 둘 다 유지

값만 동일하게 맞추는 방식은 가능하지만, 어느 파일이 기준인지 계속 혼동될 수 있어 제외한다.

### 대안 B: 코드에서 다른 환경 변수명으로 변경

공식 문서상 바뀐 요구사항이 없고, 현재 이름도 역할이 명확하므로 불필요한 변경으로 판단해 제외한다.

### 대안 C: 커넥터 로직까지 함께 수정

현재 공식 문서와 구현이 이미 맞기 때문에 이번 범위에서는 제외한다. 추후 응답 포맷 변화나 인증 정책 변경이 확인될 때 별도 작업으로 다룬다.

## 검증 기준

- `.env.local`에 `BIZINFO_API_KEY`가 한 번만 존재한다.
- `.env`에는 `BIZINFO_API_KEY`가 존재하지 않는다.
- `connectors/bizinfo.ts`의 URL과 `crtfcKey` 매핑이 공식 문서와 일치한다.
- 예시 문서에는 실제 비밀값이 기록되지 않는다.

## 비목표

- 실제 키 값을 저장소에 커밋하지 않는다.
- 기업마당 커넥터의 응답 파싱 로직은 이번 작업에서 변경하지 않는다.
- 다른 커넥터의 환경 변수 정책은 이번 작업 범위에 포함하지 않는다.
- `GOV24_API_KEY` 등 다른 환경 변수의 원본 위치는 이번 작업에서 변경하지 않는다.

## 참고 문서

- 기업마당 공식 문서: `https://www.bizinfo.go.kr/apiDetail.do?id=bizinfoApi`
