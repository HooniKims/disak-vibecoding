# REPORT 10/31 — Supabase 경고 메일 대응

작성: 2026-10-31 KST. 대상: `happy-ai-platform`, Supabase `happy-ai-chung` (`lugztjdlibhhsfqteacp`).

## 완료 상태

로컬 코드·SQL·운영 안내 작성과 검증을 완료했다. **운영 DB 적용, Worker 배포, 원격 secret 설정, 대시보드 설정 변경은 하지 않았다.** 학생 화면과 입장 순서는 변경하지 않았다.

- 하루 2회 anon 키로 읽기 RPC를 호출하는 `scheduled()`와 Cron 설정을 추가했다. 2026-11-15 00:00 KST부터 DB 요청은 자동 중단한다.
- anon SECURITY DEFINER 경고 7개 중 6개를 수정하는 SQL을 준비했다. 로그인 전 이름 선택에 필요한 `v3_roster` 1개는 유지했다.
- `auth_rls_initplan` 2개는 `auth.uid()`만 `(select auth.uid())`로 변경했다.
- `npm test`: **149개 통과, 실패 0, 건너뜀 0**. `npm run build`: **통과**. 격리 PostgreSQL에서 up/down SQL과 RLS·권한을 검증했다.

메일 본문을 확보하지 않았으므로 **메일 원인이 휴면 경고라는 것은 추정**이다. ACTIVE_HEALTHY·Free 상태는 브리프의 10/31 확인 결과를 인용했으며 이번 작업에서 운영 상태를 다시 조회하지 않았다.

## 입력 자료에서 바로잡은 수량

저장된 `supabase_1031/advisors_security.json` / `advisors_performance.json`을 기준으로 정리했다. 관측 시각은 각 항목의 2026-10-31 10:34 UTC 기록이다(비밀번호 경고에는 관측 시각 없음).

| 분류 | 브리프 | JSON 실제 | 처리 |
|---|---:|---:|---|
| anon SECURITY DEFINER | 7 | 7 WARN | 6 수정 준비, roster 1 수용 |
| authenticated SECURITY DEFINER | 18 | **17 WARN** | 17 모두 수용; 18번째 항목은 자료에 없음 |
| 익명 로그인 접근 정책 | 요약 1종 | **9 WARN** | 9개 테이블 정책 유지 |
| 유출 비밀번호 보호 | 1 | 1 WARN | Free에서는 보류; 설정 제안만 |
| RLS enabled/no policy | 3 | 3 INFO | 의도된 직접 접근 차단 유지 |
| auth_rls_initplan | 2 | 2 WARN | 2 수정 준비 |
| multiple_permissive_policies | 3 | 3 WARN | 3 수용 |
| unindexed_foreign_keys | 8 | **8 INFO** | 8 수용; 실제 심각도는 WARN 아님 |

이 스냅샷만 기준으로는 적용 후 security WARN 34→28, performance WARN 5→3을 기대한다. 이는 예상치이며 실제 재조회 결과가 아니다. authenticated 18개라는 브리프 수치와의 차이는 적용 후 재조회에서 확인한다.

## 휴면 대응 방식과 한계

`0 0,12 * * *` = 매일 UTC 00:00·12:00, **한국 09:00·21:00**. 한 번의 이벤트당 `GET /rest/v1/rpc/v3_keepalive` 1회만 실행한다. 기존 프런트엔드용 anon 키를 별도 Worker secret `SUPABASE_ANON_KEY`로 등록해야 한다. 키가 없으면 안전한 경고만 남기고 건너뛰며, service role로 대체하지 않는다.

RPC는 `SECURITY INVOKER`, `STABLE`, 빈 `search_path`로 선언하고 `pg_catalog.statement_timestamp()`만 반환한다. 학생 테이블 접근, 쓰기, 로그인, 계정 생성이 없다. `v3_classes`의 RLS 빈 배열 응답이 충분한 활동으로 집계되는지 공식 보장이 없어, DB에서 실행되는 읽기임을 응답 시각으로 확인할 수 있는 RPC를 선택했다. 이 RPC가 휴면 판정의 충분한 활동량으로 인정된다는 보장까지 확인한 것은 아니다.

[Supabase 공식 휴면 안내](https://supabase.com/docs/guides/platform/free-project-pausing)는 7일 동안 낮은 DB 활동이 있으면 Free 프로젝트가 정지될 수 있고, 보통 하루 소수 DB 요청으로 예방할 수 있다고 설명한다. 특정 RPC·정확한 요청 횟수에 대한 보장은 없으므로 이 작업은 휴면 가능성을 줄이는 조치다. 11/7·11/14 수업 전 프로젝트 상태와 실제 입장을 확인해야 한다. 유료 플랜 전환이나 비용 발생 작업은 하지 않았다.

[PostgREST 공식 문서](https://docs.postgrest.org/en/stable/references/api/functions.html#calling-with-get)에 따른 읽기 GET RPC이며, 마이그레이션에 `notify pgrst, 'reload schema'`를 포함했다. 요청은 10초 제한, 캐시 사용 금지, 리디렉션 거부, 자동 재시도 없음이다. 실패 시 상태 코드 또는 고정 문구만 로그에 기록하고 키·응답 본문·예외 원문을 기록하지 않는다. 성공 로그는 `[supabase-keepalive] ok`다.

2026-11-14 전체 수업일을 포함하고 **11/15 00:00 KST(11/14 15:00 UTC)**부터 네트워크 요청을 중단한다. 이후 Cron 이벤트 자체는 남으므로 `triggers.crons`를 빈 배열로 바꾸고 배포해 제거한다. [Cloudflare 공식 안내](https://developers.cloudflare.com/workers/configuration/cron-triggers/)상 Cron은 UTC 기준이며 변경 반영에는 최대 15분이 걸릴 수 있다.

## Security Advisor 항목별 처리

여기서 ‘고침’은 로컬 마이그레이션 작성 완료를 뜻하며 운영 반영을 뜻하지 않는다.

### anon 실행 경고 7개

| 함수 | 처리 | 근거 |
|---|---|---|
| `v3_edit_team_step` | 고침 — PUBLIC·anon EXECUTE 회수 | 로그인 후 잠금·공유 작업 RPC가 사용하는 편집 권한 helper. 로그인 전 직접 호출 없음. |
| `v3_is_staff` | 고침 — PUBLIC·anon EXECUTE 회수 | authenticated RLS와 수업 운영 RPC가 사용하는 교직원 helper. authenticated 실행 유지. |
| `v3_is_teacher` | 고침 — PUBLIC·anon EXECUTE 회수 | authenticated RLS와 교사 작업 RPC의 권한 helper. authenticated 실행 유지. |
| `v3_my_class` | 고침 — PUBLIC·anon EXECUTE 회수 | Live 초기 복구에서 getSession() 결과가 있을 때만 호출. 학생·교사 RLS/RPC 내부에서도 사용. |
| `v3_my_student` | 고침 — PUBLIC·anon EXECUTE 회수 | 로그인 후 학생 범위·저장 RPC 및 RLS helper. 로그인 전 호출 없음. |
| `v3_my_team` | 고침 — PUBLIC·anon EXECUTE 회수 | 로그인 후 팀 범위 RLS/RPC helper. 로그인 전 호출 없음. |
| `v3_roster` | 받아들임 | Live.tsx onFind → adapter.roster()가 익명 로그인 전에 실행됨. 이름 선택 뒤 adapter.enter()에서 signInAnonymously()를 호출하므로 입장 흐름 보존에 필요. |

권한은 `anon`뿐 아니라 `PUBLIC`에서도 회수하고 `authenticated`, `service_role`에는 명시적으로 부여한다. PostgreSQL에서 PUBLIC 실행 권한이 남아 있으면 anon만 회수해도 실행 가능하기 때문이다. [PostgreSQL GRANT](https://www.postgresql.org/docs/current/sql-grant.html)

`src/v3/Live.tsx`, `src/v3/supabase.ts`, `src/v3/live-source.ts`와 스키마·기존 마이그레이션의 RPC/RLS를 확인했다. roster의 기존 반 코드·기간 검사와 기존 공개 범위는 유지하며, 학생에게 새 인증 단계나 제한을 추가하지 않았다.

### authenticated 실행 경고 — JSON의 17개 모두 받아들임

익명 로그인 이후 학생의 DB 역할은 authenticated다. SECURITY DEFINER 함수는 기존 RLS 우회가 필요한 내부 작업을 수행하며 기존 사용자·반·역할 검사에 의존한다. 이번 조치는 전체 보안 재감사를 의미하지 않는다.

| 함수 | 처리 | 유지 이유 |
|---|---|---|
| `v3_approve_book` | 받아들임 | 학생 본인 기록장 승인·수정 |
| `v3_claim_lock` | 받아들임 | 담당 학생의 팀 편집 잠금 |
| `v3_delete_student_records` | 받아들임 | 교사 권한 검사 뒤 학생 기록 정리 |
| `v3_edit_team_step` | 받아들임 | 학생 편집 역할 검사 helper |
| `v3_enter` | 받아들임 | 익명 로그인 후 반 코드와 학생을 확인하는 입장 |
| `v3_hbm_add` | 받아들임 | 같은 반 참여 확인 후 HBM 활동 |
| `v3_is_staff` | 받아들임 | RLS 및 교직원 RPC의 권한 검사 helper |
| `v3_is_teacher` | 받아들임 | RLS 및 교사 전용 RPC의 권한 검사 helper |
| `v3_my_class` | 받아들임 | 세션·수업 기간으로 반 범위 산정 |
| `v3_my_student` | 받아들임 | 세션의 본인 학생 산정 |
| `v3_my_team` | 받아들임 | 학생 팀 범위 산정 |
| `v3_release_device` | 받아들임 | 교직원 권한 범위에서 기기 연결 해제 |
| `v3_resolve_comment` | 받아들임 | 본인에게 온 의견 반영 |
| `v3_room_publish` | 받아들임 | 교직원 권한 확인 후 수업 장면 변경 |
| `v3_roster` | 받아들임 | 로그인된 재입장에서도 이름 목록 조회 필요 |
| `v3_save_workspace` | 받아들임 | 학생·반·종류별 권한 확인 후 공유·개인 작업 저장 |
| `v3_team_like` | 받아들임 | 같은 반의 공개된 팀에 반응 저장 |

### 익명 로그인 정책·RLS 잠금·비밀번호 보호

| Advisor 항목 | 대상 | 처리 | 이유 |
|---|---|---|---|
| `rls_enabled_no_policy` INFO | `v3_classes` | 받아들임 | 반 코드 해시·접근 기간의 직접 조회 차단; checked RPC/helper에서 사용. |
| `rls_enabled_no_policy` INFO | `v3_hbm_taps` | 받아들임 | 직접 접근 차단; HBM RPC 내부 처리. |
| `rls_enabled_no_policy` INFO | `v3_workbook_budget` | 받아들임 | 직접 접근 차단; service_role 전용 예산 RPC 내부 처리. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_books` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_entries` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_locks` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_publication` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_room` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_sessions` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_staff` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_students` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_allow_anonymous_sign_ins` WARN | `v3_workspace` | 받아들임 | 학생의 익명 로그인 세션(authenticated)에 기존 RLS 허용. 로그인 기능·정책 유지. |
| `auth_leaked_password_protection` WARN | Auth | 받아들임(현 Free 플랜), 설정 제안 | 학생은 비밀번호를 사용하지 않는다. 유출 비밀번호 보호는 Pro 이상 제공이므로 이 경고만을 위해 업그레이드하지 않는다. |

유출 비밀번호 보호의 **제안값은 ON(true), Pro 이상에서 사용 가능한 경우**다. 현재 Free에서는 OFF를 유지·수용한다. 교사 비밀번호 계정에는 도움이 되지만 학생 입장에 별도 단계를 추가할 필요는 없다. Claude가 플랜과 대시보드 옵션을 확인해 판단할 사안이며 이번 작업에서는 값을 변경하지 않았다. [Supabase 비밀번호 보안](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)

## Performance Advisor 항목별 처리

| 항목 | 대상 | 처리 | 이유 |
|---|---|---|---|
| `unindexed_foreign_keys` INFO | `v3_entries_class_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_locks_student_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_sessions_student_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_staff_class_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_students_class_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_workspace_class_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_workspace_student_id_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `unindexed_foreign_keys` INFO | `v3_workspace_target_student_fkey` | 받아들임 | 30명·2회 수업 데이터 규모와 짧은 운영 기간을 고려해 인덱스 추가 보류. |
| `auth_rls_initplan` WARN | `v3_staff.staff_self` | 고침 | `auth.uid()`만 `(select auth.uid())`로 감쌈. 역할·명령·나머지 조건 동일. |
| `auth_rls_initplan` WARN | `v3_sessions.sessions_read` | 고침 | `auth.uid()`만 `(select auth.uid())`로 감쌈. 역할·명령·나머지 조건 동일. |
| `multiple_permissive_policies` WARN | `v3_books` (books_read / books_write) | 받아들임 | 30명 단기 수업에서 중복 SELECT 정책 평가의 영향은 작을 것으로 판단. 기존 읽기/쓰기 권한 분리 유지. |
| `multiple_permissive_policies` WARN | `v3_publication` (publication_read / publication_write) | 받아들임 | 30명 단기 수업에서 중복 SELECT 정책 평가의 영향은 작을 것으로 판단. 기존 읽기/쓰기 권한 분리 유지. |
| `multiple_permissive_policies` WARN | `v3_students` (students_read / students_staff) | 받아들임 | 30명 단기 수업에서 중복 SELECT 정책 평가의 영향은 작을 것으로 판단. 기존 읽기/쓰기 권한 분리 유지. |

`(select auth.uid())`는 요청 내 동일 UID를 문장 단위 initPlan으로 평가하게 하는 공식 권장 방식이다. [Supabase RLS 성능 안내](https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select)

중복 정책·FK 인덱스는 운영 EXPLAIN/추가 부하시험 없이 규모를 근거로 수용했다. ‘영향 없음’을 실측으로 증명한 것은 아니다. 대상 또는 데이터가 늘거나 지연이 나타나면 별도 검토한다.

## 바꾼 파일

아래 경로는 작업 공간 기준이다.

| 파일 | 내용 |
|---|---|
| `happy-ai-platform/worker/index.ts` | anon 키 환경 타입, 읽기 함수, scheduled 핸들러, 종료일·타임아웃·안전한 로그 |
| `happy-ai-platform/wrangler.jsonc` | 하루 2회 Cron |
| `happy-ai-platform/README.md` | 키 연결·적용 순서·종료/롤백·휴면 보장의 한계 |
| `happy-ai-platform/supabase/migrations/20261031_advisor.sql` | helper 6개 ACL, RLS 2개 최적화, 읽기 RPC, 스키마 캐시 갱신 |
| `happy-ai-platform/supabase/migrations/20261031_advisor_down.sql` | RPC 제거, 기존 정책·유효 실행 권한 복원 |
| `happy-ai-platform/tests/supabase-keepalive.test.ts` | 정기 읽기·실패·비밀 값 비노출·종료 경계 회귀 검사 4개 |
| `보낼자료/만들기/supabase_1031/verify_migration.mjs` | 격리 DB의 forward/rollback·ACL·RLS 동등성 검증 스크립트 |
| `보낼자료/만들기/supabase_1031/*_results.log`, `worker_check.log` | 테스트·빌드·DB 검증·Worker 번들 확인 기록 |
| `보낼자료/만들기/REPORT_1031_supabase_warn.md` | 이 보고서 |

`npm run build`로 로컬 `happy-ai-platform/dist/`도 재생성했다. 기존 Advisor JSON, `src/`, 기존 SQL, `package.json`·lockfile은 변경하지 않았다. 현재 작업 폴더에 Git 저장소가 없어 커밋은 만들지 않았다.

## 테스트 결과와 범위

| 검증 | 결과 | 기록 |
|---|---|---|
| `npm test` | 149/149 통과; 기존 테스트 포함 | [test_results.log](supabase_1031/test_results.log) |
| `npm run build` | tsc 및 Vite 빌드 성공, 473 modules | [build_results.log](supabase_1031/build_results.log) |
| 격리 PostgreSQL forward/down 실행 | 6 helper anon 권한 차단·복구, authenticated/service 유지, roster ACL 유지 | [migration_results.log](supabase_1031/migration_results.log) |
| RLS 결과 동등성 | 서로 다른 반 학생 2명·교사 2명·외부 사용자·UID 없음의 조회 결과 동일; 데이터 무변경 | 같은 DB 기록 |
| 읽기 RPC | anon + read-only transaction에서 시각 반환, invoker/stable 확인 | 같은 DB 기록 |
| Worker 번들·Cron JSONC | esbuild 번들 성공, 하루 두 번 Cron 파싱 확인 | [worker_check.log](supabase_1031/worker_check.log) |

신규 회귀 검사는 1회 GET/anon 키 사용, 서비스 키 미사용, 10초 제한, 누락 설정 시 호출 안 함, 종료 직전·정각·이후 및 지연 이벤트, HTTP 실패·네트워크 예외·잘못된 응답의 안전한 로그를 확인한다.

빌드에 500 kB 초과 청크 경고가 남아 있다(메인 청크 약 1.52 MB). 빌드 실패는 아니며 이번 변경은 프런트엔드 번들을 수정하지 않았다. npm의 기존 `store-dir` 설정 경고도 기록됐다.

DB 검증은 임시 경로에만 설치한 **PGlite 0.5.13**, Node v26.8.2에서 실행했다. 로컬 스키마의 실제 helper·정책을 읽어 최소 fixture를 구성했다. 운영 Supabase·PostgREST·실제 Auth·bcrypt roster 호출·Cloudflare Cron은 실행하지 않았다. 테스트는 운영 구조/ACL의 현재 상태를 증명하지 않으며, 실제 입장·실제 정기 실행 확인은 적용 후 필요하다. 검증 도구는 앱 의존성에 추가하지 않았다.

재현: 임시 디렉터리에 `@electric-sql/pglite@0.5.13`을 설치한 뒤 작업 공간에서 아래 형태로 실행한다.

```sh
node 보낼자료/만들기/supabase_1031/verify_migration.mjs happy-ai-platform /절대/임시경로/node_modules/@electric-sql/pglite/dist/index.js
```

## Claude가 할 순서 — 마이그레이션 → 배포 → Cron 확인 → Advisor 재조회

1. **마이그레이션 적용.** 프로젝트 ID·활성 상태를 확인하고 현재 6개 함수 ACL과 `staff_self`, `sessions_read` 정의를 보관한다. 이 SQL은 저장된 스키마를 기준으로 하므로 현재 정책에 추가 조건이 있으면 그대로 덮어쓰지 말고 그 조건을 보존하면서 UID 표현식만 바꾼다. `20261031_advisor.sql` **한 파일만** SQL Editor 등으로 적용한다. `_down.sql`이 같은 migrations 폴더에 있으므로 파일 일괄 실행이나 무검토 `supabase db push`는 피한다. 트랜잭션 전체가 성공해야 한다. 이미 생성된 RPC가 있으면 중복 실행이므로 먼저 적용 이력을 확인한다.
2. **Worker 설정과 배포.** 기존 프로젝트 anon 키를 Worker secret `SUPABASE_ANON_KEY`로 연결한다. 키를 채팅·보고서·명령 인자에 출력하지 않는다. `SUPABASE_URL`을 확인한다. `happy-ai-platform`에서 `npm test`, `npm run build` 후 기존 Worker `hy-ai`를 통상 절차로 배포한다. 프런트엔드 VITE 키만 있어서는 Cron이 동작하지 않는다.
3. **Cron 확인.** Cloudflare에서 `0 0,12 * * *`가 등록됐는지 확인한다. 반영에는 최대 15분이 걸릴 수 있으며 정기 실행 시각은 KST 09:00/21:00이다. 실행 로그에 `[supabase-keepalive] ok`가 있어야 한다. missing configuration은 키/URL, HTTP 404는 RPC 적용/스키마 캐시, HTTP 401/403은 키/권한을 확인한다. 오류를 삼키므로 Cron 상태가 성공인 것만으로 읽기 성공을 판정하지 않는다. 테스트 이벤트 기능이 있으면 1회 실행하고, 없으면 다음 정규 실행 로그를 확인한다. DB write나 익명 계정 생성으로 확인하지 않는다.
4. **Advisor 재조회.** security/performance를 다시 저장하고 6개 anon 경고와 2개 initplan 경고가 사라졌는지 확인한다. roster 1개, authenticated 17개(실제 재조회 수량 우선), 익명 접근 정책 9개, 비밀번호 1개, RLS no-policy INFO 3개, 중복 정책 WARN 3개·FK INFO 8개는 위 사유로 받아들인다. 새 keepalive는 invoker이므로 SECURITY DEFINER 경고를 추가하지 않아야 한다.
5. **수업 전 기존 입장 확인.** 로그아웃/새 브라우저에서 반 코드 → 이름 목록 → 이름 선택 → 기존 익명 로그인·입장이 유지되는지 확인한다. 교사 입장과 학생 기록 조회·저장도 기존 방식으로 확인한다. 11/7·11/14 수업 전에 프로젝트 활성 상태와 경고 메일 본문도 확인한다.
6. **11/14 수업 후 종료.** `triggers`를 `{"crons":[]}`로 바꿔 배포해 Cron을 제거한다. 이를 놓쳐도 11/15 00:00 KST부터 핸들러는 DB 요청을 하지 않는다. 이 자동 중단은 앱 폐쇄나 학생 데이터 삭제를 수행하지 않는다.

권한 확인용 읽기 SQL(키 불필요):

```sql
select signature,
  has_function_privilege('anon', signature, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', signature, 'EXECUTE') as authenticated_execute
from unnest(array[
  'public.v3_edit_team_step(integer)', 'public.v3_is_staff(uuid)',
  'public.v3_is_teacher(uuid)', 'public.v3_my_class()',
  'public.v3_my_student()', 'public.v3_my_team()', 'public.v3_roster(text)'
]) as f(signature);
-- 적용 후: 앞 6개 false/true, roster true/true 기대.

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname='public'
  and ((tablename='v3_staff' and policyname='staff_self')
    or (tablename='v3_sessions' and policyname='sessions_read'));
```

롤백이 필요하면 **먼저 Cron 제거를 반영하고** `20261031_advisor_down.sql`만 실행한다. 롤백은 기존 `auth.uid()` 정책과 PUBLIC·anon의 유효 실행 권한을 복원한다. 적용 전 ACL 배열과 바이트 단위로 같은 복원이 아니라는 점에 유의한다(authenticated/service_role의 명시 GRANT는 남음). 적용 전에 별도 권한 구성이 있었다면 보관한 ACL을 기준으로 맞춘다. 학생 데이터는 삭제하지 않는다.
