# 핸드오프 — SK하이닉스 해피 패밀리 AI 챌린지 (중등 1반) · 2026-11-15 정리

수업(11/7·11/14)은 모두 끝났다. 지금은 **수업 뒤 정리 단계**다. 이 문서는 현재 상태와 남은 일만 담는다. 날짜별 작업 기록 원문(11/7~11/14)은 `handoff_작업기록_1107-1114.md`에 옮겨 두었다. 키·비밀번호 값은 적지 않았다.

---

## 0. 늘 지킬 규칙

- 사용자 = 수업한 선생님. **답은 항상 한국어**(~해요/합니다체). 학생 화면 문구는 '~해요' 체.
- 큰 구현은 Herdr Codex에게 맡기고 Claude는 지시서·검토·확인·보고를 맡는다. "코덱스 시켜" = 이미 열린 Herdr Codex 창에 `HC_SESSION=default ~/.local/bin/hc send <터미널> "..."`. 긴 지시는 `_tasks/` 파일로 넘긴다. 터미널 ID는 매번 `~/.local/bin/herdr-app ls`로 확인한다.
  - **11/15 Codex 창**: 선생님은 "켜져 있던 프로세스만 끄라"고 했는데 Claude가 `hc kill`로 Codex 창(t1f·t1g)까지 닫아 버렸다. **Codex 창은 닫지 말고, 안에서 돌던 프로그램만 끈다.** 오른쪽 위·아래에 새 창 t2j·t2k를 열었지만 Codex가 `Operation not permitted`로 바로 꺼진다. 새 창을 띄우는 Herdr Core(`~/.local/share/herdr-core/active/Herdr Core.app`, 11/11 시작)에 외장 디스크 접근 권한이 없어서다(창에서 `ls` → `Operation not permitted`). 옛 창은 11/10부터 있던 옛 코어 아래에서 돌아서 괜찮았다. 해결하려면 선생님이 macOS 설정 > 개인정보 보호 및 보안 > 파일 및 폴더(또는 전체 디스크 접근 권한)에서 Herdr Core에 외장 디스크 접근을 허용해야 한다. 허용한 뒤 t2j·t2k에 `codex`를 입력해 켠다(`hc keys <t> c o d e x enter`). 코어 재시작은 선생님이 요청할 때만 한다.
  - 사용자의 Herdr 앱·core는 멈추거나 재시작하지 않는다.
- 브라우저는 **ego-browser(ego lite)만**. Playwright 금지. ego에서 `window.print()` 금지(인쇄 확인은 `Page.printToPDF`). ego lite 업데이트는 묻고 나서.
- 키는 `.env`/`.env.local`/키체인에만. **값을 화면·로그·파일에 출력하지 않는다.** NAS에 service role 키를 두지 않는다.
- 운영 DB 변경, 카톡 등 외부 전송은 직전 승인. 실제 학생 토큰 사용 금지. 반 코드는 운영 측 자료에 넣지 않는다.
- 보안은 가볍게(학생 흐름에 단계 추가 금지). Cloudflare는 무료로만.
- 배포하면 Claude가 직접 확인한 뒤 바로 보고한다.
- 문구 윤문 = **7종**(humanize-korean, korean-humanizer, review-ai-expressions, ai표현, korean-spell-check, patina, humanizer)을 Skill로 실제 실행.
- 학생 이름이 든 자료(`수업운영_가이드/이어하기_자료_1114/`, `수업운영_가이드/개인활동지_1114/`)는 **로컬 전용**. 외부로 보내거나 올리지 않는다.
- 9팀 = 테스트 계정. 그대로 둔다(혼자 모든 기능 가능해야 함).
- 교안·플랫폼 대화는 `이○○_SK하이닉스_자료/교안_제작_기록.md`에 이어서 기록("그만"까지).

---

## 1. 시스템 지도 (11/15 기준)

| 구성 | 위치 / 주소 | 현재 상태 |
|---|---|---|
| 수업 플랫폼 | `happy-ai-platform/` → Worker **hy-ai**, https://hy.alluser.kr/classroom (학생), /teacher | **운영 버전 `45e3c1fc`**, `npm run check` 315 통과. 배포는 `npx wrangler deploy`(샌드박스 해제) |
| Supabase | 프로젝트 `lugztjdlibhhsfqteacp`, 반 `bb8f9f5d-4598-4270-bb48-77ffa2309f3a` | 실학생 23명(1~5팀 4명, 6팀 3명) + 9팀 테스트학생 = 24명. 읽기: `node scripts/_audit_db.mjs <out.json>` |
| 휴면 방지 Cron | hy-ai `triggers.crons` `0 0,12 * * *`(KST 09·21시), `worker/index.ts` `KEEPALIVE_UNTIL` | **2026-12-15 00:00 KST까지** 하루 2회 읽기. 그 뒤 핸들러는 멈추고 Cron 설정만 남음 |
| 학생 웹페이지 | NAS `student-sites` 컨테이너(코드 `student-sites/`), https://alluser.kr | 이미지 `9f79624c300a`. 업로드 https://alluser.kr/upload, 강사용 안내 https://alluser.kr/teacher |
| 발표 그림 | KV `DECK_IMG`, Workers AI flux-1-schnell | 무료 일일 한도(10,000 neurons) 소진 시 4006 → 다음 날 09:00 KST 회복 |

**비밀 값 위치**(값 출력 금지): `UPSTAGE_API_KEY` = `happy-ai-platform/.env`·Worker secret / 업로드 코드 = 키체인 `student-sites upload code` / 학생 사이트 관리자 토큰 = 키체인 `student-sites admin token` / Worker secret `SITE_FIX_CODE`, `SUPABASE_ANON_KEY`.

**NAS 배포 방법**: ego 기본 프로필에서 선생님이 `https://dsm.alluser.kr/` 로그인한 탭 → 페이지 안 fetch로 `SYNO.FileStation.Upload` → `SYNO.Docker.Project clean_stream` → `SYNO.Docker.Image delete` → `build_stream`. 프로젝트 id `f5d5e30b-b566-4e03-84d2-0df1e77b61c5`. 이 터미널은 LAN(192.168.x.x)에 직접 닿지 않는다.

**확인 요령**: 배포 버전 `npx wrangler deployments list` / 서버 로그 `timeout N npx wrangler tail hy-ai --format json`(**반드시 timeout을 붙인다** — 11/15에 이름 없이 하루 넘게 켜져 있던 tail을 껐다).

---

## 2. 수업 뒤 만든 것 (11/14 밤)

- **개인별 활동지**(로컬 전용) `수업운영_가이드/개인활동지_1114/`
  - `학생별/N팀_이름.pdf` 23개, `전체_인쇄용.pdf` 53쪽(9팀 제외), `견본_9팀.pdf`
  - 학생 원문은 그대로, 빈 '내 생각' 35칸만 Claude가 채움(근거: 팀 발표 자료·팀 기록·학생 1단계 불편). 어떤 칸을 채웠는지는 `채운칸.json`에만 있음. 윤문 7종 실행.
  - 플랫폼 디자인 적용(Paperlogy·Freesentation, 주황 #F47725), 학생이 고른 캐릭터 96px, 장난 의견 66개 뺌(`만들기/의견_빼기.json`).
  - 다시 만들기: `node 수업운영_가이드/개인활동지_1114/만들기/build.mjs --fills 수업운영_가이드/개인활동지_1114/채운칸.json && python3 수업운영_가이드/개인활동지_1114/만들기/validate.py`
- **휴면 방지 한 달 연장** 배포 hy-ai `45e3c1fc`(테스트 `tests/supabase-keepalive.test.ts` 함께 수정).
- **기록장 기능 설명**(선생님 질문에 답함): 선생님 화면 [1주차/2주차 기록장 만들기] → `/api/workbook` → gpt-4.1-mini가 맞춤법·요약·체크리스트를 만들어 `v3_books`에 upsert. 다시 누르면 학생 확인·수정을 덮어씀. 현재 `v3_books` 0건.

## 3. 11/15 정리한 것

- 하루 넘게 켜져 있던 개발용 프로그램 3개 종료: `wrangler tail hy-ai`, 로컬 vite(포트 4391), `npm run dev`(tsx server). 운영 사이트에는 영향 없음.
- Codex 창 t1f·t1g를 잘못 닫음(선생님 뜻은 프로세스만 종료). 새 창 t2j·t2k를 열었으나 외장 디스크 권한 문제로 Codex가 아직 안 켜짐 — 0절 참고.
- handoff.md를 지금 상태 중심으로 새로 정리, 옛 기록은 `handoff_작업기록_1107-1114.md`로 옮김.

---

## 4. 남은 일

**12월 중순에 꼭**
1. 12/15 뒤 휴면 방지를 더 유지할지 선생님께 묻는다. 끝낼 거면 `happy-ai-platform/wrangler.jsonc`의 `triggers.crons`를 `[]`로 바꿔 배포. 멈춘 뒤 7일 미사용이면 Supabase가 정지됨(대시보드에서 다시 켤 수 있음).

**선생님 결정이 필요한 것**
2. 교사 비밀번호 변경 제안.
3. Vercel hy-ai 삭제(승인은 받아 둠), Supabase 허용 목록 정리.
4. ego lite 업데이트(0.6.2.9) — 물어본 뒤.
5. 9팀 샘플(기록·발표 자료·`alluser.kr/준비물알리미`)과 업로드 서버의 시험용 페이지를 남길지.

**정리**
6. 임시 스크립트 삭제: `happy-ai-platform/scripts/_audit_db.mjs`, `_make_kits.ts`, `_apply_decks.mjs`. (활동지를 다시 만들 일이 없을 때. `_audit_db.mjs`는 DB 읽기에도 씀)
7. 임시 저장소 코드(`shared-db.js`, `db-client.js`, `SharedStoreHelp.tsx`)는 꺼진 채 남아 있음 — 지울지 검토.
8. 새 문구 윤문 미완분: 발표자료2·자동정리2·`ideasPreview`·`orderElsewhere` 등은 7종을 다 돌리지 않았다.

**알려진 문제(다음 수업에 다시 쓸 때)**
9. 한 학생이 여러 기기를 쓰면 옛 초안이 새 글을 덮을 수 있음(B), 저장 성공/재조회 실패 구분(D) — `_tasks/내기록고치기_원인.md`.
10. 코드로 만든 업로드 주소는 팀을 몰라 코드를 아는 누구나 덮어쓸 수 있음.
11. 발표 그림에 가끔 엉터리 영어 글자가 들어감.
12. 선생님 화면(발표 순서, 최종 발표 자료 표시, 다른 팀 그림 배치)은 Claude가 직접 못 봤다. ego의 'deck2 live check 9team'·'teacher guide check' 공간은 Default 프로필에서 테스트학생으로 로그인돼 있다(11/14 사고). 작업 공간을 쓰기 전에 프로필·로그인 상태부터 확인하고, 세션 토큰은 지우지 않는다.

---

## 5. 바로 쓸 답

- 학생 입장: https://hy.alluser.kr/classroom
- 웹페이지 올리기(로그인 없이): https://alluser.kr/upload (코드는 키체인)
- 올린 페이지: `https://alluser.kr/<주소>/`, 모아 보기: https://alluser.kr/
- 테스트 페이지 삭제: `curl -X DELETE -H "x-admin-token: $(security find-generic-password -s 'student-sites admin token' -w)" https://alluser.kr/_api/sites/<slug>`
