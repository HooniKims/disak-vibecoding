# BRIEF 11/9 — 수업 로그인 없이 쓰는 웹페이지 업로드 사이트 (p2 구현·배포)

선생님 요청: "업로드할 수 있는 사이트가 필요해. 다른 곳에서 사용해야 해." 방식은 선생님이 **업로드 코드 입력**으로 정했다.

## 지금 상태
- 학생 웹페이지 서버는 NAS `student-sites` 컨테이너다. 위치는 /volume1/docker/student-sites, 포트 8090, NPM host 47이 alluser.kr로 연결한다.
- 업로드 API `/_api/upload`·`/_api/check`·`/_api/me`는 Supabase 학생 토큰(Bearer)이 있어야만 동작한다(`happy-ai-platform/src/v3/student-sites.ts`).
- `https://alluser.kr/`는 올린 페이지 목록이다. `/upload`는 404가 난다.

## 만들 것
1. **`https://alluser.kr/upload` 페이지** (NAS 컨테이너가 직접 제공, 한 화면)
   - 입력: 업로드 코드 → 내 주소(slug, 기존 규칙 그대로: 한글 허용, 2~20자, 예약어 금지) → HTML 파일(또는 기존이 허용하는 html/css/js/이미지 묶음과 같은 범위) → '올리기'.
   - 성공하면 `https://alluser.kr/<주소>` 링크와 복사 버튼을 보여 준다. 실패 안내는 기존 문구 톤을 따른다.
   - 문구는 '~해요' 체로 쓰고, 신규 문구는 `보낼자료/원고/_윤문작업/1109b/in.md`로 모은다. 로블록스 글자는 쓰지 않는다.
2. **서버**: 업로드 코드 경로를 추가한다(예: `/_api/code-upload`, `/_api/code-check`). 기존 토큰 경로는 그대로 둔다.
   - 코드는 NAS `.env`의 새 값(예: `UPLOAD_CODE`)으로 비교한다(시간 일정 비교). 코드를 틀리면 IP당 제한을 둔다.
   - **덮어쓰기 보호**: 코드로 처음 만든 주소는 수정 키를 발급해 브라우저 localStorage에 둔다. 같은 키가 있어야 그 주소를 다시 올릴 수 있다. 수업 계정으로 만든 기존 주소는 코드 경로로 덮어쓸 수 없다. 이미 쓰는 주소면 "이미 쓰는 주소예요. 다른 주소를 정해요."를 보여 준다.
   - 기존 업로드 대기열(동시 3·대기 40)과 파일 크기·형식 검사를 그대로 쓴다. 목록 페이지(`/`)에도 함께 뜨게 한다.
3. **코드 값**: 외우기 쉬운 6자리 숫자를 만들어 macOS 키체인 "student-sites upload code"에 넣고, NAS .env에 반영한다. 화면·로그·파일·보고서에 값을 출력하지 않는다. Claude가 키체인에서 읽어 선생님께 전한다. 반 코드 1234는 쓰지 않는다.
4. 테스트: 코드 없음/틀림 거부, 맞으면 업로드, 남의 주소 덮어쓰기 거부, 같은 키로는 재업로드 허용, 수업 계정 주소 보호, 예약어·길이 검사.

## 배포
- 메모리 절차대로 한다. File Station Upload로 src 교체 → SYNO.Docker.Project clean_stream → 이미지 삭제(student-sites-student-sites:latest) → build_stream. 컨테이너 응답에는 env가 들어 있으니 출력하지 않는다.
- 배포 후 ego-browser(Playwright 금지)로 `https://alluser.kr/upload`에서 테스트용 주소 하나를 올려 열리는지 확인한다. 확인 뒤에는 관리자 삭제 API로 그 주소를 지운다.
- 기존 수업 플랫폼 업로드(hy.alluser.kr/classroom)가 그대로 되는지도 회귀 확인한다. 실제 학생 계정·기록은 건드리지 않는다.
- `REPORT_1107d.md`에 1109b를 추가하고 w7:p1에 한 줄로 알린다. DB·RPC 변경은 없어야 한다.
