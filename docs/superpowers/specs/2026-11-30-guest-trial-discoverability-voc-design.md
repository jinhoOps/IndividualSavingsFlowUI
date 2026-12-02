# 비로그인 체험, 탐색성 개선, Google OAuth 공개·공통화 및 로그인 VoC 설계

**Date:** 2026-11-30

**Status:** Implemented on `main` (local & Docker PostgreSQL verified; live Supabase `202611300001_isf_voc_feedback.sql` applied 2026-11-30, recorded in [운영 안내](../../supabase-account-setup.md)).

**후속 계획:** [수요 검증 마무리와 UX 법칙 적용 계획](../plans/2026-11-30-demand-validation-and-ux-laws.md) — 체험 바 문구·CTA 위계·게이트 버튼은 이 계획의 2단계가 대체한다.

## 목적

1. 첫 방문자가 Google 로그인이나 회원가입 장벽 없이 2분 안에 Main → Simulation → Portfolio 핵심 흐름을 직접 써보고 로컬 PNG 저장까지 완료할 수 있게 한다.
2. 상단 앱 런처와 다음 단계 CTA, 결과 공유 페이지의 유입 고리를 기본 노출로 열어 탐색 마찰을 없앤다.
3. 공유 Supabase Auth(`olqdftjssrzqvcindekh`)와 연동되는 Google OAuth(`isf-jinhoops`)를 `jinhoOps` 공통 브랜드와 공개 개인정보처리방침/이용약관(`https://jinhoops.github.io/privacy/`, `/terms/`)으로 정리하고 `프로덕션 단계`로 게시한다.
4. 계정에 로그인한 실제 사용자에게만 1-클릭 기능 수요 조사(VoC)를 제공해 후속 우선순위(통장 쪼개기 흐름도 등)의 근거를 모은다.

## 결정 및 경계

### 1. 비로그인 브라우저 체험과 로그인 경계
- **Main, Simulation, Portfolio**는 비로그인 상태에서 `BrowserWorkspaceRepository`(`isf-workspace-v5`) 기반 체험 모드로 즉시 진입한다. 계획 적용 뒤 상단 안내 바(`계획이 이 브라우저에만 있어요`·`로그인해서 저장`)와, 항상 열리는 관리 메뉴의 로그인 진입점(`Google / 이메일로 로그인`)을 제공한다. 계획 적용 전에는 바를 숨긴다(2026-12-02 중복 문구 정리).
- 사용자가 체험 중 만든 데이터를 유지한 채 로그인(OAuth 왕복 또는 같은 탭 이메일 로그인)하면 `AccountWorkspaceGate`가 최신 브라우저 데이터를 다시 읽어 명시적 선택(`이 브라우저 계획 가져오기`)으로 계정에 이전할 수 있다.
- **커뮤니티(Lounge)**는 기존 사용자가 로그인 전용 공간으로 인지하고 게시한 비율/댓글 계약을 지키기 위해 계속 로그인 필수로 유지한다. 비로그인 방문자에게는 기능 소개가 포함된 로그인 화면을 제공한다.
- **결과 카드(`PortfolioResultCardPreview`)**: 비로그인 사용자는 로컬 workspace 기준으로 3:4 PNG를 미리 보고 기기에 저장할 수 있다. 서버 스토리지에 48시간 공개 링크를 올리는 `공유하기` 업로드는 로그인 사용자에게만 허용하며, 비로그인 상태에서는 로그인 전환 버튼을 안내한다.
- 명시적 로그아웃 또는 타 탭 로그아웃·세션 종료 후에는 이전 계정 계획 대신 로그인 화면으로 전환하고, 원할 때 `로그인 없이 체험으로 돌아가기`로 복귀할 수 있다.

### 2. 탐색성·전환 동선 개선
- **AppLauncher**: 아이콘 아래 짧은 이름(`자금 흐름`, `미래 성장`, `투자 배분`, `커뮤니티`)을 항상 표시한다. 좁은 화면(320px~382px)에서는 `48px` 폭, `383px` 이상에서는 `64×48px` 링크 폭을 사용해 네 앱을 모두 `더보기` 없이 직접 표시한다.
- **기본 노출 CTA**: Main의 `미래 성장 보기`(`JourneyEntryCard`), Simulation의 `포트폴리오 샘플 보기`(`SimulationPortfolioEntry`)를 바닥 추가 스크롤 없이 기본 노출한다.
- **지출 입력 안내**: `SetupFlow`의 주거비·생활비 단계에 대략적인 금액으로 먼저 시작해도 되며 적용 후 지출 계산·주거 대출 도우미로 상세 조정할 수 있음을 안내한다.
- **공유 결과 유입 및 OG 메타데이터**: `SharedResultPage` 정상 이미지 화면에 `나도 내 자금 흐름 정리하기` 기본 버튼을 추가한다. 루트 `index.html` 및 각 앱 HTML에 한국어 제목과 Open Graph 메타데이터(`og:title`, `og:description`, `og:image`, `og:url`)를 추가한다.

### 3. 공통 `jinhoOps` 브랜딩 및 Google OAuth 공개
- 별도 정적 허브 저장소 `jinhoOps/jinhoOps.github.io`를 통해 `https://jinhoops.github.io/`, `/privacy/`, `/terms/`를 배포했다.
- GCP 프로젝트 `isf-jinhoops`의 OAuth 클라이언트를 `jinhoOps Web — Shared Supabase`로 정리하고 일시정지된 구 프로젝트 리디렉션 URI·승인 도메인(`fqongmuyfmxjqmefekbg.supabase.co`)을 제거했다.
- 브랜딩 이름을 `jinhoOps`로 공통화하고 로고 미등록 상태에서 홈페이지·개인정보처리방침·이용약관 URL을 등록한 뒤 `대상` 상태를 `프로덕션 단계`로 게시했다.

### 4. 로그인 사용자 전용 VoC (`src/voc/`, `202611300001_isf_voc_feedback.sql`)
- 비로그인 체험 사용자에게는 VoC 프롬프트와 메뉴를 노출하지 않는다.
- 로그인 사용자에게는 Main 대시보드와 적용된 Portfolio 화면 하단(`VocPromptCard`), 그리고 공통 관리 메뉴(`기능 의견 남기기 (VoC)`)를 통해 `VocDialog`를 제공한다.
- 수집 항목은 4개 후보 기능 선택(1~4개)과 선택 메모(최대 300자, 제어문자 제외)뿐이며 금액·계좌 정보는 수집하지 않는다. 프롬프트 닫기는 계정별 `localStorage` 키(`isf-voc-prompt-dismissed:<userId>`)에 저장하고, 닫을 때 초점을 인접 제목/링크로 이동한다.
- DB 계약(ADR 0004 준수):
  - 테이블: `individualsavingflow.voc_feedback` (`user_id` PK, `on delete cascade`, `selected_needs`, `note`, `created_at`, `updated_at`)
  - 역할 분리: RPC 소유자 `isf_voc_rpc_owner`(본인 행 RLS), 전역 상한 확인 전용 `isf_voc_count_owner`(`created_at` 컬럼 SELECT만 허용하는 `voc_feedback_count()`) — 모두 `NOLOGIN NOINHERIT NOBYPASSRLS`.
  - RPC: `individualsavingflow.get_my_voc_feedback()`, `individualsavingflow.submit_voc_feedback(p_selected_needs, p_note)` (`SECURITY DEFINER`, `search_path = ''`, 전역 5,000행·400MiB 상한 및 advisory lock `(1130, 1)` 적용, `authenticated`에만 `EXECUTE` 부여).
  - 기존 `user_workspaces` 행, schema v5, protocol 5, `accountMap`/`locations` 보존 데이터와 백업 형식은 변경하지 않는다.
