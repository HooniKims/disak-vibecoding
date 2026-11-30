# 학생 웹페이지용 임시 저장소(DB) 만들기 (Codex t1g 작업, 수업 중 급함)

루트: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩`
먼저 읽을 것: `student-sites/src/server.js`, `validation.js`, `autofix.js`, `README.md`, 플랫폼 `happy-ai-platform/src/v3/StudentSitesUpload.tsx`, `ChatGPTPrompt.tsx`, `worker/site-fix.ts`.

## 왜 하는가
선생님 요청(11/14 수업 중): "학생들이 DB가 필요한 작업을 하고 있다. 내 NAS로 임시 DB를 만들 수 있나?" 학생 앱(분실물 게시판, 투표, 고마운 말 쪽지 등)은 여러 사람이 쓴 것이 함께 보여야 하는데, 지금은 HTML 파일만 올라가서 새로 고침하면 사라지거나 내 컴퓨터에만 남는다. NAS의 student-sites 서버에 **주소 이름별 작은 저장소**를 붙인다. 새 서버·새 컨테이너·외부 DB는 만들지 않는다(지금 Node 서버 + NAS 볼륨의 JSON 파일).

## 만들 것
### 1. 서버 API (student-sites)
주소 이름(slug)마다 JSON 저장소 하나. 사이트 파일이 있는 데이터 폴더 아래 별도 자리(예: `<data>/_store/<slug>.json`)에 둔다. 쓰기는 임시 파일 → rename으로 안전하게, slug별로 순서대로 처리한다.
- `GET /_api/db/<slug>` → 전체 `{키: 값}`
- `GET /_api/db/<slug>/<key>` → 값(없으면 `null`)
- `PUT /_api/db/<slug>/<key>` (JSON 본문) → 값 통째로 저장
- `POST /_api/db/<slug>/<key>` (JSON 본문) → 그 키의 목록 끝에 항목 추가. 서버가 `id`(짧은 임의 문자열)와 `at`(시각)을 붙여 돌려준다. 키가 없으면 빈 목록에서 시작, 목록이 아니면 400.
- `PATCH /_api/db/<slug>/<key>/<id>` → 그 항목의 필드 일부 바꾸기(좋아요 수, 완료 표시 등)
- `DELETE /_api/db/<slug>/<key>` / `DELETE /_api/db/<slug>/<key>/<id>`
- 응답은 항상 `application/json; charset=utf-8`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`. 저장된 값은 절대 HTML로 내보내지 않는다.
- CORS: 모든 출처 허용(ChatGPT 미리보기 창과 내 컴퓨터에서 연 파일에서도 되게). 쿠키·인증은 쓰지 않는다. OPTIONS 처리.
- 인증·코드·승인 없음(보안은 가볍게가 이 수업의 원칙). 대신 한도: slug당 전체 1MB, 값 하나 20KB, 목록 하나 500개(넘으면 오래된 것부터 지움), 키 이름은 한글·영문·숫자·`-_` 1~40자, 키 100개, IP당 분당 240회. slug는 기존 `validateSlug` 규칙(예약어 제외). 아직 페이지를 올리지 않은 slug도 쓸 수 있다(ChatGPT에서 먼저 시험하므로).
- 관리자 삭제(`DELETE /_api/sites/<slug>`) 때 저장소도 함께 지운다. 관리자 토큰으로 `GET /_api/db-admin`(slug별 크기·항목 수 목록)과 `DELETE /_api/db-admin/<slug>`(저장소만 비우기)를 둔다.
- 경로 탈출, 프로토타입 오염(`__proto__` 등 키 거부), 거대한 본문, 깨진 JSON 방어. 기존 테스트를 약하게 만들지 않는다.

### 2. 학생이 쓰는 한 줄 도우미 `/_db.js`
서버가 `GET /_db.js`로 내주는 작은 스크립트(전역 `db`).
```html
<script src="https://alluser.kr/_db.js"></script>
<script>
  // alluser.kr/주소이름/ 에서 열면 주소 이름을 저절로 알아요. 다른 곳(ChatGPT 미리보기)에서는 db.use('주소이름')
  await db.add('글', {이름:'별', 내용:'안녕'});   // 목록에 추가 → {id, at, ...}
  const list = await db.list('글');               // 목록 읽기(없으면 [])
  await db.update('글', id, {좋아요: 3});          // 한 항목 고치기
  await db.remove('글', id);                      // 한 항목 지우기
  await db.set('설정', {색:'빨강'});  await db.get('설정');
  db.watch('글', list => 그리기(list));            // 3초마다 다시 읽어 바뀌면 알려 줌
</script>
```
- 주소 이름을 모를 때(다른 출처이고 `db.use`도 안 함)는 콘솔과 반환 오류에 쉬운 한국어로 알려 준다.
- 절대 주소(`https://alluser.kr/_db.js`)와 상대 주소(`/_db.js`) 둘 다 동작.

### 3. 자동 정리와 충돌하지 않게
- `autofix.js`: `/_db.js`, `https://alluser.kr/_db.js`, `/_api/db/...`는 "찾지 못한 파일"로 알리거나 고치지 않는다.
- `happy-ai-platform/worker/site-fix.ts`: Solar가 만든 HTML 검사에서 `https://alluser.kr/_db.js` 스크립트와 `db.` 호출은 허용한다(다른 외부 스크립트·fetch 금지는 유지). Solar 지시문에 "여럿이 함께 보는 자료 저장이 필요하면 이 도우미만 써요" 한 줄 추가.

### 4. 학생 안내 (플랫폼)
- 4단계 "AI에게 부탁할 글" 근처(`ChatGPTPrompt.tsx` 아래가 알맞음. 구조를 보고 더 나은 자리가 있으면 거기)에 접었다 펴는 상자 **"여러 사람이 쓴 글이 함께 보이게 하려면"**: 두세 줄 설명 + [ChatGPT에 붙일 글 복사하기] 버튼. 복사되는 글은 ChatGPT가 위 도우미를 정확히 쓰도록 하는 지시문이다(스크립트 주소, 함수 목록, `db.use('<내 주소 이름 또는 정할 이름>')`, "localStorage나 다른 서버·Firebase는 쓰지 마", "이름·전화번호 같은 개인정보 칸은 만들지 마"). 팀이 이미 올린 주소가 있으면 그 주소 이름을 넣어 준다.
- 학생 흐름에 필수 단계는 늘리지 않는다(필요한 팀만 펴서 쓰는 도움말).
- 화면 문구는 '~해요' 체. "DB"라는 말 대신 "함께 쓰는 저장소" 같은 쉬운 말. 윤문 6종 실행(못 돌린 것은 못 돌렸다고 적기).
- 저장소는 **임시**이고 누구나 쓰고 지울 수 있으니 개인정보를 적지 말라는 안내를 상자 안에 한 줄 넣는다.

## 지킬 것
- 운영 서버에 시험 요청·업로드를 하지 않는다. 배포(NAS, wrangler)하지 않는다. Claude Code가 한다. 키·코드 값 출력 금지. NAS에 새 키·환경 변수를 두지 않는다.
- `cd student-sites && npm test`, `cd happy-ai-platform && npm run check` 통과. 새 테스트: 각 API, 한도, 동시 추가 20건이 하나도 안 빠짐, 잘못된 키·slug·본문, 사이트 삭제 시 저장소 삭제, `_db.js` 내려받기, autofix 예외, site-fix 허용.
- 로컬에서 서버를 띄우고 ego-browser로 시연 페이지(짧은 방명록 HTML)를 두 탭에서 열어 한쪽에서 쓴 글이 다른 쪽에 보이는지 확인, 그림을 `_tasks/임시DB_확인자료/`에. 시연 HTML도 그 폴더에 `방명록_예시.html`로 남긴다(선생님이 학생에게 보여 줄 예시). Playwright 금지, `window.print()` 금지.

## 결과물
`_tasks/임시DB_결과.md`: 바뀐 파일(**NAS에 올릴 파일 목록 따로**), API 표, 학생에게 복사되는 지시문 전문, 검사 결과, 못 한 것·걱정되는 것. 끝나거나 막히면 `HC_SESSION=default ~/.local/bin/hc send t1d "임시DB 끝: _tasks/임시DB_결과.md"`.
