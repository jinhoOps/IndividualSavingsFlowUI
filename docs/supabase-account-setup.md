# Supabase 계정 저장 운영 안내

2026-09-10: 사용자 후속 요청에 따라 지출 도우미와 workspace v5를 운영에 적용하고 Pages 배포·실제 계정 검증을 완료했다. 기존 v4 데이터와 저장 이력의 정확한 보존, 답변 기억·두 브라우저 재개·합계 덮어쓰기를 확인했다. [v5 운영 기록](superpowers/evidence/2026-09-10-expense-assistant-production-rollout.md)과 [적용 절차](#workspace-v5-지출-도우미-운영-적용)를 따른다.

운영 확인 기록: 2026-09-08 후속 사용자 요청으로 원격 main push와 Pages 배포를 완료했다. 공개 사이트의 실제 이메일 로그인·Supabase 저장·두 브라우저 동기화가 통과했다. 아래 최초 통합 당시의 미배포 상태와 구분하며 최신 증거는 [Pages 배포 기록](superpowers/evidence/2026-09-08-supabase-pages-deployment.md)을 따른다. 2026-09-10 Google provider와 정확한 callback allowlist를 등록하고, Google 테스트 사용자 `okho04@gmail.com`의 공개 사이트 실제 로그인과 동일 UID·workspace 보존을 확인했다. 현재 Google OAuth는 테스트 모드이며 일반 사용자 공개는 미완료다. [Google 연결 기록](superpowers/evidence/2026-09-10-google-oauth-linking.md)을 따른다.

2026-09-08 사용자 요청에 따라 정적 앱의 임시 이메일·비밀번호 로그인과 `okho04@gmail.com` 계정을 준비하고, 운영 Supabase 프로젝트에 workspace v4까지 네 DB migration을 적용했다. 최신 main UI와 통합한 코드의 실제 로그인·저장·충돌·권한 격리, 계획 이체와 Main overlay의 두 브라우저 저장·갱신을 확인하고 로컬 main에 병합했다. Google 로그인 왕복·Git push·Pages 배포는 수행하지 않았다. 최신 상태와 정확한 검증 범위는 [v4 통합 기록](superpowers/evidence/2026-09-08-supabase-workspace-v4-integration.md)을 따른다.

데이터 계약은 [승인 설계](superpowers/specs/2026-09-07-supabase-account-workspace-design.md), 기존 계정 저장 개발 순서는 [실행 계획](https://github.com/jinhoOps/IndividualSavingsFlowUI/blob/abe6bccf1ffa4b41db26376a9754eab6aca5f265/docs/superpowers/plans/2026-09-07-supabase-account-workspace.md)을 따른다. [2026-09-07 검증 기록](https://github.com/jinhoOps/IndividualSavingsFlowUI/blob/abe6bccf1ffa4b41db26376a9754eab6aca5f265/docs/superpowers/evidence/2026-09-07-supabase-account-workspace.md)과 [임시 로그인 구현 기록](superpowers/evidence/2026-09-08-temporary-password-login.md)은 각각 당시 범위의 증거로 유지한다.

2026-09-08 운영에 적용한 계약은 [workspace v4 통합 설계](superpowers/specs/2026-09-08-supabase-workspace-v4-integration-design.md)다. 최초 v3 적용 이후의 v4 migration·앱 검증과 실제 운영 상태는 [v4 통합 기록](superpowers/evidence/2026-09-08-supabase-workspace-v4-integration.md)에 별도로 기록한다.

2026-09-08 공개 `/auth/v1/settings`의 읽기 전용 확인 결과는 `email=true`, `google=false`, `disable_signup=false`, `mailer_autoconfirm=false`였다. 전역 이메일 확인 설정을 바꾸지 않고 대상 계정만 확인 완료 상태로 준비했다. 적용 전 workspace 조회의 HTTP 404 / `PGRST205`는 테이블 생성 후 해소됐으며, 실제 인증 세션의 본인 행 조회는 HTTP 200과 빈 결과를 반환했다. 최초 가져오기/새 시작 전까지 대상 계정의 금융 workspace는 생성하지 않는다.

## 2026-10-23 공유 프로젝트 이관

현재 운영 대상은 `github-jinhoOps` 공유 프로젝트(`olqdftjssrzqvcindekh`)다. 결정과 이름 대응표는 [ADR 0004](adr/0004-shared-supabase-project-schema.md)를 따른다. 이 절 아래의 2026-09 기록은 이전 IndividualSavingsFlow 프로젝트(`fqongmuyfmxjqmefekbg`) 당시의 증거이며, 그 안의 `public.`/`private.`는 각각 `individualsavingflow.`/`individualsavingflow_private.`로 읽는다.

적용 내용 (Management API, 대시보드 관리자 세션):

1. [202609060001](../supabase/migrations/202609060001_individualsavingflow_schema.sql)부터 [202609280011](../supabase/migrations/202609280011_lounge_developer_notifications.sql)까지 이름을 바꾼 migration 20개를 순서대로 적용했다. 이전 프로젝트와 카탈로그(테이블·컬럼·제약·인덱스·RLS 정책·트리거·함수 본문/소유자/설정·ACL·role·bucket)를 비교해 이름 외 차이가 없음을 확인했다. 의도한 차이는 두 가지다. API schema는 `pg_database_owner`가 아닌 `postgres` 소유이고, 결과 이미지 RPC 5개의 `search_path`에서 `public`을 제거했다.
2. `isf-result-card-share`, `isf-cleanup-result-card-shares`를 `verify_jwt=false`로 배포했다. Edge secret `RESULT_CARD_ALLOWED_ORIGINS=https://jinhoops.github.io`를 등록하고, 새 난수 `RESULT_CARD_CLEANUP_SECRET`을 Vault `isf_result_card_cleanup_secret`과 같은 값으로 등록했다. Vault `isf_result_card_project_url`도 함께 등록했다. cleanup과 inventory를 직접 호출해 HTTP 200과 정책 상태 갱신을 확인한 뒤 [운영 SQL](../supabase/operations/) 세 개로 cron 5개를 등록했다.
3. Auth에서 Google provider를 켜고 같은 OAuth client ID를 등록했다. Management API는 client secret 원문 대신 해시를 돌려주므로 복사할 수 없다. 그래서 GCP `isf-jinhoops`의 OAuth 클라이언트에 secret을 하나 추가(끝자리 `An1T`)해 등록했고, 기존 secret(`ECVu`)은 남겨 두었다. 같은 클라이언트의 승인된 리디렉션 URI에 `https://olqdftjssrzqvcindekh.supabase.co/auth/v1/callback`을 추가했다. ISF callback 두 개는 redirect 허용 목록에 추가했다. `site_url`은 다른 앱이 쓰므로 바꾸지 않았다. ISF는 이메일 링크 흐름이 없고 OAuth는 항상 `redirectTo`를 지정한다.
4. 사용자 9명과 identity 10개를 옮겼다. 같은 이메일 계정이 이미 있던 2명은 공유 프로젝트의 기존 ID를 유지하고 ISF 행의 사용자 ID를 그 ID로 바꿨다. 이 중 비밀번호 로그인을 쓰던 1명은 비밀번호가 없던 기존 계정에 bcrypt hash를 넣었다. 나머지 7명은 UUID를 그대로 유지했다. ISF 테이블 15개는 한 트랜잭션에서 truncate 후 복사했고, ID 변환을 반영한 원본과 행 단위로 같았다. 이 복사는 다시 실행해도 같은 결과가 나오므로, 앱 전환 직전에 다시 실행해 이전 프로젝트의 최신 데이터를 반영한다.
5. 9명 각각을 `authenticated`로 바꿔 두 프로젝트에서 workspace RLS 조회와 라운지 읽기 RPC 결과를 비교했다. 응답 시각 필드(`readCutoff`, `serverNow`) 외에는 모두 같았다. anon의 테이블·RPC 접근 거부와 private schema 비노출도 확인했다. 공유 프로젝트의 다른 schema 객체·권한·기본 권한과 mukmuk cron은 이관 전과 같다.
6. 전환: 2026-10-23 01:44Z에 최종 동기화를 했다(15개 테이블 일치). 이어서 `github-pages` 환경 변수 `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY`를 새 프로젝트 값으로 바꾸고 main을 배포했다. 공개 번들이 새 프로젝트와 schema를 쓰는 것을 확인했다. 공개 사이트에서 Google 로그인, PKCE 토큰 교환, workspace 조회가 200으로 성공했다. 동기화 이후 이전 프로젝트에 새 쓰기가 없음을 확인한 뒤 이전 프로젝트를 일시정지했다. 일시정지된 프로젝트는 대시보드에서 복구할 수 있다.
   - 프로젝트별로 로그인 세션이 저장되므로 모든 사용자는 한 번 다시 로그인해야 한다. 배포 직후 첫 방문에서는 PWA가 새로 고쳐지기 전의 이전 번들이 실행될 수 있다. 이때 로그인하면 한 번 "로그인을 완료하지 못했습니다"가 표시되고, 다시 시도하면 성공한다.

새 migration 적용 규칙:

- 공유 프로젝트에는 `supabase db push`를 쓰지 않는다. migration 이력 테이블을 다른 레포와 공유하게 된다. 새 migration 파일만 SQL Editor나 Management API로 적용하고 이 문서에 기록한다.
- 새 객체는 `individualsavingflow`/`individualsavingflow_private`에 schema를 한정해 만든다. 프로젝트 전역 이름(role·bucket·함수·secret·Vault·cron)에는 `isf` 접두사를 붙인다. 다른 레포의 schema·role·cron은 건드리지 않는다.
- Free plan의 DB 500MB·Storage·전송량은 다른 레포와 공유한다. Lounge 행 상한은 단독 DB를 기준으로 정한 값이다.

## 1. 비밀정보와 DB 사전 확인

사용자는 2026-09-08 전달한 DB 비밀번호로 직접 운영 적용하는 것을 승인했고 이후 교체할 예정이다. 실제 값은 문서·소스·환경변수 파일에 기록하지 않았으며 운영자는 적용 후 교체한다. DB 비밀번호·연결 문자열 인증정보·service-role/secret key는 `VITE_*`, GitHub 공개 변수나 정적 빌드에 넣지 않는다.

후속 운영 변경 전에는 프로젝트 백업과 아래 읽기 전용 확인을 수행한다. 이번 적용 전 점검에서는 제품 테이블과 기존 migration 이력이 없었으며 PostgreSQL 17.6, `CREATEROLE`을 가진 비-superuser `postgres` 역할, 필요한 ICU collation과 hash 함수를 확인했다. 다른 버전·권한에서는 먼저 동일 검증을 재현한다.

```sql
show server_version;
select current_user, rolcreaterole from pg_roles where rolname = current_user;
select collname from pg_collation where collname = 'en-US-x-icu';
select to_regprocedure('pg_catalog.sha256(bytea)');
```

이번 작업 환경은 direct DB의 IPv6 경로에 연결할 수 없어 서울 리전의 session pooler를 사용했다. 호스트는 `aws-0-ap-northeast-2.pooler.supabase.com`, 포트는 `5432`, database는 `postgres`, user는 `postgres.fqongmuyfmxjqmefekbg`다. [Supabase 공식 Root CA](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt)를 신뢰하도록 설정하고 인증서·호스트명 검증을 유지했다. TLS 검증을 끄거나 프로젝트 SSL 정책을 낮추지 않는다. 다른 프로젝트는 Dashboard에 표시된 해당 프로젝트의 pooler 주소를 사용한다. [연결 방식 안내](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL 안내](https://supabase.com/docs/guides/platform/ssl-enforcement)

전용 `NOLOGIN` 함수 역할 생성·소유권 이전 권한, ICU collation과 hash 함수 존재를 확인한다. 그다음 아래 migration을 순서대로 적용한다. 적용 권한 오류를 해결하려고 authenticated/anon의 테이블 쓰기나 private schema 접근을 열지 않는다.

1. [workspace validation](../supabase/migrations/202609070001_workspace_validation.sql)
2. [account workspaces](../supabase/migrations/202609070002_account_workspaces.sql)
3. [hosted request identity compatibility](../supabase/migrations/202609080001_workspace_request_identity.sql)
4. [workspace v4 protocol cutover](../supabase/migrations/202609080002_workspace_v4.sql)

세 번째 migration은 hosted `postgres`가 관리형 `auth` schema의 `USAGE`를 전용 함수 역할에 위임할 수 없는 환경을 지원한다. 전용 역할은 PostgREST가 인증한 요청 claim에서 UID를 읽으며, authenticated의 본인 행 SELECT는 기존 `auth.uid()` 정책을 유지한다. anon/authenticated에게 private helper 실행이나 직접 테이블 쓰기를 허용하지 않는다.

이 migration은 기존 브라우저 원본을 읽거나 지우지 않는다. 계정별 workspace는 최초 사용자 선택 전까지 생성하지 않는다. 성공 receipt는 최소 7일 보관하며 현재 자동 정리는 없다. 보관량을 관찰한 뒤 오래된 receipt만 정리하는 운영 작업을 별도로 등록한다.

네 번째 migration은 v3 행 전체를 검증하고 정확한 before-image를 `private.workspace_schema_backups`에 보관한 뒤 `schema_version`만 4로 바꾼다. payload·revision·timestamps·receipt는 유지한다. 테이블 소유 운영자와 기존 제약 이름을 먼저 확인하며 손상된 행 또는 중간 실패는 전부 rollback한다. before-image는 강제 RLS와 계정 삭제 cascade를 사용하고 클라이언트·service_role·RPC 역할에는 접근을 주지 않는다. 안정화 후 별도 운영 판단 전에는 자동 삭제하거나 복원하지 않는다.

v4 앱은 여섯 RPC 모두 필수 `p_schema_version: 4`로 호출한다. 구 signature는 제거하므로 v3 앱의 쓰기는 차단된다. 새 앱과 DB를 같은 rollout에서 맞추고, 장애 때 구 writable 앱으로 되돌리지 않는다. 새 계정 캐시 `isf-account-workspace-v2`는 구 v1 캐시의 미전송 요청을 자동 replay하지 않으며 복구 원문과 기존 브라우저 원본을 보존한다. 명시적 로그아웃만 같은 계정의 두 캐시 세대를 지운다.

## 2. 임시 로그인과 Google 전환

### 2.1. 임시 이메일·비밀번호 로그인 — 2026-09-08 승인

Google 설정 전 운영 대상 계정은 `okho04@gmail.com`이다. 앱의 로그인 화면과 세션 만료 후 재로그인 화면에서 이메일·비밀번호 폼을 사용한다. 폼은 실제 `signInWithPassword` 세션을 발급받으며 기존 `auth.users.id`·RLS·workspace 저장 계약을 따른다. Google 인증을 완료한 것으로 표시하거나 회원가입·계정 자동 생성을 수행하지 않는다. [Supabase 비밀번호 로그인 안내](https://supabase.com/docs/guides/auth/passwords)

대상 계정은 실제 Supabase Auth 사용자로 생성됐고 비밀번호 로그인과 사용자 조회가 성공했다. Google provider identity나 임의 JWT를 만들지 않았다. 사용자의 금융 데이터는 작성하지 않았다.

후속 계정 준비의 기본 경로는 다음 관리자 API다.

1. 관리자 권한으로 대상 이메일의 기존 사용자를 확인한다. 기존 사용자가 있으면 해당 UID와 workspace를 보존하며 비밀번호를 설정한다. 사용자를 삭제·재생성하지 않는다.
2. 신규 사용자일 때만 관리자 `auth.admin.createUser`에 대상 이메일, 비밀번호와 `email_confirm: true`를 지정한다. 기존 계정의 비밀번호 설정에는 `auth.admin.updateUserById`를 사용한다. 이 작업은 신뢰할 수 있는 관리자 환경에서 수행하고 관리자 키를 정적 앱에 넣지 않는다. [createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser), [updateUserById](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid)
3. 임시 비밀번호는 사용자 요청에 따라 `admin`을 포함한 입력하기 쉬운 긴 조합으로 준비한다. 실제 값은 문서·소스·공개 빌드 변수·브라우저 저장소에 기록하지 않고 로그인 폼에서 직접 입력한다. 전역 이메일 확인 설정을 끄거나 공개 회원가입을 추가할 필요는 없다.
4. 1절의 DB 사전 확인·migration 적용 후 실제 비밀번호 로그인, 같은 계정의 두 브라우저 조회·저장과 로그아웃·만료 후 재로그인을 확인한다. 계정 생성만으로 workspace 행을 만들지 않으며 최초 가져오기/새 시작은 사용자 선택을 유지한다.

이번 운영 적용은 사용자가 제공한 DB 권한만 있고 Auth Admin API용 secret/service-role key가 없어, 현재 `auth.users`·`auth.identities` 컬럼과 생성 컬럼·trigger·기존 이메일 유무를 먼저 확인한 일회성 transaction으로 계정을 준비했다. 확인한 Auth schema migration은 `20260625000000`이며 bcrypt 비밀번호 hash와 email identity를 저장했다. 평문 비밀번호는 바인딩된 작업 입력으로만 사용했고 파일에 남기지 않았다. 이 경로는 버전 의존적인 운영 예외이며 일반적인 계정 생성 API나 앱 runtime으로 재사용하지 않는다. 기존 계정을 삭제·재생성하거나 전역 이메일 확인을 끄지 않았다. [운영 적용 기록](superpowers/evidence/2026-09-08-supabase-live-setup.md), [Auth identity 모델](https://supabase.com/docs/guides/auth/identities)

### 2.2. Google 설정과 계정 유지

2026-09-10 Google Cloud 프로젝트 `isf-jinhoops`의 Web OAuth 클라이언트를 운영 Supabase에 연결했다. 로그인·재인증 화면은 Google 진입점을 먼저 제공하고 기존 이메일 로그인은 유지한다. Google 테스트 사용자에는 `okho04@gmail.com` 한 명을 등록했다. Google 콘솔의 앱 게시가 브랜딩 설정 미완료로 비활성화되어 있으므로, 이를 전체 Google 사용자 공개 완료로 간주하지 않는다. 동의 화면에는 현재 Supabase 프로젝트 도메인이 표시된다.

[Supabase 공식 Google 로그인 안내](https://supabase.com/docs/guides/auth/social-login/auth-google)에 따라 Google Web OAuth Client를 만들고 Client ID/Secret을 Supabase Google provider 설정에 등록한다. Client Secret은 브라우저 환경변수가 아니다.

| 설정 위치 | 값 |
| --- | --- |
| Google Authorized JavaScript origin | `https://jinhoops.github.io` |
| Google Authorized redirect URI | `https://fqongmuyfmxjqmefekbg.supabase.co/auth/v1/callback` |
| Supabase Site URL | `https://jinhoops.github.io/IndividualSavingsFlowUI/apps/main/` |
| Supabase redirect allowlist | `https://jinhoops.github.io/IndividualSavingsFlowUI/apps/auth/callback/` |
| 개발용 redirect allowlist | `http://localhost:5173/IndividualSavingsFlowUI/apps/auth/callback/` |

별도 개발 포트를 사용하면 그 정확한 URL만 추가한다. Google callback과 앱 callback을 혼동하지 않으며 운영 wildcard는 사용하지 않는다. PKCE verifier가 저장된 동일 브라우저/origin에서 왕복해야 한다.

임시 로그인에서 Google로 전환할 때는 동일한 확인된 이메일을 사용한다. Supabase의 자동 identity linking으로 기존 계정 연결이 예상되지만, 실제 Google 로그인 전후 `auth.users.id`와 기존 workspace가 같은지 확인해야 전환 완료로 판단한다. 기존 사용자나 workspace를 지우고 다시 만들지 않는다. Google 전환 검증 후 임시 비밀번호 교체를 운영 후속 작업으로 수행한다. 2026-09-10 연결 작업에서는 기존 비밀번호를 조회·변경하지 않았다. 로그인 폼 제거만으로 서버의 비밀번호 인증이 없어졌다고 간주하지 않는다. [Supabase identity linking 안내](https://supabase.com/docs/guides/auth/auth-identity-linking)

## 3. 정적 빌드 환경변수

로컬 `.env.local`은 [.env.example](../.env.example)을 참고한다. GitHub repository 또는 `github-pages` environment의 Variables에는 다음 공개 값만 등록한다.

- `VITE_SUPABASE_URL`: `https://fqongmuyfmxjqmefekbg.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY`: 프로젝트의 `sb_publishable_...` 공개 키

publishable key는 [공개 클라이언트용 키](https://supabase.com/docs/guides/getting-started/api-keys)다. 계정 권한은 서버의 JWT 검증·RLS·RPC가 강제한다. `.github/workflows/deploy.yml`은 이 두 값을 build 단계에만 전달한다. 값이 누락되거나 비밀 키 형식이면 빌드가 실패한다.

`npx vite build`는 버전을 바꾸지 않는 산출물 검증이고, `npm run build`는 기존 프로젝트 규칙대로 버전 파일을 갱신한다. callback은 `dist/apps/auth/callback/index.html`로 만들어지며 별도 서버 rewrite는 필요 없다. 서비스워커는 Auth/Data API와 code가 붙은 callback navigation을 runtime cache하지 않는다.

## 4. 재현 가능한 로컬 검증

```bash
npm run check
npm run test:unit
npm run test:e2e -- --reporter=list
node scripts/test-workspace-db.mjs
node scripts/test-account-pwa.mjs
```

DB 스크립트는 Docker의 일회용 PostgreSQL 17 컨테이너만 사용하고 종료 시 해당 컨테이너를 정리한다. 운영 연결 문자열을 받지 않는다. TypeScript/SQL의 동일한 170개 fixture와 v3→v4 원자적 이전·구 RPC 차단·RLS·동시성·중복 receipt·rollback·계정 삭제 cascade를 검증한다. PWA 스크립트는 일회용 정적 production build를 16437 포트에서 띄워 실제 서비스워커의 캐시 제외와 오프라인 Main을 검증한다. 현재 결과와 제한은 [v4 통합 기록](superpowers/evidence/2026-09-08-supabase-workspace-v4-integration.md)을 따른다.

E2E의 `cloud` 프로젝트는 실제 production entry와 Supabase SDK를 사용하되 HTTP 경계를 테스트 서버 fixture로 대체한다. `chromium`은 기존 제품 계산/UI/로컬 원본 호환성을 검증하는 테스트 전용 entry다. production에 인증 우회 설정은 없다. Node 25 이상에서 jsdom 저장소와 충돌하면 단위 테스트 앞에 `NODE_OPTIONS=--no-experimental-webstorage`를 지정한다. 임시 로그인 당시 기록과 최종 v4 전체 회귀 결과는 구분하며, 최신 결과는 [v4 통합 기록](superpowers/evidence/2026-09-08-supabase-workspace-v4-integration.md)을 따른다.

## 5. 운영 rollout 확인

운영 DB·계정 준비와 Pages 배포는 적용했다. 2026-09-10 Google 테스트 계정의 실제 연결도 확인했다. 아래 이력과 남은 운영 항목을 구분하며, 일반 사용자용 Google 공개 설정과 임시 비밀번호 교체의 다음 담당자는 프로젝트 운영자다.

- [x] 운영 DB 사전 점검, v4까지 네 migration 적용과 원본 hash/이력 일치.
- [x] v4 required protocol·구 RPC 차단, fixed/sweep 저장·reload와 Journey Main-only 저장 및 두 브라우저 동기화.
- [x] 실제 두 사용자 세션과 anon으로 본인 행 조회, 타인 행 비노출, 직접 INSERT/UPDATE/DELETE 및 익명 RPC 금지.
- [x] 여섯 저장 RPC, stale revision 충돌, 같은 mutation 재시도, 동시 저장의 한 건 성공·한 건 충돌과 invalid rollback.
- [x] 두 독립 Chromium 브라우저 문맥의 같은 테스트 계정으로 실제 앱 저장·focus 갱신·reload 및 네 제품 진입.
- [x] 실제 대상 계정의 비밀번호 폼 로그인, 최초 계획 선택·이메일 표시와 로그아웃. 2026-09-08 당시 대상 계정의 금융 workspace는 없었고 테스트 계정·workspace·receipt는 정리했다. 2026-09-10 Google 연결에서는 이후 사용자가 저장한 workspace를 보존했다.
- [ ] 실제 원격 세션 만료 후 재인증, 30초 polling과 다중 탭 로그아웃의 운영 배포 검증. 해당 흐름의 로컬 fixture E2E와 실제 원격 검증을 혼동하지 않는다.
- [x] Google provider 설정·정확한 callback allowlist와 등록한 테스트 계정의 실제 왕복, 이메일 로그인 전후 동일 UID·workspace 유지.
- [ ] 일반 Google 사용자 공개를 위한 브랜딩 설정 완료·앱 게시와 임시 비밀번호 교체.
- [ ] 실제 운영 OAuth verifier 유실/재시도 검증. 정상 왕복과 오류 경로의 검증 범위를 구분한다.
- [x] GitHub Pages 공개 변수 등록·배포와 운영 URL에서 네 앱의 base 직접 진입·새로고침.

기존 데이터는 자동 업로드하지 않는다. 처음 가져오기/새 시작을 선택하고, 서버가 이미 있으면 백업 후 전체 교체를 명시적으로 확인한다. 장애 시 계정 편집을 중지하고 서버 백업·미전송 복구 파일을 제공한다. 기존 로컬 writable 배포로 무조건 되돌려 두 원본을 만들지 않는다.

정상 백업에는 서버 확정 workspace만 포함한다. 계정별 미전송 복구 기록은 탭별로 분리해 다른 탭의 조회가 덮어쓰지 않도록 하며, logout은 해당 계정의 모든 탭 기록을 명시적 확인 후 지운다. 원래의 비계정 브라우저 이전 원본은 남긴다.

## Workspace v5 지출 도우미 운영 적용

담당: 계정 저장·배포 운영자. 시작 문서는 [지출 도우미 설계](superpowers/specs/2026-09-10-main-expense-assistant-design.md)와 [202609100001 migration](../supabase/migrations/202609100001_workspace_v5_expense_assistant.sql)이다. 2026-09-10 운영 SQL Editor의 인증된 관리자 세션으로 적용했고 Pages 배포와 실제 계정 검증을 완료했다. 결과는 [v5 운영 기록](superpowers/evidence/2026-09-10-expense-assistant-production-rollout.md)을 따른다. 아래는 이번 적용 순서이며 이미 적용된 운영 DB에는 migration을 재실행하지 않는다.

1. 운영자 권한으로 대상 프로젝트·기존 migration 적용 상태와 백업을 확인한다. 현재 행은 모두 정상 workspace v4여야 한다. 아래 조회는 금융 payload를 출력하지 않는다.
2. 신규 migration 파일 전체를 하나의 트랜잭션으로 실행한다. 기존 migration은 다시 실행하지 않는다. 정상 v4 행을 검증하고 private before-image를 보관한 뒤 답변을 null로 추가한다. 기존 금액·다른 slice·revision·시각을 유지하며 실패하면 전체를 rollback한다.
3. protocol 5를 사용하는 이 브랜치의 frontend를 같은 변경 창에서 배포한다. DB 적용 이후 이전 protocol 쓰기는 차단되므로 기존 탭을 새로고침한다. frontend만 먼저 배포하면 v4 서버에 연결되지 않는다.
4. 실제 계정에서 중간 답변 저장 → 재접속/다른 브라우저 재개 → 합계 반영 → 직접 금액 수정 후 답변 재사용을 확인한다. 실제 계정 검증 결과를 별도 운영 증거로 기록한다.

```sql
-- 적용 전: v4만 존재하는지 확인
select schema_version, count(*) from public.user_workspaces group by schema_version;

-- 적용 후: v5 행과 v4 before-image 수 확인
select schema_version, count(*) from public.user_workspaces group by schema_version;
select schema_version, count(*) from private.workspace_schema_backups group by schema_version;
select to_regprocedure('public.save_expense_draft(jsonb,uuid,bigint,integer)'),
       to_regprocedure('public.apply_expense(jsonb,uuid,bigint,integer)');
```

v5 쓰기가 시작된 이후 v4 before-image를 그대로 복원하면 새 답변과 이후 금액 편집이 사라질 수 있다. 운영 rollback은 현재 v5 데이터 보존 및 새 writes와의 차이 검토를 먼저 수행한다. 이 작업은 운영 rollback 쿼리를 자동 실행하지 않는다.

로컬 증거: `node scripts/test-workspace-db.mjs`는 v5 before-image/rollback, 답변과 총액의 원자적 반영, 서버 합산·반올림, mutation 재시도·CAS·권한 격리를 검증한다. mock 인증 Playwright와 `node scripts/test-account-pwa.mjs`는 실제 운영 적용 증거를 대신하지 않는다.

## 2026-09-11 Main 초기화 RPC

`202609110001_main_setup_reset.sql`을 운영에 적용했다. schema v5를 유지하며 기존 행을 변경하지 않고 명시적 초기화만 별도 RPC로 허용한다. 일반 Main 저장은 계속 지출 도우미 내역을 보존한다. [통합 검증·원본 보관 기록](superpowers/evidence/2026-09-11-planning-release.md)을 따른다. 이미 적용된 운영 DB에 migration을 재실행하지 않는다.

## 2026-09-21 결과 이미지 공유 적용

**2026-09-22 갱신:** 운영 migration 두 개와 Edge Function 두 개를 적용하고 생성·열람·만료·실제 파일 삭제를 검증했다. 기본 48시간, 파일당 1,000,000B, 예약 상한 400,000,000B로 활성화했다. 정기 Cron 관찰과 배포 증거는 [운영 기록](superpowers/evidence/2026-09-22-result-card-storage-budget.md)을 따른다. 실제 48시간 경과 관찰은 서버 시각을 당긴 시험과 구분한다.

### 재현 가능한 적용 순서

1. 대상 프로젝트·migration 이력·전체 bucket 사용량을 확인하고 workspace를 비공개로 백업한다. [초기 migration](../supabase/migrations/202609210001_result_card_shares.sql) 뒤 [저장 예산 migration](../supabase/migrations/202609220001_result_card_storage_budget.sql)을 적용한다. 이미 기록된 migration을 재실행하지 않는다. 새 정책은 생성 비활성화 상태로 시작한다.
2. 기존 객체가 있으면 크기를 대조한다. `reconcile_result_card_storage()`는 Storage 메타데이터를 **읽기만** 하고 기존 공유의 누락된 크기를 채운다. 미확인 객체·크기 불일치는 생성 활성화를 막는다. 유효한 기존 1MB 초과 파일은 만료 전 보존한다.
3. `result-card-share`, `cleanup-result-card-shares`를 [설정](../supabase/config.toml)대로 배포한다. 전자는 익명 GET도 처리하므로 gateway JWT 검증을 끄되 POST 내부 JWT 인증을 유지한다. 후자는 전용 secret을 검사한다. 다른 함수의 gateway 설정을 변경하지 않는다.
4. Edge secret `RESULT_CARD_ALLOWED_ORIGINS=https://jinhoops.github.io`와 난수 `RESULT_CARD_CLEANUP_SECRET`을 설정한다. 같은 cleanup secret을 Vault의 `isf_result_card_cleanup_secret`, 프로젝트 URL을 `isf_result_card_project_url`에 등록한다. service key와 secret을 `VITE_*`, 정적 빌드, Git 또는 작업 로그에 넣지 않는다.
5. [Cron SQL](../supabase/operations/result-card-share-cron.sql)을 적용한다. 정리 5분, 사용량 대조 매일, 전용 작업 로그 7일 정리다. 일반 정리도 마지막 대조 후 23시간에 재검사한다. Vault 값이 없는 상태의 Cron 실패를 성공으로 기록하지 않는다.
6. cleanup과 inventory 성공, 시험 공유의 생성·익명 GET·private 직접 접근 거부·만료·Storage API 삭제를 확인한 뒤 `creation_enabled=true`로 바꾼다. 실제 Cron의 HTTP 응답과 `last_cleanup_success_at`을 함께 확인한다. `cron.job_run_details`의 성공은 HTTP 요청 발송 성공만 뜻할 수 있다.
7. workspace 행 수와 전체 행 해시가 적용 전과 같은지 비교한다. UI·RPC·모의 서버 시험과 실제 운영 증거를 별도로 기록한다.

### 정책 변경과 장애 대응

```sql
-- 새로 게시하는 링크만 24시간으로 변경; 기존 expires_at은 건드리지 않는다.
update public.result_card_share_policy set retention_hours = 24 where id = 1;
-- 생성만 중단; 기존 유효 링크 읽기와 cleanup은 계속한다.
update public.result_card_share_policy set creation_enabled = false where id = 1;
-- 용량·최근 정리/대조 시각 점검. 금액·종목 정보는 조회하지 않는다.
select capacity_bytes, retention_hours, creation_enabled, inventory_valid,
       last_cleanup_success_at, last_inventory_success_at
from public.result_card_share_policy where id = 1;
select state, count(*), sum(byte_size) as bytes
from public.result_card_shares group by state;
```

- 생성은 최근 cleanup 성공 15분 이내, inventory 성공 24시간 이내와 일치 상태를 요구한다. 파일당 1MB와 최근 24시간 계정당 20회 예약을 서버에서 검사한다. pending·만료·삭제 실패는 계속 용량에 포함한다.
- `deleting`이면서 `upload_settled_at`이 없는 예약은 자동 용량 반환을 하지 않는다. 신규 쓰기를 중지하고 진행 중 업로드 종료와 Storage 부재를 확인한 후 운영자가 정산한다. 기한 경과나 404 한 번만으로 반환하지 않는다.
- 파일은 **Storage API로만 삭제**한다. SQL로 `storage.objects`를 지우면 실제 파일을 잃어버린 메타데이터로 만들 수 있다. 삭제 완료 행은 최소 24시간 더 유지해 재시도·일일 quota를 보존한다.
- 공유 URL token은 fragment에만 두고 서버에는 hash만 저장한다. 이미지 응답은 no-store이며, 브라우저가 만든 blob URL은 교체·만료·종료 시 해제한다. 사용자가 저장했거나 메신저가 복제한 사본은 회수할 수 없다.
- 이미지 상한 400MB는 사용자 지정 운영 예산이다. Free DB 500MB와 Storage 한도는 별도 지표이며 전송량도 따로 관찰한다. 다른 bucket 사용량이 있으면 여유 100MB를 남기도록 이미지 예약 상한을 낮춘다.

상세 계약은 [설계](superpowers/specs/2026-09-22-result-card-storage-budget-design.md), 로컬·운영 검증 순서는 [실행 계획](superpowers/plans/2026-09-22-result-card-storage-budget.md)을 따른다.


## Portfolio Lounge — 2026-09-28

`202609280002_portfolio_lounge.sql`을 운영 프로젝트에 적용하고 migration 이력을 기록했다. 별도 `portfolio_publications` 테이블과 로그인 전용 RPC 네 개를 사용한다. 직접 테이블 접근·anon 실행·RPC 역할의 workspace 접근은 차단한다. 기존 workspace 5개의 적용 전후 전체 행 checksum은 같았다. 실제 사용자 포트폴리오는 검증용으로 게시하지 않았다.

- 로그인 사용자끼리 이름·비율만 공유하고 계정당 하나를 게시·갱신·삭제한다.
- allocation 최대 4KB·10개 대상, 전체 5,000행 상한. 이미지를 업로드하지 않으며 기존 이미지 Storage 예산과 보관 정책은 유지한다.
- 라운지 게시물은 삭제 시까지 유지하고 계정 삭제 시 cascade한다. schema v5·protocol 5·workspace 백업에 포함하지 않는다.
- 검증: `node scripts/test-workspace-db.mjs`에 권한·두 계정·payload·CAS·페이지·삭제·상한 회귀가 포함된다.
- [설계](superpowers/specs/2026-09-28-portfolio-lounge-design.md), [구현·배포 상태](superpowers/plans/2026-09-28-portfolio-lounge.md).

### 선택적 자산 규모

`202609280003_lounge_asset_band.sql`도 운영 적용했다. 정확한 초기 자산은 전송하지 않고 선택한 구간 코드/null만 `asset_band`에 저장한다. 기존 행은 기본 숨김이며 nullable 컬럼 외 원래 데이터의 checksum은 같았다.

- v2 조회·단건·게시 RPC 3개를 추가했다. 기존 RPC 4개도 유지해 열린 구버전의 읽기·갱신을 지원하며, 구버전 갱신은 선택된 구간을 보존한다.
- 새로운 RPC도 전용 역할·빈 search_path·로그인 필수와 FORCE RLS를 유지한다. anon 실행·authenticated 직접 조회/쓰기 차단을 운영에서 확인했다.
- 로컬 파일과 운영 migration 이력의 SQL digest는 `24c250f8391686389cf7c6bf41b695f4`로 일치한다.
- [선택적 자산 규모 계획·검증](superpowers/plans/2026-09-28-lounge-asset-band.md).

### 라운지 최초 닉네임 — 2026-09-28

`202609280004_lounge_nickname.sql`은 `lounge_profiles`·조회/등록 RPC·별명 없는 게시 RPC v3와 고정 닉네임 trigger를 추가한다. 운영 프로젝트에 migration과 이력을 한 트랜잭션으로 적용했으며 workspace 5개·게시물 1개의 전후 전체 행 checksum이 같았다. 프로필은 자동 등록하지 않았다. 권한·원본 일치·로컬 검증과 배포 결과는 [검증 증거](superpowers/evidence/2026-09-28-lounge-nickname.md)에 기록한다.

- 최초 등록은 계정당 한 번이며 영문 대소문자를 무시한 중복은 DB UNIQUE로 차단한다. 직접 테이블 접근은 차단하고 FORCE RLS·전용 역할·계정 삭제 cascade·5,000행 상한을 적용한다. 이후 변경 기능은 아래 48시간 제한 rollout을 따른다.
- 기존 게시물 별명은 migration 중 자동 등록하지 않는다. 사용자가 직접 확정할 때 기존 공유의 이름·version만 갱신한다.
- 구버전 읽기·삭제는 유지한다. 미등록 사용자의 구버전 게시·갱신은 차단되므로 최신 앱에서 닉네임을 설정해야 한다. 등록 후에는 구버전이 보낸 임의의 별명도 고정 닉네임으로 저장한다.
- workspace schema v5/protocol 5와 저장·백업 계약은 그대로다. 이미지 생성·보관 용량에는 영향이 없다.

### 라운지 닉네임 변경 · 48시간 제한

`202609280005_lounge_nickname_change.sql`은 기존 이름을 보존하면서 서버 변경시각·version을 추가하고 profile v2/변경 RPC를 제공한다. v1 등록·조회 응답은 유지한다. 최초 변경은 즉시 가능하며 실제 변경 성공부터 48시간 동안 다음 변경을 거부한다. 운영 migration과 이력 적용을 완료했으며 workspace 5개·게시물 1개·기존 프로필 값의 전후 checksum이 같았다. 권한·trigger·로컬/운영 SQL digest 일치를 확인했다. [변경 계획](superpowers/plans/2026-09-28-lounge-nickname-change.md)과 [검증 증거](superpowers/evidence/2026-09-28-lounge-nickname-change.md)에 기록한다.

- 고정 SQL·매개변수 RPC·정규화 전 입력 상한·allowlist·본인 claim·FORCE RLS·전용 owner/빈 search_path를 사용한다. RPC 역할은 profile의 nickname 컬럼만 UPDATE할 수 있고 시간/version은 trigger가 설정한다.
- 닉네임과 기존 본인 게시물 이름/version을 한 트랜잭션에서 바꾼다. 기존 게시물 날짜·비율·정확한 금액 비공개 정책·workspace는 유지한다.
- 기존 영구 변경 금지 trigger를 48시간 검사로 교체하며 등록 RPC는 변경 용도로 사용할 수 없다.

### 라운지 댓글·이모지 공감

`202609280006_lounge_community.sql`은 `lounge_comments`, `lounge_reactions`, private 활동 메타데이터와 로그인 전용 RPC 5개를 추가한다. 기존 publication/profile/workspace 행과 RPC를 변경하지 않는다. 운영 적용·배포 상태는 [검증 기록](superpowers/evidence/2026-09-28-lounge-community.md)을 따른다.

- 직접 테이블 접근·anon 실행을 차단하고 기존 `lounge_rpc_owner`/FORCE RLS/빈 search_path를 사용한다. 댓글·공감의 사용자와 시각은 서버에서 결정한다.
- 공감 8종·동일 계정/종류 한 번, 댓글 20개 keyset 페이지, 상태 지정/UUID 재시도, 본인 삭제·닉네임 join·cascade를 사용한다.
- 댓글 20,000개·공감 100,000행·요청 제한을 두고 DB 400MiB 이상에서는 신규 저장을 거부한다. 삭제와 무변경 재시도는 허용한다. Storage 이미지 정책과 별도이며 DB 전체 크기를 함께 관찰한다.


### 커뮤니티 답글·멘션·알림·탐색 확장 — 2026-09-28

migration 007~009와 알림 정리·15분 집계 job을 운영에 적용했다. 원본 workspace 8개·게시물 2개·프로필 2개·댓글 1개·공감 3개의 기존 값, SQL 이력 digest와 권한을 확인했다. 프런트 출시 및 검증 상태는 [대화 증거](superpowers/evidence/2026-09-28-community-conversation.md)·[탐색 증거](superpowers/evidence/2026-09-28-community-discovery.md)를 따른다. 아래는 재현 가능한 적용 순서이며 이미 적용한 migration은 다시 실행하지 않는다.

1. 운영 테이블의 원본 projection/digest와 DB 전체 크기, migration 007~009 미적용을 확인한다. 기존 자료를 비공개 백업하고 같은 트랜잭션에서 기존 열 전후 digest가 같음을 검사한다.
2. [007 대화](../supabase/migrations/202609280007_lounge_conversation.sql) → [008 탐색](../supabase/migrations/202609280008_lounge_discovery.sql) → [009 집계](../supabase/migrations/202609280009_lounge_ranking.sql)를 각각 이력과 함께 적용한다. 이미 기록된 버전을 재실행하지 않는다.
3. [알림 정리](../supabase/operations/lounge-notification-cleanup.sql), [집계 최초 실행·15분 cron](../supabase/operations/lounge-ranking-cron.sql)을 운영자 권한으로 적용한다. private maintenance 함수는 클라이언트에 열지 않는다. 알림 job은 매일 03:17 UTC, ranking job은 매 15분이다.
4. 기존 workspace/profile/publication/comment/reaction 값 보존·v1/v2 읽기·권한·첫 집계/cron 결과를 확인한 뒤 프런트를 배포한다. 운영에 테스트 댓글·공감을 만들지 않는다.
5. 정렬 장애 시 기존 세대를 읽고 명시적 최근 수정순 전환을 제공한다. 프런트 롤백은 이전 list/v1 API로 가능하며 대화/알림 데이터를 삭제하지 않는다.

알림은 30일/사용자 100개/전역 20,000개, 집계는 2세대/10,000행이다. 400MiB 신규 저장 guard와 이미지 Storage 별도 예산을 유지한다. 삭제 이후 DB 파일이 즉시 작아진다고 가정하지 않으며 전체 DB·테이블·인덱스 크기를 함께 관찰한다.

### 언급 후보와 개발자 본인 알림 테스트 — 2026-09-28

migration 010·011과 [대상 계정 등록 SQL](../supabase/operations/grant-lounge-developer.sql)을 운영에 적용했다. 확인된 기존 `okho04@gmail.com` 계정만 private 개발자 목록에 등록했으며 Auth 계정·workspace·공개 커뮤니티 데이터는 보존했다. 기존 v1 알림 RPC는 유지하고 새 프런트의 v2 RPC에서 본인 테스트를 합쳐 조회한다.

같은 migration을 재실행하지 않는다. 등록 SQL만 재실행할 때는 기존 테스트 상태를 보존한다. 본인 테스트는 개발자별 한 건 교체·10초 간격이며 다른 수신자나 공개 게시물을 생성하지 않는다. 전후 보존·권한 확인·프런트 배포·실제 계정 검증은 [후속 운영 기록](superpowers/evidence/2026-09-28-developer-notifications-portfolio-highlight.md)을 따른다.

## 2026-11-30 Google OAuth 공통화·공개 및 VoC migration

### 1. `jinhoOps` 공통 사이트 배포 및 GCP OAuth 프로덕션 게시

공유 Supabase 프로젝트(`olqdftjssrzqvcindekh.supabase.co`)의 Auth를 다른 정적 웹들과 함께 쓰기 위해 루트 허브·법적 고지 사이트를 배포하고 GCP `isf-jinhoops` 설정을 정리했다.

- **공통 정적 사이트(`jinhoOps/jinhoOps.github.io`):** `https://jinhoops.github.io/`(허브), `https://jinhoops.github.io/privacy/`(개인정보처리방침), `https://jinhoops.github.io/terms/`(이용약관)를 배포해 HTTP 200 응답을 확인했다. 기존 `https://jinhoops.github.io/IndividualSavingsFlowUI/`도 HTTP 200으로 정상 유지됨을 확인했다.
- **GCP 클라이언트:** 표시 이름을 `jinhoOps Web — Shared Supabase`로 바꾸고 일시정지된 구 프로젝트 리디렉션 URI(`https://fqongmuyfmxjqmefekbg.supabase.co/auth/v1/callback`)를 제거해 `https://olqdftjssrzqvcindekh.supabase.co/auth/v1/callback`만 유지했다. OAuth Client ID/Secret은 변경하지 않았다.
- **GCP 브랜딩:** 앱 이름을 `jinhoOps`로 바꾸고 홈페이지(`https://jinhoops.github.io/`), 개인정보처리방침(`/privacy/`), 서비스 약관(`/terms/`)을 등록했다. 구 승인 도메인(`fqongmuyfmxjqmefekbg.supabase.co`)을 제거했으며 앱 로고는 등록하지 않았다.
- **GCP 대상·인증 상태:** `앱 게시`를 실행해 게시 상태를 **`프로덕션 단계`**로 전환했고, 인증 센터에서 민감/제한 범위가 없어 별도 앱 인증이 불필요함을 확인했다.

### 2. 로그인 사용자 VoC migration (`202611300001_isf_voc_feedback.sql`)

- [202611300001_isf_voc_feedback.sql](../supabase/migrations/202611300001_isf_voc_feedback.sql)은 `individualsavingflow.voc_feedback` 테이블, 본인 행 전용 RLS 역할 `isf_voc_rpc_owner`, 전역 5,000행 상한 확인 전용 `created_at` 읽기 역할 `isf_voc_count_owner`, 그리고 `get_my_voc_feedback()` / `submit_voc_feedback(text[], text)` RPC를 추가한다.
- **로컬 Docker 검증:** `node scripts/test-workspace-db.mjs`에서 `verify-voc-db.mjs`로 기존 `user_workspaces` 무변경, `valid_voc_needs` TS/SQL 일치, 두 계정 격리, `anon`/직접 테이블 접근 차단, cascade 삭제, 전역 5,000행 상한과 advisory lock을 검증했다.
- **운영 DB 적용 상태:** 2026-11-30 사용자 승인 후 `olqdftjssrzqvcindekh` SQL Editor에서 한 번 실행했다. 실행 전 테이블·두 역할 부재를 확인했고, 실행 후 두 함수 존재, 두 역할의 `NOLOGIN NOINHERIT NOBYPASSRLS`, FORCE RLS와 정책 4개, `anon`의 함수·테이블 접근 거부, `authenticated`의 두 RPC 실행만 허용, 역할의 schema CREATE 권한 회수를 확인했다. 기존 `user_workspaces` 9행의 내용 hash와 다른 schema의 테이블 목록은 실행 전후 같다. 공개 REST에서도 익명 RPC·테이블 조회가 `42501`로 거부된다. 실제 계정의 제출·수정은 아직 확인하지 않았다.
- **운영 적용 방법:** `supabase db push`를 절대 사용하지 말고, 공유 프로젝트(`olqdftjssrzqvcindekh`) SQL Editor에서 `supabase/migrations/202611300001_isf_voc_feedback.sql` 전체를 한 번 실행한다. 실행 전 `individualsavingflow.voc_feedback` 부재를 확인하고, 실행 후 `to_regprocedure('individualsavingflow.get_my_voc_feedback()')`, `to_regprocedure('individualsavingflow.submit_voc_feedback(text[], text)')`, 그리고 `isf_voc_rpc_owner`·`isf_voc_count_owner` 두 역할의 `rolcanlogin = false`·`rolbypassrls = false`와 `anon` 실행 거부를 확인한다.
