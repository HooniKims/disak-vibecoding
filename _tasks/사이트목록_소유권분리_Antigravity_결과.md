# 사이트 목록·소유권 분리 프런트 서브 작업 결과 (Antigravity t2k, 2026-11-16)

## 1. 파일 소유 범위 및 API 계약 합의
- **기준 문서**: `_tasks/사이트목록_소유권분리_1116.md`, `_tasks/사이트목록_소유권분리_API계약.md` (Claude `t2j` ↔ Antigravity `t2k` 합의 완료)
- **Antigravity(`t2k`) 소유 및 수정/생성 파일**:
  - `student-sites/src/upload-page.js`: `uploadPage, uploadStyle, uploadScript, homePage, adminPage, adminScript` 6개 export 제공
  - `student-sites/src/upload/home.html`: `GET /` 정적 업로드·열람·관리 안내 화면 (공개 작품 목록 제거, 스크립트 없음)
  - `student-sites/src/upload/index.html`: `GET /upload` 학생용 내 사이트 관리 + 폴더/파일 업로드 화면
  - `student-sites/src/upload/app.js`: 학생용 수정 키(`X-Edit-Key`/`editKey`) 자동 기억·불러오기·보관 안내·공용 PC 정보 지우기 및 업로드/빌드 상태 로직
  - `student-sites/src/upload/admin.html`: `GET /admin` 교사 전용 전체 사이트 관리 화면
  - `student-sites/src/upload/admin.js`: 교사 로그인/로그아웃, CSRF 헤더 포함 전체 사이트 조회·수정 키 발급/재설정·삭제·비밀번호 변경 로직
  - `student-sites/src/upload/style.css`: 홈·학생 업로드·교사 관리 화면 공통 GitHub 스타일 라이트 테마 CSS
  - `student-sites/test/upload-ui.test.js`: 프런트 단위·통합 테스트 (12건)
  - `_tasks/사이트목록_소유권분리_Antigravity_결과.md`: 본 결과 보고서
- **백엔드 파일 무수정 준수**: `src/server.js`, `src/store.js`, `src/admin-auth.js`, `src/site-keys.js` 등 백엔드 파일은 일절 수정하지 않았으며, E2E 연동 중 발견한 `store.codeStatus` 새 주소 체크 이슈는 `hc send t2j`로 백엔드에 제보.

---

## 2. 구현 내용 요약

### 2.1 홈 화면 (`GET /`, `src/upload/home.html`) — 공개 목록 제거 및 업로드 안내
- 기존 전체 학생 사이트 공개 갤러리를 완전히 제거하고, CSP(`default-src 'none'; style-src 'self'`)를 준수하는 스크립트 없는 정적 안내 페이지로 구성.
- **공개 정책 명확 안내**: 전체 목록은 비공개이지만, 완성된 웹페이지는 주소를 아는 누구나 `https://alluser.kr/내주소/`로 바로 열 수 있음을 안내.
- 학생용 `[내 웹페이지 올리기 · 내 사이트 관리]`(`/upload`) 이동 버튼과 교사용 `[선생님 관리 화면 열기]`(`/admin`) 링크 제공.

### 2.2 학생 내 사이트 관리 및 수정 키 UX (`GET /upload`, `src/upload/index.html`, `src/upload/app.js`)
- **수정 키(`editKey` / `X-Edit-Key`) 자동 기억 및 보관 안내**:
  - 새 주소 첫 업로드(200 즉시 게시 또는 202 빌드 작업) 응답에 포함된 `editKey`를 `localStorage['alluser.siteKeys']`(`{"<slug>": "<key>"}`)에 자동 저장.
  - 발급 직후 1회성 알림 상자(`#issued-key-box`)에 수정 키 코드(`#issued-key-value`)와 `[수정 키 복사하기]` 버튼을 표시하고, 다른 기기에서 수정하려면 메모장에 꼭 보관해야 함을 안내.
  - 사생활 보호 모드 등으로 `localStorage` 저장이 실패하면 `#issued-key-warning` 경고를 즉시 표시해 키를 따로 적어 두도록 안내하고, 현재 탭 메모리(`memorySiteKeys`)에 유지해 빌드 상태 조회와 재업로드가 끊기지 않도록 처리.
  - 수정 키는 절대 URL이나 쿼리 파라미터에 넣지 않고 `X-Edit-Key` 헤더로만 전송.
- **내 사이트 목록(`POST /_api/my-sites`) 및 다른 컴퓨터에서 키 불러오기**:
  - 브라우저에 기억된 키들을 `POST /_api/my-sites` (`{"keys": [...]}`)로 보내 서버에서 검증된 내 사이트 목록만 `#my-sites-list`에 표시(무효화된 `unknown` 키는 정리).
  - 각 내 사이트 카드에서 `[이 주소 고치기]`(주소 자동 입력), `[수정 키 복사]`, `[파일 받기(zip)]` 제공.
  - `#import-key-form`에 보관해 둔 수정 키를 입력하면 `POST /_api/my-sites`로 서버 검증 후 해당 주소를 `localStorage['alluser.siteKeys']`에 등록하고 바로 수정할 수 있도록 연결.
- **공용 컴퓨터 한계 안내 및 `[내 정보 지우기]`(`#clear-my-info`)**:
  - 계정 기반 로그인이 아님을 분명히 하고 `"같은 브라우저를 쓰는 사람은 이 목록을 볼 수 있어요. 공용 컴퓨터에서는 다 쓰고 나서 [내 정보 지우기]를 눌러요."` 안내를 상단에 상시 표시.
  - `[내 정보 지우기]` 클릭 시 `alluser.siteKeys`, `upload-code`, `upload-slug` 및 화면 입력값·목록을 즉시 삭제.
- **재업로드·코드 확인·빌드 상태 조회 연동**:
  - `POST /_api/code-check` 및 `POST /_api/code-upload` 호출 시 기억된 키 또는 직접 입력한 `#edit-key`를 `X-Edit-Key` 헤더로 전송.
  - `needs_key`(남의 주소 또는 키 필요), `legacy`(예전 코드 주소 → 선생님께 수정 키 발급 요청 안내), `account`(수업 계정 주소) 사유별 친절한 한국어 안내 및 `#edit-key` 자동 포커스 제공.
  - `GET /_api/builds/<id>` 폴링 시 `X-Edit-Key` 헤더를 전송해 본인 빌드 작업만 조회.
  - 기존의 폴더 선택(`webkitdirectory`)·제외 파일 필터·실제 바이트 전송률(`XMLHttpRequest` `upload.onprogress`)·대기 순서(`position`/`ahead`)·단계별 경과 시간(`phaseStartedAt`/`limits`)·폴링 일시 오류 재연결·실패 안내(`kept`)·GitHub 스타일 라이트 디자인을 그대로 유지.

### 2.3 교사 전체 사이트 관리 화면 (`GET /admin`, `src/upload/admin.html`, `src/upload/admin.js`)
- **초기 데이터 미포함 및 세션 기반 인증**:
  - `admin.html` 자체에는 사이트 목록이나 토큰이 전혀 포함되지 않으며, 진입 시 `GET /_api/admin/session`으로 로그인 여부를 확인.
  - 로그인(`POST /_api/admin/login`) 시 비밀번호를 `localStorage`나 URL에 저장하지 않고 쿠키 세션과 메모리 내 `csrfToken`만 사용.
  - 모든 상태 변경 요청(`POST`, `DELETE`)에 `X-CSRF-Token` 헤더를 포함하며, `401` 응답 시 즉시 로그인 화면으로 복귀.
- **전체 사이트 검색·소유 형태 필터·수정 키 발급/재설정·삭제**:
  - `GET /_api/admin/sites`로 받은 전체 사이트 목록을 검색어 및 소유 형태(`all` / `key` / `legacy` / `account`)별로 필터링.
  - 각 사이트의 소유 배지(`수정 키 보호`, `기존 코드 (키 미발급)`, `수업 계정`), `빌드 앱(SPA)` 배지, 최근 수정 시각, `[파일 받기(zip)]` 표시.
  - `legacy` 또는 `key` 사이트에 대해 `[수정 키 발급]` / `[수정 키 재발급]`(`POST /_api/admin/sites/<slug>/key`)을 실행하면 상단 `#admin-issued-box`에 새 수정 키를 1회 표시하고 복사 버튼 제공(`account` 사이트는 수업 계정 소유권 보존을 위해 버튼 미표시).
  - `[삭제]`(`DELETE /_api/admin/sites/<slug>`) 클릭 시 `confirm` 확인 대화상자를 거쳐 삭제.
- **관리자 비밀번호 변경(10자 이상) 및 NAS 해시 저장·복구 안내**:
  - 현재 비밀번호와 10글자 이상의 새 비밀번호를 확인해 `POST /_api/admin/password` 호출(11자 초기 지정 비밀번호 및 10자 이상 새 비밀번호 허용), 성공 시 모든 세션이 무효화되므로 로그인 화면으로 전환.
  - `"바꾼 비밀번호는 NAS 서버에 암호화된 형태(해시)로만 저장돼요. 새 비밀번호는 선생님이 직접 기억하거나 안전한 곳에 적어 두세요."` 안내와 분실 시 `"비밀번호를 잊어버렸다면 NAS 관리자가 서버에서 재설정해요."` 안내를 화면에 명시(비밀번호 실제 값은 HTML/JS/문서/캡처 어디에도 포함하지 않음).

---

## 3. 검증한 것 / 남은 것 / 배포 여부 구분

### 검증한 것
1. **프런트 단위·통합 테스트 (`student-sites/test/upload-ui.test.js`, 12개 테스트 전부 통과)**:
   - `homePage`(스크립트·공개 목록 없음, 공개 열람 정책 및 `/upload`·`/admin` 안내), `uploadPage`, `adminPage`, `uploadStyle` 구조·문구 검증
   - `webkitdirectory` 폴더 선택 및 드래그 앤 드롭 다중 배치 재귀 탐색, 제외 파일 필터 검증
   - 파일 수(300개/1,000개) 및 20MB 용량 제한 검증
   - `XMLHttpRequest` `upload.onprogress` 실제 바이트 `%`·불확정 막대·100% 후 서버 확인 전환 검증
   - **학생 `editKey` 전체 수명주기 검증**: 첫 업로드 시 `editKey` 발급 및 `alluser.siteKeys` 자동 저장, 재업로드 시 `X-Edit-Key` 자동 전송, `needs_key`/`legacy` 안내, 다른 기기 키 불러오기(`POST /_api/my-sites`), 공용 PC `[내 정보 지우기]`, 사생활 보호 모드(`storageFail`) 경고 표시 검증
   - 빌드 작업 `202` → `GET /_api/builds/:id` 조회 시 `X-Edit-Key` 헤더 전송, `phaseStartedAt`/`limits` 경과 시간 표시, 일시적 폴링 오류 복구 검증
   - **교사 관리자 UI(`admin.js`) 검증**: 세션 확인, 로그인, `legacy` 사이트 수정 키 발급(`X-CSRF-Token`), 사이트 삭제(`confirm` + `X-CSRF-Token`), 비밀번호 변경(10자 이상 검증·11자 허용 + 전체 세션 로그아웃 + NAS 해시 저장 안내) 검증
   - 실제 `createApp` 서버 연동 End-to-End 통합 테스트 통과
2. **전체 테스트 스위트 (`cd student-sites && npm test`)**:
   - 총 136개 테스트 중 **135개 통과, 0개 실패** (1개는 `BUILD_E2E=1` 조건부 스킵).
3. **실제 브라우저(`ego-browser`) 화면 렌더링 캡처 확인**:
   - 홈 안내 화면(`site-home-guide.png`), 학생 업로드·내 사이트 관리·수정 키 발급 화면(`site-upload-mysites.png`), 교사 전체 사이트 관리·키 발급·비밀번호 변경 화면(`site-admin-dashboard.png`) 3종 캡처 및 시각 검증 완료.

### 남은 것 및 배포 여부
- **배포 여부**: 프런트 코드 및 테스트는 로컬 워크스페이스(`student-sites/`)에 반영 및 검증 완료했으며, **운영 NAS 배포 및 마이그레이션은 총괄 Claude(`t2j`)에서 진행**.
