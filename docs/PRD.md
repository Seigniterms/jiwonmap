아래는 **“정부지원사업(공고/혜택) 데이터를 한데 모아, 중복을 제거하고 1개 서비스에서 조회”**하는 것을 목표로 한 **MVP 데이터 취합 계획 + 개발 가이드**입니다.
(스택: **Next.js + pnpm**, 백엔드는 “필요 시” **가장 저렴한 대안** 중심)

---

## 1) MVP 범위 정의

### MVP에서 “완료”로 볼 기능

* 여러 출처(사이트/API)에서 **데이터를 자동 수집**
* 공통 스키마로 **정규화(표준화)**
* 서로 다른 출처라도 **중복 공고를 묶거나(merge) 최소 1개만 노출**
* Next.js 화면에서 **검색/필터/상세 보기**
* 운영 관점에서 **주기적 동기화(스케줄링) + 실패 로그/재시도**

### MVP에서 “후순위”로 미루기 좋은 기능

* 로그인/개인화 추천
* 알림(메일/카톡)
* 완벽한 중복 제거(고급 NLP) — MVP에서는 “안전한 규칙 기반 + 후보군 표시”로 시작

---

## 2) 수집 대상 소스 분류와 MVP 포함 추천

아래 표는 **data.go.kr로 커버되는 API**, **data.go.kr에 ‘링크형’으로 등록된 외부 API**, **data.go.kr 밖의 자체 API**를 한눈에 비교한 뒤, MVP 포함 우선순위를 제안합니다.

| 소스(대표)                       | data.go.kr 커버 | API 제공 | 인증 방식                                 | 데이터 성격                 | MVP 우선순위 | 비고                                                                                                          |
| ---------------------------- | ------------: | -----: | ------------------------------------- | ---------------------- | -------: | ----------------------------------------------------------------------------------------------------------- |
| **기업마당(비즈인포) 지원사업정보 API**    |             ✗ |      O | `crtfcKey`(기업마당 발급)                   | “지원사업 공고” 중심           |    ★★★★★ | 호출 URL: `https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do` (JSON/XML), 최대 500건 제한/페이지 파라미터 제공 ([BizInfo][1]) |
| **보조금24(대한민국 공공서비스 정보) API** |             O |      O | `Authorization` 헤더 또는 `serviceKey` 쿼리 | “정부 혜택/서비스” (개인·기업 포함) |    ★★★★★ | `api.odcloud.kr/api` 아래 `/gov24/v3/serviceList`, `serviceDetail`, `supportConditions` 등 ([Infuser][2])      |
| **K-Startup 조회서비스(사업공고 등)**  |             O |      O | (data.go.kr 발급) `serviceKey`          | “창업 지원사업 공고/콘텐츠”       |    ★★★★☆ | data.go.kr에 REST(JSON/XML)로 제공, 공고/통계/콘텐츠/통합공고 엔드포인트 존재 ([Data.go.kr][3])                                   |
| **중소벤처24 공고정보**              |   O(단, LINK형) |      O | 기관 정책/승인(연계형)                         | “유관기관 공고정보”            |    ★★☆☆☆ | data.go.kr 표기상 **API 유형 LINK**, URL이 `https://www.smes.go.kr/dbCnrs`로 안내됨 ([Data.go.kr][4])                 |

**MVP 추천 결론**

* “지원사업 공고”의 핵심은 **기업마당 API**가 매우 강력합니다. ([BizInfo][1])
* “혜택/서비스(보조금24)”는 별도 축으로 **보조금24 API**를 붙이면 범위가 크게 넓어집니다. ([Infuser][2])
* K-Startup은 창업 특화 공고 보강용으로 적합합니다. ([Data.go.kr][3])
* 중소벤처24는 연계/승인/문서 이슈 가능성이 있어 **MVP에서는 옵션**으로 두고, 구조만 플러그인 형태로 준비하는 편이 안전합니다. ([Data.go.kr][4])

---

## 3) MVP 아키텍처 제안

### 핵심 원칙

* **Next.js는 “조회/화면”에 집중**
* **수집(크론/배치)**는 별도 잡으로 분리 (실패해도 서비스 조회는 정상)
* “중복 제거”는 **원천 데이터 보관 + 정규화 + 매칭 테이블** 구조로 설계

### 추천 아키텍처 그림

1. **수집 잡(Cron)**
   → 각 소스 API 호출
   → 원문(raw) 저장 + 정규화(normalized) upsert
   → 중복 매칭(dedup group) 갱신

2. **DB**

* `raw_items`: API 원문(추적/디버깅)
* `items`: 표준 스키마(서비스 화면은 이것만 봄)
* `item_sources`: 출처별 원문 식별자/URL 연결
* `dedup_groups`: 중복 묶음(대표 item 지정)

3. **Next.js(App Router)**

* 목록/검색/필터/상세 화면
* 내부 API 라우트: `/api/items`, `/api/items/[id]`

---

## 4) “백엔드 필요 시 가장 저렴한 대안” 선택지 3가지

### 선택지 A: 백엔드 없이 Next.js만

* Next.js Route Handler가 “조회 API” 제공
* 수집 잡은 **GitHub Actions 스케줄**로 실행(무료/간단) + DB에 직접 적재

  * GitHub Actions는 스케줄 트리거를 지원 ([GitHub Docs][5])
* 장점: 운영이 단순, 비용 최소
* 단점: Actions가 외부 API 호출/키 관리/네트워크 이슈에 민감할 수 있음

### 선택지 B: 초저비용 서버리스 백엔드

* **Cloudflare Workers + Cron Triggers**로 수집 잡 운영

  * Cron Triggers는 Worker를 스케줄로 실행 가능 ([Cloudflare Docs][6])
  * Workers는 Free 플랜 존재 ([Cloudflare Docs][7])
* DB는 **Cloudflare D1**(무료 한도 내 프로토타입 가능) ([Cloudflare Docs][8])
* 장점: “항상 돌아가는” 수집 잡 운영이 쉬움
* 단점: Next.js와의 조합/로컬 개발 흐름을 잡아야 함

### 선택지 C: Vercel에 전부 올리기

* Next.js 배포 + **Vercel Cron Jobs**로 수집

  * 크론 잡은 모든 플랜에 포함(단, Hobby는 정시 보장 한계) ([Vercel][9])
* 장점: Next.js 친화적, 구축이 빠름
* 단점: 상용/규모 확장 시 비용 이슈 가능(정책/한도는 수시 변동)

**MVP 추천(현실적인 균형)**

* 조회/화면: Next.js
* 수집: **Cloudflare Workers Cron** 또는 **GitHub Actions**
* DB: (택1) Postgres(Neon/Supabase) 또는 (초저비용) D1

  * D1은 Free 플랜에서 프로토타이핑 가능 ([Cloudflare Docs][8])

---

## 5) 데이터 모델 설계 가이드

### 5-1. 표준 스키마(정규화) 필드 추천

`items` (서비스에서 실제로 보여줄 “표준 공고/서비스”)

* `id` (UUID)
* `title` (공고/서비스명)
* `summary` (요약)
* `body` (상세/HTML 또는 텍스트)
* `category_l1`, `category_l2` (예: 금융/기술/인력/…)
* `region_tags` (서울/경기/전국 등)
* `target_tags` (예비창업자/중소기업/소상공인/개인 등)
* `agency_name` (소관기관/주관기관)
* `apply_start`, `apply_end` (신청기간)
* `published_at`, `updated_at`
* `detail_url` (원문)
* `apply_url` (신청 페이지)
* `attachments` (JSON)
* `status` (예: 모집중/마감/상시)
* `fingerprint` (중복 판별용 해시)
* `canonical_id` (dedup group 대표 id)

`item_sources` (출처별 원문 연결)

* `item_id`
* `source` (예: `BIZINFO`, `GOV24`, `KSTARTUP`)
* `source_item_id` (예: 기업마당 `pblancId` 등)
* `source_url`
* `raw_id` (raw_items FK)

`raw_items`

* `id`
* `source`
* `fetched_at`
* `payload_json` (원문)
* `payload_hash` (원문 변경 감지)

`dedup_groups`

* `id`
* `fingerprint`
* `canonical_item_id`
* `confidence` (룰 기반 점수)

---

## 6) 중복 제거 전략

### 6-1. MVP용 “안전한” 중복 규칙(권장)

1. **원문 URL 완전 동일** → 무조건 동일 그룹
2. **출처 고유 ID 동일**(예: 기업마당 `pblancId`) → 동일 그룹
3. 아래 4개가 모두 동일/매우 유사하면 동일 그룹 후보

   * `normalize(title)`
   * `agency_name`
   * `apply_start/apply_end` (또는 신청기간 문자열)
   * `region_tags` 일부

> MVP에서는 3번을 “자동 병합”까지 하지 말고, **동일 그룹 후보로만 묶고 대표 1개만 노출**하거나, “중복 후보 N건”으로 표시해도 충분히 가치가 있습니다.

### 6-2. fingerprint 생성 예시

* `fingerprint = sha1(normalize(title) + '|' + normalize(agency) + '|' + normalize(apply_period))`

`normalize()`에서 하는 일:

* 공백/특수문자 정리
* “[공고]”, “모집”, “안내”, 회차 표기 등 흔한 접두어 제거
* 대소문자 통일(영문)
* 날짜 포맷 통일

---

## 7) 수집 커넥터 구현 가이드

### 7-1. 커넥터 인터페이스 설계

Next.js 코드베이스 안에 `connectors/` 폴더를 두고, 소스 추가를 “플러그인”처럼 만듭니다.

```ts
export interface Connector {
  source: 'BIZINFO' | 'GOV24' | 'KSTARTUP' | 'SME24';
  fetchAll(params: { since?: Date }): AsyncGenerator<RawRecord>;
  normalize(raw: RawRecord): NormalizedItem;
}
```

### 7-2. 기업마당(BIZINFO) 커넥터 핵심 포인트

* URL: `https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do` ([BizInfo][1])
* 필수 파라미터: `crtfcKey`(인증키), 선택: `dataType(rss/json)`, `pageIndex`, `pageUnit`, `hashtags` 등 ([BizInfo][1])
* 최대 500건 제한(문서 표기) ([BizInfo][1])

수집 흐름:

1. `dataType=json`, `pageUnit` 적절히(예: 50~100)
2. `pageIndex` 증가시키며 더 이상 데이터가 없을 때까지 수집
3. item의 `pblancId`, `pblancUrl`, `reqstBeginEndDe`, `jrsdInsttNm` 등으로 정규화 ([BizInfo][1])

### 7-3. 보조금24(GOV24) 커넥터 핵심 포인트

* Swagger JSON 기준:

  * Host: `api.odcloud.kr`, basePath: `/api` ([Infuser][2])
  * 엔드포인트:

    * `/gov24/v3/serviceList` (목록)
    * `/gov24/v3/serviceDetail` (상세)
    * `/gov24/v3/supportConditions` (지원조건) ([Infuser][2])
* 인증: `Authorization` 헤더 또는 `serviceKey` 쿼리 파라미터 둘 다 지원 ([Infuser][2])

권장 수집 흐름(MVP):

1. `serviceList`를 페이지네이션으로 전량 수집
2. 각 `서비스ID`에 대해:

   * 상세는 `serviceDetail`로 보강
   * 조건은 `supportConditions?cond[서비스ID::EQ]=...`로 보강 ([Infuser][2])
3. `수정일시` 기반으로 증분 업데이트(가능하면)

### 7-4. K-Startup(KSTARTUP) 커넥터 핵심 포인트

* data.go.kr에 REST(JSON/XML)로 제공 ([Data.go.kr][10])
* 공고/통계/콘텐츠/통합공고 엔드포인트 구성이 문서에 표시됨 ([Data.go.kr][3])
* 구현은:

  * “사업공고(지원사업 공고)” endpoint를 중심으로 MVP 구성
  * 필요 시 “통합공고”도 포함

### 7-5. LINK형(중소벤처24) 처리 방식

* data.go.kr 표기상 **API 유형이 LINK**이며, URL이 `https://www.smes.go.kr/dbCnrs`로 안내됩니다. ([Data.go.kr][4])
* 이런 소스는 공통적으로:

  * **키 발급/승인/정책이 기관별**로 다를 수 있으므로
  * 커넥터는 만들어두되 **Feature Flag로 OFF** → 승인/키 확보 후 ON

---

## 8) Next.js 프로젝트 구성 가이드

### 8-1. 기본 생성

* `pnpm` 사용
* Next.js(App Router) 기준

권장 폴더 구조

```
apps/web                # Next.js
  app/
    page.tsx
    items/[id]/page.tsx
    api/items/route.ts
    api/items/[id]/route.ts
  connectors/
  lib/db/
  lib/dedup/
  scripts/               # (옵션) 로컬/Actions용 ingest 스크립트
packages/shared          # (옵션) 공통 타입/유틸
```

### 8-2. 내부 API(조회용) 최소 엔드포인트

* `GET /api/items?query=&source=&region=&category=&status=&page=`
* `GET /api/items/:id`
* `GET /api/sources` (출처/업데이트 시각)
* `POST /api/admin/ingest` (수동 동기화 트리거; secret으로 보호)

---

## 9) 스케줄링 운영 가이드

### 9-1. Cloudflare Workers Cron을 쓰는 경우

* Cron Triggers로 정해진 주기마다 Worker 실행 가능 ([Cloudflare Docs][6])
* Workers는 Free 플랜으로 시작 가능 ([Cloudflare Docs][7])
* DB를 D1로 두면 “수집→저장”까지 Cloudflare 내부에서 끝나 비용이 최소화됩니다. ([Cloudflare Docs][8])

### 9-2. Vercel Cron을 쓰는 경우

* 크론 잡은 모든 플랜에 포함되지만, Hobby는 “정시성 보장 어려움”이 문서에 명시됩니다. ([Vercel][9])
* 일 1~2회 동기화면 대체로 충분

### 9-3. GitHub Actions를 쓰는 경우

* scheduled trigger 지원 ([GitHub Docs][5])
* 구현: `pnpm ts-node scripts/ingest.ts` 실행 후 DB upsert

---

## 10) 단계별 구현 체크리스트

### 10-1. 1단계: DB와 표준 스키마 고정

* 테이블: `raw_items`, `items`, `item_sources`, `dedup_groups`
* 인덱스:

  * `item_sources (source, source_item_id)` 유니크
  * `items (fingerprint)` 인덱스
  * `items (published_at)` 인덱스

### 10-2. 2단계: 커넥터 2개만 먼저

* **BIZINFO + GOV24**만으로도 “지원사업 공고 + 정부혜택”이 동시에 보여 MVP 가치가 큼 ([BizInfo][1])
* 수집 성공 → 정규화 저장 → 화면 조회까지 End-to-End 완성

### 10-3. 3단계: 중복 제거 최소 구현

* URL 동일/ID 동일은 자동 병합
* 제목+기관+기간 유사 시 “같은 그룹 후보”로 묶고 대표 1개만 노출

### 10-4. 4단계: K-Startup 추가

* 공고 endpoint 중심으로 확장 ([Data.go.kr][3])

### 10-5. 5단계: 운영 대시보드

* 마지막 동기화 시각
* 소스별 수집 건수
* 실패 로그/재시도 버튼(관리용)

---

## 11) “모든 데이터”로 확장하기 위한 MVP 이후 로드맵

### 11-1. data.go.kr 기반 확장 방식

* “지원사업/공고/중소기업/창업/보조금” 키워드로 데이터셋을 계속 발굴
* 신규 소스는 커넥터 1개 추가로 편입

### 11-2. API 없는 사이트(크롤링)는 마지막

* 법적/정책(robots/TOS) 리스크가 큼
* 비용(헤드리스 브라우저)도 올라감
* 대신 **RSS 제공 여부**부터 확인(기업마당처럼 RSS/JSON 병행이면 매우 좋음) ([BizInfo][1])

---

원하시면, 위 가이드를 바로 실행 가능한 형태로 더 구체화해서:

* **DB 스키마(Drizzle/Prisma 중 택1)**
* **BIZINFO/GOV24 커넥터 샘플 코드(페이지네이션/재시도/정규화/업서트)**
* **중복 그룹핑 로직(룰 기반)**
  까지 “복붙 가능한 수준”으로 작성해 드릴게요.

[1]: https://www.bizinfo.go.kr/web/lay1/program/S1T175C174/apiDetail.do?id=bizinfoApi "기업마당>활용정보>정책정보 개방
"
[2]: https://infuser.odcloud.kr/api/stages/44436/api-docs?1684891964110= "infuser.odcloud.kr"
[3]: https://www.data.go.kr/data/15125364/openapi.do?utm_source=chatgpt.com "창업진흥원_K-Startup (사업소개,사업공고,콘텐츠 등)_조회서비스 ..."
[4]: https://www.data.go.kr/data/15113191/openapi.do?recommendDataYn=Y "중소기업기술정보진흥원_중소벤처24 공고정보 | 공공데이터포털"
[5]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows?utm_source=chatgpt.com "Events that trigger workflows - GitHub Docs"
[6]: https://developers.cloudflare.com/workers/configuration/cron-triggers/?utm_source=chatgpt.com "Cron Triggers · Cloudflare Workers docs"
[7]: https://developers.cloudflare.com/workers/platform/pricing/?utm_source=chatgpt.com "Pricing · Cloudflare Workers docs"
[8]: https://developers.cloudflare.com/d1/platform/pricing/?utm_source=chatgpt.com "Pricing · Cloudflare D1 docs"
[9]: https://vercel.com/docs/cron-jobs/usage-and-pricing?utm_source=chatgpt.com "Usage & Pricing for Cron Jobs - Vercel"
[10]: https://www.data.go.kr/data/15125364/openapi.do "창업진흥원_K-Startup(사업소개,사업공고,콘텐츠 등)_조회서비스 | 공공데이터포털"
