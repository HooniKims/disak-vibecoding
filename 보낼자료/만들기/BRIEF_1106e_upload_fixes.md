# BRIEF 11/6 밤 — 업로드 두 문제를 지금 고치기 (선생님 지시: 11/14 전 할 일을 지금)

근거: `보낼자료/만들기/pairtest_1106/REPORT.md`의 '11/14 전 할 일'. 학생 사이트 서버는 NAS `student-sites`(메모: 관리·재배포 요령은 Claude 메모의 student-sites-nas — 아래 요약), 앱은 `happy-ai-platform/`(Cloudflare Worker hy-ai).

## p2 (w7:p2) — 서버(student-sites) 두 가지
1. **캐시:** 학생 사이트 정적 응답 `public, max-age=60` → `no-cache` + ETag(또는 Last-Modified) 조건부 재검증. 다시 올리면 일반 새로 고침만으로 HTML·CSS·JS·그림이 모두 새것으로 보여야 한다. 304 응답 정상.
2. **소유권을 반+학생 기준으로:** 지금은 Supabase 익명 user.id가 주인이라 기기·브라우저가 바뀌면 자기 주소를 못 올린다.
   - 서버가 요청의 Supabase 토큰을 검증 → user.id로 `v3_sessions`에서 student_id, `v3_students`에서 class_id·name을 서버 쪽에서 조회(서비스 키는 NAS .env에만, 출력 금지). 소유 키 = `class_id:student_id`. 클라이언트가 보낸 이름·ID는 믿지 않는다.
   - 같은 학생이 새 기기로 들어와도(새 익명 user → 새 session 행) 같은 student_id면 자기 주소에 다시 올리고 덮어쓸 수 있어야 한다. 다른 학생은 여전히 막힘.
   - 기존 owners.json의 user.id 소유 항목은 그대로 인정(이전 호환). 교사(v3_staff)가 자기 반 학생 주소를 풀어 주는 기능은 이번 범위 밖.
   - `me`/`check`도 같은 기준으로.
   - 단위 테스트 추가, 로컬에서 먼저 검증.
   - **NAS 재배포:** File Station Upload로 src 교체 → SYNO.Docker.Project clean_stream → 이미지 `student-sites-student-sites:latest` 삭제 → build_stream (이미지 삭제 안 하면 옛 코드로 뜸). DSM 로그인은 ego-browser 기존 세션을 쓰고, 로그인이 필요하면 멈추고 Claude에게 알린다(선생님이 직접 로그인). 컨테이너 정보 응답에 env가 들어 있으니 출력하지 않는다. 재배포 전에 현재 src를 백업한다.

## p6 (w7:p6) — 앱(happy-ai-platform) 버튼 하나
- 학생 업로드 화면(`src/v3/StudentSitesUpload.tsx`), 올린 뒤 주소 옆에 **'새로 올린 페이지 열기'** 버튼(문구는 윤문 대기). 누르면 새 탭으로 `주소?v=<시각>`을 연다. 학생이 강력 새로 고침을 몰라도 최신 페이지가 보이게. 교사 팀 카드 링크도 같은 방식으로 열리면 좋다.
- 학생 흐름에 단계 추가 금지. `npm run check` 통과. 새 문구는 `보낼자료/원고/_윤문작업/1106e/in.md`('위치 | 문구')에 모으고 멈춘다 → Claude가 윤문 7개 → final.md 받으면 반영·check·배포.
- `student-sites/` 서버 코드는 건드리지 않는다(p2 담당).

## 공통
- Playwright 금지, ego-browser만. 실제 수업 DB에 쓰지 않는다. 재검증은 테스트학생 대신 **별도 시험 반이 없으면 서버 단위 테스트 + 로컬**로 하고, 실제 반에서 확인이 꼭 필요하면 Claude에게 먼저 묻는다(방금 모두 정리했음).
- 키·토큰·비밀번호 출력 금지. 서로 필요한 건 herdr로 짧게 연락.
- 보고(한국어): 바꾼 파일, 테스트, 배포 버전(Cloudflare)·NAS 재배포 결과, 캐시 헤더 실측(curl -I), 남은 문제.
