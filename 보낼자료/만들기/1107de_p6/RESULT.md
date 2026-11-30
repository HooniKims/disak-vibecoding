# 1107c1·d·e p6 최종 검증

로컬 `http://127.0.0.1:5187/preview`만 사용했다. 실제 반/DB 접근·쓰기는 하지 않았다. 독립 미리보기 namespace, ego space18.

## 1107d — 통과

- 제목·안내·복사 버튼·완료·빈칸 경고 final.md 일치.
- 선정한1단계팀주제가 무엇을도울까 실제 value로,3단계팀기록이 화면칸 value로 채워짐. 확실한 뺄것이 없는 예시에서는 제외칸 빈값.
- 자동값 표시 및 복사만으로 저장 fields는 null 유지.
- 실제 native clipboard 복사 완료 후 입력영역에 붙여 검증. 완성5칸/일부빈칸 두 경우 모두 final틀 정확일치. 빈칸줄 제외, index.html 하나·개인정보제외·쉬운한국어·확인3줄 포함.
- 학생이쓴5칸 저장·reload 후 기존글 유지. 모두직접비우면 경고, clipboard write 안함.
- 발견한 React key중복으로4단계상자가5/6에남는 현상은 p2수정후 clean reload 및4→5→6 상자개수1/0/0 확인.
- 1366×768 상자·입력·버튼 겹침/가로넘침 없음.

## 1107e — 통과

- 5단계 제목/안내/두상자/세칸라벨/예시/버튼이 final과 일치. 그대로 대상 placeholder 유지.
- [E1]~[E6] 연속입력→2팀결과보내기→수신결과6칸→reload입력6칸 보존.
- 6단계 확인문구 “내가 정한 것 하나를 말해요.” 일치.
- 1366×768 캡처 확인, 겹침/가로넘침 없음.

## 1107c1 추가 승인분 — 통과

- 디자인 나래가2/4/6단계 팀기록 편집·저장 가능. 단계왕복/reload 보존.
- 요약에 “정리 도움 {owner}”, final 공통누구나쓰기/팀기록안내 노출 확인.
- 별도 미리보기 기기 다온: 나래 작성중 textarea 및 저장버튼 잠금/작성자표시. 나래 저장후 잠금해제·내용동기화. 실서버RPC 호출 없이 미리보기 모델만 검사.
- 기존 개인/공동 기록 분리 유지.

## 메뉴 추가 변경 — 통과

게임·함께 만들기 → 우리 팀 공간 → 우리 반 모아 보기 → 우리 앱 전시 → 나의 기록장 → 이야기 질문 → 선생님 화면. 새로고침 진입은 우리 팀 공간 유지.

## 증거

copied_autofill.txt, copied_full.txt, copy_compare.json, final_copy_match.json, d_autofill_before.json, d_regression.json, blank.json, d_1366.png, e_1366.png, e_before_reload.json, e_reload.json, c1_edit.json, c1_lock.json, c1_saved_nav.json, final_geometry.json.

d_regression fullCopy는 clipboard 완료 대기 후 재검증한 최종값으로 반영했다. 단순 클릭 직후 붙이면 이전 클립보드를 읽을 수 있어, 실제 쓰기 완료와 붙여넣기 일치까지 확인했다.

앱코드 변경은 p2 담당, p6 변경 없음. 배포전 최종통과 신호 p2 전달.
