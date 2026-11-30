# 폴더 자동 배포 프런트 서브 작업 결과 (Antigravity t2k, 2026-11-16 최종 갱신)

## 1. 파일 소유 범위 및 API 계약 합의
- **기준 문서**: `_tasks/폴더자동배포_요구사항_1116.md`, `_tasks/폴더자동배포_API계약.md` (대기열·부하 정책 및 진행 상황 표시 절 포함 전체 반영)
- **Antigravity(`t2k`) 소유 및 수정 파일**:
  - `student-sites/src/upload/index.html`
  - `student-sites/src/upload/style.css`
  - `student-sites/src/upload/app.js`
  - `student-sites/src/upload-page.js` (`src/upload/*` 래퍼 유지)
  - `student-sites/test/upload-ui.test.js`
  - `_tasks/폴더자동배포_Antigravity_결과.md`
- **백엔드/빌더 파일 무수정 준수**: `server.js`, `store.js`, `validation.js`, `project-detect.js`, `builds.js`, `builder/` 등 서버·빌더 파일은 일절 수정하지 않음.

---

## 2. 구현 내용 요약

### 2.1 GitHub 스타일 라이트 UI 및 접근성 (`src/upload/index.html`, `src/upload/style.css`)
- **GitHub Primer 라이트 테마 적용**:
  - 밝은 회색 배경(`#f6f8fa`), 흰 패널(`#ffffff`), 얇은 회색 테두리(`1px solid #d0d7de`), 절제된 모서리(`border-radius: 6px`), 초록색 주요 배포 버튼(`#1f883d`, hover `#1a7f37`), 보조 버튼(`#f6f8fa`, `#d0d7de`).
  - 정돈된 파일 목록(`.file-box`, `.file-list`): 상단 요약 헤더(`#f6f8fa`)와 행 구분선(`#d8dee4`), 고정폭 글꼴 파일 경로 표시, 상태 배지(`.badge`, `.badge-success`, `.badge-neutral`).
  - GitHub 로고나 로그인 등 무관한 요소 없이 학생용 쉬운 한국어를 유지하며, 본문(`#1f2328`)·보조 텍스트(`#57606a`) 명도 대비(4.5:1 이상), 키보드 포커스 링(`2px solid #0969da`), 모바일 반응형(`repeat(auto-fit, minmax(84px, 1fr))`)을 적용.

### 2.2 실제 전송량 기반 업로드 진행률 (`XMLHttpRequest` `upload.onprogress`) (`src/upload/index.html`, `src/upload/app.js`)
- **실제 바이트 전송률 `%` 및 `<progress>` 막대**:
  - `XMLHttpRequest`의 `upload.onprogress`(`event.loaded` / `event.total`)를 사용해 실제 전송 바이트 기준 `%`와 전송 용량(`KB`/`MB`), `<progress id="upload-bar" max="100" aria-label="파일 업로드 진행률">`(`aria-valuenow`)을 실시간 갱신.
  - 전체 크기를 알 수 없는 경우(`!event.lengthComputable`) `value`/`aria-valuenow` 속성을 제거해 불확정(indeterminate) 진행 표시와 전송된 바이트(`N KB 전송 중`)를 안내.
- **100% 도달 이후 완료 오인 방지 전환**:
  - 파일 바이트 전송이 100%에 도달하거나 `xhr.upload.onload`가 발생하면 아직 서버 처리/빌드가 남아 있으므로 배포 완료로 오인되지 않도록 즉시 `"파일 전송 완료 · 서버가 파일을 확인하고 있어요"`(`100% · 서버 확인 중`)로 전환.

### 2.3 대기 순서·설치·빌드·게시 단계 및 경과 시간 표시 (가짜 빌드 `%` 금지) (`src/upload/app.js`)
- **빌드 단계 가짜 `%` 금지**:
  - HTTP `202` 빌드 작업으로 넘어가면 업로드 진행률 막대(`#upload-progress-wrap`)를 즉시 숨기고, 근거 없는 가짜 빌드 `%`를 만들지 않음.
- **대기 순서(`position`) 및 앞선 작업 수(`ahead`) 갱신**:
  - `queued` 상태에서 `대기(n번째)` 배지와 `"앞에 N개가 먼저 만들어지고 있어요. (대기 M번째)"` 또는 `"다음 차례예요. 곧 만들기를 시작해요."`를 폴링마다 갱신.
- **단계별 실제 경과 시간(`elapsed`) 및 제한 시간(`limits`) 안내**:
  - 상태 응답의 `phaseStartedAt`(및 `createdAt`, `finishedAt`)을 기준으로 현재 단계 경과 시간(`computeElapsedSec`, `formatElapsed`: `N초째` / `M분 S초째`)을 계산해 `#build-elapsed` 배지에 표시.
  - 서버가 내려주는 `limits`(`installSeconds: 240`, `buildSeconds: 180`, `waitSeconds: 900`)를 함께 활용해 `"25초째 · 최대 4분까지 걸릴 수 있어요"`, `"1분 15초째 · 최대 3분까지 걸릴 수 있어요"` 형태로 안내하며, 완료 시 총 소요 시간(`총 N초 걸렸어요`) 표시.
- **폴링 일시 오류와 작업 자체 실패 구분**:
  - `GET /_api/builds/<id>` 폴링 중 일시적 네트워크 오류나 5xx 응답이 발생하면 작업을 `failed`로 단정하지 않고 `"연결이 잠깐 흔들렸어요. 작업이 실패한 것은 아니니 상태를 다시 확인하고 있어요…"`를 안내하며 재연결 폴링을 지속.
  - 대기열 포화 HTTP `503`(`Retry-After`) 시 자동 대기 후 최대 3회 재시도, 서버 재시작/만료 HTTP `404` 시 `"서버가 다시 시작돼서 작업 기록이 없어요. 다시 올려요."` 안내.
- **실패 이유·힌트·기존 사이트 보존(`kept`) 및 로그 접기**:
  - 실패(`failed`) 시 동일 화면 내 `#build-fail` 카드에 학생 눈높이의 `error`, 다음에 할 일 `hint`, `kept: true`일 때 기존 사이트 보존 안내 및 링크(`전에 올린 페이지는 그대로 있어요: https://alluser.kr/<slug>/`), 그리고 `textContent` 전용 다크 로그 뷰어(`<details id="fail-log-box">`)를 표시.

### 2.4 폴더 선택·제외 규칙·지원 범위·다운로드 정책 (`src/upload/index.html`, `src/upload/app.js`)
- `webkitdirectory` 및 폴더 드래그 재귀(`readEntries` 다중 배치 반복)에서 상대 경로 보존 및 한글 NFC 정규화.
- `node_modules/`, `.git/`, 점(`.`)으로 시작하는 모든 파일·폴더(`.env*`, `.npmrc`, `.DS_Store`, `.vscode` 등), `__MACOSX`, `Thumbs.db`, `desktop.ini` 제외 및 제외 개수(`#excluded-note`) 안내.
- 정적 웹앱 지원 범위(`React/Vite처럼 npm run build로 정적 파일을 만드는 프로젝트를 지원해요. Next.js 서버 기능·Express 같은 서버 프로그램은 올릴 수 없어요.`) 및 결과물 다운로드 정책(`빌드한 프로젝트는 완성된 결과물만 내려받을 수 있어요. 원본은 내 컴퓨터 폴더에 잘 보관해요.`) 명시.

---

## 3. 검증한 것 / 남은 것 / 배포 여부 구분

### 검증한 것 (단위·통합 테스트 125건 통과 + 실제 브라우저 캡처 확인)
1. **프런트 전용 테스트 (`student-sites/test/upload-ui.test.js`, 10개 테스트 전부 통과)**:
   - GitHub 스타일 CSS 토큰(`#f6f8fa`, `#d0d7de`, `#1f883d`), `<progress id="upload-bar">`, `#build-elapsed`, `aria-live="polite"` 접근성 속성 검증
   - `webkitdirectory` 폴더 선택 시 상대 경로 보존, NFC 정규화, 제외 파일 필터 및 제외 개수 표시 검증
   - 드래그 앤 드롭 다중 배치 `readEntries` 재귀 탐색 및 제외 디렉터리(`node_modules`, `.git`) 내부 미진입 즉시 스킵 검증
   - 파일 개수 상한(일반 300개 / 빌드 프로젝트 1,000개) 및 20MB 용량 사전 검증
   - **`XMLHttpRequest` `upload.onprogress` 검증**: 불확정(indeterminate) 상태, `45% (45KB / 100KB)` 실제 바이트 전송률 표시, `100%` 도달 후 완료 오인 없이 `"파일 전송 완료 · 서버가 파일을 확인하고 있어요"` 전환 검증
   - **빌드 경과 시간(`phaseStartedAt`/`limits`) 및 폴링 재연결 검증**: 빌드 단계 전환 시 업로드 `%` 막대 숨김(가짜 빌드 `%` 없음), `5초째 · 최대 15분 대기` / `25초째 · 최대 4분까지 걸릴 수 있어요` / `1분 15초째 · 최대 3분까지 걸릴 수 있어요` / `총 75초 걸렸어요` 표시, 폴링 중 일시 네트워크 오류 시 실패 단정 없이 재연결 안내 후 정상 완료 복구 검증
   - 빌드 실패 시 `error`, `hint`, `kept: true` 기존 주소 링크, `textContent` 로그 표시 검증
   - 대기열 포화 HTTP `503` `Retry-After` 자동 재시도 및 HTTP `404` 서버 재시작 안내 검증
   - 기존 HTML/ZIP/코드 붙여 넣기(HTTP 200 즉시 게시) 호환 검증
   - 실제 `createApp` 서버 + 가짜 빌더 연동 End-to-End 통합 테스트 통과
2. **전체 테스트 스위트 (`cd student-sites && npm test`)**:
   - 총 126개 테스트 중 **125개 통과, 0개 실패** (1개는 `BUILD_E2E=1` 조건부 스킵).
3. **실제 Chromium 브라우저(`ego-browser`) 렌더링 및 데스크톱·모바일 캡처 확인**:
   - 데스크톱(`upload-github-desktop.png`): GitHub 스타일 밝은 회색 배경/흰 카드/초록 배포 버튼, 폴더 파일 목록과 제외 안내, XHR 업로드 진행 막대(`68%`), 빌드 단계 및 경과 시간 배지(`42초째 · 최대 3분까지 걸릴 수 있어요`), 다크 로그 뷰어 레이아웃 확인 완료.
   - 모바일(`upload-github-mobile-fail.png`): 3열×2행 단계 표시줄 줄바꿈(글자 잘림 없음), 실패 이유·힌트·`전에 올린 페이지는 그대로 있어요` 보존 링크 및 명도 대비 확인 완료.

### 남은 것 및 배포 여부
- **배포 여부**: 프런트 코드 및 테스트는 로컬 워크스페이스(`student-sites/`)에 반영 및 검증 완료했으며, **운영 NAS 배포는 수행하지 않음**(총괄 Claude `t2j`에서 스테이징 검증 및 배포 총괄).
- **남은 것**: 총괄 Claude(`t2j`)의 NAS 스테이징/운영 반영 확인.
