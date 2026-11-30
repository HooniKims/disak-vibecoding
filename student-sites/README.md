# 학생 웹페이지 서버

Node.js 22로 학생의 정적 웹페이지를 받아 `https://alluser.kr/<slug>/`에서 제공해요. 이 폴더는 **작업 A**만 포함해요. 수업 플랫폼의 작업 B와 별도로 배포해요.

## 로컬 실행과 테스트

```sh
cd student-sites
npm ci
npm test
cp .env.example .env
# .env를 편집기에서 채운 다음 실행해요.
npm start
```

Node 22를 사용해요. 서버 포트는 8090이에요. 테스트는 임시 폴더와 목 Supabase 응답만 사용하며 실제 Supabase·NAS·운영 DB에 접속하지 않아요. `npm start`는 `.env`를 읽고, Docker에서는 Compose가 환경 변수를 전달해요. `.env`는 커밋·출력하지 않아요. `.gitignore`와 `.dockerignore`가 `.env`, `data/`를 제외해요.

운영 의존성은 스트리밍 multipart 파서 `busboy` 하나예요(전이 의존성 `streamsearch`). ZIP은 Node 내장 `zlib`로 크기 제한을 걸어 해제하고 중앙 디렉터리·경로·Unix 파일 유형·CRC를 검사해요. `fflate`는 테스트 ZIP 생성에만 사용하며 운영 이미지에 설치하지 않아요.

## 작업 B와의 API 계약

기본 API 주소는 `https://alluser.kr`이에요. 아래 JSON 키와 형태를 그대로 사용해요. 브리프에 형태가 없던 `me`, `check`, 오류 응답은 사용자 확인을 받아 아래처럼 확정했어요.

| 요청 | 인증/입력 | 성공 응답 |
| --- | --- | --- |
| `POST /_api/upload` | `Authorization: Bearer <access token>` + multipart | HTTP 200, `{"url":"https://alluser.kr/alice/"}` |
| `GET /_api/me` | Bearer | HTTP 200, `{"slug":"alice","url":"https://alluser.kr/alice/"}` 또는 JSON `null` |
| `GET /_api/check?slug=alice` | 인증 불필요 | HTTP 200, `{"available":true}` 또는 `{"available":false}` |
| `DELETE /_api/sites/alice` | `x-admin-token` | HTTP 204, 본문 없음 |

모든 애플리케이션 API 오류는 `{"error":"학생이 할 일을 알려 주는 한글 메시지"}`예요. 별도 `message`, `code`, `data`, `success` 필드는 없어요. JSON API에는 `Cache-Control: no-store`를 사용해요.

| HTTP 상태 | 의미 |
| --- | --- |
| 400 | 잘못된 slug·경로·확장자·ZIP, `index.html` 누락 등 |
| 401 | 로그인/관리자 인증 없음 또는 만료 |
| 403 | 허용하지 않은 Origin 또는 CORS 사전 요청 |
| 404 | 없는 API 또는 삭제할 사이트 없음 |
| 405 | upload/me/check의 지원하지 않는 메서드 |
| 409 | 다른 사람의 slug 또는 한 사용자가 두 번째 slug를 요청 |
| 413 | 20MiB·300개 또는 multipart 제한 초과 |
| 429 | 사용자별 1분간 업로드 시도 10회 초과, `Retry-After` 포함 |
| 503 | Supabase 확인 지연/실패, 대기열 40명 초과 또는 대기 90초 초과. 업로드 응답에는 `Retry-After: 3` 포함 |
| 500 | 내부 처리/저장 오류, 내부 경로·토큰·예외 내용은 노출하지 않음 |

`check`는 공개 조회일 때 현재 소유자가 없으면 `true`예요. Bearer를 함께 보내면 같은 반·학생의 자기 주소도 `true`예요. 다시 올릴 때는 `me`의 slug를 사용해요. `check`는 예약을 하지 않으며, 최종 소유권은 업로드 커밋 시점에 다시 확인해요. 인증은 요청마다 `${SUPABASE_URL}/auth/v1/user`에서 검증한 뒤, 같은 학생 Bearer와 공개 anon 키로 `v3_sessions(user_id)` → `v3_students(id,class_id,name)`를 RLS 조회해요. 소유 키는 `class_id:student_id`이며 클라이언트 이름·ID를 믿지 않아요. service-role 키는 쓰지 않아요.

기존 `owners.json`의 user.id 항목은 원래 사용자가 계속 조회·덮어쓸 수 있어요. 학생 연결이 확인된 원래 사용자가 재업로드하면 원자적 게시 전환과 함께 반·학생 소유 키로 이전하고, 이후 새 기기에서도 같은 학생 주소를 복원해요. 아직 이전하지 않은 옛 항목을 새 익명 사용자만으로 자동 추정해 넘기지는 않아요. 학생 세션 연결이 없는 사용자는 기존 자기 옛 주소만 유지할 수 있고 새 주소는 만들 수 없어요.

### multipart 필드와 상대 경로

- 일반 텍스트 필드 `slug`를 정확히 한 번 보내요.
- 파일 필드명은 `files`를 권장해요. 서버는 파일 필드명에 의존하지 않아 `files[]`도 받아요.
- 폴더 업로드는 각 파일의 **multipart filename**에 상대 경로를 넣어요. 별도 `paths` 필드는 없어요.
- ZIP은 파일 파트 하나로 보내요. ZIP과 개별 파일을 섞지 않아요.
- 브라우저가 boundary를 만들도록 `Content-Type`을 직접 설정하지 않아요.

```js
const body = new FormData();
body.append('slug', slug);
for (const file of selectedFiles) {
  body.append('files', file, file.webkitRelativePath || file.name);
}
const response = await fetch(`${apiBase}/_api/upload`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${session.access_token}` },
  body,
});
const result = await response.json();
if (!response.ok) throw new Error(result.error);
// result.url을 학생에게 보여 줘요. 토큰은 저장하거나 출력하지 않아요.
```

## 파일 규칙과 제공 방식

- slug는 앞뒤 공백 제거 → NFC 정규화 → 영어 소문자 변환 후 검사해요. 완성형 한글·영어 소문자·숫자·`-`로 2~20글자이며 처음과 끝은 `-`를 쓸 수 없어요. 기존 영어 주소와 호환되도록 영어·숫자·`-`만 쓰는 기존 규칙 `^[a-z0-9][a-z0-9-]{2,29}$`도 계속 허용해요(3~30자, 기존에 가능했던 끝의 `-` 포함). 자모만·중간 띄어쓰기·이모지·특수문자는 거절해요. 예약어 전체 목록은 `src/validation.js`의 `RESERVED`에 있어요.
- 예를 들어 ` 민수의GAME `과 같은 이름의 NFD 입력은 모두 `민수의game`으로 저장해요. `owners.json`의 키와 사이트 포인터 이름은 NFC 한글을 사용하며 API의 url은 `https://alluser.kr/민수의game/`처럼 한글 그대로예요. 갤러리 href·리다이렉트 Location·삭제 경로에는 `encodeURIComponent(slug)`를 사용해요. 파일의 상대 경로는 slug와 별개여서 임의로 정규화하지 않아요.
- 사용자 한 명당 주소 하나를 소유해요. 같은 주소로 다시 올리면 사이트 전체를 교체해요. 새 업로드에 없는 이전 파일도 사라져요.
- 허용 확장자: `html htm css js mjs json txt md png jpg jpeg gif svg webp ico bmp mp3 wav ogg mp4 webm woff woff2 ttf otf`. 확장자 대소문자는 구분하지 않지만 첫 화면은 정확히 `index.html`이어야 해요.
- 파일 합계 **20MiB(20 × 1024 × 1024바이트) 이하**, 파일 **300개 이하**예요. ZIP도 압축 파일 자체와 해제한 파일 각각 20MiB 이하예요. multipart 헤더를 포함한 전체 요청 상한은 21MiB예요.
- 모든 파일이 공통 최상위 폴더 하나 안에 있으면 그 폴더를 한 번 벗겨요. 압축 안의 빈 디렉터리는 파일 개수에 포함하지 않아요.
- 절대 경로·`..`·역슬래시·제어 문자·중복 경로·심볼릭 링크·특수 파일을 거절해요. 학생 파일을 서버 코드로 실행하지 않아요.
- ZIP32의 stored/deflate 방식과 UTF-8/ASCII 파일명을 지원해요. 암호 ZIP·ZIP64·다른 압축 방식·손상된 ZIP은 다시 압축하도록 안내해요. `.DS_Store`나 `__MACOSX`의 부가 파일도 허용 확장자가 아니면 거절하므로 이런 파일은 제외해요.
- `/<slug>`는 `/<slug>/`로 308 리다이렉트해요. 하위 디렉터리의 `/` 주소는 그 안의 `index.html`만 제공해요. 디렉터리 목록은 보여 주지 않아요.
- 정적 파일은 MIME, `X-Content-Type-Options: nosniff`, `Cache-Control: no-cache`와 게시 릴리스별 ETag을 설정해요. GET/HEAD의 If-None-Match가 같으면 본문 없는304를 돌려줘요. 같은초·같은크기로 덮어써도 릴리스가 달라 ETag도 바뀌어요. Last-Modified는 안내용이며 초 단위 충돌을 피하려고 이것만으로304를 보내지 않아요. HEAD와 단일 byte-range 요청도 지원해요. 없는 페이지는 한글 404 페이지예요.
- `/`에는 이름·주소·한국 시간 기준 갱신 시각을 보여 줘요. 쿠키나 학생 토큰을 저장하지 않아요.
- CORS는 upload/me/check에서만 허용해요. 기본 허용 Origin은 `https://hy.alluser.kr,http://localhost:5173`이며 와일드카드·credentials는 사용하지 않아요. `Access-Control-Expose-Headers: Retry-After`로 플랫폼이 재시도 시간을 읽게 해요. Origin 없는 서버/CLI 요청은 Bearer/관리자 인증을 그대로 검사해요.
- 속도 제한은 인증된 사용자별 고정 60초 구간에서 업로드 시도 10회예요. 자동 재시도도 시도 횟수에 포함되고, 재시작하면 카운터가 초기화돼요.
- 업로드는 동시에 3개를 처리하며, 나머지 최대 40개는 FIFO 대기열에서 최대 90초 기다려요. 자리가 나면 자동으로 처리하고, 대기열이 가득 찼거나 대기 시간이 지나면 503을 반환해요. 대기 중 본문 스트림은 일시 정지해 40명분 파일을 메모리에 쌓지 않아요. 전송 중이든 전송을 끝내고 응답을 기다리는 중이든 연결을 끊으면 대기열에서 제거해요.
- 업로드 본문을 다 읽기 전에 오류 응답이 필요하면 `Connection: close`를 붙이고 남은 본문을 버려요(drain). 클라이언트가 아직 본문을 전송하는 경우에도 오류 응답을 마칠 수 있어요.
- 플랫폼은 업로드 503에만 `Retry-After`만큼 기다려 최대 3번 다시 시도해요(최초 요청 포함 최대 4회). 헤더가 없거나 잘못됐으면 3초를 기다려요. 기다리는 동안 ‘친구들 파일을 차례로 올리고 있어요. 조금만 기다려요.’를 표시해요. 대기를 수용하도록 서버 요청 제한과 플랫폼의 업로드 시도별 제한은 240초예요.

## 저장과 원자적 교체

```text
data/
  owners.json             # {"slug":"class_id:student_id"}; 옛 user.id도 호환
  sites/<slug>            # 서버가 만든 상대 심볼릭 링크
  .releases/<uuid>/       # 검증을 마친 실제 사이트 파일
  .staging/<uuid>/        # 준비 중인 업로드
  .transaction.json       # 교체/삭제 도중에만 존재하는 복구 기록
```

검증 후 임시 디렉터리에 파일을 쓰고 `.releases/`로 옮긴 다음, `sites/<slug>` 링크를 `rename` 한 번으로 교체해요. 비어 있지 않은 디렉터리 두 개를 순서대로 옮기는 방식에서 생기는 404 공백이 없어요. 이는 서버가 생성하는 게시 포인터이며 **업로드된 심볼릭 링크는 허용하지 않아요**. 읽기 요청은 파일을 연 뒤 교체 잠금을 풀기 때문에 이미 열어 둔 파일은 이전 버전 정리 중에도 끝까지 읽을 수 있어요.

소유권 변경과 게시 포인터 변경은 한 프로세스 안에서 직렬 처리해요. 변경 전 복구 기록을 남기고, 재시작하면 포인터의 실제 상태에 맞춰 소유권을 복구해요. 미완료 임시 폴더와 사용하지 않는 버전은 시작 시 정리해요. 소유권 파일이 손상됐으면 임의로 초기화하지 않고 시작을 중단해요.

**같은 data 볼륨에는 서버를 한 개만 실행해요.** 클러스터/여러 컨테이너가 같은 볼륨을 공유하는 구성은 지원하지 않아요. 백업은 서버를 중지한 상태에서 `data/` 전체를 숨김 파일과 심볼릭 링크까지 보존해요. `sites/`만 따로 복사하거나 파일을 직접 고치지 않아요. 복구 기록은 프로세스 중단을 다루며 NAS 전원 장애에 대한 별도의 파일시스템 백업을 대신하지 않아요.

## Claude가 할 NAS 배포 순서

아래는 실행하지 않은 인계 절차예요. NAS·NPM·DNS·운영 DB는 이 작업에서 변경하지 않았어요.

1. File Station으로 이 프로젝트 파일을 `/volume1/docker/student-sites/`에 올려요. `Dockerfile`, `compose.yaml`, `package.json`, `package-lock.json`, `src/`가 필요해요. `node_modules/`나 로컬 테스트 데이터는 올리지 않아요.
2. 같은 폴더에 `data/`를 만들고 `.env.example`을 `.env`로 복사해요. `SUPABASE_URL`, 기존 프로젝트의 `SUPABASE_ANON_KEY`, 충분히 긴 무작위 `ADMIN_TOKEN`, `ALLOWED_ORIGINS`를 편집기로 채워요. 비밀 값이나 Compose 환경 변수 출력은 보고서·스크린샷·로그에 남기지 않아요. `docker compose config`도 실제 환경 값을 출력하므로 피해야 해요.
3. DSM Container Manager → 프로젝트 → 생성에서 이름 `student-sites`, 경로 `/volume1/docker/student-sites/`, 기존 `compose.yaml`을 선택하고 빌드/시작해요. 8090 포트와 `./data:/app/data` 바인드를 확인해요. 이미지가 빌드될 때 패키지 다운로드가 필요해요.
4. 컨테이너 상태가 healthy인지 확인하고 NAS 내부에서 8090의 `/`가 열리는지 확인해요. 이미지에는 Node 22를 사용하고, 루트 파일시스템은 읽기 전용이며 쓰기는 data 볼륨에 한정해요.
5. Claude가 Nginx Proxy Manager의 `alluser.kr` 프록시를 설정해요. `npm-app`에서 도달 가능한 **NAS 내부 주소:8090**으로 전달하면 기본 Compose 구성을 그대로 사용할 수 있어요. 컨테이너명 `student-sites:8090`을 사용하려면 두 컨테이너를 같은 Docker 네트워크에 연결해야 하므로 Claude가 기존 NPM 네트워크를 확인해요. 브리프의 DNS는 그대로 둬요.
6. NPM에서 인증서를 연결하고 HTTPS를 적용해요. 업로드 경로의 `client_max_body_size 22m;`와 대기열을 수용할 전달 시간(`proxy_read_timeout 250s;`, `proxy_send_timeout 250s;`)을 확인해요. API 응답을 캐시하지 않아요. 프록시가 먼저 거절한 오류는 NPM의 HTML 응답일 수 있으므로 서버 상한 21MiB보다 프록시 상한을 크게 둬요.
7. 작업 B에서 `VITE_SITES_API=https://alluser.kr`를 사용하고, 허용 Origin과 실제 플랫폼 주소가 같은지 확인해요. 플랫폼 배포는 작업 B 인계에 따라 Claude가 진행해요.
8. 실제 학생 세션으로 최초 업로드 → 링크 열기 → 같은 주소 재업로드 → 다른 계정의 동일 slug 409 → 관리자 삭제를 확인해요. 서버 재시작 후 소유권과 페이지가 유지되는지도 확인해요. 이 최종 연동 검증은 이 작업에서 수행하지 않았어요.

## 관리자 삭제

`DELETE /_api/sites/<slug>`에 `.env`의 `ADMIN_TOKEN` 값을 `x-admin-token` 헤더로 전달해요. 성공은 **204, 본문 없음**이에요. 페이지와 소유권을 함께 삭제하므로 해당 학생과 slug 모두 다시 등록할 수 있어요.

관리자 컴퓨터의 이 프로젝트 폴더에서 다음처럼 실행할 수 있어요. 실제 토큰을 명령행 문자열에 적거나 출력하지 않아요. 아래 예제의 `alice`를 삭제할 주소로 바꿔요.

```sh
node --env-file=.env --input-type=module - alice <<'JS'
import { validateSlug } from './src/validation.js';
if (!process.env.ADMIN_TOKEN) process.exit(1);
try {
  const slug = validateSlug(process.argv[2]);
  const response = await fetch(`https://alluser.kr/_api/sites/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { 'x-admin-token': process.env.ADMIN_TOKEN },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  console.log(`삭제 결과: HTTP ${response.status}`);
  process.exitCode = response.status === 204 ? 0 : 1;
} catch {
  console.error('삭제 요청을 완료하지 못했어요. 서버 연결을 확인해요.');
  process.exitCode = 1;
}
JS
```

컨테이너/프로젝트를 정지하거나 삭제해도 바인드된 `data/`는 따로 지우지 않는 한 남아요. 전체 서비스 폐기는 먼저 데이터를 백업하고 Claude가 진행해요.

## 업로드 자동 정리

새 업로드는 `src/autofix.js`에서 인코딩·코드 울타리·HTML 기본 틀·확실하게 찾을 수 있는 리소스 경로를 정리한 뒤 저장해요. CSS/JS만 있으면 첫 화면을 만들고, 안쪽 ZIP은 한 단계까지 풀어요. 이미 저장된 사이트에는 적용하지 않아요. 파일 이름이 중복되면 나중 파일을 사용하며, 경로 탈출·파일/폴더 충돌·합계 20MB/300개 제한은 계속 검사해요. 자동 생성·변환 후의 파일에도 같은 제한을 적용해요.

업로드 성공 응답은 기존 `url`, `files`, `entry`, `skipped`에 `fixed: string[]`(최대 12줄), `missing: string[]`(최대 8줄)을 추가해요. 모호하거나 없는 리소스는 원문을 유지하고 `missing`으로 알려 줘요. JS 문자열은 수정하지 않아요. 정상 파일의 바이트는 그대로 보존해요. 빌드가 필요한 원본 프로젝트는 Solar로 옮기기를 시도하고 실패하면 HTML 하나로 다시 만들어 달라는 안내를 반환해요. `dist`/`build`/`out`에 결과물이 있으면 그 폴더를 사용해요. 다운로드 ZIP에는 저장된 정리 결과가 들어가요.

검증: `npm test`에 순수 함수 `test/autofix.test.js`와 실제 HTTP 업로드·서빙·다운로드 검사가 포함돼요. 새 운영 의존성은 없어요.

### HTML이 아닌 원본 올리기

글 파일(.txt·.md·확장자 없음)은 내용으로 HTML/CSS/JS를 판별해요. 코드 블록의 CSS·JS는 함께 보존하고 그림만 있으면 그림을 보는 첫 화면을 만들어요. 규칙으로 첫 화면을 만들 수 없는 글·마크다운·JSX·Vue·TS·다른 언어 원본은 `src/site-fix.js`가 Worker `/api/site-fix`로 보내요. NAS는 이미 설정된 UPLOAD_CODE를 헤더로 사용하며 새 키나 환경 변수가 필요하지 않아요. Worker에는 SITE_FIX_CODE와 UPSTAGE_API_KEY가 필요해요.

AI가 만든 첫 화면과 원본을 함께 저장해요. 원본의 index.html은 original-index.html(충돌 시 번호 추가)로 보존해요. 소스 파일 확장자는 text/plain으로 제공하며 서버에서 실행하지 않아요. 입력 글은 합계 60,000자까지 큰 파일부터 자르고 그림·글꼴은 이름만 보내요. 40초 안에 성공하지 못하면 기존 안내 오류를 반환해요. Worker는 HTML 모양·300KB·외부 연결을 검사하고 한 번 재시도해요. IP 한도는 isolate 메모리에 분당 6회이며 전역 영구 한도는 아니에요.

## 학생 페이지의 함께 쓰는 임시 저장소

`GET /_db.js` 도우미를 불러 쓰면 주소 이름별 JSON 자료를 함께 볼 수 있어요. 파일은 같은 NAS 데이터 볼륨의 `_store/<slug>.json`에 저장해요. 새 컨테이너·DB·키는 필요 없어요. 단일 Node 프로세스에서 slug별 쓰기를 순서대로 처리하고 임시 파일을 rename해요.

`GET /_api/db/<slug>`는 전체, `GET .../<key>`는 값(없으면 null), `PUT .../<key>`는 값 저장, `POST .../<key>`는 목록 추가(id/at 자동), `PATCH .../<key>/<id>`는 항목 수정, `DELETE .../<key>[/<id>]`는 키/항목 삭제예요. 모든 출처에서 인증·쿠키 없이 쓸 수 있고 OPTIONS도 받아요. **임시 자료이며 누구나 읽고 쓰고 지울 수 있어요. 개인정보를 넣지 말아요.**

JSON 요청은 20KiB, 목록 항목도 서버 id/at를 포함해 20KiB, 주소당 전체 1MiB, 키 100개, 목록 최근 500개, IP당 1분 240회까지예요. 목록은 누적할 수 있으므로 전체 목록은 20KiB를 넘을 수 있어요. 항목의 id/at는 PATCH로 바뀌지 않아요. 한도를 넘은 쓰기는 기존 자료를 유지해요. 목록 수가 500개를 넘으면 오래된 것부터 지워요.

관리자 토큰을 기존 X-Admin-Token 헤더로 보내 `GET /_api/db-admin`에서 주소별 bytes/keys/items를 보고, `DELETE /_api/db-admin/<slug>`로 저장소만 비울 수 있어요. 기존 사이트 삭제는 그 저장소도 함께 지워요. 아직 사이트를 올리지 않은 주소도 자료를 저장할 수 있어요. 자동 만료는 없으며 관리자 삭제 전까지 남아요.

```html
<script src="https://alluser.kr/_db.js"></script>
<script>
db.use('정할주소이름');
// 이 주소로 올린 페이지에서는 use를 생략할 수 있어요.
async function addNote(text) { return db.add('글', {내용:text}); }
const stop = db.watch('글', list => console.log(list));
// 화면에서 글을 보여 줄 때 innerHTML 대신 textContent를 써요.
</script>
```

다른 곳의 미리보기에서는 db.use로 주소 이름을 정해요. db.watch는 3초마다 읽고 바뀐 값만 알려 주며, 반환한 stop 함수를 부르면 멈춰요. 여러 탭이 같은 공용 IP를 쓰면 240회 한도를 함께 써요. PATCH는 필드 덮어쓰기이며 원자적 증가 연산은 아니므로 동시에 좋아요 수를 읽어 +1 하는 용도에서는 증가가 겹칠 수 있어요. 여러 Node 프로세스가 같은 볼륨을 동시에 쓰는 구성은 지원하지 않아요.

## 폴더 자동 빌드 배포 (11/16)

`package.json`에 `build` 스크립트가 있고 `dist/`·`build/`·`out/` 결과물이 없는 업로드는 **실제로 설치·빌드한 뒤** 게시해요. AI로 대신 만들지 않아요. 결과물 폴더가 이미 있으면 그 폴더를 그대로 게시해요(빌드 안 함). Next.js·Nuxt·Remix·SvelteKit(정적 어댑터 제외)·Astro 서버 모드·Express 같은 서버 프로그램은 400과 안내 문장으로 거절해요.

- 업로드 응답: 기존 200(즉시 게시) 또는 **202** `{"build":{"id","status","position","ahead","statusUrl"}}`. 계약 전문은 `_tasks/폴더자동배포_API계약.md`.
- 상태: `GET /_api/builds/<id>` — 업로드와 같은 인증(코드 업로드는 `X-Upload-Code`, 수업 계정은 같은 학생 Bearer). 다른 학생은 404. `status`=queued·installing·building·publishing·done·failed, `position`/`ahead`, `createdAt`/`phaseStartedAt`/`updatedAt`/`finishedAt`, `error`/`hint`/`kept`, `log`(최근 40줄, 내부 경로 제거).
- 대기열(`src/builds.js`): 파일 받기(기존 대기열)와 빌드를 분리. 빌드 동시 `BUILD_CONCURRENCY`(기본 1, 최대 4), 대기 `BUILD_MAX_WAITING`(기본 20, 넘으면 503+`Retry-After: 30`), 대기 만료 `BUILD_WAIT_SECONDS`(기본 900). 대기 원본은 `data/.builds/`(디스크)에 두고 시작할 때 비워요. 작업 기록은 메모리에만 있어 재시작하면 사라져요(상태 404 안내, 게시된 사이트는 그대로).
- 같은 주소 순서: 같은 주소로 새로 올리면 대기 중인 예전 빌드는 건너뛰고, 실행 중이던 예전 빌드가 늦게 끝나도 게시 직전(저장소 직렬 구간 안) 세대 검사로 더 새 게시를 덮지 않아요.
- 실패하면 게시 포인터를 바꾸지 않으므로 **기존 사이트가 그대로** 남아요(`kept: true`).
- 빌드한 사이트는 릴리스에 `.site.json` 표시를 남겨 `/<slug>/about`처럼 확장자 없는 주소를 `index.html`로 돌려줘요(점으로 시작하는 파일은 제공·다운로드하지 않음). Vite는 `--base=/<slug>/`, CRA는 `PUBLIC_URL`로 하위 경로를 맞춰요. React Router는 `basename={import.meta.env.BASE_URL}`을 써야 해요.
- 다운로드(`/_api/download/<slug>`)는 게시된 **결과물만** 줘요. 빌드 원본은 서버에 남기지 않아요.

### 격리 빌더 (`builder/`, compose 서비스 `student-builder`, `student-registry`)

- 웹 서버는 원본을 HTTP로 빌더에 보내고 결과물을 받아 기존 검사(`classifyFiles`, 20MB·300개)를 거쳐 게시해요. 웹 컨테이너는 학생 스크립트를 실행하지 않아요. Docker 소켓은 어느 컨테이너에도 연결하지 않아요.
- 빌더: 볼륨 없음, 비밀 env 없음, 읽기 전용 루트, `/work` tmpfs 768MB(`exec`), 메모리 1.5GB, `cpu_shares: 512`(Synology 커널은 `cpus`를 지원하지 않음), `cap_drop: ALL` + CHOWN·SETUID·SETGID·NET_ADMIN·NET_RAW(루트 감독 프로세스용). 학생 명령은 작업 자리별 uid(10001…)로, 깨끗한 env와 `ulimit -u 256`(Synology는 `pids_limit`을 무시)으로 실행하고, 끝나면 그 uid의 모든 프로세스를 죽이고 폴더를 지워요. 설치는 `--ignore-scripts`, 설치 4분·빌드 3분 제한, 결과물 20MB·1000개 제한.
- 네트워크: `build-net`은 internal이지만 Docker 내부망도 NAS 호스트 자체(DSM 등)에는 닿아서, 빌더가 시작할 때 컨테이너 OUTPUT 방화벽(루프백·웹 서버 응답·레지스트리 중계만 허용, 나머지 DROP)을 걸어요. 설정에 실패하면 빌드를 하지 않아요(fail closed). Synology 커널엔 owner 매치·REJECT가 없어 컨테이너 단위 규칙이에요.
- `student-registry`: registry.npmjs.org로 GET/HEAD만 전달하는 중계(쓰기 403).

### 테스트

- `npm test`: `test/builds.test.js`(가짜 빌더로 대기열·권한·순서 경쟁·보존·감지), `test/upload-ui.test.js`(프런트, Antigravity).
- `BUILD_E2E=1 npm test`: `test/build-e2e.test.js`가 `fixtures/vite-react-ts`를 **실제로** npm 설치·tsc·vite build(인터넷 필요). 로컬에서는 uid 분리·컨테이너 제한 없이 실행돼요. 격리는 NAS 스테이징에서 따로 확인(`_tasks/폴더자동배포_Claude_결과.md`).

## 사이트 소유권과 선생님 관리 화면 (11/16)

### 공개 범위
- 완성된 사이트 `alluser.kr/<주소>/`와 `/_api/download/<주소>`(공개 파일 zip)는 주소를 아는 누구나 엽니다(사용자 확정).
- 전체 목록은 공개하지 않습니다. 첫 화면 `/`은 업로드 안내만 보여 주고, 전체 목록은 `/admin`에 로그인한 선생님만 `/_api/admin/sites`로 받습니다.

### 학생: 사이트별 수정 키
- 공통 업로드 코드로 **새 주소**를 만들면 서버가 그 주소의 수정 키를 만들어 응답(`editKey`)으로 한 번 줍니다. 서버에는 `owners.json`에 `key:<sha256>`만 저장합니다.
- 이미 있는 주소를 고치려면 업로드 코드와 함께 `X-Edit-Key`가 맞아야 합니다. 빌드 상태(`/_api/builds/<id>`)도 그 키로만 봅니다.
- `POST /_api/my-sites {keys:[...]}`는 키에 맞는 주소만 돌려줍니다(분당 30회).
- 수업 계정(Bearer) 주소와 같은 팀 다시 올리기는 그대로입니다. 수업 계정이 공통 코드 주소를 덮어쓰던 예외는 없앴습니다.
- **예전 공통 코드 주소**(`code:` 주인)는 데이터를 바꾸지 않고 그대로 둡니다. 주인을 알 수 없으므로 아무도 덮어쓸 수 없고, 선생님이 `/admin`에서 수정 키를 발급하면 그 키를 가진 사람만 고칩니다.
- API 계약 전체: `_tasks/사이트목록_소유권분리_API계약.md`

### 선생님 비밀번호
- 학생 업로드 코드, `ADMIN_TOKEN`과 다른 별도 비밀번호 1개입니다. `data/.admin-auth.json`에 salt와 scrypt 해시만 저장합니다(웹으로 내보내지 않는 파일).
- 로그인하면 `HttpOnly; Secure; SameSite=Strict` 쿠키 세션(8시간)이 생깁니다. 바꾸는 요청은 같은 출처 + `X-CSRF-Token`이 필요합니다. 한 IP에서 5번 틀리면 15분 동안 막힙니다.
- `/admin`에서 지금 비밀번호를 확인한 뒤 바꿀 수 있고, 바꾸면 모든 세션이 끊깁니다.
- 파일이 없으면 관리자 로그인은 꺼져 있습니다(기본 비밀번호 없음).
- **분실·재설정(NAS 운영자만)**: DSM 컨테이너 매니저 → `student-sites` 컨테이너 → 터미널에서 `node src/set-teacher-password.js`를 실행하고 새 비밀번호를 두 번 입력합니다(화면에 나오지 않음). 또는 다른 컴퓨터에서 `node src/set-teacher-password.js --print > admin-auth.json`으로 해시 파일을 만들어 File Station으로 `docker/student-sites/data/.admin-auth.json`에 덮어씁니다. 서버가 파일 변경을 알아채 재시작 없이 적용하고 기존 세션을 모두 끊습니다. 학생 코드나 공개 API로는 재설정할 수 없습니다.
- `ADMIN_TOKEN`(`X-Admin-Token` 삭제 API)은 운영 스크립트용으로 그대로 둡니다.
