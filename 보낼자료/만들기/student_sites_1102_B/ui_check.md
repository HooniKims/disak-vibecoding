# Safari 로컬 UI 검증 — 2026-11-02

- 방법: CUA native Safari 조작. Playwright 미사용.
- 환경: HAPPY_SKIP_ENV_FILES=1로 127.0.0.1:5186에 Vite를 실행. tests/fixtures/student-sites.html에서 API fetch를 메모리 mock으로 대체.
- 실제 Supabase/NAS 업로드 또는 운영 데이터 변경 없음. synthetic 토큰과 /tmp의 예시 HTML/CSS만 사용.

## 확인한 결과

1. 초기 화면에 ‘내 웹페이지 올리기’ 버튼 하나가 표시됨.
2. 누르면 dialog가 열리고 기존 주소 조회 후 주소 입력·폴더/zip 선택·올리기 화면이 표시됨.
3. taken-name 입력 시 사용 불가 안내, 올리기 비활성 상태 확인.
4. my-game 입력 후 사용 가능 안내 확인.
5. 네이티브 폴더 선택으로 예시 폴더를 골라 index.html과 styles/style.css 2개가 선택됨.
6. 올리기를 눌러 모의 성공 응답 후 큰 주소 링크, 열어 보기, 다시 올리기 표시 확인.
7. mock이 받은 multipart의 파일명이 student-sites-B-example/index.html 및 student-sites-B-example/styles/style.css임을 화면에서 확인.
8. 닫기 후 기존 ‘쓰던 생각’ 내용 유지, 업로드 버튼으로 초점 복귀 확인.
9. 다시 열 때 GET /_api/me의 기존 주소가 표시되고 주소 입력이 읽기 전용임을 확인.
10. 390px iframe에서 폴더/zip 선택이 세로로 배치되고 주소·올리기 버튼이 가로 잘림 없이 표시됨.
11. 상단 헤더의 링크 스타일이 dialog에 영향을 주는 문제를 발견해 CSS 우선순위를 수정하고 재확인.

## 범위

- 게시된 원격 링크를 열거나 실제 사이트를 게시하지 않음.
- zip의 multipart 전송·서버 오류 처리는 자동 테스트로 검증. 네이티브 zip 선택 후 재업로드까지는 별도 실행하지 않음.
- 모바일 확인은 390px iframe 배치 검사이며 실제 iOS/Android 기기 검증이 아님.
- 운영 Supabase 세션과 작업 A 서버의 종단 간 연동은 Claude의 후속 확인 대상.
- 검증용 Safari 탭을 닫고 이 작업이 실행한 Vite 서버를 종료함.
