# 주소 연동 NAS 결과

완료. 배포하지 않았으며 운영 서버·운영 DB에 시험 요청을 보내지 않았다.

## NAS에 올릴 파일
- `student-sites/src/server.js`: 두 업로드 경로에서 저장 성공 및 기존 응답 전송 후 알림 시작. 인증 조회에서 확인한 학생 ID를 전달한다. 코드 업로드·학생 연결 없는 기존 계정은 null.
- `student-sites/src/site-notify.js`: `https://hy.alluser.kr/api/site-published`에 기존 업로드 코드를 헤더로 전달. 본문은 slug, url, title, studentId, at. 응답을 기다리지 않는 호출, 기본 5초 제한과 abort, 모든 오류 무시, 로그 없음. 코드 미설정 시 호출하지 않음.
- `student-sites/src/html-entities.js`: HTML5 문자 참조 표. Python 표준 라이브러리 html.entities.html5에서 생성. 추가 패키지 설치 없이 이름 엔티티 해석.

검사 파일: `student-sites/test/site-notify.test.js` (운영 실행에는 불필요).
새 환경 변수나 패키지 변경 없음. `happy-ai-platform/` 수정 없음.

## 제목 처리
자동 정리가 끝난 실제 공개 `index.html`에서 첫 title을 추출한다. 주석·script 안의 가짜 title 제외, 이름/숫자 엔티티 해석, 태그 제거, 공백 정리, 유니코드 문자 기준 80자. 제목 없으면 빈 문자열.

## 검사
`student-sites/`에서 `npm test` 실행(`SHARED_DB=1 node --test`): **106개 통과, 0개 실패**, 약 2.7초.

새 테스트 14개:
- 두 업로드 경로 각각 정확한 본문·헤더·학생 ID·ISO 시각 확인.
- 두 경로 각각 Worker 동기 예외, 응답 없는 지연, HTTP 500에도 업로드 200 유지.
- 실패한 업로드는 알리지 않음.
- 코드 미설정 시 계정 업로드는 성공하되 알림 없음, 코드 업로드는 기존 인증에 따라 거절.
- 짧은 주입 타이머로 제한 시간 경과 시 abort 및 알림 함수 종료 검증(운영 기본값 5000ms).
- 제목 엔티티·태그·80자·빈 제목·가짜 title 처리 검증.
- 기존 계정의 인증 사용자 ID를 학생 ID로 잘못 보내지 않음.

테스트의 모든 Worker·인증 요청은 주입한 mock이며 실제 외부 요청 없음. 기존 업로드 응답 필드와 저장 흐름 유지. 전체 로그: `/tmp/student-sites-nas-tests.log`.
