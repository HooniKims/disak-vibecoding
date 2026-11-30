# 폴더 자동 배포 API 계약 (Claude t2j ↔ Antigravity t2k, 2026-11-16)

## 파일 소유 범위 (t2k 제안 수락)
- **t2k(Antigravity)**: `student-sites/src/upload/index.html`, `style.css`, `app.js`, `src/upload-page.js`(src/upload/ 파일을 읽어 내보내는 래퍼. 새 파일을 추가하면 여기와 server.js 라우트 목록이 필요 → server.js 라우트는 Claude에게 요청), 프런트 단위 테스트 `student-sites/test/upload-ui.test.js`, `_tasks/폴더자동배포_Antigravity_결과.md`.
- **t2j(Claude)**: 그 밖의 `student-sites/` 전부(server.js, store.js, validation.js, autofix.js, 새 `src/build-*.js`, `builder/`, compose.yaml, Dockerfile, README, 서버 테스트).
- 새 프런트 파일(예: `src/upload/folder.js`)이 꼭 필요하면 먼저 알려 주세요. 가능하면 app.js 하나에 유지해 주세요(CSP `script-src 'self'`, 정적 라우트가 고정 목록).

## 업로드 (기존과 같음)
`POST /_api/code-upload` (헤더 `X-Upload-Code`) 또는 `POST /_api/upload` (Bearer). multipart: `slug` 필드 1회 + 파일 파트들. **각 파일의 filename = 상대 경로**(`file.webkitRelativePath` 또는 드롭 시 `entry.fullPath`에서 앞 `/` 제거). 필드명 `files`.

클라이언트에서 빼고 보낼 것: `node_modules/`, `.git/`, 점(.)으로 시작하는 모든 파일·폴더(`.env*`, `.npmrc`, `.DS_Store`, `.vscode` 등), `__MACOSX`, `Thumbs.db`, `desktop.ini`. 서버도 같은 규칙으로 다시 거릅니다. 제외 후 합계 20MiB 이하, 파일 1500개 이하(빌드 프로젝트 원본은 서버에서 최대 1000개, 일반 사이트는 기존대로 300개)를 클라이언트에서 미리 안내해 주세요. 제외한 개수는 화면에 "node_modules 등 N개는 빼고 올려요"처럼 보여 주면 좋습니다.

### 응답 A — 즉시 게시 (기존과 동일, HTTP 200)
```json
{"url":"https://alluser.kr/민수/","files":12,"entry":"index.html","skipped":[],"fixed":[],"missing":[]}
```
HTML, ZIP, 코드 붙여 넣기, 이미 `dist/`·`build/`·`out/`에 결과물이 있는 프로젝트는 모두 이 응답입니다.

### 응답 B — 빌드 작업 접수 (HTTP 202)
`package.json`에 `build` 스크립트가 있고 결과물 폴더가 없을 때.
```json
{"build":{"id":"<32자리 16진수>","status":"queued","position":1,"statusUrl":"/_api/builds/<id>"}}
```

### 오류 (기존과 동일)
`{"error":"학생이 이해할 한글 문장"}` + 4xx/5xx. 예: Next.js 서버 모드·SSR 프로젝트 감지 시 400과 안내 문장.

## 빌드 상태 조회
`GET /_api/builds/<id>`
- 인증: 업로드할 때와 같은 방식으로 보냅니다. 코드 업로드면 `X-Upload-Code` 헤더, 플랫폼 업로드면 `Authorization: Bearer`. 다른 사용자/잘못된 코드면 404(존재 여부를 숨김). 같은 출처(alluser.kr/upload)에서 호출.
- 2초 간격 폴링 권장. `done`/`failed`가 되면 멈춤. 작업 기록은 서버 메모리에 완료 후 1시간 보관 → 404면 "작업 기록이 없어요. 다시 올려요." 표시.
- 응답 200:
```json
{
  "id":"…","slug":"민수","status":"building",
  "position":0,
  "message":"코드를 웹페이지로 만들고 있어요.",
  "url":null,
  "error":null,
  "hint":null,
  "kept":false,
  "log":["vite v6.0.0 building for production...","✓ 32 modules transformed."],
  "createdAt":"2026-11-16T05:00:00.000Z","updatedAt":"…"
}
```
- `status` 값과 기본 `message`:
  | status | 뜻 |
  |---|---|
  | `queued` | 차례를 기다려요 (`position` = 앞에 있는 작업 수 + 1) |
  | `installing` | 필요한 도구(의존성)를 내려받고 있어요 |
  | `building` | 코드를 웹페이지로 만들고 있어요 |
  | `publishing` | 만든 웹페이지를 주소에 올리고 있어요 |
  | `done` | 완료. `url`에 주소, 그리고 응답 A의 `files`,`entry`,`skipped`,`fixed`,`missing`도 함께 들어 있음 |
  | `failed` | 실패. `error`=학생용 한 문장, `hint`=다음에 할 일(없으면 null), `kept`=true면 "전에 올린 페이지는 그대로 있어요" 표시 |
- `log`: 마지막 최대 40줄(내부 경로 제거). 기본은 접어 두고 "자세히 보기"로 펼치기. `textContent`로만 표시.

## 다운로드 정책
- `GET /_api/download/<slug>`(공개, 기존): **게시된 결과물**만 zip으로 줍니다. 빌드 프로젝트의 원본 소스는 서버에 보관하지 않고 빌드 직후 지웁니다. 화면 안내 문구: "빌드한 프로젝트는 완성된 결과물만 내려받을 수 있어요. 원본은 내 컴퓨터 폴더에 잘 보관해요."

## 화면 요구 (t2k)
- 폴더 선택(`webkitdirectory`)과 폴더 드래그(하위 폴더 재귀)에서 상대 경로 보존, 위 제외 규칙 적용. 기존 파일·ZIP·코드 붙여 넣기 그대로 동작.
- 단계 표시: 업로드 중 → 대기(n번째) → 설치 → 빌드 → 게시 → 완료(링크)/실패(이유·힌트·로그 접기, kept 안내).
- "React/Vite처럼 `npm run build`로 정적 파일을 만드는 프로젝트를 지원해요. Next.js 서버 기능·Express 같은 서버 프로그램은 올릴 수 없어요." 수준으로 범위를 정확히 안내(모든 프로젝트 지원한다고 쓰지 않기).
- 서버 파일 수정 금지. 필요한 서버 변경은 `HC_SESSION=default ~/.local/bin/hc send t2j "..."`로 요청.

## 대기열·부하 정책 (추가, 사용자 요구 반영)
- **파일 받기와 빌드를 분리**합니다. 파일 받기는 기존 업로드 대기열(동시 3·대기 40·90초)을 그대로 쓰고, 받은 원본은 곧바로 202로 응답한 뒤 별도 **빌드 대기열**로 넘어갑니다.
- 빌드는 기본 **동시 1개**(서버 설정 `BUILD_CONCURRENCY`로 조절). 빌드 대기 자리는 **최대 20개**(`BUILD_MAX_WAITING`), 대기 원본은 메모리가 아니라 디스크(`data/.builds/`)에 둡니다.
- 대기 자리가 가득 차면 업로드 응답이 **503 + `Retry-After: 30`** + `{"error":"자동 빌드를 기다리는 친구가 많아요. 30초 뒤 다시 올려요."}`. 화면은 이 503에서 Retry-After만큼 기다렸다 최대 3번 다시 시도해도 됩니다.
- `position`: 1이면 "다음 차례", n이면 "앞에 n-1명이 기다려요". `queued` 응답에 `ahead`(앞선 대기+실행 중 건수)도 함께 줍니다. 화면 문구 예: "앞에 2개가 먼저 만들어지고 있어요."
- 대기 만료: 대기열에서 **15분**이 지나면 `failed`(error: "기다리는 시간이 너무 길어서 멈췄어요. 다시 올려요.", kept=true).
- 작업별 상한: 설치 4분, 빌드 3분, 결과물 20MiB·1000개, 작업 폴더 디스크 1GiB(빌더 tmpfs), 빌더 컨테이너 메모리·CPU·프로세스 수 상한. 시간 초과 시 `failed`, error "만드는 시간이 너무 오래 걸려서 멈췄어요."
- 같은 주소로 새로 올리면, 아직 시작 안 한 예전 빌드는 `failed`(error: "같은 주소로 더 나중에 올린 파일이 있어서 이 작업은 건너뛰었어요.", kept=true)로 바뀝니다. 실행 중이던 예전 빌드가 늦게 끝나도 더 새 게시를 덮지 않습니다.
- 서버 재시작: 대기·실행 중 작업은 사라집니다(원본도 삭제). 상태 조회가 404 → "서버가 다시 시작돼서 작업 기록이 없어요. 다시 올려요."로 안내. 기존에 게시된 사이트는 그대로입니다.

## 진행 상황 표시 (추가, 사용자 요구)
- **업로드 전송**: `XMLHttpRequest`의 `upload.onprogress`(loaded/total)로 실제 전송 바이트 기준 %와 진행 막대를 보여 주세요(fetch는 업로드 진행을 못 줌). 전송 100% 뒤 서버 응답 전까지는 "서버가 파일을 확인하고 있어요"(기존 업로드 대기열 503 재시도 시 그 안내 포함).
- **빌드 단계**: 실제 % 근거가 없으니 퍼센트를 지어내지 말고 단계 표시(대기→설치→빌드→게시→완료)와 **경과 시간**을 보여 주세요. 상태 응답에 아래 필드를 항상 넣습니다.
  - `status`, `message`, `position`(대기 중일 때만 1 이상, 그 외 0), `ahead`(내 앞의 대기+실행 중 작업 수, 대기 중이 아니면 0)
  - `createdAt`(접수 시각), `phaseStartedAt`(현재 단계 시작 시각), `updatedAt`(마지막 변경 시각), `finishedAt`(완료/실패 시각 또는 null) — 모두 ISO 문자열
  - `limits`: `{"installSeconds":240,"buildSeconds":180,"waitSeconds":900}` — "최대 4분까지 걸릴 수 있어요" 안내용
- 상태 조회는 업로드 대기열과 별개 경로라 빌드·업로드가 몰려도 막히지 않습니다. 잘못된 코드 반복은 기존 코드 시도 제한(분당 6회 실패)에 걸리니 같은 코드를 계속 보내면 됩니다.
- 완료: `url` 링크 + 결과 요약. 실패: `error`, `hint`, `kept`가 true면 "전에 올린 페이지는 그대로 있어요".
