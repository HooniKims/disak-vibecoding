# BRIEF 11/7 — 학생이 자기 역할 고르기 (h보다 먼저)
선생님 요청: 학생이 기획·디자인·개발·발표를 직접 고름. 여러 개 가능, 해제 가능, 항상 1개 이상. 기존 역할(v3_students.role, '·' 구분)이 기본값.
DB: `supabase/migrations/20261107_student_pick_role.sql`의 RPC `v3_set_my_role(wanted text[]) returns text`(본인 행만, 1개 이상, 순서 정규화). **Claude가 선생님 승인 후 적용** — 적용 전엔 배포 금지, 코드·테스트까지만.
## 화면
- 팀 공간 왼쪽 '내 역할' 안내 근처에 체크 버튼 4개(aria-pressed). 현재 p.role(hasRole)로 초기 선택.
- 누르면 바로 RPC 호출. 마지막 하나를 끄려 하면 막고 '마지막 하나 끌 때' 문구. 성공 시 '저장 완료' 문구, 로컬 state의 내 role 즉시 갱신(역할 상자 굵게 표시도 갱신). 다른 학생·교사 화면은 기존 새로고침/폴링으로 반영(가능하면 people 재조회).
- /preview(로컬 소스)는 store action으로 같은 동작.
- 문구: `보낼자료/원고/_윤문작업/1107j/final.md` 그대로. 학생 흐름에 단계 추가 금지. 교사 화면 역할 표시는 그대로.
- 테스트(1개 이상 강제·중복·순서·초기값) → npm run check. 배포는 Claude가 DB 적용 알린 뒤.
