# BRIEF 11/7 — 'AI 도움 받기' 눈에 띄게 + 테두리 겹침 수정 (1107o와 함께 check·배포)

선생님 지적: AI 도움 받기 버튼이 눈에 안 띄고, 경계선과 글자가 겹친다.

## 원인 (Claude가 preview 1366·390 캡처로 확인)
- `.v3 details{border-top:1px solid #e5dfd7;padding:15px 0}`(특이도 0,1,1)가 `.v3-ai-help{padding:14px}`(0,1,0)를 이겨서 **좌우 안쪽 여백 0**. 그래서 ▼표시·'내 단어로 문장 만들기' 버튼·안내 글·입력칸·버튼이 상자 왼쪽 테두리에 붙어 있고, `.v3-ai-draft` 아래 구분선도 테두리 끝까지 닿음.
- summary가 일반 글자(18px, 배경 없음)라 접혀 있으면 버튼으로 안 보임.

## 고칠 것 (CSS 위주, 문구 변경 없음)
1. 선택자를 `.v3 .v3-ai-help`로 올려 `padding:0`(상자 자체), `border:2px solid #f47725`(var(--orange)), `border-radius:14px`, `background:#fff8f1`, `overflow:hidden`, `margin:18px 0`.
2. summary를 버튼처럼: `.v3 .v3-ai-help>summary{display:flex;align-items:center;gap:8px;padding:14px 18px;background:#f47725;color:#fff;font-weight:800;font-size:19px;cursor:pointer;list-style:none}` + `::-webkit-details-marker{display:none}`, 앞에 ✨ 하나(가상요소, 장식 하나만), 오른쪽 끝에 접힘/열림 표시 '열기 ▾'/'닫기 ▴'는 CSS 가상요소로(`details[open]>summary::after`). hover/focus-visible 진하게(#d9621a), focus 윤곽선 유지.
3. 열린 내용 영역: summary 다음 요소들에 좌우 18px·아래 16px 여백(`.v3 .v3-ai-help>*:not(summary){margin-left:18px;margin-right:18px}` 또는 내부 래퍼 div로 감싸 padding). `.v3-ai-draft` 구분선도 안쪽 여백 안에서만. 입력칸·버튼 줄바꿈 시 테두리와 8px 이상 간격.
4. 1366·390·1280에서 상자 안 모든 요소의 left/right가 상자 테두리 안쪽 12px 이상인지 geometry 검사(p6), 접힌 상태 summary가 주황 버튼으로 보이는지 캡처.
5. 학생 흐름·문구·동작 변경 없음. 1107o와 묶어 `npm run check` → 배포 → REPORT_1107d.md에 1107p.
