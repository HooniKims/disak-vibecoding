# 11/2 학생 웹페이지 배포 — 작업 A 완료 보고

## 결과와 작업 범위

프로젝트 루트의 새 `student-sites/` 폴더에 Node 22 NAS 서버를 구현했다. 폴더/ZIP 업로드, Supabase 사용자 확인, 한 사용자당 한 주소 소유권, 원자적 재업로드, 정적 파일과 갤러리, 관리자 삭제, CORS, 업로드 속도 제한을 포함한다.

`happy-ai-platform/`은 열거나 수정하지 않았다. 작업 B 구현, 배포, NAS·NPM·DNS 설정 변경, 운영 DB 쓰기를 하지 않았다. 실제 비밀 값을 읽거나 출력하지 않았으며 `.env`를 만들지 않고 `.env.example`만 작성했다. Playwright를 사용하지 않았다.

## 추가한 파일

| 파일 | 내용 |
| --- | --- |
| `student-sites/package.json`, `package-lock.json` | Node 22, 시작/테스트 명령, 고정 의존성 |
| `student-sites/.env.example` | 필수 환경 변수의 자리표시자와 기본 Origin |
| `student-sites/.gitignore`, `.dockerignore` | `.env`, 데이터, 의존성 폴더 제외 |
| `student-sites/Dockerfile` | Node 22 Alpine, 운영 의존성만 설치, 8090 헬스체크 |
| `student-sites/compose.yaml` | 8090 포트, `./data:/app/data`, 지정된 환경 변수 4개, 재시작 정책·리소스 제한 |
| `student-sites/src/main.js` | 시작 설정과 종료 처리, 비밀 정보를 출력하지 않는 로그 |
| `student-sites/src/server.js` | API, Supabase 인증, CORS, 속도 제한, 갤러리·정적 파일·404 |
| `student-sites/src/multipart.js` | 상대 경로를 보존하는 스트리밍 multipart 수신과 크기 제한 |
| `student-sites/src/validation.js` | slug·예약어·확장자·경로·용량·파일 수·index 검사 |
| `student-sites/src/zip.js` | ZIP 경로·파일 유형·CRC 검사와 크기를 제한한 압축 해제 |
| `student-sites/src/store.js` | 소유권, 임시 저장, 원자적 포인터 교체, 삭제, 재시작 복구 |
| `student-sites/test/validation.test.js` | 파일·ZIP·경로·slug 검증 테스트 |
| `student-sites/test/server.test.js` | 목 Supabase를 사용하는 HTTP/API 통합 테스트 |
| `student-sites/test/store.test.js` | 교체 중 읽기·소유권 영속성·실패 및 중단 복구 테스트 |
| `student-sites/README.md` | API 계약, 프런트 연결 예시, NAS 배포·관리자 삭제·백업 순서 |
| `보낼자료/만들기/REPORT_1102_student_sites_A.md` | 이 보고서 |

운영 직접 의존성은 `busboy@1.6.0` 하나다. ZIP 해제는 Node 내장 `zlib`를 사용하며, `fflate@0.8.2`는 테스트 ZIP 생성용 개발 의존성이다. 테스트용 설치로 `student-sites/node_modules/`가 생성됐으며 배포/커밋 대상에서 제외된다.

## 작업 B가 사용할 확정 API 계약

브리프에 JSON 형태가 명시되지 않은 `me`, `check`, 오류는 작업 중 사용자 확인을 받아 아래 형태로 확정했다.

| 요청 | 성공 응답 |
| --- | --- |
| `POST /_api/upload` | 200, `{"url":"https://alluser.kr/<slug>/"}` |
| `GET /_api/me` | 200, `{"slug":"<slug>","url":"https://alluser.kr/<slug>/"}` 또는 JSON `null` |
| `GET /_api/check?slug=<slug>` | 200, `{"available":true}` 또는 `{"available":false}` |
| `DELETE /_api/sites/<slug>` | 204, 본문 없음 |

- 모든 애플리케이션 API 오류: `{"error":"쉬운 한글 메시지"}`. 별도의 `message`, `code`, `data`, `success` 필드는 없다.
- upload/me는 `Authorization: Bearer <Supabase access token>`, 삭제는 `x-admin-token`을 사용한다. check는 공개 조회다.
- multipart는 `slug` 텍스트 필드 하나와 파일들이다. 파일 필드명은 `files`를 권장하며 `files[]`도 허용한다. 폴더 파일은 `formData.append('files', file, file.webkitRelativePath || file.name)`로 상대 경로를 filename에 넣는다. 별도 paths 필드는 없다.
- 자기 주소도 check에서는 이미 사용 중인 `false`다. 재업로드는 me에서 받은 slug로 진행한다.
- 남의 주소 및 한 사용자의 두 번째 주소 요청은 409다. 업로드 시점에 소유권을 다시 확인한다.
- CORS는 upload/me/check에서만 지정된 Origin을 허용한다. 기본값은 `https://hy.alluser.kr,http://localhost:5173`이다.

## 저장 방식과 검증 결과

검증된 파일을 `.staging/`에 쓴 뒤 `.releases/<uuid>/`로 옮기고, `data/sites/<slug>`의 서버 관리 상대 링크를 `rename` 한 번으로 교체한다. 업로드된 심볼릭 링크는 거절한다. 이 구조로 비어 있지 않은 디렉터리 교체 사이에 생기는 404 공백을 피한다.

`data/owners.json`은 브리프의 `{slug:userId}` 형식을 그대로 유지한다. 소유권과 게시 전환은 직렬 처리하고 `.transaction.json`으로 프로세스 중단을 복구한다. 이미 열린 파일 디스크립터는 이전 파일 정리 중에도 읽을 수 있다. 소유권 파일이 손상되거나 기존 게시물이 있는데 파일이 누락되면, 데이터를 삭제하지 않고 시작을 중단한다.

2026-11-02, **Node v22.23.4에서 테스트 35개 모두 통과**했다.

```text
실행: npm exec --yes --package=node@22 -c 'node --version && npm test'
실제 테스트 스크립트: node --test
tests 35 / pass 35 / fail 0 / skipped 0
```

검증 범위:

- slug 정규식·예약어·경계 길이, 전체 허용 확장자와 금지 확장자
- 정확히 20MiB·300개 허용, 초과 거절, 루트 index 필수, 최상위 폴더 한 겹 제거
- 상대 경로와 한글 파일명, 경로 탐색·절대 경로·심볼릭 링크·특수 파일 차단
- stored/deflate ZIP, 손상된 ZIP, 거짓 용량, 압축 폭탄 크기 제한
- Supabase 호출 경로·Bearer·apikey, 만료/실패 응답과 오류 JSON
- 최초 선점 충돌, 한 사용자 한 주소, 동시 요청, 재업로드와 이전 파일 제거
- 연속 읽기 중 원자적 교체, 이미 열린 파일의 읽기 유지, 실패 시 원본 유지
- 재시작 영속성, 커밋 전후 중단 복구, 데이터 정리, 소유권 손상/누락 시 보존
- MIME·리다이렉트·60초 캐시·nosniff·한글 404·디렉터리 목록 차단·HEAD·미디어 range
- 갤러리의 이름·주소·갱신 시각, CORS allowlist와 preflight
- 사용자별 분당 10회, 동시 업로드 2개 제한, 업로드 연결 중단 후 복구
- 관리자 인증·삭제·소유권 해제

추가로 Compose YAML을 파싱해 포트, 볼륨, 환경 변수 4개의 구성을 확인했다. 현재 컴퓨터의 Homebrew Node 22는 공유 라이브러리 누락으로 실행되지 않아, 기존 설치를 변경하지 않고 npm으로 별도 확보한 Node 22를 사용했다.

**미검증:** 로컬에 Docker 명령이 없어 이미지 빌드·실제 컨테이너 구동은 수행하지 못했다. 실제 Supabase, NAS, NPM, HTTPS, 작업 B와의 운영 연동도 수행하지 않았다. Supabase 테스트는 전부 목이다.

## Claude가 할 일 — 순서대로

1. `student-sites/`의 배포 파일을 File Station으로 `/volume1/docker/student-sites/`에 올린다. `node_modules/`와 로컬 데이터는 제외한다.
2. NAS 폴더에 `data/`와 `.env`를 준비한다. `.env.example`을 바탕으로 Supabase URL/anon key, 무작위 ADMIN_TOKEN, ALLOWED_ORIGINS를 설정한다. 값이 보이는 로그·스크린샷·`docker compose config` 출력을 남기지 않는다.
3. Container Manager에서 해당 폴더의 `compose.yaml`로 프로젝트를 생성하고 빌드/시작한다. `8090:8090`, `./data:/app/data`, healthy 상태를 확인한다.
4. NPM에서 `alluser.kr`을 NPM이 접근할 수 있는 NAS 내부 주소의 8090으로 연결하고 인증서를 적용한다. 컨테이너명을 목적지로 쓸 경우 동일 Docker 네트워크 연결을 먼저 확인한다. DNS는 기존 설정을 유지한다.
5. NPM 업로드 크기를 서버의 21MiB 요청 상한보다 크게 설정한다(예: `client_max_body_size 22m;`). 전달 시간 130초와 API 캐시 비활성도 확인한다.
6. 작업 B의 `VITE_SITES_API`와 확정 API 계약을 맞춘다. 기본 주소는 `https://alluser.kr`이다.
7. 실제 학생 세션으로 첫 업로드 → 페이지 열기 → 같은 주소 재업로드 → 다른 계정 409 → 서버 재시작 후 보존 → 관리자 삭제를 검증한다. 관리자 삭제 방법은 README의 토큰 비출력 예제를 따른다.

같은 data 볼륨에 서버를 한 개만 실행한다. ZIP은 ZIP32의 stored/deflate와 UTF-8/ASCII를 지원하며 암호 ZIP·ZIP64는 지원하지 않는다. 속도 제한 카운터는 메모리에 있어 재시작 시 초기화된다. 백업은 서버 정지 후 숨김 폴더와 심볼릭 링크를 포함한 data 전체를 보존한다.
