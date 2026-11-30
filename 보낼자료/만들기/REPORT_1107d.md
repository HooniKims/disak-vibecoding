# 1107d — 4단계 ChatGPT 부탁글

## 변경

기존4단계 다섯 칸과 복사 버튼만 수정했다. 새 단계·화면·저장 필드를 추가하지 않았다. 문구와 복사 틀은 `_윤문작업/1107d/final.md` 그대로다.

- 선택한1단계 팀 주제(`team{t}:0`)를 목적 칸에 우선 표시하고, 없으면2단계 팀 기록(`team{t}:1`) 사용. preview의 선택하지 않은 예시 주제는 선정 주제로 취급하지 않음.
- 화면 칸은3단계 팀 기록(`team{t}:2`). 제외할 것은2단계 기록에 ‘뺄 것’이 명시된 때만 해당 글을 사용. 그 외는 비움. 다른 팀 데이터나 개인 이름으로 추측하지 않음.
- 이미 작성된 칸은 보존. 초기 채움은 화면 값일 뿐 mount·복사로 저장하지 않음. 학생이 편집할 때만 기존 `fields` 배열의 편집값에 포함되며, 서버 저장은 기존 저장 버튼을 따름.
- 편집 중 직접 지운 칸을 다시 채우지 않음. 빠른 입력 직후 복사도 최신 값을 사용.
- 빈 항목 줄은 복사에서 제외. 다섯 칸이 모두 비면 승인된 경고. 기존 복사 실패 안내는 유지.

## 파일·검사

- `src/v3/chatgpt-prompt.ts`: 초기 표시/복사 틀과 최종 문구.
- `src/v3/ChatGPTPrompt.tsx`: 기존 details의 입력·복사 UI. 저장 부작용 없이 표시.
- `src/v3/Preview.tsx`: 기존 다섯 칸을 같은 위치에서 연결.
- `tests/v3-chatgpt-prompt.test.ts`: 주제 우선·fallback·팀 분리·명시된 제외 항목·기존값 무변경·최종 틀/문구 일치·빈항목/경고·표시/복사 시 미저장·빠른 편집 회귀.
- `npm run check`: **200/200 통과**(1107c1·1107e·최종nav순서포함).
- p6 `/preview`1366 실제clipboard→붙여넣기·최종틀/빈항목제외·빈칸경고/미복사·초기값미저장·기존글보호·저장회귀 통과.4→5→6단계ChatGPT상자개수1/0/0확인.

p2/p6는 실제 반 접속·DB 읽기/쓰기·SQL 실행을 하지 않았다. 학생 글은 건드리지 않았다. 공동기록 권한 DB 함수는 선생님 승인 후 Claude가 적용했다는 통지를 받고 프런트만 맞췄다.

## 1107e — 5·6단계 쉬운 말

`1107e/final.md`의 바뀐 문자열만 `src/v3/Shared.tsx`, `src/v3/store.ts`에 반영했다. ‘그대로’3항목은 유지. 단계번호, `test:{team}:{i}:{j}`·`test-result` 키, 여섯 칸 구조·보내기 동작은 변경하지 않았다.

교안·프로젝터 동일 문구 검색 결과, `scripts/pptx/generate_v3.py:150` 및`:180`에 ‘해 본 것 / 나와야 할 것 / 실제 나온 것’이 남아 있다. 지시에 따라 위치만 기록하고 고치지 않았다. `src/v3-motion-data.ts`, `src/V3Motion.tsx`, `content/*.ts`에는 변경 대상과 정확히 같은 문구가 없었다. 상세 목록은 `artifacts/chatgpt-prompt-1107d/1107e-unmodified-occurrences.json`.

p6가쉬운말문구/6칸빠른입력·2팀전달/수신·reload6칸보존을확인했다.

1107e 배포 버전: `375af24f-0965-44d2-a89e-adfa219a0e98` (1107c1/1107d/nav와동일묶음).

## 같은 배포의 추가 요청

- 1107c1:Claude의승인된DB함수적용완료통지후,팀공동기록을명단상본인팀원모두쓸수있게프런트권한제한해제. 역할은정리도움표시만. final공통/팀기록안내표시,기존1분잠금/저장키유지. 팀원아닌경우와다른기기잠금은차단. p6디자인2/4/6입력저장·왕복/reload보존 및 다른preview기기에서작성자안내/textarea·저장차단,저장후잠금해제/동기화통과.
- nav는게임·함께만들기→우리팀공간→모아보기→전시→책→질문→교사순서로변경. 입장후팀공간이동은유지. p6nav순서및새로고침진입팀공간확인.
- 단계전환시ChatGPT상자가남을수있는React키중복을피하도록prompt전용key사용. 새저장키가아니라화면컴포넌트식별키만변경.

## 배포·증거

배포 완료: `375af24f-0965-44d2-a89e-adfa219a0e98`. check200/200,p6전체검증통과. 완성5칸/부분빈칸의실제붙여넣기글은final틀과각각정확일치(`final_copy_match.json`). 공개정적JS/CSS2개로컬빌드바이트/해시일치. p6결과는`보낼자료/만들기/1107de_p6/RESULT.md`,검사로그/배포로그는`happy-ai-platform/artifacts/chatgpt-prompt-1107d/`에보관.

## 정리

실제 반·사이트에 새 데이터 없음. p6 로컬 preview 입력과 클립보드 검사용 글만 생성. 서버 데이터 정리 불필요.

## 1107f — 이야기 질문 자동 열림·내 답 저장

- `Preview.tsx`: 학생에게 새 chapter1~7 신호가 오면 질문 화면·해당 장으로 자동 이동하고 승인된 토스트 표시. 같은 장 유지/다음 박자/일시적인 heartbeat 누락에는 다시 끌어오지 않음. 학생 명단 준비 전에는 장을 소비하지 않고, 교사 화면은 자동 이동하지 않음. HBM의 기존 화면·참여 동작 유지.
- `V3Motion.tsx`의 `V3QuestionCard`: 학생 카드에 최종 안내·명시적 저장 버튼·선택 전 경고·저장 완료 표시. 선택+이유를 기존 `{choice,why}`로 함께 저장. 선택 즉시 저장과 이유blur 저장 유지. 늦은 이전 저장 성공이 새 입력까지 저장됐다고 표시하지 않게 현재 값과 대조. 프로젝터 질문 오버레이에는 학생 안내·명시 버튼 미노출.
- `src/v3/story-question.ts`: 최종5문구와 새 장 판정 공통 함수. 저장 키·DB·단계·화면 구조 변경 없음.
- `npm run check` **204/204 통과**. 기존 빠른 선택/이유 경합 회귀 유지, 새 장1회/신호누락/빈 선택/기존 payload/명시 저장/늦은 성공/preview reload/프로젝터 분리 검사 추가.
- p6 로컬 학생+프로젝터 두 창 검증 통과: mission→2장 자동 질문·토스트, 무선택 저장 경고·저장키0, 선택/이유 명시 저장, 게임으로 나간 뒤 같은 장 다음/14초 유지에도 재강제 없음, 새3장 자동 열림·reload 보존, 같은 장 재선택 뒤 팀 화면 유지.
- 4장 선택+blur 자동 저장, 5장 명시 버튼을 누르지 않은 선택 즉시 choice/빈why 저장도 확인. HBM 참여 시 게임 화면 유지/참여 상자 정상. 1366 겹침 없음. 프로젝터 안내·명시 버튼0개.
- 증거 `보낼자료/만들기/1107f_p6/RESULT.md`, `happy-ai-platform/artifacts/story-question-1107f/`. p6 검사 공간19 종료, 실제 반 접속·DB 읽기/쓰기 없음.

1107f 배포 버전: `8899f725-3a0f-4c17-92c5-7a6ffebfba45`; 공개 정적 JS/CSS2개가로컬빌드와바이트/해시일치. 로컬서버·p6검사공간종료.

## 1107g — 테스트학생에서 선생님 입장으로 돌아가기

- live의 테스트9팀 학생에게만 머리 부분 버튼 표시. 일반1~8팀·교사·미리보기에는 표시하지 않음.
- 승인된 확인 창에서 취소하면 변화 없음. 확인하면 `auth.signOut({scope:'local'})`→현재 반/테스트학생 ID와 정확히 일치하는 로컬·세션 draft/선택키 정리→`/classroom?teacher=1`. 이 쿼리면 기존 ‘선생님 입장’ details를 연다.
- 다른 학생/다른 반 키·무관키·기기키는 보존. `localStorage.clear()` 및 서버 학생/세션 행 삭제는 하지 않음. 로그아웃 실패 시 로컬키·이동 보존, 저장소 사용 불가여도 로그아웃 성공 뒤 교사 입장으로 이동.
- 파일: `src/v3/teacher-return.ts`, `TeacherReturnButton.tsx`, `Live.tsx`, `Preview.tsx`; mock fixture와 회귀 테스트.
- final.md2문구그대로반영. **check208/208 통과**. p6mock9팀1개/일반1~6·staff0개,confirm취소무변경,확인시local signOut1회/이동순서,본인키만정리·타학생/타반키보존,1366/390겹침·넘침없음확인.
- 실인증/실교사입장화면은접속하지않음. live=false9조합과teacher=1details열림은단위검사근거이며 실제 브라우저 실인증 확인과 구분. 실제 반/DB 접속·쓰기 없음.
- 증거 `보낼자료/만들기/1107g_p6/RESULT.md`, `happy-ai-platform/artifacts/teacher-return-1107g/`. p6space20종료.

1107g 배포 버전: `2e31aa71-e303-4541-8815-73f1d4af1742`. 공개 정적JS/CSS2개 로컬빌드와바이트/해시일치,13:25목표이전완료.

## 1107i — 품사 게임 링크 카드

‘게임·함께 만들기’ 카드 묶음 맨 앞에 품사 게임 카드1개 추가. `1107i/final.md` 제목·설명·버튼3문구 그대로, URL `https://hoonikims.github.io/korean-Gweohon/`, 새 탭 및 `rel="noopener noreferrer"`. preview/live가같은카드를사용하며다른흐름·DB·저장필드는변경하지않음. 기존CSP는외부탭이동을차단하지않아정책변경없음.

`npm run check`208/208. p6로컬mock1366최종문구/겹침·넘침없음,실새탭제목‘품사괴혼’/본문로드/opener=null확인. 증거`보낼자료/만들기/1107i_p6/RESULT.md`. 실제반접속없음.

1107i 배포 버전: `f68f5b46-c62a-4553-8d32-45009eba2086`. 공개정적JS/CSS2개로컬빌드일치. 배포후1107h재개.

## 1107j — 학생이 자기 역할 직접 고르기

- 팀 공간 왼쪽에 승인된4문구와 역할4개 체크 버튼(`aria-pressed`) 추가. 기존role을기본값으로읽고여러역할선택·해제가능,마지막1개해제는RPC호출전에차단.
- 중복제거·기획/디자인/개발/발표순서정규화,기존`·`구분role문자열유지. 저장중전체버튼잠금과동기busy ref로빠른중복호출차단.
- 실제소스는`v3_set_my_role({wanted:...})`만호출하고본인id외변경거부. 성공응답을본인메모리명단에즉시반영한뒤students재조회/변경알림. 교사·다른학생은기존realtime/polling으로반영. preview는local action만사용.
- Claude가승인후DB RPC적용완료를통지한뒤배포진행. p2는SQL실행/실제반쓰기테스트를하지않음.
- 파일:`RolePicker.tsx`,`student-role.ts`,`Preview.tsx`,`source.tsx`,`live-source.ts`,`supabase.ts`,`preview.css`및역할회귀테스트.
- check212/212. 최소1·중복·순서·초기복수값·본인RPC전용·다른학생보존·진행중중복클릭·성공즉시반영검사. p6최초기획/복수기획+개발/최후1개차단/strong갱신/저장reload/1366·390통과. 실제RPC/DB호출은mock으로검사.
- 증거:`보낼자료/만들기/1107j_p6/RESULT.md`,`happy-ai-platform/artifacts/student-role-1107j/`.

1107j 배포 버전: `ba6db2e2-8a77-48f0-99fe-932873c9ec1b`. 공개정적JS/CSS2개로컬빌드바이트/해시일치.

## 1107h 후속 CSS

오후 배포본 점검에서 발견된 chat/tools 하단 안내·로봇 겹침을 Claude가 CSS로 보정. 1차1280chat말풍선 교차가 남아 배포하지 않고 재조정했다. `max-height:800px` 보정 포함2차는1280/1366/1920×chat/tools6종 모두stage안/clip0/넘침0,chat1280말풍선-안내31px 확보. 문구·저장필드·DB변경없음. check212/212 및 공개정적JS/CSS2개 로컬빌드일치.

후속 CSS 배포 버전: `5e7ebf15-eb5a-4829-94a5-f56e9f62b95c`. 오후 점검 결과는 `REPORT_1107h.md`에 기존 배포본과 후속 해결 버전을 구분한다.


## 1107k — 같은 팀 학생별 웹페이지

- 팀 공간·우리 앱 전시에 같은 팀 학생별 아바타/이름/본인 표시/주소 목록 추가. 교사 팀 카드에는 ‘학생별 웹페이지’ 목록 추가. 승인된 `1107k/final.md` 5문구 그대로 반영.
- `siteUrls[studentId]`를 두 live 매핑과 preview 저장에 추가. 기존 `urls[team]` 대표 주소·전시·교사·기록장/PDF 경로는 유지. 기존 DB url 행과 저장 payload는 그대로이며 DB/서버 변경 없음. 예전 preview 데이터는 빈 학생별 목록으로 호환하고 업로더를 추측하지 않음.
- 신규 학생별 링크는 HTTPS만 허용하며 FreshSiteLink로 클릭 시 최신 ?v, 새 탭, noopener noreferrer 적용. 긴 주소 줄바꿈.
- check218/218 통과. live 매핑2곳·학생별 보존·기존 저장 payload·이전 preview 호환·팀 필터·비HTTPS 차단·최종 문구 단위검사 포함.
- p6 독립 preview에서 같은 팀2학생 주소 저장/수정/reload 보존, 다른 팀 제외, 교사 개별+대표 주소 보존, 비HTTPS 실UI 차단·실클릭 ?v/opener=null 통과. 팀/전시/교사 ×1366/390 총6종 넘침0. 실제 반 접속·DB/RPC 쓰기·업로드 서버 쓰기 없음.
- 증거: `1107k_p6/RESULT.md` 및 `happy-ai-platform/artifacts/team-sites-1107k/`. 공개 정적 JS/CSS 2개는 로컬 빌드와 바이트/해시 일치.

1107k 배포 버전: `6e32e286-5938-46ee-bf1b-259e8660ca52`.


## 1107l·1107m — Solar 빈칸 채우기와 단계별 AI 도움

- 4단계 부탁 글 상자를 처음 열 때 누가/누르면 두 칸이 비어 있고 다른 칸에 내용이 있으면 한 번 자동 요청. 수동 빈칸 채우기도 제공. 응답 대기 중 편집한 칸과 이미 쓴 칸은 보존하며 기존 개인 draft fields만 갱신.
- 각 단계 세 칸 아래 접는 AI 도움 상자에 질문·빠른 질문·텍스트 답 표시. 답을 학생 칸에 자동 입력하거나 별도로 저장하지 않음. 단계 전환 시 답 초기화.
- Worker `/api/prompt-fill`, `/api/ai-help` 공통으로 JWT 검증→본인 세션→학생 반/팀→반 사용 기한 확인. 서버가 반·팀·shared·단계0~2로 범위를 제한해 기록을 읽음. 반 명단 이름 및 전화/이메일/학교/도로명주소 가림. DB 쓰기/스키마 변경 없음.
- 요청 JSON 바이트·문자 길이 제한, Solar 15초 타임아웃, 응답 형식 검증. 학생당 fill30초/help20초, 두 API 합산 반당 분당30회 메모리 제한. isolate 간 전역 제한은 아님.
- 승인된 l/final 7줄 및 m/final 9줄 그대로. m은 추가 지시대로 최대5문장/350자, 질문 먼저/다른 소재 예시 한 줄/대신 완성 금지/금지어·장식 제한 시스템 지시, max_tokens300. 모델 답의 정확한 문장 수·말투는 생성 특성상 보장되지 않으며 학생이 참고 후 고침.
- 선생님 키 도착 신호 후 .env에서 stdout/파일 복제 없이 파이프로 Worker 비밀 값 연결 성공. 모델 solar-pro4는 Claude가 목록 확인. 가짜 기록 fill 실호출1회 JSON두칸80자 이내/finish stop 통과(응답 원문·키 저장 없음). Python 인증서 오류 후 curl로 확인. 실제 학생 토큰 사용 없음.
- check222/222: 팀 불일치·만료·무인증·키 없음503·300자제한·학생/반 쿼터·개인정보 가림·잘못된 AI응답·요청 중 입력 보존·자동1회 검사. p6 UI 최종 결과와 배포 버전은 아래 추가.

1107l·m 배포 버전: `19b1dba3-3bd5-4ecb-9ecf-14cd5f1c75af`. p6 l/m 최종 통과: 자동1회/수동 빈칸만/쓴 칸 및 저장 entries 보존, 빠른·직접 질문, 6단계×1366/390 총12종 및 l 열린 상자2종 넘침0, 단계 전환 답 초기화, preview API 요청0. 증거 `1107l_p6/`, `1107m_p6/`. 공개 정적 JS/CSS2개 로컬 빌드와 일치.


## 1107n — 내 단어로 문장 만들기

- 기존 AI 도움 상자 안에 final7줄 그대로 생성 버튼·결과3칸·칸별/전체 넣기 추가. 세 칸에 단어가 없으면 요청하지 않음. 생성만으로는 학생 칸을 바꾸지 않으며 기존 글이 있으면 확인 후 개인 draft만 갱신. 빈 결과 칸으로 학생 글을 지우지 않음. 내 기록 저장 버튼을 눌러야 기존 저장 경로로 기록됨. 새 저장 키·DB 변경 없음.
- `/api/ai-help` draft모드가 l/m의 본인 세션/반/팀 검증·개인정보 가림·학생20초/반분당30회 제한을 공유. 학생 세 칸·팀1~3기록·단계 도움말을 전달하며 JSON text/decision/reason 각120자 이내 검증, max_tokens300. 학생 단어를 살리고 기록에 없는 기능/사실을 만들지 않도록 지시.
- preview는 기존 수업 예시 문구를 재사용한 고정 결과, 서버 호출 없음. 실제 Solar는 가짜 기록1회만 호출해 finish stop/JSON세칸120자 이내 통과; 키·응답 원문 저장/출력 없음.
- 단위검사: 단어없음 무호출, JSON/길이 이상 실패, 생성 시 미삽입, 확인취소 보존, 칸별/전체넣기, 빈결과로 삭제방지, 가림/팀맥락, 답 HTML 이스케이프. 실제반 접근·DB쓰기 없음.

1107n `npm run check`226/226 통과. 서버·UI 단위검사 및 실제 Solar 가짜 기록 결과는 `happy-ai-platform/artifacts/ai-draft-1107n/`에 원문 없이 보존.

1107n 배포 버전: `7d2d7255-d8ab-45c6-a597-250e93ad8b3b`. p6 최종 통과: 빈칸차단·생성표시만·칸별/전체 확인취소 보존·확인 시 draft만 변경·명시저장 전 saved 불변/새키0·저장후 reload보존·1366/390 넘침0·기존 묻기 회귀 정상. 증거 `1107n_p6/RESULT.md`, `confirm_save.json`. 공개 정적 JS/CSS2개 로컬 빌드와 일치, 두 API의 무인증 요청401 확인(학생토큰/DB쓰기 없음).


## 1107o — 4단계 세 칸 먼저 채우기

- 4단계에서 본인 저장본과 현재 초안의 세 칸이 전부 비고 팀1~3단계 기록이 모두 있을 때만 자동1회. 부족 안내 및 성공·실패 안내는 final.md, preview 고정 예시는 final2.md 그대로.
- 응답 대기 중 학생이 작성하면 결과 적용 취소(입력 후 지운 경우도 보존). 저장본이 나중에 갱신되거나 팀 기록이 바뀐 경우도 이전 응답을 적용하지 않음. 개인 draft만 갱신하며 내 기록 저장 전 서버 저장 없음.
- `/api/ai-help` step4모드: 기존 본인/반/팀 검증·가림·팀기록 조회 재사용, 서버에서도 팀1~3단계 모두 존재·비어 있지 않음을 확인. text는 앞으로 부탁할 주제/화면/버튼, decision은 결과를 받으면 먼저 확인할 후보, reason은 팀기록에 근거한 이유로 요청. 아직 결과를 본 과거형 금지. 세 칸 모두 비어 있지 않은 JSON·각120자 이내 검증.
- l과 o는 같은 source 큐에서 순서대로 실행, 학생별 cooldown은 fill/step4로 분리. 반 전체 분당30회 합산 및 isolate 메모리 제한은 유지.
- check230/230: 팀 기록 하나라도 누락·저장본/초안 기존 글은 무호출, 자동1회/저장안함/대기중편집 보존/JSON실패/팀격리/l실패후o순차·quota분리. 실제Solar 가짜기록1회 JSON3칸120자/finish stop/미래형통과. 실제학생토큰·반쓰기 없음.

## 1107p — AI 도움 상자 테두리와 제목

- `.v3 details`보다 높은 `.v3 .v3-ai-help`로 여백·테두리 지정. 2px 주황 테두리/14px 모서리/연한 배경, 제목은 주황 버튼형(19px굵게), hover/focus 어두운 주황 및 inset focus윤곽선.
- 열린 본문 래퍼에16px/18px 안쪽 여백을 주어 생성버튼·문구·입력·구분선이 테두리에 닿지 않게 함. 줄바꿈 유지. `열기 ▾/닫기 ▴`는 p/final.md로 승인된 CSS표시. 기능·저장키·DB변경 없음.

1107o/p 배포 버전: `52f42d42-2ac7-4ec0-b181-cbe858212234`. check230/230 및 p6 최종 통과. o 기존 저장글/초안 보호·팀기록 누락3종·자동1회·saved빈값 유지·l병행보존, p 1280/1366/390 본문 좌우최소18px/넘침0/bad0, 접힘·열림·hover·키보드focus 캡처9장 확인. 증거 `1107o_p6/RESULT.md`, `1107p_p6/RESULT.md`, `geometry.json`. 공개정적 JS/CSS2개 로컬빌드와 일치, step4무인증 요청401 확인. p6 검사공간 종료, 실제반쓰기 없음.


## Solar 긴급 수정 — workspace payload 및 실패 쿼터

실제 수업에서 workspace의 존재하지 않는 body 컬럼 조회로 503이 발생했고 실패도 쿼터를 소비해 429가 이어졌다. 기존 mock도 잘못된 body 필드를 반환해 이 오류를 놓쳤다.

- workspace 조회를 id/step/payload로 바꾸고 fill/help/draft/step4 맥락 및 step4 기록충족 검사를 payload.text로 통일.
- 인증·기록/명단 조회가 끝난 뒤 in-flight 예산 예약. AI HTTP 오류·JSON/형식 오류·step4 기록부족은 예약 반환, 정상 응답을 완성했을 때만 차감 유지. 반환은 멱등이며 오래된 요청의 반환이 새 예약을 지우지 않음.
- 반 합산150회/분, help 학생8초, fill/step4 학생10초. isolate 메모리 방식은 그대로이며 DB변경 없음.
- check232/232. mock은 workspace 실제 컬럼만 허용하고 body 요청은 PostgREST처럼 실패. 실제 payload 본문이 모델 입력에 들어오는지 검사. DB실패→AI실패→잘못된응답→성공을 같은 학생으로 연속 재시도하고 성공 뒤에만429인지 확인. 150상한·환불멱등·새예약보호 검사 포함.
- 학생 화면 문구 변경 없음. 실제학생토큰/반쓰기/DB변경 없음.

Solar 긴급 수정 배포 버전: `ad31195f-8357-4943-afbc-90e6bf5628e8`. 공개정적 JS/CSS2개 로컬빌드 일치. 실제 학생의 인증된 성공 여부는 수업 중 교사 확인과 구분(본 작업에서 실제학생토큰을 사용하지 않음).


## Solar 응답 보강 — 배포 완료

실제 수업 tail의200×2/502×1 확인을 받아 원문 없는 실패 분류 및 JSON 프레이밍 허용을 로컬 반영했다. 이후 선생님 즉시 배포 지시로 아래 버전에 반영했다.

- fill/help/draft/step4 공통으로 ai_timeout, ai_network, ai_http, ai_response_json, ai_truncated, ai_json, ai_shape category만 고정 endpoint표시와 함께 로그. 키·토큰·질문·학생 기록·응답·예외 메시지·HTTP본문 출력 없음.
- JSON 전체 파싱을 먼저 시도하고 실패하면 첫 여는 중괄호부터 문자열/이스케이프를 구분해 균형이 맞는 첫 객체만 추출. 코드펜스·앞뒤 설명을 허용하되 잘못된 JSON을 고치거나 다음 객체를 찾아 바꾸지 않음. 기존 형식·키·각칸 길이·step4 세칸필수 검증은 그대로. length 종료는 추출 전에 실패.
- check234/234 통과. 코드펜스/설명/문자열 내부중괄호/이스케이프/복수객체 첫객체, 잘린JSON·틀린shape·길이초과 거부, timeout/network/HTTP/응답JSON/잘림 분류, 실제 API 경로의 fill/draft/step4 프레이밍 성공과 로그 category만 남는지 검사. 실패 쿼터 반환 회귀 통과.
- 화면 문구·DB·실제반 접근·실제 AI호출 없음. 증거 `happy-ai-platform/artifacts/solar-response-followup-1107/check.log`. 아래 배포 버전에 반영 완료.

Solar 응답 보강 배포 버전: `17219284-cc4a-4270-8386-d45a88216f67`. check234/234, 공개정적 JS/CSS2개 로컬빌드 일치. 실제 수업 성공/실패는 교사가 tail로 확인하며 본 작업에서 실제학생토큰/DB쓰기 없음.


## 1109a — 팀 공간 콘솔 오류: live 재현·수정·배포 완료

### 증상·재현과 원인

- ego-browser의 교사 로그인이 없는 별도 profile(TaskSpace 15)에서 **테스트학생·9팀만** 입장하고 캐릭터를 선택했다. 기존 profile의 쿠키·저장소는 지우지 않았다. 실제 학생 계정·기록 변경 및 수업용 프로젝터 열기 없음. 반 코드는 파일·보고서·증거에 기록하지 않았다.
- 1~4단계의 세 칸을 각각 세 번 입력하고 개인 기록을 저장했다. 1단계는 본인 불편을 9팀 주제로 선택하고, 2~4단계는 9팀 공동 기록을 변경하고 저장했다. 이어 같은 팀 공간을 **150초** 열어 둔 채 폴링·realtime을 관찰했다. 이 입력·저장·대기 구간에는 수정 전부터 오류가 없었다.
- **AI 도움 → 내 단어로 문장 만들기 → 곧바로 다시 질문 → 4단계 빈칸 채우기** 순서에서 세 번째 `/api/ai-help` 요청이 **429**를 반환했다. 응답은 `조금 뒤 다시 눌러요.`, 콘솔은 `Failed to load resource: the server responded with a status of 429 ()`. CDP와 Worker tail 양쪽에서 같은 429 1건을 확인했다. 네트워크 리소스 오류라 CDP Log 이벤트에는 JS 줄 번호가 없었다. 소스 호출부는 `src/v3/AIHelp.tsx`의 ask와 `src/v3/AIDraft.tsx`의 generate, 공통 서버 한도는 `worker/student-ai.ts`의 studentAIContext였다.
- 두 패널은 각각 자기 pending 상태만 검사했지만, 서버는 질문(help)과 문장 만들기(draft)를 **같은 학생별 help 예산(8초)**으로 계산했다. 다른 버튼을 누르거나 단계가 바뀌면 직전 성공 직후에도 다시 요청할 수 있어 429와 콘솔 오류가 반복될 수 있었다. 서버가 isolate 메모리로 한도를 관리하므로 매 요청이 반드시 429가 되는 것은 아니다. 타이핑당 저장 폭주나 Step4 자동 호출 루프는 이번 live 검사에서 재현되지 않았다.

### 수정

- `src/v3/student-ai-requests.ts`: 같은 LiveSource의 help/draft 요청을 단계·패널에 관계없이 같은 큐로 관리한다. 성공 응답 완료 후 기존 서버 간격에 1초 여유를 두고 다음 요청을 보낸다. 인증·DB 조회가 느려도 서버 예약 시점보다 일찍 재요청하지 않도록 응답 완료 시점을 기준으로 했다. 기다리는 동안 기존 AI 대기 UI를 사용하며 학생 흐름에 단계를 추가하지 않았다.
- `src/v3/student-ai-limits.ts`: help 8초, fill/step4 10초를 프런트와 Worker가 공유한다. fill·step4 예산은 기존처럼 각각 독립이다.
- `src/v3/live-source.ts:42`: 모든 학생 AI 호출에 공통 큐를 적용하고 HTTP 오류의 status·Retry-After를 전달한다. 모델/통신 실패는 서버의 예산 반환 동작에 맞춰 즉시 재시도 가능하다. 429 자체를 자동 재시도하지 않으며 다음 명시 요청이 Retry-After를 기다린다.
- `worker/student-ai.ts:42`: 기존 429 응답에 실제 학생/반 잔여 시간의 `Retry-After` 헤더를 추가했다. 학생별 제한과 반 전체 150회/분 한도는 완화하지 않았다. DB·RPC·스키마 및 화면 문구 변경 없음(윤문 대상 문구 없음).
- 단위 테스트: 기존 234개에 입력 초안 보존 2개와 AI 교차 호출/단계 전환/느린 인증 상황/실패 후 재시도/Retry-After 회귀 4개를 추가하고 Worker 헤더 검사를 보강했다. 최종 `npm run check` **240/240 통과**.

### 배포와 전후 비교

- 수정 전 버전: `17219284-cc4a-4270-8386-d45a88216f67`.
- 최초 수정 배포: `6ca872fc-ed89-4d7d-944b-ce8751ec0b6c`. 느린 인증·DB 조회 보호를 보강한 **최종 배포: `1024b67f-bc33-478d-9c74-020840274f37`**.
- 최종 버전의 공개 JS `index-BUC0nNbW.js`와 CSS `index-DUNKnSJ8.css`가 로컬 빌드와 바이트·SHA-256 일치했다. 같은 테스트학생 세션을 새로고침하여 최종 JS 로드를 확인하고 AI·입력·저장·150초 대기를 다시 검사했다.

| 측정 항목 | 수정 전 | 최종 배포 후 |
| --- | ---: | ---: |
| 입력·개인 저장·팀 저장 오류 | 0 | 0 |
| 150초 대기 중 오류 | 0 | 0 |
| 같은 순서 AI 요청 4회 | 200×3, 429×1 | 200×4 |
| 콘솔 리소스 오류 | 1 | 0 |
| HTTP 4xx/5xx | 1 (429) | 0 |
| JS 예외 / 네트워크 전송 실패 | 0 / 0 | 0 / 0 |

콘솔 1건과 HTTP 429 1건은 **같은 실패 요청을 각각 관찰한 것**으로, 별도 두 실패로 합산하지 않는다. 별도 최종 회귀로 테스트학생 자신의 4단계 저장본·초안만 비운 뒤 1~3단계 9팀 기록으로 자동 채우기를 실행하여 200×1·세 칸 채움·오류 0을 확인했다. 자동 요청은 초안만 채우며, 이후 입력·명시 저장 검사로 테스트학생의 4단계 기록을 다시 저장했다. 실제 학생 계정·기록 변경은 없었다.

증거: `happy-ai-platform/artifacts/console-errors-1109a/`의 `comparison.json`, `live-before-{input,idle,ai}.json`, `live-after-{input,idle,ai}.json`, `server-before.jsonl`, `server-after.jsonl`, `check-fixed.log`, `retry-after-test.log`, `deploy-final.log`, `assets-final.json`. 요청 헤더·토큰·학생 원문 대신 endpoint·status·오류 분류만 저장했다. 검사 후 9팀 테스트학생의 개인 1~4단계 기록, 팀 주제·2~4단계 팀 기록, 캐릭터와 이 profile의 테스트 초안이 남는다.

다른 탭·기기에서 동시에 쓰거나 반 합산 한도에 도달하면 서버의 429 보호는 계속 적용된다. 이번 비교는 위 동일 동작과 150초 관찰 범위의 결과다.

완료 통지: Herdr에서 대상 `w7:p1`의 Claude 세션·작업 경로를 확인한 뒤 위 결과를 한 줄로 전송했다. CLI `agent_prompted` 성공 응답을 확인했다. 검사 TaskSpace 14·15 모두 종료했다.

## 1109b — 업로드 코드로 쓰는 웹페이지 업로드 사이트 배포 완료

- 공개 주소: https://alluser.kr/upload . 수업 로그인 없이 코드 → 주소 → HTML/기존 허용 파일·zip → 올리기, 성공 주소·복사 버튼을 제공한다. `/` 목록에도 코드 업로드가 함께 표시된다.
- `src/code-upload.js`, `src/upload-page.js` 추가, `src/server.js`·`compose.yaml` 수정. 신규 `/_api/code-check`, `/_api/code-upload`는 코드의 SHA-256 digest를 timingSafeEqual로 비교하고 잘못된 코드 6회/분을 IP별로 제한한다. 새 주소는 256bit 수정 키를 발급하여 브라우저 localStorage에 보관하고 서버에는 hash 소유권만 저장한다. 같은 키만 재업로드 가능하며 기존 수업 주소도 코드 경로로 덮어쓸 수 없다. 충돌은 ‘이미 쓰는 주소예요. 다른 주소를 정해요.’로 안내한다.
- 기존 store의 원자적 게시·소유권 재검사, 동시3/대기40 업로드 큐, 20MB/300개 및 ZIP/경로/파일 형식 검사를 재사용한다. 기존 토큰 API·학생 흐름·DB·RPC 변경 없음. 새 주소는 한글 포함 2~20자·예약어 차단, 기존 토큰 주소 규칙은 유지한다.
- 업로드 코드는 macOS 키체인 **student-sites upload code**와 NAS `.env`의 `UPLOAD_CODE`에 설정했다. 값은 소스·로그·보고서에 기록하지 않았다. Claude가 키체인에서 읽어 선생님께 전달한다.
- NAS `/docker/student-sites/backup-1109b-src`에 기존 src·compose를 백업했다. File Station Upload → 대상 project clean_stream → 정확한 student-sites-student-sites:latest 이미지 삭제 → build_stream 순으로 배포했다. RUNNING/컨테이너1 확인, 원격 src9개·compose SHA-256이 로컬과 모두 일치한다. 최종 이미지 **e372c4848db0ad98c0202bd77190ba43b981ff04f00210d69c0a473fd95720a5**.
- 속도 우선 추가 지시 전에 완료한 확인: 서버54/54·플랫폼 클라이언트24/24 통과. 공개 ego에서 코드 없음/틀림401, 업로드·실제 HTML/JS 실행·동일 키 재업로드 성공, 키 없는 덮어쓰기와 기존 수업 주소 덮어쓰기409, 복사 버튼 확인. 기존 플랫폼 Origin preflight204·무인증 me/upload401 확인(실제 학생 토큰·계정·기록 사용/변경 없음). 테스트학생을 포함한 실제 수업 사이트 업로드는 수행하지 않았다. 테스트 주소는 관리자 삭제204, 페이지404·목록제거 확인 후 시험 수정 키만 지웠다.
- 문구: `보낼자료/원고/_윤문작업/1109b/in.md`. 증거: `student-sites/artifacts/1109b/{deployment.json,tests.log,platform-client-tests.log,live-protection.json,live-cleanup-regression.json}`. 브라우저 데이터를 지우면 해당 브라우저의 수정 키를 잃으므로 화면에 안내한다.
- 완료 통지: `w7:p1`에 위 공개 주소·키체인 서비스·배포 결과를 한 줄로 전송했고 Herdr `agent_prompted` 성공 응답을 확인했다. 검사 공간 종료.

1109b 코드 변경 후속: Claude가 변경한 키체인 `student-sites upload code` 값을 읽어 NAS `.env`의 `UPLOAD_CODE`를 따옴표로 감싼 문자열로 교체했다. `loadConfig`의 숫자·6자리 검사를 제거하고 빈 문자열 여부만 확인하며, 입력칸의 numeric/pattern/maxlength 제약도 제거했다. 기존 SHA-256·timingSafeEqual 문자열 비교를 그대로 사용해 앞자리 0을 보존한다. 코드 값 출력·기록 없음. `/docker/student-sites/backup-1109b-code-change`에 기존 src 백업 후 File Station Upload → clean_stream → 대상 이미지 삭제 → build_stream으로 재배포, RUNNING/컨테이너1 확인. 이미지 `ae24260815631045d1d7aabd5b8ef5c12da6d6c0e1345caebb36e9dbd04142d2`. 사용자 지시대로 기능 테스트는 Claude에게 맡겼다.

1109b 최신 코드 재변경: 키체인 `student-sites upload code`의 최신 값을 읽어 NAS `UPLOAD_CODE`에 문자열 그대로 반영하고 컨테이너를 재생성했다. RUNNING/컨테이너1 확인. 소스 변경·코드 값 출력 없음. `w7:p1`에 완료 한 줄 전송, `agent_prompted` 성공 확인.

## 1109c — 코드 주소의 다른 브라우저 재업로드 배포 완료

- 코드로 만든 주소는 수정 키 없이, 유효한 업로드 코드만 있으면 다른 브라우저에서도 같은 주소로 다시 올릴 수 있다. 기존 1109b의 `code:` 소유권 형식도 인식하며 주소는 그대로 유지한다.
- `code-upload.js`·`server.js`에서 수정 키 인증·반환을 제거하고, `store.js`는 코드 경로일 때 기존 소유권이 코드 주소인 경우에만 덮어쓰기를 허용한다. 수업 계정 소유 주소는 계속 차단한다. 사전 주소 확인과 실제 publish의 exclusive 구간 모두 같은 보호를 적용해 경합 중에도 수업 주소를 보호한다.
- 파일은 기존 원자적 게시 경로를 그대로 사용한다. 새 staging 디렉터리에 새 파일 전체를 작성 → 새 release로 이동 → 주소의 symlink를 atomic rename으로 교체 → 이전 release 정리 순서다. 기존 폴더에 파일을 합치지 않으며 새 업로드에 없는 예전 파일은 새 주소 연결에서 제공하지 않는다. 실패 시 기존 게시본은 유지한다.
- `upload-page.js`에서 수정 키/localStorage 저장 요구·헤더·안내를 제거하고 ‘같은 주소로 다시 올리면 새 파일로 바뀌어요. 예전 파일은 모두 지워져요. 업로드 코드가 있으면 다른 브라우저에서도 다시 올릴 수 있어요.’로 안내한다. 수업 주소 충돌만 ‘수업 계정으로 만든 주소예요. 다른 주소를 정해요.’로 표시한다. 문구: `보낼자료/원고/_윤문작업/1109c/in.md`.
- NAS `/docker/student-sites/backup-1109c-src` 백업 → 변경한 src4개 File Station Upload → clean_stream → 대상 latest 이미지 삭제 → build_stream 완료. RUNNING/컨테이너1 확인. 이미지 `1bbba735118a0855652214664dc2f3640c5ff3bd677a9c7e577ae1e754d4fe30`.
- 사용자 지시대로 구문 확인만 수행하고 기능 테스트는 Claude에게 맡겼다. 기존 코드 업로드 테스트의 이전 수정 키 정책 기대값도 새 정책으로 수정했다(실행하지 않음). 업로드 코드·환경 변수·DB·RPC 변경 없음.
