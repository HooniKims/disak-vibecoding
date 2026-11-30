# 1106e p2 서버 수정·NAS 재배포 완료

학생 사이트 서버의 캐시와 소유권을 수정하고 NAS에 재배포했습니다. 실제 수업 DB 쓰기·테스트학생 재입장·공개 시험 사이트 생성은 하지 않았습니다.

|항목|결과|
|---|---|
|NAS 프로젝트|student-sites / RUNNING / 컨테이너1개|
|새 이미지|student-sites-student-sites:latest / 빌드 ID `b695c2a1d170`|
|Node22 테스트|52개 전부 통과|
|운영 헤더|alluser.kr 루트 및 ?v 쿼리 모두 HTTP200, Cache-Control:no-cache|
|로컬 정적 파일|HTML·CSS·JS·한글/공백 PNG 모두 ETag200→조건부HEAD304 확인|
|일반 브라우저 새로고침|v1→v2 덮어쓴 직후 일반reload만으로 제목v2·버튼+2·파란CSS·PNG너비2px 확인|
|Cloudflare 앱|p6 별도 배포 `ee88f5af-3e56-4c59-b7c6-b5e5586dd763` — p2는 앱 소스를 변경하거나 Cloudflare를 배포하지 않음|

## 바꾼 파일

- `student-sites/src/server.js`: 정적 응답·리다이렉트·갤러리/404의60초 캐시를 no-cache로 변경. 정적 파일은 릴리스ID·상대경로·크기·수정시각을 묶은 ETag를 반환합니다. GET/HEAD의 If-None-Match가 같으면 본문 없는304를 보내고, 릴리스가 바뀌면 같은초·같은크기 덮어쓰기라도 새ETag/200을 보냅니다. Last-Modified는 참고용이며 초 단위 충돌을 피하려고 이것만으로304를 보내지 않습니다.
- 같은 파일의 `authenticate`: 먼저 `/auth/v1/user`로 JWT를 검증하고 같은 학생JWT+공개anon키로 `v3_sessions?select=student_id&user_id=eq.<검증uid>` → `v3_students?select=id,class_id,name&id=eq.<student_id>`를 조회합니다. 소유 키는 `class_id:student_id`입니다. 클라이언트 이름·ID·class_id는 소유권 판단에 쓰지 않습니다. 조회 실패/모호한 결과/학생 불일치 때는 허용하지 않습니다.
- 같은 파일의 API: me·인증된check·upload가 같은 학생 소유 키를 씁니다. 다른 익명user라도 같은 반·학생이면 자신의 주소를 복원·덮어씁니다. 다른 학생·다른 반은 차단됩니다. 무인증 공개check는 기존처럼 등록 여부만 조회합니다. 학생 기준 업로드 속도 제한도 유지합니다.
- `student-sites/src/store.js`: 안정된 소유 키와 옛 user.id 별칭을 함께 대조합니다. 옛 user.id 소유 주소는 원래 사용자가 계속 쓸 수 있고, 학생 연결이 확인된 원래 사용자가 재업로드하면 게시 포인터·소유권을 기존 저널 방식으로 함께 이전합니다. 이후 새 익명user도 같은학생이면 me에서 주소를 찾습니다. 학생 연결이 없는 사용자는 기존 자기 옛 주소만 유지하고 새 주소는 만들지 못합니다.
- `student-sites/test/server.test.js`: 기본 Supabase 목을 학생 RLS 조회 형태로 맞추고 새기기·다른학생/반·legacy이전·위조ID·세션없음·상위조회오류·정적4종304/빠른덮어쓰기·잘못된학생결과를 추가 검사했습니다.
- `student-sites/README.md`: 소유권·이전호환·check·ETag 계약을 현재 구현에 맞게 설명했습니다.

학생에게 새로 보이는 문구는 만들지 않았습니다. 필요한 오류는 기존 문구를 재사용했습니다. p6의 ‘새로 올린 페이지 열기’ 버튼·교사링크 ?v 쿼리는 기존부터 서버가 경로와 쿼리를 분리해서 호환되며, 새ETag도 쿼리와 무관하게 같은파일로 계산합니다. 게시·복사·저장 주소는 바꾸지 않았습니다.

## 검사

실행: `npm exec --yes --package=node@22 -- node --test` →52/52 통과. 운영과 같은 Node22로 실행했습니다. 테스트는 임시 데이터 폴더와 목 Supabase만 사용했습니다.

- 익명user A→B가 같은 반·학생으로 연결되면 me·check·덮어쓰기 성공, 두번째 주소 생성 차단.
- 같은반 다른학생 및 다른반 같은학생ID는 남의주소 덮어쓰기·가져오기 차단.
- 옛 user.id 주소의 원래사용자 me/재업로드 허용, 학생기준 키로 원자적 이전 후 새user복원 성공.
- multipart의 가짜 이름/학생/반ID로 소유권 탈취 불가. 학생조회 누락·필드오류·모호한세션·상위500은 실패처리.
- HTML·JS·CSS·PNG의 GET/HEAD200, 같은ETag304, 약한ETag목록 일치, If-None-Match 우선, 같은크기 빠른덮어쓰기 새200 확인. 기존 ZIP·대기열·용량·경로·소유권저널·range·CORS 테스트도 통과.
- 로컬 시험서버8892에서 curl -I/If-None-Match로4종 파일의200→304 실측. ego 일반reload에서는 제목v1→v2, 버튼+1→+2, CSS빨강→파랑, PNG너비1→2를 확인했습니다. 강력새로고침·ignoreCache를 쓰지 않았습니다. 시험서버·임시데이터는 종료 시 정리했습니다.

근거: `student-sites/artifacts/1106e/node22-tests.log`, `curl-local-headers.json`, `normal-browser-reload.json`.

## NAS 배포·백업

선생님이 직접 DSM에 로그인한 뒤 ego로 이어받았습니다. 비밀번호를 찾거나 입력하지 않았습니다. 업그레이드로 이전space가 사라져 Claude 허가 후 새space5에서 로그인했으며, 인증 관련 화면 이외의 컨테이너 env 응답·키·토큰 값은 출력하지 않았습니다.

1. NAS현재src를 `student-sites/artifacts/1106e/nas-src-before.zip`으로 백업하고 ZIP 목록을 검증했습니다. NAS의 기존 server/store는 로컬 변경 전 소스와 일치했습니다.
2. NAS에도 `/docker/student-sites/backup-1106e-src/src`를 복사해7파일 존재를 확인했습니다. 실제 경로는 `/volume1/docker/student-sites/backup-1106e-src/src`입니다.
3. 로컬 테스트 통과한 src7파일을 File Station Upload API로 덮어쓴 뒤 server/store를 다시 내려받아 SHA256 일치를 확인했습니다.
4. Container Manager에서 대상student-sites만 정리(clean_stream) →STOPPED/컨테이너0 확인.
5. 정확히 `student-sites-student-sites:latest` 이미지를 삭제하고 검색결과0개·삭제완료 메시지를 확인했습니다. 다른 이미지는 건드리지 않았습니다.
6. 대상 프로젝트를 빌드(build_stream). 새이미지 `b695c2a1d170` 생성·latest태그·RUNNING/컨테이너1 확인. 다른7개 프로젝트는 그대로 유지했습니다.
7. 운영주소에서 curl -I로루트·쿼리200/no-cache를 확인했습니다. 최종운영소스2파일 해시도 로컬통과본과 일치합니다.

운영 `.env`는 키 이름의 존재만 확인했습니다. SUPABASE_URL/SUPABASE_ANON_KEY/ADMIN_TOKEN이 모두 있었고 서비스키는 없었습니다. 기존 공개anon키를 학생JWT와 함께 사용하므로 서비스키 추가·compose수정·env값변경은 하지 않았습니다. data/owners.json·실제학생기록·공개상태·세션 등은 수정하지 않았습니다.

배포 근거: `student-sites/artifacts/1106e/nas-deployment.json`, `upload-manifest.json`, `nas-running.png`, `curl-nas-root.txt`, `curl-nas-query.txt`.

롤백이 필요하면 NAS백업src를 원래src에 복원한 뒤 대상프로젝트 clean→대상이미지삭제→build를 같은 순서로 합니다. `.env`와data는 복원/삭제하지 않습니다.

## 헤더 실측·검증 범위

운영 `curl -I https://alluser.kr/` 및 `curl -I 'https://alluser.kr/?v=1106e-check'`: HTTP/2 200, Cache-Control:no-cache (2026-11-06 23:10 KST).

로컬 `curl -I http://127.0.0.1:8892/cache-proof/index.html` 등4종: HTTP200, Cache-Control:no-cache, ETag 제공. 같은 ETag로 조건부HEAD를 보내면 HTTP304 Not Modified입니다.

실제 반을 다시 시험하지 말라는 공통 지시를 지켜 실제 학생 토큰으로 새 사이트를 올리거나 새기기로 들어오지 않았습니다. 따라서 운영학생 소유권의 실제 기기교체 시험과 운영사이트 정적ETag/304는 수행하지 않았고, 소유권·정적4종 조건부검증은 서버 단위 테스트와 로컬HTTP/브라우저로 검증했습니다. 운영에서는 재빌드·소스해시·공개루트헤더까지 확인했습니다.

## 남은 문제·정리

- 아직 user.id로만 남아 있는 옛소유주소는 원래 세션의 첫 재업로드로 이전됩니다. 원래세션을 잃은 옛항목을 이름만 보고 자동으로 다른사용자에게 넘기지 않습니다. 교사의 수동해제/이전 UI는 이번범위 밖입니다. 새로 게시한 주소는 처음부터 반·학생키를 쓰므로 새기기에서 같은학생으로 들어오면 이어쓸 수 있습니다.
- 이미 예전 public,max-age60 응답을 브라우저에 담아둔 경우에는 그 기존캐시의 남은 수명까지 서버정책변경을 모를 수 있습니다. 새서버응답을 받은 뒤부터 no-cache/ETag가 적용됩니다. p6의 ?v 링크는 최상위페이지를 새로 요청하는 데 도움을 줍니다.
- 새로 만든 실제 시험반·학생데이터·공개시험사이트는 없습니다. 로컬 시험서버8892는 종료했고 NAS백업과 결과파일은 보관합니다. DSM은 배포완료상태로 선생님이 볼 수 있도록 space5/p1을 남겼습니다.
