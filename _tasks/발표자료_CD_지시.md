# 발표 자료 C·D: 만들기 흐름, 팀 저장, 발표하기, PDF (Codex 작업)

루트: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/happy-ai-platform`
먼저 `../_tasks/발표자료_설계.md`, 목업 `../_tasks/발표자료_목업.html`, `../_tasks/발표자료_A_결과.md`, `../_tasks/발표자료_B_결과.md`를 읽는다.

## C. 만들기 흐름
1. **자리**: 팀 화면 6단계("우리 앱과 선택 보여 주기", step 5) 안에 카드 "발표 자료 만들기"를 넣는다. 새 부품 `src/v3/DeckMaker.tsx`. 목업처럼 ① 모양 고르기(10종 썸네일) ② [발표 자료 만들기] ③ 미리 보기(앞 장·다음 장, 아래 썸네일 줄)·[발표하기]·[PDF로 저장].
2. **만들기**: `source.deckAI()` 호출. 기다리는 동안 버튼을 막고 진행 문구를 보인다. `source:'fallback'`이면 "AI가 바빠서 우리 팀 글을 그대로 넣었어요. 글자를 눌러 고쳐요." 같은 안내. 400(팀 기록 없음)은 서버 문구를 그대로 보인다. 이미 만든 자료가 있으면 버튼은 [다시 만들기]가 되고, 누르면 "고친 글이 사라져요. 다시 만들까요?"를 한 번 묻는다.
3. **고치기**: 미리 보기에서 제목·줄을 눌러 고칠 수 있다(입력 칸으로 바꾸거나 contenteditable — 한글 입력 중 글자가 깨지지 않는 쪽으로). 고친 글도 설계의 길이 제한을 따른다(넘으면 저장 전에 알려 준다). 학생이 `|`를 직접 다루지 않게 한다: 고칠 때는 `|`를 뺀 글을 보여 주고, 고친 줄은 `|` 없이 저장한다(그 줄은 `keep-all`로만 줄이 바뀐다).
4. **팀 저장 (DB 스키마를 바꾸지 않는다)**: `v3_workspace`의 `kind:'shared'`, `step:6`, id `${classId}:team:${team}:6`, payload `{text:'',deck,template,by}`로 저장한다. step은 0~6까지 허용되고 앱은 0~5만 쓰므로 6이 비어 있다. 기존 팀 기록 저장(`case 'shared'`)과 같은 길(`claimLock(6)` → `saveWorkspace`)을 쓴다. `supabase/migrations`의 `v3_save_workspace`·`v3_edit_team_step`·`v3_claim_lock`(가장 최근 정의, `20261107_team_record_everyone.sql` 포함)을 읽고 **팀원 누구나 step 6을 저장할 수 있는지** 확인한다. 안 되면 코드를 우회하지 말고 멈춰서 보고한다(운영 DB 변경은 선생님 승인이 필요하다).
   - `payload.text`는 빈 문자열로 둔다. `live-state.ts`·`live-source.ts`가 shared를 `activities['teamN:6']`로 읽으므로, step 6이 생겨도 기존 화면(단계 목록, 모아 보기, 기록장, 이어 하기 txt, AI 도움의 팀 기록, 선생님 화면 집계)이 달라지지 않는지 코드를 찾아 확인하고, 필요하면 step 6을 건너뛰게 한다. deck은 `state.decks[team]={deck,template}`처럼 따로 싣는다.
   - 저장 시점: 만들기 직후, 템플릿 바꿀 때, 글 고친 뒤(입력을 멈추고 1초쯤 뒤 또는 칸을 벗어날 때). 팀원이 바꾸면 다른 팀원 화면에도 기존 실시간·폴링 방식으로 반영된다. 저장 실패 문구는 기존 팀 기록 저장과 같은 말투로.
5. **9팀 혼자**: 테스트학생(9팀) 한 명이 역할과 상관없이 만들기·고치기·저장·발표를 끝까지 할 수 있어야 한다(`classroom-config.ts`의 `soloTeam` 참고).
6. **선생님 화면**: 선생님이 프로젝터 컴퓨터에서 팀 발표 자료를 열 수 있게, 선생님 화면의 팀별 영역(학생별 웹페이지 링크가 있는 곳, `TeacherSiteLinks` 근처)에 [N팀 발표 자료 열기]를 둔다. 만든 자료가 없으면 "아직 만들지 않았어요." 선생님은 보기·발표만 하고 고치지 않는다.

## D. 발표하기와 PDF
1. **[발표하기]**: 전체 화면(`requestFullscreen`, 안 되면 창 가득 채우기)으로 한 장씩. →·스페이스·클릭은 다음 장, ←는 앞 장, Esc는 끝. 화면 구석에 작은 `n / 7`. 마지막 장의 주소는 눌러서 새 탭으로 열린다(그 클릭은 다음 장으로 넘기지 않는다).
2. **[PDF로 저장]**: `window.print()`. 인쇄용 CSS로 7장이 가로 16:9 한 쪽에 한 장씩, 배경 그림·색 포함(`print-color-adjust:exact`), 다른 화면 요소는 숨긴다. 기존 `@media print`(기록장 A4)와 부딪히지 않게 발표 자료를 인쇄할 때만 적용되게 한다(예: body class).
3. QR은 실제 주소로 만든다(B에서 넣은 것 확인).

## 테스트와 확인
- 단위 테스트: 저장 payload 만들기·읽기(`state.decks`), step 6이 기존 집계에 섞이지 않는지, 고친 글 길이 검사, 9팀 solo, 발표 키 처리 순수 함수.
- `npm run check` 통과.
- 로컬 미리보기 모드(`/preview/...`의 가짜 source)에서 `ego-browser`로 흐름 전체를 눌러 본다: 고르기 → 만들기(가짜 답) → 고치기 → 발표하기 → 인쇄 미리보기. 캡처는 `../_tasks/발표자료_CD/`. **운영 사이트·운영 DB에는 쓰지 않는다.** 실제 Solar 호출과 운영 확인은 Claude Code가 배포 뒤에 한다.

## 하지 말 것
- 배포, 운영 DB 쓰기·스키마 변경, `.env` 출력, 새 의존성, 학생 흐름에 승인·코드 같은 단계 추가.
- 기존 1~6단계 기록 칸과 버튼의 동작을 바꾸지 않는다.

## 보고 `../_tasks/발표자료_CD_결과.md`
바뀐 파일, step 6 저장 권한을 확인한 근거(함수 정의 인용), step 6을 건너뛰게 고친 곳 목록, 새 문구 목록, 캡처, 남은 문제.
끝나거나 막히면 `HC_SESSION=default ~/.local/bin/hc send t1d "발표자료 CD 끝: _tasks/발표자료_CD_결과.md"`.

---
## 변경 (11/13 밤, Claude Code): 팀 저장 방식 — C의 4번을 이것으로 바꾼다
shared step 6은 `v3_edit_team_step`이 0~5만 허용해 쓸 수 없다. **DB는 바꾸지 않는다.** 대신 학생마다 자기 행에 저장하고, 팀에서는 가장 최근 것을 쓴다.

- 저장: `kind:'activity'`, `step:0`, id `${내 학생 id}:deck`, payload `{deck,template,at}`. 캐릭터 저장(`case 'avatar'`: `work('activity',`${me.id}:avatar`,0,{avatar})`)과 같은 길이다. 잠금(`claimLock`)은 필요 없다. `v3_save_workspace`는 자기 행(같은 id, 같은 kind·step)만 고치게 하고 행의 team은 서버가 내 팀으로 넣는다(`supabase/v3-schema.sql` 77~93행). payload는 20,000바이트 이하여야 한다(deck은 훨씬 작다).
- 읽기: 같은 팀 행은 팀원과 선생님이 읽을 수 있다(`workspace_read` 정책). workspace 행 가운데 id가 `:deck`으로 끝나고 `payload.deck`이 `parseDeck`을 통과하는 것을 모아, **팀(row.team)별로 `updated_at`이 가장 늦은 한 개**를 `state.decks[team]={deck,template,by:student_id}`로 싣는다. 증분 읽기(`updated_at` 커서)에서도 최신이 유지되는지 확인한다.
- 팀원 A가 만든 뒤 B가 글을 고치면: B는 지금 보이는 팀 deck 전체를 고쳐서 **B 자신의 행**에 저장한다. 그러면 B의 것이 최신이 되어 팀 모두에게 보인다. 템플릿 바꾸기·다시 만들기도 같다. 두 사람이 동시에 고치면 나중에 저장한 쪽이 남는다(안내 문구는 넣지 않는다).
- 기존 `activity` 행을 읽는 코드(캐릭터 `:avatar`, 함께 쓰기 `:together`, 그 밖의 키)가 `:deck` 행을 다른 것으로 잘못 읽지 않는지 찾아 확인한다. 기록장·모아 보기·집계·이어 하기 txt·AI 도움이 읽는 자료에 deck 행이 섞이지 않아야 한다.
- `v3_mask_payload` 트리거가 저장할 때 전화번호·학교 이름·도로명 주소 꼴을 `[개인정보 가림]`으로 바꾼다. 읽을 때 `parseDeck`이 실패하면 그 행은 건너뛴다.
- 선생님 화면: 선생님은 반 전체 workspace를 읽으므로 같은 `state.decks[team]`으로 연다.
- 9팀(혼자)도 같은 방식으로 된다.
이 방식으로 C·D를 끝까지 진행한다. `_tasks/발표자료_CD_결과.md`의 중단 기록은 이 변경을 반영해 고쳐 쓴다.
