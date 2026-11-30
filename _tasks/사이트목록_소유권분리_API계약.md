# 사이트 목록·소유권 분리 API 계약 (t2j ↔ t2k, 1116)

이 문서가 기준입니다. 바꿀 일이 생기면 이 파일을 고친 뒤 상대에게 알려 주세요.

## 0. 파일 소유
- **t2k(프런트)**: `src/upload-page.js`, `src/upload/*`(기존 `index.html`·`app.js`·`style.css` + 새 `home.html`·`admin.html`·`admin.js`), `test/upload-ui.test.js`, `_tasks/사이트목록_소유권분리_Antigravity_결과.md`
- **t2j(백엔드)**: 그 밖의 모든 파일(`src/server.js`, `src/store.js`, `src/code-upload.js`, 새 `src/admin-auth.js`, `src/site-keys.js`, `scripts/*`, 나머지 test, compose·README·운영 문서)
- `src/upload-page.js` export 이름(서버가 import): `uploadPage, uploadStyle, uploadScript`(기존) + **`homePage, adminPage, adminScript`**(새로). admin 스타일은 `/upload/style.css`를 함께 씁니다. 별도 CSS가 필요하면 `adminStyle`을 export하고 알려 주세요(`/admin/style.css`로 내보냄).

## 1. 경로
| 경로 | 내용 |
|---|---|
| `GET /` | `homePage`(정적 업로드 안내, 사이트 목록 없음). 스크립트 없이 만들어 주세요. 스타일은 `<link rel="stylesheet" href="/upload/style.css">` 가능 |
| `GET /upload` | 기존 업로드 화면 + "내 사이트 관리" |
| `GET /admin`, `/admin/`, `/admin/app.js` | `adminPage`, `adminScript`. 페이지 자체에는 데이터가 없고 로그인 뒤 API로만 받음 |

CSP는 기존 업로드 화면과 같습니다: `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`. 인라인 script/style 금지.
`admin`은 이미 학생 주소 예약어라 학생 사이트와 겹치지 않습니다.

## 2. 학생: 수정 키
- 수정 키는 **사이트(주소) 하나에 하나**. 형식 예: `k7m2p-x4q9d-...`(소문자·숫자 5글자 × 5묶음, `-` 포함 29자). 서버는 대소문자·공백·`-`를 무시하고 비교합니다. 서버에는 해시만 저장합니다.
- 새 주소를 처음 만들 때만 서버가 키를 만들어 응답에 **한 번** 줍니다. 다시 볼 수 없습니다(분실 시 선생님이 재발급).
- 요청 헤더: **`X-Edit-Key`**. 응답 필드: **`editKey`**.
- 브라우저 보관 권장 형태: `localStorage['alluser.siteKeys'] = {"<slug>": "<key>", ...}` (사이트별 매핑). 저장 실패(사생활 모드 등)는 화면에 "이 키를 따로 적어 두세요" 안내.
- 키를 URL·쿼리에 넣지 마세요(서버도 URL에서는 받지 않습니다).

### 2-1. `POST /_api/code-check`
- 헤더: `X-Upload-Code`(필수), `X-Edit-Key`(선택), `Content-Type: application/json`
- 본문: `{"slug":"내주소"}`
- 200: `{"available": true|false, "mine": true|false, "reason": null|"needs_key"|"legacy"|"account"}`
  - 빈 주소: `available:true, mine:false` (올리면 새 키 발급)
  - 키가 맞는 내 주소: `available:true, mine:true`
  - 남의 주소/키 틀림: `available:false, reason:"needs_key"`
  - 예전 공통코드 주소(소유자 미상): `available:false, reason:"legacy"` → "선생님께 수정 키를 받아요"
  - 수업 계정 주소: `available:false, reason:"account"`

### 2-2. `POST /_api/code-upload`
- 헤더: `X-Upload-Code`(필수), `X-Edit-Key`(기존 주소 수정 시 필수)
- 200(바로 게시): 기존 필드 + `"slug"` + 새 주소일 때만 `"editKey"`
- 202(자동 빌드): `{"build":{...기존...}, "slug": "...", "editKey"?: "..."}` — 새 주소면 202에서 키를 바로 줍니다. 빌드가 실패하면 그 키는 쓸 데가 없어지지만 해롭지 않습니다(다음 업로드에서 새 키가 나옴).
- 409: `{"error":"...", "reason":"needs_key"|"legacy"|"account"}` (`error` 문구는 화면에 그대로 써도 됨)
- 같은 새 주소에 두 사람이 동시에 올리면 먼저 게시된 쪽이 주인이고, 다른 쪽은 409(바로 게시) 또는 빌드 `failed`(완료 시점에 다시 확인)입니다.

### 2-3. `GET /_api/builds/<id>` (코드 업로드 작업)
- 헤더: **`X-Edit-Key`**(그 작업이 게시할 주소의 키; 새 주소면 202에서 받은 `editKey`). `X-Upload-Code`는 더 이상 필요 없음(보내도 무시).
- 키가 맞지 않으면 404. 수업 계정 작업은 기존대로 Bearer.

### 2-4. `POST /_api/my-sites` (내 사이트 목록·다른 기기에서 불러오기 확인)
- 헤더: `Content-Type: application/json` (업로드 코드 불필요, 같은 출처만)
- 본문: `{"keys": ["키1", "키2", ...]}` 최대 20개
- 200: `{"sites": [{"key": 0, "slug": "...", "url": "https://alluser.kr/.../", "updatedAt": "ISO"}], "unknown": [1]}`
  - `key`는 보낸 배열의 위치. `unknown`은 맞는 사이트가 없는 키 위치(삭제됐거나 재발급돼 무효).
- 다른 기기 불러오기: 학생이 키를 붙여넣으면 이 API로 확인 → 맞으면 그 slug로 localStorage에 저장.
- 분당 30회 제한(429 + Retry-After).
- "내 관리정보 지우기/나가기"는 프런트에서 localStorage 항목을 지우면 됩니다(서버 호출 없음). 공유 PC 한계 안내 문구 필요: "같은 브라우저를 쓰는 사람은 이 목록을 볼 수 있어요. 공용 컴퓨터에서는 다 쓰고 나서 [내 정보 지우기]를 눌러요." 계정 로그인처럼 표현하지 않기.

## 3. 교사 관리자
비밀번호는 학생 업로드 코드·ADMIN_TOKEN과 **다른** 관리자 비밀번호 1개입니다. 화면에 비밀번호를 미리 넣거나 저장(localStorage)하지 마세요.

공통: 쿠키 세션(`HttpOnly; Secure; SameSite=Strict; Path=/`, 8시간). **상태를 바꾸는 요청(POST·DELETE)은 모두 `X-CSRF-Token` 헤더**(로그인·세션 응답의 `csrf`)와 같은 출처 Origin이 필요합니다. 401이면 로그인 화면으로 돌아가요. JSON 오류는 `{"error":"..."}`.

| 메서드·경로 | 요청 | 응답 |
|---|---|---|
| `GET /_api/admin/session` | – | `{"loggedIn":false}` 또는 `{"loggedIn":true,"csrf":"...","expiresAt":"ISO"}` |
| `POST /_api/admin/login` | `{"password":"..."}` (CSRF 불필요) | 200 `{"csrf","expiresAt"}` + 쿠키 / 401 틀림 / 429 시도 제한(Retry-After) |
| `POST /_api/admin/logout` | – | 204 |
| `GET /_api/admin/sites` | – | `{"sites":[{"slug","url","updatedAt","owner":"account"\|"key"\|"legacy","spa":bool}]}` (수정 시각 최근순) |
| `POST /_api/admin/sites/<slug>/key` | – | 200 `{"slug","editKey"}` 새 키(기존 키는 즉시 무효). `owner:"account"` 주소는 409(수업 계정 주인 보존) |
| `DELETE /_api/admin/sites/<slug>` | – | 204 (확인 대화상자 필수) |
| `POST /_api/admin/password` | `{"current":"...","next":"..."}` | 204. 새 비밀번호 10자 이상. 성공하면 **모든 세션(지금 것 포함)이 끊김** → 다시 로그인. 400 형식/401 현재 비번 틀림 |

- `<slug>`는 `encodeURIComponent`로.
- 키 재발급 결과는 화면에 한 번 보여 주고 복사 버튼만 제공(저장하지 않음).
- 비밀번호 변경 화면에 안내: "바꾼 비밀번호는 NAS 서버에 암호화된 형태(해시)로만 저장돼요. 새 비밀번호는 선생님이 직접 기억하거나 안전한 곳에 적어 두세요." (키체인 언급 금지)
- 비밀번호 분실 시 화면에서는 "NAS 관리자가 서버에서 재설정해요"만 안내(공개 재설정 기능 없음).

## 4. 공개 정책 (사용자 확정)
- 완성된 사이트 `alluser.kr/<주소>/`는 주소를 아는 누구나 열람. `/_api/download/<주소>`(공개된 파일 zip)도 같은 정책으로 유지.
- 전체 목록은 어디에도 공개하지 않음(홈·공개 API). 전체 목록은 관리자 API에서만.

## 5. 기존 동작 보존
- 수업 계정(Bearer `/_api/upload`, `/_api/me`, `/_api/check`)과 같은 팀 재업로드는 그대로.
- 바뀌는 점: 수업 계정이 공통코드 주소를 덮어쓰던 우회는 없어짐. 공통코드로 남의 코드 주소를 덮어쓰던 것도 없어짐(키 필요).
