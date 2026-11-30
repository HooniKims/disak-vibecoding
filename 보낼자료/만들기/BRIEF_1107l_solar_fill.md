# BRIEF 11/7 — 4단계 부탁 글 빈칸 두 개를 Solar로 자동 채우기 (p2 코드·배포, p6 preview 확인)

선생님 요청: 4단계 '팀과 함께 AI에게 부탁할 글 만들기'의 빈칸 두 개('누가 쓸까?', '누르면 어떻게 될까?')도 자동으로 채워지게. Upstage API, 모델 Solar Pro 4.

## 지금 상태
- `src/v3/chatgpt-prompt.ts` `prefillPromptFields`: 0번=1단계(또는 2단계) 팀 기록, 2번=3단계 팀 기록, 4번=2단계에 '뺄 것'이 있을 때만. **1번(누가 쓸까?)·3번(누르면 어떻게 될까?)은 늘 빈칸.**
- AI 서버 코드는 Cloudflare Worker `worker/index.ts`(`/api/workbook`, OpenAI, 교사만). 키는 Worker 비밀 값.

## 만들 것
1. **Worker `/api/prompt-fill` (POST, JSON)**
   - 학생 로그인 토큰 필수(`Authorization: Bearer`). service role로 `auth.getUser` → `v3_sessions`(또는 기존 학생 확인 경로)로 학생·반·팀 확인. 남의 팀 요청 불가.
   - 서버에서 그 팀의 1~3단계 팀 기록(`team{t}:0~2`, v3_workspace kind=shared)과 요청 본문의 현재 다섯 칸(각 300자 제한)을 모아 Solar에 보냄. 반 명단 이름·전화·이메일·학교·주소는 `/api/workbook`의 `clean`과 같은 방식으로 가림.
   - Upstage: `https://api.upstage.ai/v1/chat/completions`(OpenAI 호환), 모델 `env.UPSTAGE_MODEL||'solar-pro4'`, 키 `env.UPSTAGE_API_KEY`. 타임아웃 15초, `max_tokens` 작게, JSON 응답 `{"who":"...","click":"..."}` 각 80자 이내, 중학생 '~해요' 체, 팀 기록에 없는 기능을 지어내지 말 것.
   - 키 없으면 503 "AI 빈칸 채우기가 아직 연결되지 않았어요." 응답·로그에 키·원문 출력 금지.
   - 남용 방지: DB 변경 없이 학생당 30초 1회(isolate 메모리) + 반 전체 분당 상한. 429 문구 "조금 뒤 다시 눌러요."
2. **화면 (4단계 ChatGPTPrompt 상자)**
   - 상자가 열릴 때 1번·3번이 둘 다 비어 있고 다른 칸이 하나라도 있으면 **자동으로 한 번** 요청해서 **빈칸만** 채움(학생이 쓴 칸은 절대 덮어쓰지 않음). 같은 화면에서 반복 호출 금지.
   - 버튼 하나 '빈칸 AI로 채우기'(다시 채우기용, 역시 빈칸만). 채운 뒤 안내 "AI가 빈칸을 채웠어요. 팀과 읽어 보고 고쳐요."
   - 실패하면 칸은 그대로, 안내 "AI가 채우지 못했어요. 팀이 직접 써요."
   - preview(로그인 없음)에서는 서버 호출 대신 고정 예시로 채워 화면 확인 가능하게.
   - 채운 값은 지금처럼 학생 draft(fields)에만. 새 저장 키·DB 변경 금지.
3. 테스트: 빈칸만 채움/쓴 칸 보존, 다른 팀 요청 거부, 키 없음 503, 응답 모양 이상 시 실패 처리, 개인정보 가림.

## 키
- 선생님이 `happy-ai-platform/.env`에 `UPSTAGE_API_KEY=` 한 줄을 직접 넣는다. Claude가 넣었다고 알리면, `.env`에서 값을 읽어 **출력 없이** 파이프로 `npx wrangler secret put UPSTAGE_API_KEY`에 넣는다. 키를 화면·로그·파일 다른 곳에 남기지 않는다.
- 모델 이름은 키가 들어온 뒤 `GET https://api.upstage.ai/v1/models`로 `solar-pro4` 존재 확인(응답의 모델 id 목록만 보고, 키 출력 금지). 다르면 실제 id를 `UPSTAGE_MODEL` vars에 넣고 Claude에게 알림.

## 지킬 것
- 실제 수업 중. 실제 반 데이터 쓰기·실제 반 프로젝터 열기 금지. 화면 확인은 /preview, 서버는 단위 테스트 + 키 들어온 뒤 테스트용 호출 1~2회만(실제 학생 토큰 사용 금지; 테스트학생 9팀 기록만 읽는 것은 가능).
- 문구 '~해요' 체, 로블록스 글자 금지. 학생 흐름에 단계 추가 금지.
- `npm run check` → 배포 → `REPORT_1107d.md`에 1107l 추가 → Claude(w7:p1)에게 한 줄.
