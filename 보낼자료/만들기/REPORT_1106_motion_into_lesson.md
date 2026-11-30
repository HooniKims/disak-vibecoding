# 11/6 블록 세계 영상 반영 완료 보고

- 배포: https://hy.alluser.kr/preview?view=teacher&week=1
- Cloudflare Worker: `hy-ai`
- 버전 ID: `37785044-d081-42bc-9dd8-8c3ea7df30df`
- 교사용 ‘오늘의 수업 진행’ 맨 앞에 `W1-04 · 10:20~10:35 · 게임 만들기` 영상 카드를 추가했다. 현재 플랫폼에는 W1 활동별 흐름 카드가 없어 이 위치에 활동명을 명시했다. 실제 수업의 인증된 교사 화면도 같은 컴포넌트를 쓴다.
- 영상: 1920×1080, 126초, H.264, 10,217,346바이트. 오디오 스트림 없음. controls/playsinline/preload=metadata, 자동 재생 없음, 별도 자막 트랙 없음. 전체화면 사용 가능.
- 학생 화면 단계는 추가하지 않았다. 새 카드에 금지 문구와 숫자 4자리 수업 코드가 없다.

## 교안

1주차 **12번** 슬라이드 ‘부탁하기 전에, 2분 영상’을 W1-04의 첫 보강 카드로, 게임 카드들 앞에 추가했다. 발표자 노트에 플랫폼 재생 위치·2분 6초·소리 없음·자막 내장·15분 안에서 게임 만들기 약 2분 축소를 명시했다.

최종 1주차 59장, 2주차 30장. 원본 템플릿 마스터·레이아웃·테마 바이트 동일. PDF/PPTX를 보낼파일 폴더에 갱신했다.

## 바꾼 파일

직접 수정·추가:
- `happy-ai-platform/src/v3/BlockWorldVideo.tsx`
- `happy-ai-platform/src/v3/Preview.tsx`
- `happy-ai-platform/src/v3/preview.css`
- `happy-ai-platform/public/v3/media/block-world-vibe.mp4`
- `happy-ai-platform/scripts/pptx/generate_v3.py`
- `happy-ai-platform/scripts/pptx/verify_v3.py`
- `happy-ai-platform/scripts/pptx/verify_character.py`
- `happy-ai-platform/scripts/pptx/character_art.py` — 페이지 번호가 바뀌어도 본문이 같은 기존 검수 그림을 정확히 연결한다. 모호하면 실패한다.
- `happy-ai-platform/artifacts/v3/pptx/README.md`
- `보낼자료/원고/교안_화면글/원문.json`
- `보낼자료/원고/교안_화면글/입력_목록.json`
- `보낼자료/원고/교안_화면글/보호_목록.json`
- `보낼자료/원고/교안_화면글/고친글.json` — 위 원고 4종의 이후 슬라이드 번호를 함께 이동했다.

재생성된 산출물:
- `이○○_SK하이닉스_자료/교안/[v3]해피패밀리AI챌린지_중등_1주차.pptx` 및 `.pdf`
- `이○○_SK하이닉스_자료/교안/[v3]해피패밀리AI챌린지_중등_2주차.pptx` 및 `.pdf`
- `보낼자료/보낼파일/01_교안_1주차.pdf`, `02_교안_2주차.pdf`
- `보낼자료/보낼파일/수정용_교안_pptx/교안_1주차.pptx`, `교안_2주차.pptx`
- `보낼자료/목록.md`, `보낼자료/만들기/check/validation.json`
- `happy-ai-platform/artifacts/v3/pptx/manifest.json`, `verification*.json`, `week1*`, `week2*` (PDF·PPTX·렌더 PNG·콘택트시트)
- `happy-ai-platform/assets-src/character/manifest.json`, `editorial-report.json`, `pages/week1-*.png`, `check/` (연결 정보·그림·검수 산출물)
- `happy-ai-platform/dist/` (배포용 빌드)
- `happy-ai-platform/artifacts/motion-1106/` (이번 검사·배포 로그와 캡처)

## 검사

- `npm run check`: 빌드 성공, 테스트 **173/173 통과**.
- `bash 보낼자료/만들기.sh lesson`: 성공. PPTX 구조 검사·PowerPoint PDF 렌더·PDF 텍스트 경계/겹침 검사 **이슈 0**.
- `bash 보낼자료/만들기.sh list`: 성공. 안내서 18쪽·원고 빠진 글 0건. 목록의 ‘영상 144초’는 기존 플랫폼 체험 영상이며 이번 추가 영상(126초)과 별개다.
- 추가 `verify_character.py`: **이슈 0**. 기존 검수 그림 103개를 보존했다. 새 안내 장은 기존 캐릭터 재사용이므로 신규 그림 다양성 경고 1장(week1 12)이 남는다. 겹침·누락·한글 줄바꿈 오류는 없다.
- 배포 후 ego lite 2.2.0: 교사 1주차 카드 표시, 실제 재생(126초 중 재생 시간 증가·paused=false), 1366×768, 전체화면 VIDEO 전환 확인. 자동 재생 false·자막 트랙 0 확인.
- 2주차 교사 및 학생 화면에서 추가 카드 0개 확인.
- 운영 DB에 쓰기 작업을 하지 않았다. 배포 검증은 운영 사이트의 예시 데이터 교사 화면에서 수행했다. Playwright 사용 없음. 자료 외부 전송 없음. git init 없음.

## 확인 캡처와 근거

- `happy-ai-platform/artifacts/motion-1106/deployed-teacher-1366x768.png` — 카드와 38초 영상 장면
- `happy-ai-platform/artifacts/motion-1106/deployed-playing-1366x768.png` — 실제 재생 중 1366×768
- `happy-ai-platform/artifacts/motion-1106/deployed-fullscreen.png` — 전체화면 영상
- `happy-ai-platform/artifacts/motion-1106/browser-verification.json` — 재생 상태·해상도·속성 검사
- `happy-ai-platform/artifacts/v3/pptx/week1/page-12.png` — 추가된 교안 장
- 동일 폴더의 `platform-check.log`, `deployment.log`, `lesson-build.log`, `list.log`, `character-check.log`

남은 기능 문제는 발견하지 못했다. 새 장의 캐릭터 재사용 경고와, 실제 운영 인증 교사 화면 대신 같은 컴포넌트의 예시 교사 화면으로 확인한 범위는 위에 명시했다.
