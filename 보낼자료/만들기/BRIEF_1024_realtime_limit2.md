# BRIEF 10/24 (2) — 학생 화면은 실시간 구독 대신 짧은 주기 조회로

## Claude 실측 (REPORT_1024_realtime_limit 수정 반영 후, 시험용 반 30명)
- 층 올리기는 해결: 학생 30명 모두 마지막 층 수 = 실제 층 수(1200), 프로젝터 1초 간격 10회 전송, 오류 0. (`보낼자료/만들기/load30/result-1024-d.json`)
- **새 문제:** 학생 30명이 1초 안에 `class-{id}` 채널(postgres_changes 7개 표)을 구독하면 Supabase가 `{:error, "Too many database timeouts"}` 시스템 메시지를 31번 보냄. 학생 19명만 "Subscribed to PostgreSQL", 11명 실패. 구독에 성공한 학생도 자기·팀 글 변경 알림을 대부분 못 받음(학생별 받은 알림 중앙값 0). 강사는 어떤 회차는 120/120, 어떤 회차는 0. 강사 혼자 구독하면 6/6회 정상. (`result-1024-f.json`의 `system`, `teacher-entries-rt.json`)
- 원인 추정: 무료 요금제 realtime `connection_pool: 2` — postgres_changes는 바뀐 행마다 구독자별 RLS 검사를 DB에서 하므로 구독자 수에 비례해 느려짐.

## 고칠 것
1. **학생 화면(live)은 postgres_changes를 구독하지 않는다.** 대신 화면이 보일 때(`document.visibilityState==='visible'`) **5초 주기 + 0~1초 무작위 지연**으로 필요한 표만 다시 읽는다. 숨겨진 탭은 30초 주기. 내 저장 직후와 탭이 다시 보일 때는 바로 한 번 읽는다. 느린 조회는 겹치지 않게.
   - 가능하면 `updated_at`이 있는 표(`v3_entries`, `v3_workspace`)는 마지막으로 본 시각 이후 것만 읽어 합친다(삭제는 기존 45~60초 전체 조회가 잡는다). 없는 표는 그대로 읽는다(작음).
   - 잠금(`v3_locks`)·공개(`v3_publication`)·팀 이동(`v3_students`)·기록장(`v3_books`)이 5초 안에 반영되는지 테스트로 확인.
2. **선생님 화면과 프로젝터는 지금처럼 postgres_changes 유지**(1~2대라 문제없음, 강사 단독 6/6 정상). 단, 선생님 화면도 구독이 'Too many database timeouts'·CHANNEL_ERROR·TIMED_OUT이면 5초 주기 조회로 바꿔 계속 보이게 한다(supabase-js `channel.on('system', …)`로 오류 감지).
3. 층 올리기 브로드캐스트(앞 수정)는 그대로. 학생은 브로드캐스트 채널 1개만 구독.
4. 예산: 30명 기준 REST 조회 수/초를 보고서에 계산(목표: 초당 40건 이하). 실시간 알림 수/초도 다시 계산.
5. 미리보기는 그대로. 기존 기능(누르는 느낌, 막힘 이유, 읽어 주기, 학생별 기록, 8팀) 깨지 않기.

## 지킬 것
- 고치기 전 파일을 `happy-ai-platform/.bak-1024-rt2/`에 복사. 배포·운영 DB 쓰기·마이그레이션·부하 시험 실행 금지(시험은 Claude가 한다). **로컬 `npm test`·`npm run build`는 돌려도 된다(운영 DB에 안 씀).**
- `scripts/load30/run.mjs`도 새 구조를 흉내 내게 고친다: 학생은 postgres_changes 없이 5초 조회 + 브로드캐스트, 강사는 postgres_changes. 학생별 '팀원이 저장한 글을 본 시각까지 걸린 시간'을 잰다(팀원 저장 → 다른 팀원 화면 반영 지연 p50/p95). 지금 있는 `system` 메시지 기록은 유지.

## 끝나면
`보낼자료/만들기/REPORT_1024_realtime_limit2.md`: 바꾼 것, 조회·알림 예산, 바꾼 파일, 테스트 수(실행 결과 포함).
