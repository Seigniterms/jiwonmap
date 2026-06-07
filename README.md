# 지원사업 통합 조회 서비스 (JiwonMap)

정부지원사업(공고/혜택) 데이터를 한데 모아, 중복을 제거하고 1개 서비스에서 조회하는 서비스입니다.

## 기술 스택

- **프레임워크**: Next.js 16 (App Router)
- **언어**: TypeScript
- **패키지 매니저**: pnpm
- **스타일링**: Tailwind CSS

## 프로젝트 구조

```
jiwonmap/
├── app/                    # Next.js App Router
│   ├── api/               # API 라우트
│   │   ├── items/         # 공고 조회 API
│   │   └── admin/         # 관리자 API
│   ├── items/             # 공고 상세 페이지
│   └── page.tsx           # 메인 페이지
├── connectors/            # 데이터 소스 커넥터
├── lib/
│   ├── db/               # 데이터베이스 관련
│   └── dedup/            # 중복 제거 로직
├── scripts/              # 수집 스크립트
├── types/                # TypeScript 타입 정의
└── docs/                 # 문서
```

## 시작하기

### 1. 의존성 설치

```bash
pnpm install
```

### 2. 환경 변수 설정

`.env.local` 파일을 생성하고 필요한 환경 변수를 설정하세요. 예시는 [`docs/env.sample`](./docs/env.sample)을 참고하세요.

- 로컬 비밀값의 기준 파일은 `.env.local`입니다.
- `pnpm dev`는 Next.js 방식으로 환경 변수를 읽고, `pnpm ingest` 같은 standalone script는 `scripts/load-env.ts`를 통해 `.env`와 `.env.local`을 함께 읽습니다.
- 로컬에서 직접 관리하는 API 키와 DB 연결 문자열은 `.env.local`에 두는 것을 기준으로 합니다.

```env
DATABASE_URL=""
BIZINFO_API_KEY=""
GOV24_API_KEY=""
ADMIN_SECRET=""
```

### 3. DB 마이그레이션/클라이언트 생성 (Prisma)

```bash
# Prisma Client 생성
pnpm db:generate

# (로컬/개발용) 마이그레이션 적용
pnpm db:migrate
```

### 4. 개발 서버 실행

```bash
pnpm dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 열어 확인하세요.

## 수집(ingest)

```bash
# 전체 수집 실행
pnpm ingest

# 테스트용: 소스당 N개만 수집
INGEST_LIMIT_PER_SOURCE=10 pnpm ingest
```

또는 관리자 API로 수동 트리거할 수 있습니다:

- `POST /api/admin/ingest?limitPerSource=10`
- 헤더: `Authorization: Bearer ${ADMIN_SECRET}`

## API

- `GET /api/items?query=&source=&region=&category=&status=&page=`
- `GET /api/items/:id` (중복이면 canonical로 정규화된 상세 + duplicates 반환)
- `GET /api/sources` (소스별 마지막 수집 시각/카운트)

## 주요 기능

### MVP 기능

- ✅ 여러 출처(사이트/API)에서 데이터 자동 수집
- ✅ 공통 스키마로 정규화(표준화)
- ✅ 중복 공고 묶기 및 최소 1개만 노출
- ✅ Next.js 화면에서 검색/필터/상세 보기
- ✅ 주기적 동기화(스케줄링) + 실패 로그/재시도

### 현재 지원 데이터 소스

- **기업마당(BIZINFO)**: 지원사업 공고 정보
- **보조금24(GOV24)**: 정부 혜택/서비스 정보
- **K-Startup(KSTARTUP)**: 창업 지원사업 공고 정보

### 계획/보류 중인 데이터 소스

- **중소벤처24**: 유관기관 공고정보 (옵션, 아직 미구현)
- **중소벤처기업부 사업공고(MSS_BIZ)**: REST/XML 커넥터는 있으나 운영 검증/노출 보류

실제 지원 상태는 [`docs/source-support-matrix.md`](./docs/source-support-matrix.md)를 기준으로 확인하세요.

## 스크립트

```bash
# 개발 서버 실행
pnpm dev

# 프로덕션 빌드
pnpm build

# 프로덕션 서버 실행
pnpm start

# 린트 검사
pnpm lint

# 타입 체크
pnpm type-check

# Prisma
pnpm db:generate
pnpm db:migrate
pnpm db:studio

# 수집
pnpm ingest
```

## 상세 문서

프로젝트의 상세한 계획과 개발 가이드는 [`docs/PRD.md`](./docs/PRD.md)를 참고하세요.
