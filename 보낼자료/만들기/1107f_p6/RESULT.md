# 1107f p6 최종 검증

로컬 `/preview` 학생(p1)·`/preview/motion` 프로젝터(p2), ego space19 독립 미리보기 namespace에서만 검사했다. 실제 반/DB 접근·쓰기 없음.

- mission → chapter2 전환: 학생이 팀공간에서 질문2로 자동 이동, 장과 질문 일치. 자동 토스트 final 문구 일치.
- 무선택 명시저장: “먼저 하나를 골라요.” 표시, 질문 저장키0개 유지.
- 선택+이유 명시저장: “저장했어요 ✓ 다른 장도 골라 볼 수 있어요.” 표시, 기존 choice/why JSON 저장형식 유지.
- 학생 게임화면 이동 후 같은장 다음장면 및 약14초 유지 중에도 게임화면 유지. 같은chapter3 재선택에도 학생 팀공간 유지.
- 새chapter3: 질문3 자동 이동, 명시저장 뒤 실제reload에서 선택/이유 보존.
- 기존 자동저장: chapter4 선택+이유blur만으로 저장, chapter5는 선택만으로 즉시 choice/빈why 저장(명시버튼 미사용).
- HBM 소개는 기존대로 비활성, 다음 참여장면에서는 게임화면을 유지하며 HBM참여박스 표시. 층추가 클릭은 하지 않음.
- 프로젝터 질문2 오버레이: 학생용안내/명시저장버튼 미노출, 기존 질문 표시 정상.
- 1366×768: 안내·선택·이유·명시버튼·저장완료 표시 겹침/가로넘침 없음. screenshot 확인.

문구 기준 `_윤문작업/1107f/final.md`. 앱코드 변경은 p2, p6 코드변경 없음. 최초 HBM소개에서 활성박스를 기다린 검사대기는 참여가아직열리지않아 종료됐고, 다음참여장면에서 정상표시 확인했다(앱결함 아님).

증거: first_save.json, second_save.json, reload.json, events.json, automatic_regression.json, selection_immediate.json, student_1366.png.
