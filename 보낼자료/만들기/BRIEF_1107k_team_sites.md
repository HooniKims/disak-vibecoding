# BRIEF 11/7 — 각자 올린 웹페이지를 팀원끼리 확인하기 (p2 코드·배포, p6 preview 확인)

선생님 요청: "배포할 때 각자 html 파일을 올리고, 팀원들끼리 확인할 수 있도록."

## 지금 상태 (Claude 확인)
- 학생은 헤더의 `StudentSitesUpload`로 alluser.kr/<주소>에 올린다. 올리면 `source.dispatch({type:'url',team,url})`.
- live 저장은 `live-source.ts:181` → `work('url', \`${studentId}:url\`, 0, {text})` — **DB에는 이미 학생마다 한 줄씩 저장된다**(student_id·team 포함).
- 그런데 `mapLiveRows`(live-source.ts:21)와 `live-state.ts:5`, preview `source.tsx:34`가 `s.urls[team]` 하나로 접어서, 마지막에 올린 사람 주소만 보인다.

## 고칠 것 (DB·RPC·스키마 변경 금지, 프런트만)
1. State에 학생별 주소 `siteUrls: Record<studentId,string>` 추가. live 매핑 두 곳(live-source.ts, live-state.ts)과 preview `applyLocal`의 'url' 처리에서 `siteUrls[student_id]`도 채운다. 기존 `urls[team]`은 그대로 둔다(교사 카드·전시·기록장·PDF가 쓰고 있음).
   - preview `url` Action에는 studentId가 없으니 `{type:'url';team;url;id?:string}`처럼 선택 필드로 넣고, 업로드·전시 저장 호출에서 `id`를 넘긴다.
2. **팀 공간**(우리 팀 공간 view)과 **우리 앱 전시**의 '우리 팀 주소' 카드 근처에 '우리 팀 웹페이지' 카드 하나:
   - 같은 팀 친구마다 한 줄: 아바타 + 이름 + 주소 링크(`FreshSiteLink`, `safeAppHref` 통과한 것만) 또는 "아직 올리지 않았어요."
   - 내 줄은 '나'로 표시.
   - 안내 한 줄: "친구 페이지를 열어 눌러 보고, 이상한 곳을 친구에게 말해 줘요."
3. **선생님 화면** 팀 카드: 기존 팀 주소 줄 아래에 학생별 주소 링크 목록(이름 · 주소 ↗).
4. 학생 흐름에 단계·화면 추가 금지(카드만 추가). 문구 '~해요' 체. 로블록스 글자 금지.
5. 테스트: 학생 2명이 같은 팀에서 각자 올리면 둘 다 보이는지(매핑 단위 테스트), 다른 팀 주소는 팀 공간에 안 보이는지, `https://`가 아닌 값은 링크로 안 나오는지.

## 지킬 것
- 지금 실제 수업 중. 실제 반 데이터 쓰기·실제 반 프로젝터(`/preview/motion?live`) 열기 금지. 확인은 /preview만.
- `npm run check` 통과 → 배포 → `보낼자료/만들기/REPORT_1107d.md`에 1107k 항목(바꾼 파일·check·배포 버전) 추가 후 Claude에게 한 줄.
- p6: preview에서 같은 팀 두 학생으로 주소를 넣어 둘 다 보이는지, 1366·모바일 폭 넘침 없는지 확인.
