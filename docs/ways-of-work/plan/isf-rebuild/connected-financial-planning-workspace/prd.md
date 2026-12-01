# ISF 연결형 개인 재무 계획 워크스페이스 PRD

## 1. Product

ISF는 지금의 월간 돈 흐름을 정리하고, 그 결과를 장기 전략과 실행 계획으로 점차 연결하는 개인 재무 계획 도구다. 정적 웹에서 Google 로그인과 Supabase 계정별 저장을 사용한다.

현재 지원 제품은 **Main, Simulation, Portfolio, Lounge** 네 앱이다. Lounge는 로그인한 사용자끼리 Portfolio 비율을 공유하고 자신의 투자금으로 가져오는 공간이다. Main은 월 자금 흐름을, Simulation은 장기 복리를, Portfolio는 최신 Main 투자금의 전체 기준 배분을 보여준다. 2026-09-15 사용자 요청으로 Account Map UI를 제거하고 기존 URL은 Main으로 연결한다. 세 재무 앱은 계정당 하나의 schema v5 workspace를 사용하며 기존 계좌지도·금융 위치 데이터의 저장·백업·복구 호환성은 보존한다. 2026-09-10 v5 운영 DB 적용·Pages 배포와 실제 계정 검증을 완료했다. 이 브랜치의 계정 저장 구현과 운영 rollout 상태는 [운영 안내](../../../../../docs/supabase-account-setup.md)로 구분한다.

## 2. Epic

**Epic:** 현재 Main 기준선 확립과 안전한 신규 앱 확장

- [Design Contract](../../../../../DESIGN.md)
- [최근 설계·필수 보존 스펙](../../../../superpowers/README.md)
- [Account Map 제거 설계](../../../../superpowers/specs/2026-09-15-account-map-retirement-design.md) — 현재 제거·호환성 경계
- [과거 Account Map Planned Account Flow Design](../../../../superpowers/specs/2026-09-04-account-map-planned-account-flow-design.md) — 과거 UI·보존 데이터 의미의 기록
- [Journey Snapshot 폐기 설계](../../../../superpowers/specs/2026-08-03-journey-snapshot-retirement-design.md)
- [Portfolio 투자 배분 설계](../../../../superpowers/specs/2026-08-03-portfolio-allocation-design.md)

## 3. Problem

개인 재무 정보는 항목과 계좌가 늘어날수록 입력이 복잡해지고, 사용자는 정작 “지금 한 달에 얼마가 남는가”를 파악하기 어렵다. ISF는 첫 단계에서 입력 부담을 줄이고 월간 배분을 바로 이해하도록 해야 한다.

과거 기능 명세와 저장 데이터 계약이 현재 지원 UI와 혼동되지 않아야 한다. Account Map의 전용 UI·편집 경로는 제거하되 저장된 데이터와 구 클라이언트·백업의 호환성 경계는 보존한다. 남은 호환성 코드나 과거 문서를 신규 제품 기능의 기반으로 임의 재사용하지 않는다.

## 4. Goal

1. 사용자가 짧은 설정으로 현재 월간 현금흐름을 이해한다.
2. Main을 안정적인 현재 제품 기준선으로 유지한다.
3. 향후 앱으로 이어지는 목적과 최소 연결 상태를 보여준다.
4. 레거시에서 유효한 기능과 데이터 계약을 증거에 따라 이관한다.
5. 제품 문서가 현재 기능, 전환 작업, 미래 비전을 명확히 구분한다.

## 5. Non-goals

현재 범위는 다음을 제공하지 않는다.

- Account Map 지도, 계좌·목적·이체 편집과 전용 Main overlay
- 백테스트, 변동성·MDD, 세금 또는 수수료 계산
- Portfolio 위치별 배분·계좌·보관처 편집, 복수 독립 계획, 시세·수익률·매수 실행
- 금융기관 실연동, 계좌번호·잔액·거래·실시간 시세 조회, 자동이체 실행과 금융 자문
- 은행 이체 실행, 실제 잔액·거래의 추론 또는 월 계획 흐름을 실제 자금 이동으로 표현하는 일
- 사용자 정의 지출 카테고리·거래별 실제 사용액·가구 예산 관리
- 레거시 Sankey 또는 계좌별 장기 자산 projection
- 후속 설계가 필요한 Main 연결 결과 카드와 별도 후속 작업인 hidden trophy room
- 구 앱 저장 키나 Main 전용 백업을 새 workspace로 가져오는 migration

위 기능은 레거시에 존재하더라도 현재 지원 기능이 아니다.

## 6. Users

### 개인 재무 계획 사용자

월 실수령액이 주거비, 생활비, 저축과 투자로 어떻게 나뉘는지 빠르게 이해하려는 사용자다.

### 모바일 사용자

390px급 화면에서도 입력, 검토, 적용과 앱 연결을 완료하려는 사용자다.

### Workspace 백업 보유 사용자

계정 저장 오류 복구가 필요할 때 기존 whole-workspace 백업을 전체 검증한 뒤 한 번에 복원하려는 사용자다. 일반 톱니 메뉴에는 수동 백업 진입점을 제공하지 않는다.

### 프로젝트 유지관리자

현재 동작을 보존하면서 레거시 기능과 데이터 계약을 판정하고 신규 앱으로 이관한 뒤 제거하려는 개발자다.

## 7. Current User Experience

### 계정 로그인과 비로그인 체험

Google 로그인과 이메일 로그인으로 계정의 workspace를 연다. 2026-11-30 `jinhoOps/jinhoOps.github.io` 공통 개인정보처리방침(`/privacy/`)과 이용약관(`/terms/`)을 배포하고, GCP OAuth(`isf-jinhoops`) 브랜딩을 `jinhoOps`로 공통화해 **`프로덕션 단계`로 게시**했다. 이제 사전 등록된 테스트 계정뿐 아니라 일반 Google 사용자도 로그인할 수 있다. 2026-09-08 승인된 이메일·비밀번호 경로도 유지한다. 앱 내 회원가입은 제공하지 않으며 운영 절차는 [운영 안내](../../../../../docs/supabase-account-setup.md)를 따른다.

- **비로그인 체험 모드(2026-11-30 추가):** Main, Simulation, Portfolio는 로그인 전에도 브라우저 로컬 workspace(`isf-workspace-v5`)로 즉시 체험·계산·3:4 PNG 저장까지 완료할 수 있다([개선 설계](../../../../superpowers/specs/2026-11-30-guest-trial-discoverability-voc-design.md)). 체험 중 `로그인해서 저장` 또는 `공유하기`의 로그인 유도로 계정에 로그인하면, 같은 탭을 포함해 최신 브라우저 계획을 `이 브라우저 계획 가져오기`로 명시적으로 이전할 수 있다.
- **로그인 필수 경계:** 커뮤니티(Lounge), 48시간 결과 이미지 공유 링크 업로드, 여러 기기 간 계정 동기화와 로그인 사용자 VoC는 인증이 필요하다. Lounge는 비로그인 상태에서 기능 안내가 포함된 로그인 화면을 먼저 표시하고 인증 전 목록/게시물을 열지 않는다.
- 로그인 상태 확인·workspace 조회 중에는 금융 화면을 미리 노출하지 않으며, 명시적 로그아웃이나 세션 만료 뒤에는 이전 계정의 계획을 체험 모드로 자동 치환하지 않고 로그인 화면으로 전환한다.

2026-09-11 후속 정정: 브랜드 장면은 새로운 실행 탭의 앱 최초 진입과 Main `처음부터 다시` 확인 후 진입에서만 재생한다. 최초 인증·계획 조회는 장면과 병렬로 진행하고, 장면은 로딩 애니메이션으로 사용하지 않고 조회 완료와 무관하게 종료한다. 조회가 남으면 로고 없이 기다리며 상태 문구는 400ms 후에만 표시한다. 같은 실행 중 앱 이동·새로고침·로그인 완료·설정 재개에서는 큰 로고를 표시하지 않는다. reduced motion은 장면을 건너뛴다. [브랜드 진입 설계](../../../../superpowers/specs/2026-09-11-account-loading-brand-motion-design.md)를 따른다.

### Main quick setup

사용자는 다음 다섯 값을 입력한다.

1. 월 실수령액
2. 월 주거 고정비
3. 월 평균 생활비
4. 월 저축액
5. 월 투자액

각 단계는 같은 `MainData` draft를 갱신한다. 사용자는 중간에 이탈한 뒤 이어서 설정할 수 있고, 마지막 검토에서 지출·저축·투자·남는 돈 또는 적자를 확인한 뒤 계획을 적용한다.

### Main dashboard

적용된 계획이 있으면 대시보드는 다음을 제공한다.

- 월간 현금흐름 요약: 월수입 금액을 직접 드러내지 않고 왼쪽에 수입 대비 저축·투자 합계 %, 오른쪽에 저축:투자 비율(두 금액 합계 100 기준)을 표시한다.
- 주거비와 생활비를 합친 지출
- 지출·저축·투자·남는 돈의 금액과 비율을 가로 배분 막대와 같은 순서의 목록으로 항상 표시한다. `자세히 보기` 버튼과 펼침 영역은 제거한다. 적자는 전체 배분을 보존하는 축척, 수입 100% 기준선과 초과 금액으로 표시한다.
- 적자 상태
- 현재 다섯 값 수정. 월 저축·월 투자 금액을 누르면 같은 편집기를 열고 해당 입력란에 초점을 둔다. 열기만으로 draft를 변경하거나 저장하지 않는다.
- `처음부터 다시` 확인 모달에서 값 유지 재시작 또는 카운트다운 표시 없이 2.5초 후 활성화되는 `초기화` 선택. 초기화는 다섯 금액이 0인 Main 재시작 초안을 저장하고 첫 설정으로 돌아간다. 기존 적용 계획은 마지막 적용까지 유지하며 취소로 돌아갈 수 있다. 지출 도우미의 중간 답변·진행·이전 반영 내역은 전부 지우며 다른 앱 데이터는 보존한다. 설정 취소는 기존 월 계획으로 돌아가지만 지운 도우미 내역을 복원하지 않는다. 전용 v5 `reset_main_setup` RPC로 초안 초기화와 내역 삭제를 원자적으로 수행하며, 실패·충돌에서는 확인 모달을 유지한다. [추가 migration](../../../../../supabase/migrations/202609110001_main_setup_reset.sql)은 배포 전에 적용해야 한다. 일반 `save_main`의 내역 보존 계약은 유지한다.
- Supabase 계정에 월간 계획 저장과 저장 실패 안내
- Simulation 진입점(`미래 성장 보기`)은 적용된 Main 대시보드 하단에 기본으로 노출하며 버튼 활성화로 URL 이동한다. 런처 이동도 유지한다.

### Simulation과 Portfolio journey

- 런처는 Main, Simulation, Portfolio, Lounge를 아이콘과 짧은 이름 라벨(`자금 흐름`, `미래 성장`, `투자 배분`, `커뮤니티`)로 표시하고 현재 앱을 선택선과 접근성 상태로 구분한다. 320px~desktop 범위에서 네 앱이 직접 노출되도록 폭을 맞춘다.
- 런처와 CTA는 URL 탐색만 수행하고 별도 전달 데이터를 저장하지 않는다.
- Simulation은 단일 workspace의 최신 Main 월 저축·투자를 읽어 장기 복리 성장과 전부 저축 기준선을 비교하고 자체 Simulation slice만 갱신한다.
- Portfolio는 같은 workspace의 최신 Main 투자금을 읽고 하나의 aggregate-only 적용 배분과 편집 초안을 소유한다.
- Portfolio 결과는 비율 우선 요약과 비례 목록으로 시작하며 원화 금액은 기본으로 숨긴다.
- Simulation 결과의 연 기대수익률 5%·9%·13% 선택은 Portfolio 샘플 탐색으로 이어지는 URL CTA를 제공한다. 결과 아래에 `포트폴리오 샘플 보기`를 기본으로 노출하며 활성화로만 이동한다. CTA는 백테스트나 수익률 보장 없이 기존 샘플의 편집 가능한 시작 구성을 연다.
- 결과 이미지 공유 수신 화면(`apps/share/`)은 유효한 이미지 아래에 `나도 내 자금 흐름 정리하기` 진입 CTA를 제공한다.

### 로그인 사용자 수요 조사 (VoC) — 2026-11-30 추가

- 로그인한 사용자에게만 Main 대시보드, 적용된 Portfolio 화면 하단 프롬프트 카드와 공통 관리 메뉴(`기능 의견 남기기 (VoC)`)를 제공한다. 비로그인 체험 사용자에게는 표시하지 않는다.
- 네 가지 후보 기능(`통장 쪼개기 · 자동이체 흐름도`, `월급날 실행 체크 · 월별 자산 기록`, `실제 보유 자산과 목표 비중 비교`, `대출 상환 · 목돈 마련 목표별 계획`) 중 1~4개 선택과 선택적 짧은 메모(300자 이내)를 `individualsavingflow.voc_feedback`에 계정당 1건으로 저장·수정한다. workspace 저장과 분리되며 금액·계좌 정보는 수집하지 않는다.
- Portfolio의 Simulation 샘플 진입은 5%에 SCHD 50·금 50, 9%에 QQQM 70·SCHD 30, 13%에 QLD 50·SCHD 30·금 20을 초기 상세로 선택한다. 다른 유효 수익률은 전체 샘플 목록을 연다.
- Portfolio의 배분 편집은 투자 대상별 전체 기준 금액과 비율만 다루며 계좌·기관·보관처 관리 UI를 표시하지 않는다. 기존 workspace locations는 호환성 데이터로 보존하고, retired location-scoped Portfolio data는 현재 상태로 이관하지 않는다.
- Account Map은 런처·앱 목록·인증 후 목적지에서 제거한다. 기존 `apps/account-map/`과 `apps/account-map/index.html`은 Main으로 이동하며 별도 금융 UI를 mount하지 않는다.
- Main 금액 수정은 Main UI에서만 제공한다.
- Main의 기존 요약과 월 자금 구성은 유지된다. 앱별 연결 결과 카드는 후속 설계 승인 전까지 현재 UI가 아니다.

## 8. Functional Requirements

공유 저장 기반의 구현 이력은 [Shared Workspace Foundation Plan](https://github.com/jinhoOps/IndividualSavingsFlowUI/blob/abe6bccf1ffa4b41db26376a9754eab6aca5f265/docs/superpowers/plans/2026-08-06-shared-workspace-foundation.md)에 있으며, Account Map의 현재 경계는 [제거 설계](../../../../superpowers/specs/2026-09-15-account-map-retirement-design.md)가 과거 기능 명세를 대체한다.

### 계정 인증 — 2026-09-08 임시 로그인 추가 승인

- Google 버튼을 로그인·만료 세션 재인증 화면의 첫 진입점으로 제공하고 기존 이메일·비밀번호 폼을 유지한다. 비밀번호 경로는 실제 Supabase `signInWithPassword`를 사용하며 Google 인증 결과나 JWT를 흉내 내지 않는다.
- 두 인증 경로는 이메일 문자열 대신 동일한 `auth.users.id`와 계정별 RLS·workspace 저장 계약을 사용한다. 기존 앱별 데이터 소유권과 whole-workspace 백업 형식은 바꾸지 않는다.
- 앱에는 회원가입이나 계정 자동 생성을 추가하지 않는다. 임시 대상 `okho04@gmail.com`은 운영자가 이메일 확인 완료 계정으로 사전 준비하고, 기존 사용자가 있으면 UID를 유지해 비밀번호를 설정한다.
- 실제 비밀번호는 사용자 입력으로만 전달하고 소스·문서·브라우저 저장소·공개 빌드 변수에 저장하지 않는다. 실패하면 금융 화면을 열지 않고 오류와 재시도를 제공한다.
- Google 전환 때 같은 확인된 이메일로 로그인해 전환 전후 UID와 기존 workspace 유지 여부를 실제로 확인한다. 임시 계정을 삭제·재생성하지 않는다.

### Shared workspace와 복구 호환성

- Main, Simulation, Portfolio, 공유 금융 위치와 Account Map applied/draft를 schema v5의 계정별 Supabase workspace 한 행에 저장한다.
- write ownership은 각 앱이 소유한 slice로 한정한다. Simulation과 Portfolio는 최신 Main slice를 읽기 전용으로 읽고 Portfolio는 자기 plan과 draft만 갱신한다. 모든 성공한 write는 workspace revision을 한 번 증가시킨다.
- `workspace.locations`와 `workspace.accountMap`은 기존 데이터 호환성 전용 slice로 보존한다. Main·Simulation·Portfolio의 일반 저장은 이 값을 변경하거나 삭제하지 않으며 별도 편집 진입점은 제공하지 않는다.
- schema v5, 서버 protocol 5, DB migration·RPC, whole-workspace backup, 계정 캐시와 미전송 입력 복구 계약을 유지한다. Account Map 앱 제거는 데이터 영구 삭제나 새 migration을 요구하지 않는다.
- stale revision을 기준으로 시작한 writer는 더 최신 workspace를 덮어쓰지 못한다.
- 브라우저 현재 키는 `isf-workspace-v5`다. 없을 때만 v4 → v3 → 유효한 retired v1/v2 원본을 읽기 전용 변환한다. 읽기만으로 원본을 쓰거나 삭제하지 않고 명시 저장만 source/destination lock 안에서 v5를 만든다. 존재하지만 invalid인 최신 원본에서 이전 버전으로 fallback하지 않는다.
- `isf-main-v2`, `isf-simulation-compound-v1`, `isf-portfolio-allocation-v1`, `isf-account-map-v1`, `isf-rebuild-v1`과 retired journey snapshot은 현재 workspace 제품이 읽거나 변경하지 않는 foreign record다.
- 초기 이전·오류 복구에 사용하는 백업 형식은 format 4/workspace v5이며 Main의 도우미 답변을 포함한다. format 3/v4, format 2/v3와 format 1/retired input은 역사적 strict parser와 읽기 전용 converter를 거쳐 검증한다. 모든 slice와 참조를 먼저 검증하고 한 번의 v5 replacement로 복원하며 invalid 입력은 아무것도 바꾸지 않는다.

### Main

- 다섯 월간 값을 workspace의 정규화된 Main v2 slice로 저장한다.
- 2026-09-28 사용자 승인 구현: 지출 도우미에서 주거 대출의 원금균등·원리금균등·만기일시상환 조건과 월별 예상을 설정한다. 공통 모달/바텀시트에 세 방식의 설명 그래프와 실제 계산 그래프를 제공한다. workspace v5·protocol 5를 유지하고 내부 지출 도우미 schema 2에 대출 조건을 구분해 보존한다. 구 이자는 자동 재해석하지 않으며 대출 연결 시 선택 월 정기 납입액으로 대체 합산한다. 만기 원금은 일시 상환 의무로 별도 표시한다. 현재 구현·배포 상태는 [구현 계획](../../../../superpowers/plans/2026-09-28-housing-loan-planner.md)을 따른다.
- 주거비와 생활비를 지출로 합산하고 총 유출과 잔액 또는 적자를 계산한다. 화면 표현은 `지출`로 통일하며 내부 `consumptionWon` 계산 키는 유지한다.
- 지출 금액은 항목별 계산 도우미, 남는 돈 금액은 저축·투자 분배 도우미를 열고, 명칭·비율은 가로 배분 막대 탐색을 제공한다. 저축·투자 금액은 같은 월 금액 편집기를 열어 해당 입력란에 초점을 둔다. 다섯 값의 직접 수정은 단일 `월 금액 편집`으로 열며 모바일 하단 고정 바, 768px 이상 요약 카드 하단에 배치한다.
- Main은 고정비·변동비 13개 항목의 금액·월/연 기준·진행 단계·마지막 완료 답변을 보조 입력으로 소유한다. 중간 답변 저장은 기존 월 금액을 보존하고 완료는 서버에서 계산한 합계로 주거비·생활비를 대체한다. 수입·저축·투자와 다른 slice는 보존한다. 재방문과 직접 금액 편집 후에도 답변을 기억한다. 상세 계약은 [지출 도우미 설계](../../../../superpowers/specs/2026-09-10-main-expense-assistant-design.md)를 따른다.
- 남는 돈 분배는 전부 저축·전부 투자·반씩 또는 직접 입력으로 기존 월 저축·투자에 추가한다. 일부를 남길 수 있고 초과 배분·0원·적자에서는 추가 적용을 막는다. 반영 전후와 남길 금액을 미리 표시하며 기존 Main 저장 경로를 사용한다. 새 저장 필드나 DB migration은 없으며 지출 답변과 다른 앱 slice를 보존한다. [남는 돈 분배 설계](../../../../superpowers/specs/2026-09-10-main-remaining-allocation-design.md)를 따른다.
- 유효하지 않은 적용은 차단하되 불완전한 setup draft는 재개할 수 있다.
- 현재 값과 적용 값의 관계를 사용자에게 명확히 보여준다.
- 현재 v5가 없을 때만 v4 → v3 → 유효한 retired workspace v1/v2 순으로 read-only conversion 후보를 읽는다. standalone 구 저장 키와 retired journey snapshot은 fallback으로 읽지 않고 foreign record로 그대로 둔다.
- 복구용 whole-workspace JSON import는 envelope, 모든 slice와 참조 검증을 통과해야 한다. 정상 Main 관리 메뉴에는 백업 내보내기·가져오기를 노출하지 않는다.

### Journey

- 2026-09-10 사용자 승인: 일반 톱니 메뉴에서 Main 백업 내보내기·가져오기와 공통 계정 백업을 제거한다. Supabase 저장을 기본으로 하며 초기 브라우저 이전·유효하지 않은 저장 상태 복구·미전송 입력 복구 경로와 백업 형식 호환성은 유지한다.
- 중복된 `앱 아이콘 안내`는 제거하고 개별 아이콘의 hover·focus·long-press 설명을 유지한다. Main 다시 시작, Simulation 다시 설정, Portfolio 보기 설정·배분 초기화 및 공통 계정 정보·로그아웃을 앱 상태에 맞게 제공한다.
- 390px·768px·desktop에서 메뉴의 빈 구역·불필요한 구분선·overflow가 없어야 하며 기존 44px touch target, Escape·바깥 클릭과 확인 dialog focus 계약을 유지한다.
- 편집, 관리 설정, 결과 이미지 미리보기는 같은 native dialog 표면을 사용한다. 767px 이하는 최대 88dvh 하단 sheet, 768px 이상은 손잡이 없는 중앙 modal이다. body 단일 scroll, 비상호작용 영역의 sheet drag, focus 복원, dirty·saving 종료 guard를 지키며 모바일은 아래에서, 웹은 수직 이동 없이 opacity/scale로 나타난다. 전체 모션은 spring 잔여를 포함해 400–500ms다. Portfolio 대상·샘플은 같은 표면의 단계로 전환하고 확인이 필요할 때만 하나의 최상위 confirmation dialog를 연다. 상세 설계는 [공통 표면 설계](../../../../superpowers/specs/2026-09-22-unified-bottom-sheet-design.md)를 따른다.

- 앱 간 이동은 사용자의 런처 링크 또는 CTA 행동으로 시작한다.
- 앱 이동은 URL 탐색만 수행하고 Simulation과 Portfolio는 workspace의 최신 Main slice를 각자의 읽기 전용 adapter로 직접 읽는다.
- 폐기된 Account Map 경로는 Main으로 연결하고 전용 Main overlay·편집기·준비 화면을 제공하지 않는다.

### Simulation

- 최초 진입 시 시작 원금 유무를 묻고 이후 초안은 workspace의 Simulation slice에 저장한다.
- 최초 설정은 시작 자산 → 조건부 목표 금액(시작 자산 2억 원 이상일 때) → 기대 연 수익률의 한 가지 결정씩 묻는 흐름이며, 저장된 목표가 있는 초안은 결과로 바로 진입한다. 결과 핵심 문장은 그래프의 사용자가 선택한 0~30년 기간과 독립적으로 목표 금액에 처음 도달하는 시점을 최대 30년까지 찾는다.
- 진입할 때마다 Main의 최신 월 저축·투자를 자동으로 읽되 Simulation 설정과 Main 원본은 변경하지 않는다.
- 기간, 연 기대수익률, 기준금리, 물가상승률 차이와 명목·실질금액은 그래프 카드 하단 중앙의 `조건 편집`으로 조정한다. 편집기는 제목·닫기 다음에 명목·실질 토글을 먼저 보여준다. 새 Simulation 초안의 기준금리는 연 3.0%, 물가 차이는 -0.25%p로 기본 물가는 2.75%다. 기존 저장된 금리는 유지한다. `목표와 가정`은 기본으로 접고 현재 목표·시작 자산을 요약한다.
- 결과의 명목·실질 기준은 그래프 제목 옆의 현재 기준, 그래프 축과 표시 금액으로 확인하며 별도의 기준 설명 문단을 반복하지 않는다. 결과 조건에서 정확히 5%·9%·13%를 고르면 해당 Portfolio 샘플 CTA를 표시한다.
- 조건 편집의 `목표와 가정`에서 목표 금액을 1천만 원 단위 직접 입력·증감으로 변경한다. 시작 자산별 자동 1억·2억 원은 기본값으로 유지하고 기본 목표로 복원할 수 있다. 목표는 현재 모아둔 돈보다 커야 하며 변경하면 기존 월 단위 도달 계산만 다시 수행한다. 그래프 기간과 Main은 바꾸지 않는다. 기존 Simulation v3 `targetAmountWon`과 저장 경로를 사용하고 기존 원 단위 목표를 강제로 반올림하지 않는다. UI·입력 계약은 [목표 도달 요약 설계](../../../../superpowers/specs/2026-08-21-simulation-goal-milestone-design.md)의 2026-09-11 확장을 따른다.
- 새 초안 기본 기간은 5년이다. 저장된 기간은 유지하며 현재를 뜻하는 0년부터 30년까지 슬라이더와 숫자 입력으로 조정한다. 목표 도달 요약과 별도로 `N년 동안의 자산 변화` 제목, 현재 명목·실질 기준, 그래프, 보조 비교값과 조건 편집 진입점을 하나의 패널에 묶는다.
- 현재 계획과 같은 월 납입액을 전부 기준금리 저축에 넣은 경우를 낮은 시각 우선순위로 비교한다.
- 모바일 그래프는 선택 기준선·점과 하단의 시점 상세 정보를 분리해 드래그·재터치를 가리지 않는다. 선택 전·해제 후에는 마지막 시점의 값을 표시하고, 최종 기간 비교는 기준 시점을 명시한다. 768px 이상에서는 기존 상세 tooltip을 유지한다.
- 결과 금액은 1억 원 미만에서 천 원, 1억 원 이상에서 만 원 단위로 반올림한 한국식 정수 표현을 사용한다.
- 기대수익률은 재투자를 가정한 사용자 입력값이며 백테스트나 금융 자문으로 표현하지 않는다.
- 다시 설정은 Simulation 메뉴 안에서 확인 후 실행하며 Main 원본은 변경하지 않는다.

### Portfolio와 계좌·보관처 경계

- 진입할 때마다 Main의 최신 월 투자금을 읽되 Main 원본은 변경하지 않는다.
- 최대 10개 자유 이름 투자 대상은 금액 또는 전체 월 투자금 기준 비율로 배분한다. 대상 편집에서 입력 방식을 전환하고 반대 단위의 환산값을 확인한다. 비율은 소수점 넷째 자리까지 받고 원 단위로 반올림하며, 전환만으로 기존 금액을 바꾸지 않는다. 현금은 기존 자동 잔여·금액 직접 입력을 유지한다.
- 전체 배분 편집 하단의 `취소 / 적용`은 항상 같은 위치에 두고 변경이 없으면 `적용`을 비활성화한다. 샘플·직접 조합에서 `초안 바꾸기` 후에는 최종 적용으로 이어지며 초안 자동 저장과 계획 적용은 구분한다. [비율 편집·적용 동선 핫픽스](../../../../superpowers/plans/2026-09-28-portfolio-ratio-save-hotfix.md).
- 적용 계획 하나와 편집 초안을 Portfolio slice에 보존하고, 수정 중 값과 적용된 값을 구분한다.
- Main 투자금이 바뀌면 기존 배분 의도를 유지할 수 있는 범위에서 다시 계산하고 사용자가 변화를 확인하도록 한다.
- 결과는 주식·현물(BTC·금)·채권·현금의 자산군별 비중과 모든 투자 대상을 잇는 100% 가로 막대, 대응하는 이름·비율 목록을 먼저 보여주고, 총액과 항목별 원화 금액은 기본으로 렌더링하지 않는다.
- 자산군 요약은 알려진 샘플·빠른 이름·명시적 자산 이름에서 계산한다. 식별 불가·혼합 상품은 기타로 표시하며, 기존 성장·안정 사용자 지정과 schema v5·protocol 5를 보존한다. 결과·초안·적용 확인·공유 이미지에 같은 집계를 사용하고 미배분분을 재정규화하지 않는다.
- 결과의 이름·비율 목록과 100% 배분 막대가 각 대상의 비중을 전달하며 최대 대상 비율을 반복하는 설명 문장은 표시하지 않는다.
- 배분 단계와 재편집은 정적 7개 샘플 또는 주력·보조 직접 조합을 임시 출발점으로 제공할 수 있다. 이 선택은 aggregate draft를 바로 저장하거나 applied를 바꾸지 않으며, 유효한 후보를 명시적으로 확정할 때만 기존 draft를 한 번 교체한다. GOLD는 특정 상품 티커가 아닌 금 자산이며, 샘플의 방어·성장·공격 지향 구간은 정성적 탐색 보조값으로 저장 schema나 성장·안정 분류를 바꾸지 않는다.
- 사용자는 Portfolio 관리 메뉴에서 전체 금액 표시와 비율순·입력순 정렬을 바꾸며, 이 보기 설정은 배분 schema와 분리된 Portfolio 전용 localStorage record에 저장한다.
- Portfolio 결과의 각 배분 행은 배분 편집 진입점이다. 별도 연필 버튼을 두지 않으며, 항목 추가·수정 폼은 부모 배분 편집 영역 안에서 행 위치를 유지한 채 인라인으로 전환한다. 편집 화면 밖 클릭으로 닫기를 시도할 때 적용하지 않은 변경이 있으면 폐기 확인을 거친다. 샘플 탐색은 넓은 화면의 목록·상세 2열과 좁은 화면의 목록 → 상세 전환을 제공하고, 선택·조정·초안 반영·최종 적용의 경계를 유지한다.
- 포인터 hover·키보드 초점에 대응하는 막대 구간 하나만 강조한다. 포인터 이탈·Escape·편집 진입에서 강조를 해제하고, 터치 또는 마우스로 편집을 닫은 뒤 반환 초점이 지속적인 선택 표시를 만들지 않게 한다.
- 각 투자 대상은 `성장` 또는 `안정` 분류와 자동 추천·사용자 지정 출처를 소유하고, 현금은 항상 안정으로 계산한다.
- 금·채권 관련 이름의 분류는 자동 추천일 뿐이며 사용자 지정을 덮어쓰지 않는다. `ETF`만으로는 안정을 추천하지 않는다.
- 구 Portfolio standalone plan과 draft 저장값은 이관·읽기·삭제하지 않는 foreign record다.
- 유효한 aggregate plan·draft가 없으면 최신 Main 투자금을 기준으로 현금 100%인 새 aggregate draft를 시작한다.
- 다시 설정은 aggregate Portfolio 데이터만 초기화하며 Main과 다른 앱의 데이터를 변경하지 않는다.
- 현재 UI는 하나의 `aggregate` scope만 만들고 편집한다.
- current Portfolio contract와 UI는 aggregate scope만 허용하며 location-scoped values는 retired conversion에서 보존 대상이 아니다.
- Portfolio 결과는 투자 대상별 전체 기준 금액과 비율까지만 보여주며 계좌·기관·보관처 관리 UI를 제공하지 않는다.
- retired source 안의 기존 공유 금융 위치는 source를 변경하지 않은 채 conversion의 허용 범위에서만 이관하며, location-scoped Portfolio plan은 현재 aggregate plan으로 변환하지 않는다.
- 계좌·기관·보관처 관리 UI는 제공하지 않는다. 기존 공유 위치 데이터는 저장·복구 호환성 범위에서만 유지한다.
- Portfolio 투자 대상과 계좌·보관처 연결은 현재 범위가 아니며 별도 승인 명세 전에는 진입점이나 연결 상태를 표시하지 않는다.

### 카카오톡 로그인 진입

- 공통 로그인 화면에서 카카오톡 브라우저를 감지하면 외부 브라우저 열기·안전한 현재 앱 주소 복사·수동 열기 안내를 제공한다. 제한되는 Google OAuth는 외부 브라우저에서 시작하며 기존 이메일 로그인은 유지한다. 이미 로그인한 사용자를 가로막지 않는다.
- 자동 강제 전환이나 인증 상태 복제 없이 사용자가 선택할 때만 비공식 scheme을 시도한다. 성공·기본 브라우저 선택은 보장하지 않는다. 허용 앱 경로와 게시물 UUID만 전달하고 OAuth callback/code/token·임의 redirect를 전달하지 않는다. 재인증은 미저장 입력의 비이전 안내를 제공한다.
- [구현·검증 계획](../../../../superpowers/plans/2026-09-28-lounge-menu-browser-handoff.md).

### 커뮤니티 (Lounge) — 2026-09-28 신규 앱

- 사용자 앱명은 `커뮤니티 (Lounge)`, 짧은 한글 표기는 `커뮤니티`, 영문 브랜드는 `Lounge`로 통일한다.

- 로그인한 사용자끼리 게시물을 열람·공유한다. 앱 경로는 `apps/lounge/`이며 런처와 Portfolio 결과에서 연결한다.
- 최초 커뮤니티 진입은 기능 소개·닉네임 설정 랜딩이다. 2~20자 한글·영문·숫자 및 `- . @`만 허용하고 기호만 있는 이름은 거부한다. 영문 대소문자 구분 없이 중복 불가다. 관리 메뉴 안에서 닉네임을 변경한다. 최초 등록 후 첫 변경은 즉시 허용하며, 실제 이름 변경 후 48시간 동안 재변경할 수 없음을 안내한다. 게시물마다 닉네임을 입력하지 않는다.
- 적용된 Portfolio의 종목명·비율·현금 비율과 고정 닉네임·제목·짧은 메모만 별도 게시물로 공유한다. 원본 workspace, 이메일, 실명, 월 금액, 대출, 실제 수익률은 포함하지 않는다.
- 자산 규모는 기본 숨김이다. 사용자가 표시를 선택할 때만 Simulation 시작 자산에 맞춘 대략적인 구간을 제안하며 직접 바꿀 수 있다. `1천만원 미만`, 천만원 단위 구간, 억원 단위 구간, `10억원 이상`만 공유하고 정확한 초기 자산은 전송하지 않는다. 원본 Simulation이나 수신인의 초기 자산을 수정하지 않는다.
- 계정당 게시물 하나를 명시적으로 게시·갱신·삭제한다. 원본 계획을 수정해도 게시물은 자동 변경되지 않는다. 삭제 시까지 유지하며 기존 48시간 이미지 공유와 별도다.
- 반복되는 커뮤니티 화면 제목을 제거해 탐색 도구 영역을 확보한다. 보이는 온라인 화면에서 30초마다 조용히 갱신하고 스크롤·열린 댓글·작성 입력·초점을 보존한다. 목록 교체는 맨 위의 비조작 상태에서, 댓글 목록 교체는 첫 페이지 맨 위의 미작성 상태에서만 한다. 숨겨진 탭·오프라인·실패 시 기존 내용을 유지한다.
- 서버 검색(제목·메모·종목·현재 닉네임), 전체/내 공유·기간·현금·공개 자산 구간 필터와 최근 수정순·공감순·댓글순을 제공한다. 12개씩 최대 120개 뒤에는 묶음을 전환하고, 상세·브라우저 이동에서 읽던 위치를 복원한다. 정렬은 15분 집계·최신 2세대만 보관하고 세대 만료 시 명시적으로 다시 시작한다. 전체 비율 상세와 로그인 전용 게시물/댓글 링크를 제공한다. [댓글·이모지 공감 설계](../../../../superpowers/specs/2026-09-28-lounge-community-design.md)에 따라 공감 칩과 댓글 개수를 제공한다. 팔로우·추천 순위 UI는 범위에 없다.
- 이모지는 동일 사용자가 각 종류에 한 번씩 공감하며 여러 종류를 선택할 수 있다. 게시물당 최대 8종, 모바일은 4개와 나머지 펼치기를 제공한다. 전체 중복 제거 인원은 내부 집계로만 유지한다. 댓글은 클릭 후 공통 dialog에서 최신순 20개씩 조회·작성·본인 삭제한다. 댓글 500자/2,000바이트, 게시물당 500개·전체 20,000개, 공감 전체 100,000행과 서버 요청 제한·400MiB DB 신규 저장 차단을 적용한다. 게시물 삭제 시 대화를 제거하고 계정/댓글 삭제 시 다른 사용자의 답글이 연결된 자리만 작성자·본문 없이 보존한다. workspace 저장/백업은 변경하지 않는다.
- 가져오기는 게시물 UUID URL로 Portfolio에 진입하고 내 Main 투자금으로 미리본 뒤 명시적으로 초안을 대체한다. 기존 적용 계획은 마지막 적용까지 보존하며 다른 workspace slice는 변경하지 않는다.
- 별도 `lounge_profiles`에 닉네임을 저장하며 직접 접근을 차단한다. 본인 변경 RPC가 서버 시각으로 48시간 제한·version·UNIQUE를 검증하고 기존 공유 이름을 원자적으로 갱신한다. 실패·동일 이름 재시도는 변경 시각을 갱신하지 않는다. 기존 별명은 자동 확정하지 않고 사용자의 등록 시 기존 공유에도 적용한다. 프로필 조회 오류는 미등록과 구분하고, 재시도·동시 등록은 저장한 결과를 유지한다. 고정 SQL·매개변수 RPC, 입력 상한·allowlist, 텍스트 렌더링, 본인 claim·최소 권한으로 SQLi/XSS/다른 계정 수정·시간 위조·동시 변경 우회를 방어한다.
- 신규 `portfolio_publications` 테이블과 최소 권한 RPC를 사용한다. RLS로 인증/소유권을 제한하고 목록 응답에서 owner UID를 제외한다. version 충돌 검사, strict JSON allowlist, 계정 삭제 cascade를 검증한다.
- 이미지 업로드 없이 4KB 이하 allocation·10개 종목·계정당 1행·최대 5,000행으로 제한한다. schema v5·protocol 5·백업은 유지하고 커뮤니티 프로필·게시물을 workspace 백업에 넣지 않는다. 프로필도 계정당 1행·최대 5,000행이며 계정 삭제 시 함께 제거한다.
- [상세 설계](../../../../superpowers/specs/2026-09-28-portfolio-lounge-design.md), [구현·운영 진행](../../../../superpowers/plans/2026-09-28-portfolio-lounge.md)을 따른다.
- [대화·탐색 확장](../../../../superpowers/specs/2026-09-28-community-conversation-discovery-design.md)은 원댓글 아래 한 단계 답글, 답글 대상 공개 식별자, 선택한 사용자 최대 3명의 멘션, 수신자 전용 앱 내 알림을 제공한다. 닉네임 변경 후에도 대상은 유지되며 일반 @문자열은 알리지 않는다. 알림은 30일/사용자 100개/전역 20,000개 상한이며 조회 스냅샷 기준으로 명시적 읽음을 처리한다.
- 2026-09-28 후속 요청: 다른 사람 계획에서도 `@`를 열면 작성자·대화 참여자를 우선하고 다른 등록 사용자로 최대 5명까지 채운다. 본인은 제외하고 닉네임 두 글자 검색을 유지한다. [후보 조회 migration](../../../../../supabase/migrations/202609280010_lounge_mention_candidates.sql)을 운영에 적용했다. 로그인된 실제 화면 확인은 [후속 검증 기록](../../../../superpowers/evidence/2026-09-28-developer-notifications-portfolio-highlight.md)을 따른다.
- 2026-09-28 사용자 확인: `okho04@gmail.com`의 기존 확인된 계정 ID를 서버 개발자 목록에 등록해 본인 알림함에 테스트 알림을 보낸다. 개발자별 한 건을 교체하고 10초 요청 간격·30일 조회·전체 알림 100개 한도를 적용한다. 공개 게시물·댓글·다른 수신자의 알림·workspace는 바꾸지 않는다. 기존 알림 RPC는 유지하며 테스트 포함 조회·읽음은 v2 RPC를 사용한다. [migration 011](../../../../../supabase/migrations/202609280011_lounge_developer_notifications.sql)과 [계정 등록 SQL](../../../../../supabase/operations/grant-lounge-developer.sql)을 운영에 적용하고 대상 계정 권한을 등록했다. 프런트 배포·실제 알림 확인 상태는 [후속 검증 기록](../../../../superpowers/evidence/2026-09-28-developer-notifications-portfolio-highlight.md)을 따른다.
- 댓글은 여백·메타데이터를 압축하고 44px 조작 영역·16px 입력을 유지한다. 자산군 막대는 같은 색의 종목 사이에도 옅은 1px 경계를 두되 비율에 틈이나 최소 폭을 추가하지 않는다.
- 2026-09-28 대화·탐색 구현의 검증·운영 적용 상태는 [대화 증거](../../../../superpowers/evidence/2026-09-28-community-conversation.md), [탐색 증거](../../../../superpowers/evidence/2026-09-28-community-discovery.md)를 따른다.

### Account Map 제거와 데이터 보존

- Account Map 전용 진입점, 지도·계좌·목적·이체 편집, application·repository와 소비자가 없는 전용 계산·command를 제거한다.
- 기존 workspace의 계좌지도 applied/draft와 locations는 Main·Simulation·Portfolio 저장, 재조회, 백업 왕복에서 보존한다.
- 구 schema parser·converter와 reference validation, 계정 캐시·미전송 요청의 원문 보존은 유지한다. 남은 데이터 형식·파서는 지원 앱 runtime이 아닌 호환성 코드다.
- DB migration·RPC와 서버 protocol 5는 구 클라이언트·복구 호환성을 위해 유지한다. 이미 열려 있거나 오프라인으로 캐시된 구 클라이언트를 강제 종료하지 않는다.
- 과거 Account Map 기능 요구사항과 검증 기록은 이력이며 현재 지원 UI의 인수 기준이 아니다. [제거 설계](../../../../superpowers/specs/2026-09-15-account-map-retirement-design.md)가 지원 상태를 대체한다.

### Legacy transition

- 신규 앱마다 기능, 계산, schema, 저장 키, import/export, route, selector와 테스트를 목록화한다.
- 각 항목을 `이관`, `재설계`, `보류`, `폐기`로 판정한다.
- 승인된 신규 앱 명세 없이 레거시 구현을 현재 runtime에 다시 연결하지 않는다.
- 호환성·참조 제거·회귀 증거가 갖춰진 뒤 해당 레거시를 삭제한다.

## 9. Data Contract

개인 재무 계획의 저장 boundary는 Supabase 공유 프로젝트 `github-jinhoOps`의 `individualsavingflow.user_workspaces` 계정당 한 행이며([ADR 0004](../../../../adr/0004-shared-supabase-project-schema.md)) workspace schema v5를 사용한다. 여기에는 Main applied/setup progress/expenseAssistant, Simulation draft, aggregate-only Portfolio plans/draft, 보존된 공유 금융 위치와 Account Map applied/draft(목적 link와 account transfer 포함)가 들어간다. 호환성 데이터인 Account Map state에는 `legacyPhaseA`나 `layout`이 없다. RLS가 본인 행 조회를 제한하고 소유 slice별 RPC만 서버 revision 검사 후 저장한다. 전체 복원만 검증된 다섯 slice를 원자적으로 교체한다.

기존 브라우저 데이터는 사용자 선택에 따른 read-only 이전 후보다. v5 → v4 → v3 → 유효한 retired v1/v2 순으로 읽고 invalid 최신 원본에서 fallback하지 않는다. 이전 성공 후에도 원본·foreign record를 보존한다. 계정 캐시는 `isf-account-workspace-v3`/cache version 3이며 구 v2/v1의 미전송 요청을 자동 재생하지 않고 복구 원문으로 격리한다. Main·Simulation·Portfolio는 비로그인 체험 모드에서 브라우저 workspace로 동작하고, 인증 후에는 로그인 상태·workspace 조회가 끝난 뒤 계정 화면을 열며 오프라인은 같은 계정 캐시의 읽기 전용 재방문만 허용한다. Lounge는 인증 완료 전 열지 않는다. 기존 [계정 저장 설계](../../../../superpowers/specs/2026-09-07-supabase-account-workspace-design.md), [v5 확장 계약](../../../../superpowers/specs/2026-09-10-main-expense-assistant-design.md)과 [비로그인 체험·탐색·VoC 설계](../../../../superpowers/specs/2026-11-30-guest-trial-discoverability-voc-design.md)를 따른다.

`MainData`의 제품 필드는 다음과 같다.

```ts
interface MainData {
  version: 2;
  monthlyNetIncomeWon: number;
  monthlyHousingWon: number;
  monthlyLivingWon: number;
  monthlySavingWon: number;
  monthlyInvestmentWon: number;
  updatedAt: number;
}
```

Main이 계산하는 요약:

- `consumptionWon = monthlyHousingWon + monthlyLivingWon`
- `plannedOutflowWon = consumptionWon + monthlySavingWon + monthlyInvestmentWon`
- `remainingWon = monthlyNetIncomeWon - plannedOutflowWon`

Simulation과 Portfolio는 workspace 안의 최신 Main을 읽기 전용으로 사용한다. Portfolio는 aggregate-only 배분 plan·draft와 별도의 보기 설정 localStorage record만 현재 제품 상태로 취급한다. Simulation과 Portfolio의 write ownership은 자기 slice로 한정한다. 현재 세 앱의 일반 저장은 보존된 `accountMap`과 `locations`를 변경하지 않는다. 검증된 whole-workspace 복원만 모든 slice를 함께 교체할 수 있다.

## 10. UX and Design Requirements

- 결과와 현재 상태를 세부 입력보다 먼저 보여준다.
- 수정 중 값과 적용된 값을 구분한다.
- 명시적 적용·백업·복구·import 결과와 저장 지연·실패·복구 필요 상태를 알린다. 정상 자동 저장 성공은 상시 상태로 반복하지 않는다.
- 원화 단위와 음수·적자 의미를 숨기지 않는다.
- 390px, 768px, desktop에서 가로 overflow 없이 사용할 수 있어야 한다.
- 앱을 이동해도 런처의 위치와 공통 화면 틀이 일관되어야 한다.
- Main 가로 배분 막대와 Simulation·Portfolio 시각화의 핵심 정보는 pointer·touch·keyboard로 탐색할 수 있어야 한다.
- 주요 터치 대상은 최소 44px을 확보한다.
- 키보드, focus, accessible name, 상태 텍스트를 제공한다.
- UI 세부 계약은 [DESIGN](../../../../../DESIGN.md)을 따른다.

## 11. Acceptance Criteria

### Current baseline

- [x] Main은 다섯 월간 값으로 새 계획을 만들고 다시 수정할 수 있다.
- [x] setup draft를 저장하고 재개할 수 있다.
- [x] 지출·저축·투자·남는 돈 또는 적자가 동일한 데이터에서 계산된다.
- [x] 유효한 계획을 계정 workspace에 저장하고 다시 불러오는 앱·DB 계약과 로컬 데이터 호환성을 검증한다. 실제 Google provider/운영 배포는 별도 rollout gate다.
- [x] 현재 JSON을 내보내고 검증된 JSON을 가져올 수 있다.
- [x] Main에서 Simulation으로 명시적으로 이동할 수 있다.
- [x] Main 월 자금 구성 가로 막대는 pointer·touch·keyboard로 항목을 탐색하며 모바일에서도 명칭과 상세 금액에 접근할 수 있다.
- [x] 앱 이동은 URL만 사용하고 Main 시작은 폐기된 journey key를 읽거나 쓰거나 변환·삭제하지 않고 foreign record로 그대로 둔다.
- [x] Main, Simulation, Portfolio 세 앱 경로는 같은 런처 위치와 공통 화면 틀을 유지하며 Account Map 목적지는 노출하지 않는다.
- [x] 폐기된 Account Map의 directory·index URL은 Main으로 연결하고 기존 계좌지도·위치 데이터는 현재 앱 저장·재조회·백업 왕복에서 보존한다.
- [x] Simulation은 Main을 변경하지 않고 장기 복리와 전부 저축 기준선을 비교한다.
- [x] Simulation은 시작 자산·조건부 목표 금액·기대 연 수익률의 최초 설정, 재방문 결과 우선 진입과 최신 Main 자동 동기화를 제공한다. 결과 핵심 문장은 그래프 기간과 독립적인 최대 30년 목표 도달 예상 시점을 제공한다.
- [x] Simulation은 0~30년, 한국식 정수 금액, pointer·touch·keyboard 그래프 탐색을 제공한다.
- [x] Portfolio는 최신 Main 투자금을 최대 10개 투자 대상과 현금에 배분한다.
- [x] Portfolio는 기본 금액 숨김, 자산군별 비중과 이름·비율·비례 막대 목록으로 결과를 먼저 제공한다.
- [x] Portfolio의 성장·안정 자동 추천은 사용자 지정을 덮어쓰지 않고 현금을 항상 안정으로 계산한다.
- [x] Portfolio는 standalone retired 배분 저장값을 이관·읽기·삭제하지 않으며, aggregate plan·draft가 없으면 최신 Main 투자금의 현금 100% draft로 시작한다.
- [x] Portfolio 보기 설정은 aggregate 배분과 분리해 저장하고 저장 실패가 배분 저장 상태를 바꾸지 않는다.
- [x] Portfolio는 Main을 수정하지 않고 Account Map과 독립된 aggregate 배분만 소유한다.
- [x] Main, Simulation과 Portfolio의 write는 소유 slice에 한정되고 Portfolio가 공유 금융 위치 registry를 갱신하지 않는다.
- [x] 구 Main·Simulation·Portfolio·Account Map·rebuild 키는 새 제품에서 fallback, migration, write 또는 delete 대상으로 사용하지 않는다.
- [x] stale workspace writer는 최신 revision을 덮어쓰지 못한다.
- [x] Portfolio는 전체 기준 배분만 제공하고 계좌·기관·보관처 관리 UI를 표시하지 않는다.
- [x] whole-workspace 백업은 format 4를 export하고 format 4/3/2/1 import를 원자적으로 검증·변환하며, invalid 입력에는 현재 raw workspace를 유지한다.
- [x] Simulation과 Portfolio의 다시 설정은 해당 앱 데이터만 변경하고 Main과 다른 앱의 데이터를 보존한다.

### 과거 Phase B review closure gate — 지원 종료

아래 항목은 당시 구현·검증 완료 기록이다. 2026-09-15 Account Map 제거로 현재 UI 요구사항과 지원 상태를 대체하며, 기록의 `[x]`는 현재 제공 여부를 뜻하지 않는다.

- [x] Account Map은 하나의 계좌 우선 노드 지도, 목적 배정과 계좌 간 고정/sweep 월 계획 흐름, 가역적 계좌·보관처 관리의 승인 계약을 모두 구현하며 Main 연결 결과 카드는 Phase C 전까지 기존 UI를 유지한다.
- [x] Account Map Main overlay는 map을 mounted·inert 상태로 유지하고 Main 소유 저장·취소·dirty 확인·Back/Escape·실패 input 보존·focus 복원을 제공한다. 저장 뒤에는 명시적 Main-basis 확인만 stale 상태를 해제하고 transfer를 변경하지 않는다.

- [x] PRD, DESIGN과 Account Map 상세 명세가 현재 제품 경계와 같은 ownership을 설명한다.
- [x] 적용 지도에서 다른 계좌 연결과 add-only role 확장을 한 write로 완료한다.
- [x] Custom purpose 보관·복원과 link 비자동복구를 제공한다.
- [x] 일반적인 stale conflict·collision에서는 최신 상태를 다시 읽고 사용자 입력을 보존해 명시적으로 재적용하며, 채택한 최신 workspace에 Main이 없으면 복구나 replay 없이 Main-required로 전환한다.
- [x] 동기화된 current backup은 custom target capacity를 검증하고 이후 Main 감소로 생긴 기존 초과는 correction 가능하게 읽는다.
- [x] backup·stale(Main-null 안전 예외 포함)·custom purpose·다대다·touch·keyboard·Portfolio 보존 회귀를 통과한다.
- [x] 최신 `origin/main` 통합 후 PR diff에 승인 범위 밖 역행 변경이나 conflict가 없다.
- [x] 위 gate를 모두 통과한 같은 변경에서 Account Map을 현재 지원 제품으로 승격하고 관련 미완료 항목을 함께 `[x]`로 바꾼다.

### 과거 Transition 완료 기록

- [x] Simulation의 승인된 기능 명세와 레거시 disposition이 있다.
- [x] Portfolio의 승인된 기능 명세와 레거시 disposition이 있다.
- [x] Account Map과 shared workspace의 승인된 기능 명세와 단계별 disposition이 있다.
- [x] Portfolio의 기존 `투자 위치` UI와 shared location command 진입점을 제거하고 보존 데이터 회귀를 입증한다.
- [x] Phase B Account Map 상세 명세에서 계좌·보관처 관리와 Portfolio 비연결 경계를 승인한다.
- [x] Phase 4의 분류된 legacy runtime 삭제와 Task 8의 최종 전체 검증은 v1/v2 conversion·raw source preservation·reference search·type/unit/E2E/build·반응형 QA [evidence](https://github.com/jinhoOps/IndividualSavingsFlowUI/blob/abe6bccf1ffa4b41db26376a9754eab6aca5f265/docs/superpowers/evidence/2026-09-02-phase4-legacy-test-disposition.md)와 함께 기록되어 있다.

### 계정 저장 rollout gate

아래 날짜별 운영 증거는 당시 배포를 기록한다. Account Map UI·Main overlay의 과거 검증은 현재 앱 지원을 의미하지 않으며, v4 이후 현재 저장 계약은 schema v5·protocol 5다.

2026-09-08 후속 사용자 요청에 따른 원격 main push·Pages 배포와 공개 사이트의 실제 이메일 로그인·계정 저장·두 브라우저 동기화는 완료했다. [Pages 배포 기록](../../../../superpowers/evidence/2026-09-08-supabase-pages-deployment.md)을 따른다. 2026-09-10 Google 설정과 등록한 테스트 계정의 실제 왕복·기존 UID 및 workspace 보존을 확인했다. 일반 Google 사용자 공개와 별도 운영 세션 만료 검증은 남아 있다. [Google 연결 기록](../../../../superpowers/evidence/2026-09-10-google-oauth-linking.md)을 따른다.

2026-09-08 당시 main의 workspace v4·Account Map 계획 이체·Main overlay와의 통합은 [v4 통합 설계](../../../../superpowers/specs/2026-09-08-supabase-workspace-v4-integration-design.md)를 따른다. 당시 v4 필수 RPC와 세대가 분리된 계정 캐시를 사용했고 구 요청의 자동 재전송을 금지했다. 최초 v3 운영 적용 증거와 이후 v4 업그레이드 증거는 구분한다.

2026-09-08 최신 main UI까지 통합한 v4 코드를 운영 DB에 적용하고 실제 fixed/sweep·Main overlay·두 브라우저 동기화를 검증한 뒤 로컬 main에 병합했다. 코드·운영·최종 회귀 증거와 비차단 후속 사항은 [v4 통합 기록](../../../../superpowers/evidence/2026-09-08-supabase-workspace-v4-integration.md)을 따른다. Git push·Pages 배포·Google provider 설정은 이 작업에 포함하지 않았다.

2026-09-07 승인된 [설계](../../../../superpowers/specs/2026-09-07-supabase-account-workspace-design.md)에 따라 로그인 후 편집·저장, 계정당 workspace 하나를 구현한다. 2026-09-08 승인된 임시 이메일·비밀번호 경로는 같은 계약에 포함한다. 사용자가 직접 적용을 승인한 뒤 운영 DB migration·실제 계정 준비와 두 브라우저 저장 검증을 완료했다. 결과와 제한은 [운영 적용 기록](../../../../superpowers/evidence/2026-09-08-supabase-live-setup.md)을 따른다. mock 인증 E2E와 실제 로컬 PostgreSQL 검증은 실제 임시 계정 로그인·Google provider 왕복이나 운영 적용 증거를 대신하지 않는다. 2026-09-07 검증 기록은 당시 범위의 증거로 유지한다.

- [x] 운영 DB 사전 권한/버전 확인과 migration 적용, 실제 REST/RPC 권한·revision 검증
- [x] 임시 계정 사전 준비·실제 비밀번호 로그인·로그아웃, 독립된 두 브라우저 계정 저장·focus 최신화·새로고침 확인
- [ ] 실제 운영 세션 만료 후 재인증 확인(mock E2E와 구분)
- [x] Google provider, 정확한 callback allowlist와 공개 build 환경변수 등록
- [x] 등록한 Google 테스트 계정의 실제 왕복과 이메일 로그인 전후 동일 UID·workspace 유지 확인
- [x] 일반 Google 사용자 공개를 위한 브랜딩 설정(`jinhoOps`, `https://jinhoops.github.io/privacy/`)과 GCP `앱 게시`(`프로덕션 단계`) 완료 (2026-11-30; 임시 비밀번호 교체는 별도 운영 관리)
- [ ] 사용할 인증 경로의 실제 로그인, 운영 base 직접 진입·새로고침, 두 기기와 다중 탭 검증 후 배포
- [x] 비로그인 체험 모드, 런처 짧은 라벨·기본 CTA 노출, 공유 페이지 CTA, 로그인 VoC UI·DB 계약 및 mock E2E·Docker DB 검증 완료, 운영 DB `202611300001_isf_voc_feedback.sql` 적용·권한 확인 완료 (2026-11-30; [운영 안내](../../../../../docs/supabase-account-setup.md)). 실제 계정의 제출·수정 확인은 남아 있다.

2026-09-10 지출 도우미와 workspace v5를 운영에 적용했다. v4 before-image를 보관하고 답변을 null로 추가하며 기존 다섯 금액·다른 slice·revision·시각·receipt의 정확한 보존을 확인했다. 모든 RPC는 protocol 5를 요구한다. Pages 배포와 실제 계정의 중간 답변 저장·두 브라우저 재개·합계 덮어쓰기·직접 금액 수정 후 답변 재사용을 검증했다. [v5 운영 기록](../../../../superpowers/evidence/2026-09-10-expense-assistant-production-rollout.md)을 따르며 앞의 v4 증거와 구분한다.

## 12. Future Product Direction

### 앱 확장 방향

제품 비전은 다음 질문을 차례로 연결하는 것이다.

1. 지금 내 돈은 한 달에 어떻게 나뉘는가? — Main
2. 이 투자 여력을 오래 유지하면 어떤 차이가 생기는가? — Simulation
3. 선택한 방향을 매달 무엇에 투자할 것인가? — Portfolio

기존 Phase C의 4개 앱 연결 결과 카드 계획은 Account Map 제거로 대체되었다. Main·Simulation·Portfolio의 연결 결과 카드는 별도 후속 설계가 필요하다. Phase 4는 대체 증거와 전체 참조 검색을 거쳐 분류된 legacy runtime과 테스트를 제거했고, standalone old keys와 retired journey snapshot은 foreign record로 남긴다. Task 8의 [최종 전체 검증](https://github.com/jinhoOps/IndividualSavingsFlowUI/blob/abe6bccf1ffa4b41db26376a9754eab6aca5f265/docs/superpowers/evidence/2026-09-02-phase4-legacy-test-disposition.md)은 이 상태를 통과로 기록했다. hidden trophy room은 금융 workspace와 backup에서 분리된 별도 후속 설계다.

2026-09-21 후속 요청으로 Portfolio 결과 하단의 윤곽 없는 `저장하기`/`공유하기`와 세 앱 종합 이미지의 48시간 공유 링크를 구현한다. 저장은 로컬 PNG, 공유는 확인한 PNG만 Supabase private Storage에 게시하는 방식이다. 공유 생성은 로그인 필요, 링크 열람은 로그인 없이 가능하며 서버 시각으로 48시간 뒤 차단하고 파일을 정기 삭제한다. 원본 workspace와 schema v5·protocol 5·백업 계약은 변경하지 않는다. [이미지 계획](../../../../superpowers/plans/2026-09-21-financial-result-image.md)과 [공유 확장 계획](../../../../superpowers/plans/2026-09-21-result-image-link-sharing.md)을 따른다. 원격 migration·Edge Function·Cron이 운영에 적용되기 전에는 링크 공유를 배포 완료 기능으로 표시하지 않는다.

거래별 지출 기록, 가구 병합, 과거 비교와 주거 구매력은 발견 단계의 후보다. 별도 문제 검증과 PRD 승인 전에는 구현 범위나 완료 요구사항으로 취급하지 않는다.

2026-09-28 사용자 요청: 공유 이미지의 작은 미래 그래프를 예상 자산·납입원금·예상 수익·전부 저축·비교 차이 KPI로 대체한다. 실질 모드의 원금도 같은 물가 기준으로 표시하며 금액 제외에서는 원화 값을 출력 모델에 남기지 않는다. 자산군 비중은 Portfolio 앱과 동일하게 표시한다. 기존 1MB 파일 제한·보관 기간·자동 삭제 정책을 유지한다.

2026-09-22 사용자 요청에 따라 공유 이미지의 500MB 운영 예산, 자동 삭제, 필요 시 신규 링크의 24시간 보관 전환을 [저장 예산 설계](../../../../superpowers/specs/2026-09-22-result-card-storage-budget-design.md)와 [실행 계획](../../../../superpowers/plans/2026-09-22-result-card-storage-budget.md)으로 제안했다. 같은 날 사용자가 운영 적용까지 승인해 파일당 1MB·예약 400MB·기본 48시간 정책과 함수·Cron을 적용했다. 삭제 실패·미완결 업로드는 용량에 포함하며, workspace 계약은 변경하지 않는다. 실제 검증 범위와 시간 경과 관찰은 [운영 기록](../../../../superpowers/evidence/2026-09-22-result-card-storage-budget.md)을 따른다.

2026-11-30 체험·VoC 배포 뒤의 우선순위는 [수요 검증 마무리와 UX 법칙 적용 계획](../../../../superpowers/plans/2026-11-30-demand-validation-and-ux-laws.md)을 따른다. 같은 날 사용자가 0~2단계(운영 VoC 적용, 입력 안전성, 로그인 전환 위계)를 승인했다. 2026-12-01 사용자 요청으로 3단계(큰 숫자와 긴 목록 읽기)를 구현했다. 4단계는 미승인 제안이며, 통장 쪼개기 흐름도는 VoC 판정과 별도 spec 승인 전에는 구현 범위가 아니다.

## 13. Success Signals

- 사용자가 초기 설정을 완료하고 적용된 월간 계획을 다시 확인한다.
- 적자와 남는 돈을 잘못 해석하지 않는다.
- whole-workspace 백업과 복구 실패가 현재 데이터를 훼손하지 않는다.
- 현재 세 앱의 기능과 보존된 계좌지도·금융 위치 데이터의 호환성 책임을 혼동하지 않는다.
- 신규 앱 작업이 레거시 route를 되살리지 않고 승인된 계약에서 시작한다.
- 문서 검토자가 현재 지원 기능을 런타임 및 테스트와 동일하게 설명한다.

## 14. Verification

- 정적·타입 검사: `npm run check`
- 전체 단위 테스트: `npm run test:unit`
- cross-app 브라우저 흐름: `npx playwright test tests/app-journey.spec.ts tests/main-react.spec.ts tests/simulation.spec.ts tests/portfolio.spec.ts --reporter=list`
- 전체 브라우저 흐름: `npm run test:e2e -- --reporter=list`
- production build: `npm run build`
- Main 브라우저 흐름: `npx playwright test tests/main-react.spec.ts`
- 앱 연결 흐름: `npx playwright test tests/app-journey.spec.ts`
- Simulation 브라우저 흐름: `npx playwright test tests/simulation.spec.ts`
- Portfolio 브라우저 흐름: `npx playwright test tests/portfolio.spec.ts`
- Account Map 제거 회귀: `npx playwright test tests/app-journey.spec.ts tests/account-workspace.spec.ts`에서 구 URL의 Main 연결과 런처의 세 목적지를 확인하고, 단위·계정 테스트에서 보존 데이터 저장·재조회·백업 왕복을 검증한다.
- 레거시 제거 시: runtime import, route, selector, storage key, compatibility path와 test reference 검색 및 관련 전체 회귀
