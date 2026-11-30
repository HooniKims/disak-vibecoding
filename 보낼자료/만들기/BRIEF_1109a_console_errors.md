# BRIEF 11/9 — 팀 공간 입력칸에서 콘솔 오류가 많이 남 (p2 점검·원인·수정·배포)

선생님 보고: "플랫폼에서 콘솔 오류가 많이 났어. 팀별로 입력하는 칸인데, ego lite로 점검하고 원인과 해결책 알려주고 조치해."

## 할 일
1. **ego-browser(ego lite)로 재현.** Playwright 금지.
   - 콘솔 읽기: `await page.cdp("egoAutomated.disable")` → `await page.cdp("Runtime.enable")` → 입력 → `await page.events()`에서 `Runtime.consoleAPICalled`·`Runtime.exceptionThrown`을 모은다. 네트워크 실패는 `Network.enable`의 `Network.loadingFailed`와 status 4xx/5xx로 본다.
   - 먼저 `/preview`(반 코드 1107)에서 팀 공간 1~4단계의 세 칸(내 생각/내가 결정한 것/그렇게 고른 이유)과 팀 기록 칸에 여러 번 입력·저장한다. 그다음 AI 도움 받기·내 단어로 문장 만들기·4단계 자동 채우기를 누른다.
   - live(`/classroom`)는 **테스트학생 계정(9팀)으로만** 확인한다. 실제 학생 토큰이나 실제 학생 기록 쓰기는 금지. 실제 반 프로젝터(`/preview/motion?live`)는 열지 않는다.
   - 필요하면 `npx wrangler tail hy-ai --format json`으로 서버 응답 status도 같이 본다(키·원문 출력 금지).
2. **오류를 종류별로 묶어 세기**: 메시지, 횟수, 발생 파일·줄, 언제 나는지(타이핑마다/저장/폴링/realtime/AI 호출).
   의심 지점: 입력마다 저장·RPC 호출(debounce 없음), live-polling/room-realtime 재구독 반복, React key·controlled input 경고, `/api/ai-help`·`/api/prompt-fill`·step4 자동 호출의 429/4xx 반복, Step4AutoFill 재호출 루프.
3. **원인을 고친다.** 프런트·Worker만 고치고, **DB·RPC·스키마는 바꾸지 않는다**(필요하면 먼저 Claude에게 알린다). 학생 흐름에 단계를 추가하지 않는다. 문구가 바뀌면 '~해요' 체로 쓰고 `보낼자료/원고/_윤문작업/1109a/in.md`로 모은다.
4. 테스트 추가 → `npm run check` → 배포 → 같은 ego-browser 절차로 **수정 전후 오류 수를 비교**한다.
5. `보낼자료/만들기/REPORT_1107d.md`에 1109a를 추가한다: 증상, 원인, 수정 파일, 전후 오류 수, 배포 버전. 그리고 Claude(w7:p1)에게 한 줄로 알린다.
