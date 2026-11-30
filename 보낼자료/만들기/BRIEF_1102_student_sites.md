# BRIEF 11/2 — 학생 웹페이지 배포 (alluser.kr/<이름>)

## 목표
수업 마지막에 학생이 만든 HTML·CSS·JS 파일을 올리면 `https://alluser.kr/<이름>/`으로 바로 열리게 한다. 서버는 강사 집 시놀로지 NAS(DS220+, DSM 7.4, Container Manager 실행 중, Node 22 가능)에서 Docker 컨테이너로 돈다. 보안은 가볍게(학생 흐름에 단계 추가 금지), 실제 위험만 막는다.

## 인프라 (Claude 확인, 바꾸지 말 것)
- `alluser.kr` A 레코드 → NAS 공인 IP(Cloudflare DNS only). NAS의 80/443은 Nginx Proxy Manager(`npm-app`)가 받는다. Claude가 NPM에 `alluser.kr → 컨테이너:8090` 프록시와 인증서를 붙인다.
- 컨테이너 파일은 NAS `/volume1/docker/student-sites/`에 둔다(Claude가 File Station으로 올리고 Container Manager 프로젝트로 띄움). SSH 없음.
- 학생 로그인은 기존 수업 플랫폼(hy.alluser.kr, Supabase `lugztjdlibhhsfqteacp`, 학생은 익명 로그인=authenticated)을 그대로 쓴다.

## 작업 A — NAS 서버 (새 폴더 `student-sites/`, 프로젝트 루트 바로 아래)
- Node 22, 의존성 최소(zip은 `fflate` 정도만). `Dockerfile` + `compose.yaml`(포트 8090, 볼륨 `./data:/app/data`, env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ADMIN_TOKEN`, `ALLOWED_ORIGINS`). 비밀 값은 `.env`(커밋·출력 금지), `.env.example`만 만든다.
- `POST /_api/upload` (multipart): `Authorization: Bearer <Supabase access token>` → `${SUPABASE_URL}/auth/v1/user`(apikey=anon)로 확인해 user id 얻기. 필드 `slug` + 파일 여러 개(상대 경로 포함, 폴더 선택) 또는 zip 하나.
  - slug: `^[a-z0-9][a-z0-9-]{2,29}$`, 예약어(`_api`, `_upload`, `admin`, `api`, `assets`, `static`, `www`, `favicon.ico`, `robots.txt` 등) 금지. 처음 쓴 사람이 주인(`data/owners.json` {slug: userId}). 한 사람은 slug 1개, 다시 올리면 같은 주소 내용만 바뀜. 남의 slug면 409와 쉬운 한글 메시지.
  - 허용 확장자: html htm css js mjs json txt md png jpg jpeg gif svg webp ico bmp mp3 wav ogg mp4 webm woff woff2 ttf otf. 그 외는 거절(서버 실행 파일 없음). 합계 20MB, 파일 300개 이하. 루트에 `index.html` 필수(최상위 폴더 하나로 감싸져 있으면 벗겨 냄). 경로 탐색(`..`, 절대경로, 심볼릭 링크) 차단.
  - 임시 폴더에 풀고 검사 통과 후 `data/sites/<slug>`와 원자적으로 교체.
  - 응답: `{url:"https://alluser.kr/<slug>/"}`.
- `GET /_api/me` (Bearer): 내 slug와 주소, 없으면 null. `GET /_api/check?slug=` : 사용 가능 여부.
- 정적 제공: `GET /<slug>/...` → `data/sites/<slug>/` 파일, 올바른 MIME, 디렉터리 목록 없음, `/<slug>` → `/<slug>/` 리다이렉트, 없으면 한글 404 페이지. 헤더 `X-Content-Type-Options: nosniff`, 쿠키 안 씀, 캐시 짧게(`max-age=60`).
- `GET /` : 올라온 사이트 목록(이름·주소·갱신 시각) 간단한 갤러리 페이지(학생 ~해요 체, 밝고 단순).
- 관리: `DELETE /_api/sites/<slug>` + `x-admin-token` 헤더 → 삭제. 
- CORS: `ALLOWED_ORIGINS`(기본 `https://hy.alluser.kr,http://localhost:5173`)만 허용, 업로드·me·check에만.
- 업로드 속도 제한 가볍게(같은 사용자 분당 10회).
- 테스트(`node --test`): slug 검사, 확장자·크기·index.html, 경로 탐색, zip 벗기기, 주인 충돌, 원자적 교체, 정적 제공·404. Supabase 확인은 목(mock)으로. `README.md`에 NAS 배포 순서(폴더 → .env → Container Manager 프로젝트 → NPM 프록시)와 삭제 방법.

## 작업 B — 수업 플랫폼 업로드 화면 (`happy-ai-platform/`)
- 학생 화면에 '내 웹페이지 올리기' 버튼/카드 하나. 기존 화면 흐름은 바꾸지 않는다.
- 화면: 주소 이름 입력(영어 소문자·숫자·-, 입력하면 `alluser.kr/<이름>` 미리보기와 사용 가능 여부 표시) → 폴더 선택(webkitdirectory) 또는 zip 파일 선택 → '올리기' → 성공하면 큰 링크와 '열어 보기' 버튼. 이미 올린 적 있으면 내 주소를 보여 주고 '다시 올리기'.
- 서버 주소는 `VITE_SITES_API`(기본 `https://alluser.kr`). 토큰은 기존 Supabase 세션의 access token.
- 오류 문구는 학생이 할 일을 말해 주는 쉬운 '~해요' 체(예: "index.html 파일이 꼭 있어야 해요. 첫 화면 파일 이름을 index.html로 바꿔요.").
- 테스트 추가, `npm test`·빌드 통과. **배포하지 않는다**(Claude가 함).

## 공통 금지
- 운영 DB 쓰기, 배포, NAS·NPM·DNS 변경 금지(Claude가 함). 비밀 값 출력 금지. Playwright 금지.
- 끝나면 `보낼자료/만들기/REPORT_1102_student_sites_{A|B}.md`에 바꾼 파일, 테스트 결과, Claude가 할 일 순서.
