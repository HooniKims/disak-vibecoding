# 임시 저장소 구현 결과

2026-11-14. 구현·검사·로컬 시연 완료. 운영 서버 요청·업로드, NAS/Worker 배포, 새 키·환경 변수 등록은 하지 않았다.

## NAS에 올릴 파일

기존 student-sites 서버에 다음 런타임 파일을 함께 반영해야 한다. 기존 배포 방식으로 서버를 다시 시작하면 된다. 새 의존 패키지나 컨테이너는 없다.

| 파일 | 변경 |
| --- | --- |
| `student-sites/src/shared-db.js` | 새 파일. JSON 저장, slug별 처리 순서, 원자적 rename, 입력·용량 검사 |
| `student-sites/src/db-client.js` | 새 파일. `/_db.js`로 제공할 전역 db 도우미 |
| `student-sites/src/server.js` | 공개 저장소 API·관리자 API·도우미 라우트, 사이트 삭제 연동, 요청 제한 |
| `student-sites/src/autofix.js` | 도우미·저장소 API 경로를 파일 복구 대상에서 제외 |
| `student-sites/src/site-fix.js` | Solar 응답에서도 정확한 도우미 URL만 외부 스크립트 예외 허용 |

자료는 기존 데이터 볼륨의 `_store/<slug>.json`에 저장한다. 기존 볼륨 유지가 필요하다. 업로드 HTML이 없어도 저장소를 만들 수 있다.

NAS 관련 문서·검사 파일: `student-sites/README.md`, 새 `student-sites/test/shared-db.test.js`, `student-sites/test/site-fix.test.js`.

## 플랫폼 변경 파일

- `happy-ai-platform/worker/site-fix.ts`: 정확히 `https://alluser.kr/_db.js`인 script src만 허용하고 Solar 지시문에 도우미 사용 안내 추가. 다른 외부 script·fetch 차단 유지.
- `happy-ai-platform/src/v3/shared-store-help.ts`: 쉬운 안내 문구와 팀 주소를 반영한 복사 지시문.
- `happy-ai-platform/src/v3/SharedStoreHelp.tsx`: 접이식 선택 도움말, 복사 성공·실패 안내와 실패 시 직접 선택할 본문.
- `happy-ai-platform/src/v3/ChatGPTPrompt.tsx`: 4단계 부탁 글 아래 도움말 연결.
- `happy-ai-platform/tests/shared-store-help.test.ts`: 복사 지시문·주소·Worker 예외 검사.
- `happy-ai-platform/tests/v3-chatgpt-prompt.test.ts`: 새 자식 컴포넌트의 테스트 실행용 stub 추가. 기존 검증 조건은 유지.

## API

공개 API는 인증·쿠키 없이 CORS `*`. 성공·오류 모두 JSON UTF-8, no-store, nosniff. OPTIONS도 처리한다. 관리자 API는 기존 `X-Admin-Token`이 필요하다.

| 메서드·경로 | 입력·결과 |
| --- | --- |
| GET `/_api/db/<slug>` | 전체 `{키: 값}`, 새 저장소는 `{}` |
| GET `/_api/db/<slug>/<key>` | 값, 없으면 `null` |
| PUT `/_api/db/<slug>/<key>` | JSON 값을 통째로 저장하고 반환 |
| POST `/_api/db/<slug>/<key>` | 객체를 목록에 추가, 서버가 부여한 id·at 포함 객체 반환. 기존 값이 목록이 아니면 400 |
| PATCH `/_api/db/<slug>/<key>/<id>` | 객체 필드 병합 후 항목 반환. 기존 id·at 유지. 없는 항목 404 |
| DELETE `/_api/db/<slug>/<key>` | 키 삭제, `{ok:true}` |
| DELETE `/_api/db/<slug>/<key>/<id>` | 항목 삭제, `{ok:true}` |
| OPTIONS `/_api/db/...` | 허용 메서드·Content-Type CORS 안내 |
| GET `/_api/db-admin` | 관리자용 `[{slug,bytes,keys,items}]` |
| DELETE `/_api/db-admin/<slug>` | 관리자용 저장소 파일 삭제 |
| DELETE `/_api/sites/<slug>` | 기존 사이트 삭제와 함께 해당 저장소 삭제 |
| GET `/_db.js` | JavaScript 도우미. 공개 CORS, no-store, nosniff |

키 이름 한글·영문·숫자·-_ 1~40자, 100개까지. slug는 기존 검증 규칙 적용. 경로 탈출·중첩 프로토타입 오염 키·깨진 JSON·잘못된 UTF-8·과도한 깊이·큰 본문을 거부한다. IP당 1분 240회, 초과 시 429와 Retry-After. 값/요청 본문 20KiB, POST/PATCH는 서버 id·at까지 포함한 항목도 20KiB, slug 전체 1MiB, 목록 최근 500개.

목록은 POST를 누적하여 20KiB보다 커질 수 있고 전체 저장소 1MiB 한도를 적용한다. PUT으로 목록을 통째로 보낼 때는 요청 본문 20KiB 한도가 적용된다. UI의 KB/MB는 각각 1024/1024² 바이트 기준이다.

## 학생에게 복사되는 지시문 전문

로컬 플랫폼에 팀 주소 `https://alluser.kr/방명록예시/`를 넣고 실제 복사 버튼의 clipboard 호출을 함수 대체로 확인했다. 아래는 그 최종 결과다. 게시한 팀 주소가 없으면 `방명록예시` 대신 `정할주소이름`이 들어간다.

```text
이 페이지에서 여러 사람이 쓴 글이 함께 보이게 만들어 줘요.
HTML에 <script src="https://alluser.kr/_db.js"></script>를 먼저 넣어요.
db.use('방명록예시')로 함께 쓸 주소 이름을 정해요. '정할주소이름'이라면 내가 쓸 주소 이름으로 바꿔요.
db.watch를 제외한 아래 함수는 Promise를 돌려주니 await로 결과를 기다려요. db.watch는 멈출 때 쓸 함수를 바로 돌려줘요.
- db.add('글', {내용:'안녕'}): 목록에 추가하고 서버가 붙인 id와 at를 받아요.
- db.list('글'): 목록을 읽어요. 없으면 []예요.
- db.update('글', id, {좋아요:3}): 한 항목의 필드를 바꿔요.
- db.remove('글', id): 한 항목을 지워요. id를 생략하면 키 전체를 지워요.
- db.set('설정', {색:'빨강'}), db.get('설정'): 값을 저장하고 읽어요.
- const stop = db.watch('글', list => 그리기(list)): 3초마다 읽고 바뀌면 알려 줘요. 그만 볼 때 stop()을 호출해요.
localStorage나 다른 서버·Firebase는 쓰지 말아요. 이름·전화번호 같은 개인정보 칸은 만들지 말아요.
임시 저장소라 누구나 쓰고 지울 수 있음을 화면에 알려요. 저장된 글은 innerHTML 대신 textContent로 보여 줘요. 저장 실패도 짧게 알려요.
키 이름은 한글·영문·숫자·-·_ 1~40자, 한 번에 보내는 값은 20KB, 주소당 전체 1MB, 키 100개까지예요. 목록은 최근 500개를 남겨요.```

## 검사 결과

- `cd student-sites && npm test`: **92/92 통과**, 실패·건너뜀 0.
- `cd happy-ai-platform && npm run check`: **빌드 및 288/288 통과**, 실패·건너뜀 0.
- 각 API·JSON 헤더·CORS·관리자 인증·사이트 삭제 연동·재시작 후 읽기 검사.
- 동시 추가 20건 모두 보존, 500개 초과 시 오래된 항목 제거, 100키·20KiB·1MiB 한도와 실패 시 기존 자료 유지 검사.
- 잘못된 slug·키·본문·프로토타입 오염·분당 제한·초기화 검사.
- 도우미 다운로드·다른 출처 명시 slug·같은 출처 자동 추론·list·watch 변화 감지·중단 검사.
- autofix 상대/절대 도우미 및 API 예외, Worker·NAS exact URL 예외와 악성 외부 script/fetch 거부 검사.
- 최종 윤문 수정 후 두 전체 검사 다시 통과. 로그: `임시DB_확인자료/student-sites-test.log`, `platform-check.log`.

### 로컬 브라우저 시연

ego-browser 작업 공간 83에서 로컬 서버만 사용했다. Playwright와 window.print는 사용하지 않았다.

1. 첫 탭에서 글 추가 → 두 번째 탭에 자동 표시.
2. 두 번째 탭에서 글 추가 → 첫 번째 탭에서 두 글 확인.
3. 두 번째 탭에서 자기 글 삭제 → 첫 탭에서도 삭제 확인.
4. 첫 탭 새로고침 → 남은 첫 글이 유지되는 것 확인.
5. 로컬 플랫폼 4단계 도움말과 개인정보 안내, 팀 slug가 반영된 복사 본문·복사 완료 표시 확인.

캡처: `임시DB_확인자료/01-first-tab.png`, `02-second-tab-synced.png`, `03-both-messages.png`, `04-delete-and-reload.png`, `05-platform-help.png`.

예시 HTML: `임시DB_확인자료/방명록_예시.html`. 배포 후 그대로 쓸 수 있도록 production 도우미 URL과 `db.use('방명록예시')`를 넣었다. 글은 textContent로 표시하며 개인정보 입력 칸이 없다. 로컬 시연에서는 서버가 제공할 사본의 script src만 `/_db.js`로 바꿔 운영 접속을 피했다. 재현 스크립트는 `local-demo.mjs`, 실제 복사 본문은 `copied-prompt.txt`.

### 윤문 6종

humanize-korean, humanizer, korean-humanizer, korean-spell-check, review-ai-expressions, patina를 로컬 절차로 검토했다. 안내 14개와 서버 오류·복사 본문을 검토해 저장소 주소/직접 선택 안내, 공통 요청 오류, 자동 id·at 포함 용량, watch의 동기 반환 설명을 반영했다.

상세: `임시DB_확인자료/윤문/review.md` 및 로그. humanize 게이트는 통과했지만 Patina 추가 본문 분석에는 overGate 경고가 남아 있어 전체 윤문 무조건 통과로 보고하지 않는다. 외부 맞춤법 서비스·Patina CLI rewrite/verification은 실행하지 않았다. 기능 지시와 코드를 보존한 수동 검토 및 로컬 분석 결과다.

## 못 한 것·운영 시 고려할 점

- 운영/NAS 배포, 실제 NAS 디스크·프록시, 실제 Solar 호출, ChatGPT 미리보기 제품에서 실행은 확인하지 않았다. 로컬 브라우저와 단위 검사 범위다. NAS와 플랫폼/Worker 변경은 배포 담당자가 반영해야 한다.
- 공개 임시 저장소라 주소를 알면 누구나 읽고 쓰고 지울 수 있다. 사용자 요청에 따라 인증을 추가하지 않았다. UI·복사 본문·예시 화면에 개인정보 금지와 임시성 안내가 있다.
- 처리 순서는 **단일 Node 프로세스 안에서** 보장한다. 여러 프로세스가 같은 볼륨을 함께 쓰는 구성은 지원하지 않는다. 임시 파일→rename 방식이며 정전까지 보장하는 fsync 처리는 없다.
- PATCH는 필드 값 교체다. 두 클라이언트가 동시에 읽은 좋아요 수에 1씩 더해 보내면 하나가 덮일 수 있다. 원자적 증가 API는 이번 범위에 없다.
- 3초 watch는 탭당 분당 약 20회다. 교실처럼 같은 공인 IP를 쓰는 곳에서는 약 12개 탭만으로 240회 한도에 닿을 수 있다. 쓰기 요청도 같은 한도를 쓰므로 수업 규모에 맞춘 운영 판단이 필요하다. IP 카운터는 메모리이고 재시작 시 초기화된다.
- 자동 만료·전체 디스크 총량 제한은 없다. slug당 제한이며 관리자 목록·삭제로 정리한다. 사이트 삭제 후에도 누군가 같은 slug에 새 요청을 보내면 저장소를 다시 만들 수 있다(업로드 전 사용 허용 조건).
- 목록에 저장된 문자열은 API에서 HTML로 렌더링하지 않는다. 학생 앱 역시 textContent로 표시하도록 지시했다.
- Ego Lite 업데이트 알림을 확인했다. 작업 중 업그레이드는 실행하지 않았다.
