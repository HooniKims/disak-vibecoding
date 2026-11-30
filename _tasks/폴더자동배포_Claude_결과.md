# 폴더 자동 배포 — Claude(t2j) 결과 (2026-11-16)

## 한 줄 요약
백엔드·격리 빌더·상태 API·배포 구성을 구현했고, NAS 스테이징에서 검증한 뒤 **2026-11-16 17:13 운영 alluser.kr에 배포**했습니다(t2k 최신 프런트 포함). 운영에서 기존 사이트·HTML 업로드·실제 React+TS 폴더 빌드·실패 시 보존·빌더 격리를 확인했고, 시험 주소 3개만 지웠습니다. 소유권 정책은 바꾸지 않았습니다.

## 1. 구현 (파일)
| 파일 | 내용 |
|---|---|
| `student-sites/src/project-detect.js` (새) | 업로드가 빌드 프로젝트인지 판별. 결과물(dist/build/out) 있으면 그대로 게시, `build` 스크립트 있으면 빌드, Next.js·SSR·Express류는 400 안내. zip 한 겹 풀기, node_modules·점 파일 제외, 원본 1000개·20MB |
| `student-sites/src/builds.js` (새) | 빌드 대기열: 동시 1(설정), 대기 20(넘으면 503+Retry-After 30), 15분 만료, 원본은 디스크 `data/.builds/`, 같은 주소 세대 번호로 순서 보장, 학생용 오류·힌트(TS 오류·패키지 이름·경로 등), 로그 내부 경로 제거 |
| `student-sites/src/bundle.js` (새, `builder/bundle.js`와 동일 — 테스트로 일치 확인) | 웹↔빌더 파일 묶음 형식(링크·메타데이터 없음) |
| `student-sites/src/server.js` | 202 응답, `GET /_api/builds/<id>`(같은 코드/같은 학생만, 다른 학생 404, 같은 출처 허용·CORS 목록 검사), 직접 업로드 시 대기 빌드 무효화, 빌드 사이트 SPA 경로 대체, BUILDER_URL·BUILD_* 설정 |
| `student-sites/src/store.js` | `publish(..., {spa, guard})`: 게시 직렬 구간 안에서 최신 세대 확인, `.site.json` 표시, 점 파일 제공·다운로드 차단 |
| `student-sites/src/zip.js` | `extractZip(…, {maxFiles})` 옵션(기존 300 기본값 유지) |
| `student-sites/builder/` (새) | `server.js`(빌드 감독, NDJSON 진행), `extract.js`/`pack.js`(빌드 uid로 실행), `registry-proxy.js`(npm GET 전용 중계), `Dockerfile` |
| `student-sites/compose.yaml` | `student-builder`, `student-registry` 추가, internal `build-net`, 웹 컨테이너는 기존 설정 유지 + BUILDER_URL |
| `student-sites/fixtures/vite-react-ts/` (새) | 실빌드 시험용 React18+TS+Vite6 프로젝트(지연 로딩 청크·이미지·history 라우팅) |
| 테스트 | `test/builds.test.js` 8건, `test/build-e2e.test.js` 1건(`BUILD_E2E=1`) |
| `student-sites/README.md` | "폴더 자동 빌드 배포" 절 추가 |
| `_tasks/폴더자동배포_API계약.md` | t2k와 합의한 계약(대기열·진행 표시 절 포함) |

## 2. 검증한 것
### 로컬 (`_tasks/폴더자동배포_확인자료/npm-test.log`)
- `BUILD_E2E=1 npm test`: **126/126 통과**(기존 107 + 빌드 8 + 실빌드 1 + 프런트 10).
- 실빌드 E2E(실제 npm 설치·tsc·vite build, 레지스트리 중계 경유): `/빌드시험/assets/*.js·css` 200, 지연 로딩 청크 200, `/빌드시험/about` → index.html, TS 오류 재배포 시 실패+힌트+기존 페이지 동일, 빌드 스크립트에 부모 env 비밀 미전달, 끝나지 않는 빌드 시간 초과 종료·작업 폴더 삭제.
- 가짜 빌더 테스트: node_modules·.env·.git·.npmrc·.DS_Store가 빌더로 안 감, 상태 권한(틀린 코드 401, 다른 학생 404, 나쁜 Origin 403, 같은 출처 200), 같은 주소 순서 경쟁(실행 중 옛 빌드가 새 HTML 업로드를 덮지 않음), 대기열(동시 1, position/ahead, 가득 차면 503+30초, 같은 주소 재업로드 시 대기 작업 교체), 결과물 dist 직접 게시, Next.js/Express 거절, `../` 경로 거절, 빌더 미설정 시 503(AI 대체 없음), 빌더 다운 시 실패+보존.
### NAS 스테이징 (실제 DS220+ Docker, 운영과 분리)
- 프로젝트 `student-sites-staging`, 폴더 `/volume1/docker/student-sites-staging`, 포트 18090, 빈 data, 별도 무작위 업로드 코드·관리자 토큰(로컬 scratchpad에만, 운영 비밀 미사용).
- React+TS+Vite 실빌드: 설치 17초 + 빌드 6초 = **23초 완료**, 자산·청크·SPA 경로 모두 200 (`nas-e2e-6.json`).
- 격리 점검(빌드 스크립트 안에서 시도, `nas-e2e-7.json`): uid=10001, `ulimit -u 256`, `/proc/1/environ` 거부, docker.sock 없음, `/app` 읽기 전용, `/work` 목록 거부, iptables 변경 불가, env에 비밀 없음, tmpfs 768MB, 메모리 1.5GB. **인터넷·DSM(192.168.x.x:718)·NPM 관리(8181)·게이트웨이·웹 컨테이너 모두 차단**, 레지스트리 중계만 200(PUT 403).
- TS 오류 재배포: failed·kept·TS 힌트, **기존 사이트 바이트 동일** (`nas-e2e-8.json`).
- 3건 동시 업로드: 1건씩 차례로(대기 #1/#2 → 설치 → 빌드 → 게시), 64초에 3건 완료.
- 프런트 통합(t2k 최신본, 스테이징): 폴더 선택 시 "빌드 프로젝트를 찾았어요"·"2개는 빼고 올려요", 단계 표시·경과 시간("최대 4분/3분"), 21초 완료·링크·결과물 다운로드 안내, GitHub 스타일 확인 (`ui-*.png`).

### NAS에서 찾아 고친 문제 (스테이징에서만 발생, 운영 영향 없음)
1. 처음 DSM에 보인 **BUILD_FAILED**: Synology 커널이 `cpus`(CFS 쿼터)를 지원하지 않아 빌더 컨테이너 생성 실패 → `cpu_shares: 512`로 교체.
2. `pids_limit`도 무시됨 → 빌드 uid에 `ulimit -u 256`.
3. 빌드 실패 "올린 파일을 빌드 서버로 옮기지 못했어요"(bad_source): Node(libuv)가 uid 전환 **전에** 작업 폴더로 이동하는데 권한 줄인 root가 0700 폴더에 못 들어가 `spawn EACCES` → 폴더 이동을 uid 전환 뒤 셸에서 하도록 수정. 진단을 위해 단계별 exit code·제한된 stderr를 상태 로그에 남기게 함(원본·비밀 출력 없음).
4. Docker tmpfs 기본 noexec → `/work`에 `exec`, `mode=0711`.
5. **internal 네트워크여도 빌드 코드가 NAS 호스트(DSM)에 닿음** → 빌더 시작 시 컨테이너 방화벽(루프백·웹 응답·레지스트리만 허용) 추가, 실패하면 빌드 안 함. Synology 커널엔 owner 매치·REJECT가 없어 컨테이너 단위 DROP 규칙.
6. 같은 uid 전체 종료(killAll)는 동시 빌드 시 다른 작업도 죽임(t1d 지적) → 작업 자리별 uid(10001, 10002…)로 분리.
7. 빌드 상태 조회에 같은 출처 Origin이 붙으면 403 → 같은 출처는 허용.
- 재배포할 때 이미지 삭제는 `tags: ["latest"]`(배열)이어야 실제로 지워짐(문자열이면 성공 응답만 오고 예전 이미지로 다시 뜸).

## 3. 남은 것 / 한계
- 스테이징 프로젝트 `student-sites-staging`은 켜 둔 상태(포트 18090, LAN 전용). 필요 없으면 지워도 됨(운영과 무관).
- 업로드 전송 % 막대는 스테이징 UI 시험에서 파일이 작아 눈으로 확인 못 함(프런트 단위 테스트로만 확인, t2k 보고).
- 빌드 시간 초과·결과물 크기 초과는 로컬에서만 실측. NAS 메모리 초과(OOM) 시나리오는 미실측.
- Docker 내장 DNS는 외부 이름 조회를 전달할 수 있어(DNS 질의로 소량 정보 유출 가능) 완전 차단은 아님. 코드 실행·HTTP 접근은 막힘.
- 작업 기록은 메모리 보관(재시작 시 사라짐, 상태 404 안내). 빌드 동시 수를 2 이상으로 늘리면 메모리 1.5GB를 함께 씀 — DS220+(2코어, RAM 18GB 중 21% 사용)에서는 기본 1 권장.
- Next.js(정적 export 포함)는 하위 경로 basePath 문제로 지원하지 않고 안내만 함. React Router는 `basename={import.meta.env.BASE_URL}` 필요.

### 코드 업로드 소유권 한계 (사용자 질문, 확인 결과)
- 확인 맞음: `codeIdentity()`가 요청마다 무작위, `store.checkOwner`는 코드 소유 주소끼리 교체 허용 → **같은 업로드 코드를 아는 사람은 남의 코드 주소를 덮어쓸 수 있음**(이번 작업 전부터의 동작). 빌드 상태는 코드 + 추측 불가능한 128비트 작업 ID가 있어야 보이므로 남의 로그를 볼 수는 없지만, 사람별 소유권은 아님. 수업 계정 업로드(Bearer)는 학생별 소유 그대로.
- 기존 코드 사이트 권한은 바꾸지 않았음.
- 설계안(구현 안 함, 결정 필요):
  - **A. 주소별 수정 키(권장)**: 코드로 새 주소를 처음 올리면 서버가 수정 키(32바이트)를 한 번 돌려주고 해시만 저장(`codekey:<sha256>`). 화면이 그 주소용으로 localStorage에 저장하고 다시 올릴 때 `X-Edit-Key`로 보냄. 기존 `code:` 주소는 그대로 열어 두고, 다음 업로드 때 키를 발급해 잠금(전환). 키를 잃으면 선생님 관리자 API로 초기화. 학생 흐름에 단계 추가 없음(같은 브라우저 기준).
  - B. 학생별 코드: 선생님이 학생 수만큼 코드를 만들어 코드→학생 ID로 매핑, 소유 키를 수업 계정 방식(`반:학생`)으로 통일. 가장 확실하지만 코드 배포·관리 부담.

## 4. 운영 배포 (완료, 2026-11-16 17:13 KST)
- 백업: NAS `/docker/student-sites/backup-1116-src/`(src, Dockerfile, compose.yaml, package.json, package-lock.json, .dockerignore). 배포 전 운영 소스와 로컬을 비교해, 달라지는 곳은 이번 작업 변경분(server.js·store.js·zip.js·업로드 화면 3개)뿐임을 확인.
- 반영: 파일 32개 업로드(`data/`, `.env` 미접촉) → 프로젝트 compose 갱신 → stop → clean → 이미지 삭제 → build. 컨테이너 `student-sites`, `student-builder`, `student-registry` 기동. 중단 약 12초.
  - 이미지 삭제 요청은 없는 builder/registry 이미지 때문에 오류 1004를 돌려줬지만, 새 서버 코드(상태 API 한글 404 문구)와 새 업로드 화면이 뜬 것으로 새 이미지임을 확인.
- 운영 확인 (`_tasks/폴더자동배포_확인자료/prod-check.json`, `prod-isolation.json`):
  - 배포 직후 첫 화면 목록 21개, 모두 `/<주소>/` 200. 시험 주소 정리 후에도 21개(배포 전 개수는 따로 세지 않음. data 폴더는 손대지 않음).
  - HTML 코드 업로드 200·페이지 표시.
  - React+TS+Vite 폴더(node_modules·.env 포함해서 보냄) → 202 → 설치 16초 → 빌드 → 22초 완료, 자산·지연 청크·`/about` 200.
  - 같은 주소에 TS 오류 재업로드 → failed·kept·TS 힌트, 기존 페이지 동일.
  - 운영 빌더 격리: uid 10001, 인터넷·DSM·NPM 관리·게이트웨이·웹 컨테이너 차단, 레지스트리 중계만 허용(PUT 403), docker.sock 없음, /app 읽기 전용.
  - 시험 주소 `zz빌드시험1116`, `zzhtml1116`, `zz격리1116` 관리자 삭제(204), 다시 비어 있음 확인. 다른 데이터 삭제 없음.
- 복구 방법(필요 시): backup-1116-src의 파일을 /docker/student-sites로 되돌리고 compose에서 builder/registry를 뺀 뒤 stop → clean → 이미지 삭제(`tags: ["latest"]` 배열) → build.
