# 1107g p6 최종 검증

로컬 `http://127.0.0.1:5187/tests/fixtures/team-roster.html`의 mock live 상태만 사용. 실인증/실제반/DB 접근 없음. `/classroom` 실화면에 이동하지 않았다.

- student=9: “선생님 화면으로 돌아가기”1개 노출.
- student=1~6: 각0개, staff 상태도0개.
- 1366×768/390×844: 버튼 노출·클릭 가능, 겹침/가로넘침 없음.
- 네이티브 confirm 실제문구: “테스트학생에서 나가고 선생님 입장 화면으로 갈까요?”
- 취소: __teacherReturnLog 빈배열, 본인 초안/선택키 유지, 이동표시 없음.
- 확인: signOut({scope:'local'}) 정확히1회 → navigate('/classroom?teacher=1') 순서. 실제이동은 fixture가 막고 body.dataset.teacherReturn에주소를 기록.
- localStorage와 sessionStorage 각각 본인 mock class/student 초안·선택키만 제거. 다른학생/다른반/무관한 sentinel키 모두 유지.
- 검사에 심은키는 원래값으로 복구했다. 서버행삭제/API호출 없음.

실제 Supabase 로그아웃과 교사입장 details 실화면 열림은 실제반접속금지에 따라 실행하지 않았다. 이 둘의 실제 배선/teacher=1 조건은 p2 코드/단위검사 근거와 구분한다. preview live=false의 9팀 조합은 이 mock fixture가 live=true 고정이므로 p2 canReturnToTeacher 단위검사 대상이다.

증거: visibility.json, return_flow.json, nine_1366.png, nine_mobile.png. 코드/배포는 p2 담당, p6 앱코드변경 없음.
