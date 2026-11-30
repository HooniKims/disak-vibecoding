# REPORT 11/2 — 학생 웹페이지 업로드, 작업 B

작성: 2026-11-02. 대상: `happy-ai-platform/`.

## 완료 결과

**작업 B 구현·검증을 완료했다. 운영 배포는 하지 않았다.** 작업 A의 `student-sites/` 폴더는 읽거나 수정하지 않았다. 운영 DB 쓰기, NAS·NPM·DNS 변경, 비밀 값 출력, Playwright 실행도 하지 않았다.

실제 수업(`/classroom`)에 입장한 학생의 상단에 **내 웹페이지 올리기** 버튼 하나를 추가했다. 교사 화면·로컬 미리보기·로그인 전 입장 화면에는 표시하지 않는다. 기존 화면의 단계·이동·기록 저장·반 코드/이름 선택 순서를 변경하지 않았다.

버튼을 누르면 별도 dialog에서 주소 입력 → 폴더 또는 zip 선택 → 올리기를 진행한다. 창을 열거나 닫아도 기존 학생 화면을 다시 만들지 않으며 작성 내용이 유지된다. 닫으면 버튼으로 키보드 초점이 돌아온다.

## 구현 내용

- 주소는 영어 소문자·숫자·하이픈 3~30자, 첫 글자는 소문자 또는 숫자. 브리프의 예약어를 검사한다.
- 입력 중 `alluser.kr/<이름>/` 미리보기를 표시하고, 350ms 후 사용 가능 여부를 조회한다. 오래된 조회는 취소해 다른 이름의 결과가 표시되지 않게 했다.
- 창을 열 때 내 기존 주소를 조회한다. 주소가 있으면 입력을 고정하고 **다시 올리기**를 표시한다. 내 주소 조회가 실패하면 재확인 버튼을 제공한다.
- 폴더는 `webkitdirectory`, zip은 단일 파일 선택이다. 폴더/zip 중 마지막 선택만 전송하며 상대 경로를 보존한다.
- 300개/20MiB, 허용 확장자, 경로, index.html을 클라이언트에서 미리 검사한다. 폴더 한 겹을 감싼 경우도 허용한다. zip 내부 검사·압축 해제·최종 검증은 서버 담당이다.
- 성공하면 큰 링크와 **열어 보기** 버튼을 표시한다. 응답 URL은 계약된 `https://alluser.kr/<slug>/` 형태인지 확인한다.
- 요청마다 기존 Supabase 세션의 access token을 읽는다. 추가 로그인이나 익명 계정 생성은 없다. 쿠키는 전송하지 않으며 토큰을 별도로 저장·출력하지 않는다.
- 이중 클릭 방지, 조회 10초/업로드 60초 제한, 실패 후 선택 파일 유지, 응답 유실 시 내 주소 재조회가 있다. 자동 재업로드는 하지 않는다.
- 401/403, 409, 413, 429, index.html 누락, zip 오류, 연결 오류 등을 다음 행동이 있는 쉬운 한글로 안내한다. 서버 진단 원문은 노출하지 않는다.

## API 계약 — 작업 A 연결 시 확인

기본 API 원점은 `https://alluser.kr`. `VITE_SITES_API`로 바꿀 수 있다. 이 값은 Vite 빌드 시 반영되므로 바꾸면 재빌드한다. 개발용 localhost HTTP도 허용한다.

| API | 요청 | 성공 응답 |
|---|---|---|
| `GET /_api/me` | `Authorization: Bearer <기존 세션 access token>` | `null` 또는 `{"slug":"my-game","url":"https://alluser.kr/my-game/"}` |
| `GET /_api/check?slug=my-game` | 같은 Bearer 헤더 | `{"available":true}` / `{"available":false}` |
| `POST /_api/upload` | 같은 Bearer 헤더, multipart `slug` + 반복 `files` | `{"url":"https://alluser.kr/my-game/"}` |

`me`의 `{"slug":null}` 형태도 미등록으로 처리한다. 폴더의 multipart filename 예시는 `my-project/index.html`, `my-project/styles/style.css`다. 서버 파서가 경로를 보존한 뒤 최상위 폴더를 벗겨야 한다. zip은 파일 하나로 전달한다. `Content-Type` boundary는 브라우저가 생성한다.

브리프에서 me/check 응답 필드가 상세히 적혀 있지는 않아 위 형식으로 구현·테스트했다. 작업 A의 서버 구현과 이 두 JSON 형식을 연결 시 대조한다. 작업 A 파일에 의존하거나 그 구현 완료를 기다려 실행하지는 않았다.

## 바꾼 파일

프로젝트 기준:

| 파일 | 변경 |
|---|---|
| `src/v3/Live.tsx` | 기존 Supabase 세션을 쓰는 Sites client 생성·전달 |
| `src/v3/Preview.tsx` | 실제 학생 상단에 버튼 하나 삽입, 기존 수업 뷰 유지 |
| `src/v3/StudentSitesUpload.tsx` | 업로드 dialog, 내 주소/재업로드, 조회·오류·선택 상태 |
| `src/v3/student-sites.ts` | API client, multipart, slug/파일 검사, 안전한 오류 안내 |
| `src/v3/student-sites.css` | 기존 색상·글꼴을 따르는 dialog와 모바일 배치 |
| `.env.example` | 공개 설정 `VITE_SITES_API` 예시 |
| `README.md` | 새 기능·설정 문서 링크 |
| `docs/STUDENT_SITES.md` | API 응답 형식·설정·검증 안내 |
| `tests/student-sites.test.ts` | 자동 테스트 11개 추가 |
| `tests/fixtures/student-sites.html` | 로컬 UI 검증 진입점 |
| `tests/fixtures/student-sites.tsx` | 외부 업로드 없는 메모리 mock 화면 |

로컬 `dist/`는 빌드 과정에서 재생성됐다. 앱 의존성·package.json·lockfile·실제 .env·worker·Supabase SQL은 이번 작업에서 변경하지 않았다. fixture는 운영 빌드 진입점에 포함하지 않는다.

작업 공간에는 이 보고서와 `보낼자료/만들기/student_sites_1102_B/`의 검증 기록을 추가했다.

## 검증 결과

| 검증 | 결과 |
|---|---|
| `npm test` | **160/160 통과**, 실패·취소·건너뜀 0. 기존 149개 + 신규 11개 |
| `npm run build` | **통과** — TypeScript와 Vite 빌드 성공 |
| Safari 로컬 UI | 신규 업로드, 주소 중복, 폴더 상대 경로, 성공 링크, 기존 주소 복원, 닫기·초점 복귀 확인 |
| 390px iframe | 파일 선택 세로 배치, 입력·버튼 가로 잘림 없음 확인 |

자동 테스트는 slug/예약어, 한 겹 폴더·index, 확장자·경로·용량·개수, 상대 경로 multipart, 매 요청 Bearer 토큰, me/check, zip 전송, 오류 번역·진단 비노출, 잘못된 성공 URL 거절, 조회 취소, 닫힌 상태 버튼 하나만 렌더링을 확인한다.

기록: [자동 테스트](student_sites_1102_B/test_results.log), [빌드](student_sites_1102_B/build_results.log), [Safari 검증](student_sites_1102_B/ui_check.md).

빌드는 기존 유형의 500kB 초과 청크 경고가 남아 있다(메인 약 1.54MB). 실패는 아니다. npm의 기존 `store-dir` 설정 경고도 남아 있다.

브라우저 검증은 실제 컴포넌트·API client를 메모리 mock에 연결한 로컬 fixture에서 수행했다. 실제 운영 Supabase 인증, 작업 A 서버와의 CORS/업로드, NAS 정적 사이트 열기는 실행하지 않았다. 모바일은 실제 기기 검증을 대체하지 않는다. 사용한 검증용 탭과 Vite 서버는 정리했다.

## Claude가 할 일 순서

1. **작업 A 준비 완료 확인.** 서버의 me/check/upload가 위 계약과 일치하는지 확인한다. multipart parser가 상대 경로를 보존하는지 확인한다. 서버 설치·NAS/NPM/DNS 구성은 작업 A 운영 절차를 따른다.
2. **로컬 연동 검증.** 기존 로그인 세션을 이용할 수 있는 검증 환경에서 me → check → 폴더/zip upload를 확인한다. 처음 올리기, 같은 주소 다시 올리기, 다른 사용자의 주소 충돌, index.html 없는 zip의 오류, 이미지/CSS 하위 경로를 점검한다. 별도 로그인 단계를 추가하지 않는다.
3. **원점과 빌드 환경 설정.** 서버 CORS의 `ALLOWED_ORIGINS`에 `https://hy.alluser.kr`을 포함한다. 플랫폼 `VITE_SITES_API=https://alluser.kr`을 확인한다(미설정 시도 동일 기본값). 실제 검증 origin이 다르면 그 origin을 작업 A 설정에서 허용한다. 키·세션 토큰을 출력하지 않는다.
4. **플랫폼 재검증 후 배포.** `happy-ai-platform/`에서 `npm test`, `npm run build` 후 기존 배포 절차로 반영한다. 이 보고서 작성자는 배포하지 않았다.
5. **반영 후 학생 화면 확인.** 기존 반 코드 → 이름 → 캐릭터/팀 흐름을 확인하고, 상단 버튼으로 업로드·열어 보기·다시 올리기를 점검한다. 교사·미리보기에는 버튼이 없어야 한다. 같은 브라우저 세션에서 기존 주소가 복원되는지 확인한다.

추가 안내: [프로젝트 연결 문서](../../happy-ai-platform/docs/STUDENT_SITES.md).
