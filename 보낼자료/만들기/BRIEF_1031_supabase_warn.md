# BRIEF 10/31 — Supabase 경고 메일 대응 (가볍게)

사용자에게 Supabase 경고 메일이 왔다(Gmail 재로그인이 필요해 Claude가 본문은 못 읽음). 사용자 추측: "사용하지 않아서". 수업은 11/7·11/14, 그 뒤엔 닫는다. **보안은 가볍게**(학생 흐름에 단계·제한 추가 금지) 원칙 유지.

## 현재 상태 (Claude 확인, 10/31)
- 프로젝트 `happy-ai-chung`(lugztjdlibhhsfqteacp) Free 플랜, 상태 ACTIVE_HEALTHY.
- Advisor 결과 저장: `보낼자료/만들기/supabase_1031/advisors_security.json`, `advisors_performance.json`.
  - security: anon이 security definer 함수 7개 실행 가능(WARN), authenticated 실행 가능 18개(WARN, 학생이 익명 로그인=authenticated라 대부분 설계상 필요), 익명 로그인 허용(WARN, 설계), 유출 비밀번호 보호 꺼짐(WARN), RLS 켜짐+정책 없음 3개(INFO, 의도된 잠금).
  - performance: auth_rls_initplan 2, multiple_permissive_policies 3, unindexed_foreign_keys 8.

## 할 일
1. **휴면 일시정지 막기(가장 유력한 메일 원인).** Free 플랜은 7일간 활동이 적으면 일시정지된다. 11/14 수업 끝날 때까지 안 멈추게:
   - `worker/index.ts`에 `scheduled()` 핸들러 + `wrangler.jsonc`에 `triggers.crons`(하루 1~2회). anon 키로 가벼운 읽기 1번(예: `GET /rest/v1/v3_classes?select=id&limit=1` — RLS로 빈 배열이어도 DB 요청이므로 충분한지 확인, 아니면 무해한 읽기 RPC). 쓰기 금지. 실패해도 조용히 로그만.
   - 수업 끝나고 끌 수 있게 README에 끄는 법 적기.
2. **보안 advisor WARN 정리(필요한 것만).**
   - anon 실행 7개: 학생은 익명 로그인 뒤(authenticated) 호출한다. 앱 코드(`src/`)를 확인해 **로그인 전(anon)에 부르는 함수가 없으면** anon EXECUTE를 revoke. 로그인 전에 부르는 게 있으면 그대로 두고 이유를 적는다. RLS 정책 안에서 쓰이는 helper(`v3_is_staff` 등)는 authenticated 실행이 필요할 수 있으니 확인.
   - authenticated 18개·익명 로그인·RLS no-policy INFO는 설계상 '받아들임'으로 표에 적기.
   - 유출 비밀번호 보호: 대시보드 설정이라 Claude가 켤지 판단. 값만 제안.
3. **performance WARN**: `auth_rls_initplan` 2개는 `auth.uid()` → `(select auth.uid())`로 바꾸는 것만(동작 동일). 나머지는 수업 규모(30명)에서 영향 없으면 받아들임.
4. DB 변경은 `supabase/migrations/20261031_advisor.sql` + `_down.sql`로만. **운영에 적용·배포하지 않는다**(Claude가 적용·배포). 테스트(`npm test`)·빌드 통과.

## 끝나면
`보낼자료/만들기/REPORT_1031_supabase_warn.md`: advisor 항목별 처리(고침/받아들임+이유), 바꾼 파일, 테스트 결과, Claude가 할 순서(마이그레이션 적용 → 배포 → cron 확인 → advisor 재조회). 비밀 값 출력 금지.
