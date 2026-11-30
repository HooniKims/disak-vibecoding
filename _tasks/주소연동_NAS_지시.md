# 주소 연동 — NAS 쪽 (Codex t1f)
먼저 `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_tasks/주소연동_공통.md`를 읽는다. 네 몫은 **흐름 1번**(`student-sites/`만).
- `student-sites/src/server.js`의 두 업로드 경로(`/_api/upload`, `/_api/code-upload`)가 성공한 직후, 공통 약속의 본문으로 Worker에 알린다. `site-fix.js`가 Worker를 부르는 방식(업로드 코드 헤더, fetch 주입)을 참고해 `site-notify.js` 같은 작은 모듈로 만든다.
- title은 올라간 첫 화면 HTML의 `<title>`에서 꺼낸다(엔티티 풀기, 태그 제거, 80자). studentId는 수업 계정 업로드일 때만(서버가 이미 확인한 학생 id), 코드 업로드는 null.
- 응답을 기다리지 않는다(5초 제한, 모든 오류 무시, 로그에 코드·본문을 남기지 않는다). 업로드 응답 내용과 속도는 그대로다. 업로드 코드가 설정돼 있지 않으면 알리지 않는다.
- 테스트: 두 경로 각각 알림 본문·헤더, Worker가 죽었거나 느려도 업로드 성공, 코드 미설정 시 알림 없음, title 꺼내기. `npm test` 통과(테스트는 `SHARED_DB=1`로 돌게 돼 있다).
- 결과: `_tasks/주소연동_NAS_결과.md`(바뀐 파일 = NAS에 올릴 파일 목록, 검사 결과). 끝나거나 막히면 `HC_SESSION=default ~/.local/bin/hc send t1d "주소연동 NAS 끝"`.
