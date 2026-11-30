# 발표 자료 C·D 결과

## 완료 범위
B 보완 5가지를 반영하고, C·D 만들기·편집·팀 저장·선생님 보기·전체 화면·PDF 인쇄를 구현했다. 배포, 운영 DB 읽기/쓰기, 스키마 변경, 실제 Solar 호출, 새 의존성 추가는 하지 않았다.

최초 `shared step 6` 권한 차단은 11/13 밤의 변경 지시에 따라 **학생 자신의 activity 행 저장**으로 해소했다. DB 함수나 권한을 우회하거나 변경하지 않았다.

## 변경 파일
경로 기준은 `happy-ai-platform/`이다.
- `src/v3/DeckMaker.tsx`: 10종 선택, 생성/재생성 확인, 진행·오류·대체본 안내, 장별 미리보기, 글 클릭 → 입력 칸 편집, 저장 및 칸을 벗어날 때 저장, 실패 재시도. 선생님 보기 전용 모드. 전체 화면/창 가득 보기, 방향키·Space·클릭·Esc, 링크 클릭 제외, 인쇄 전용 portal.
- `src/v3/deck-maker.css`: 만들기 화면, 전체 화면, 발표 전용 인쇄 CSS. 초급 화면의 전역 `visibility:hidden` 인쇄 규칙과 기존 A4 `@page` 규칙이 발표 인쇄를 방해하던 문제 해결. 용지 설정 style은 발표 인쇄 중에만 삽입하고 afterprint 때 제거한다.
- `src/v3/deck-state.ts`: 저장 payload/길이 검증, 행 판별, 팀별 최신 자료 읽기, 발표 키 순수 함수. 최신 판단은 payload.at이 아니라 서버 updated_at을 사용하고 마이크로초까지 비교한다.
- `src/v3/store.ts`: 선택적 `state.decks`.
- `src/v3/source.tsx`: deck 액션과 미리보기 저장. 학생 삭제 시 해당 작성자의 로컬 deck 정리.
- `src/v3/live-source.ts`: 본인 id 확인 → activity `${me.id}:deck`, step 0 저장. 읽기/폴링 결과에서 팀별 최신 유효 deck을 별도 매핑. 저장 후 workspace 갱신.
- `src/v3/live-state.ts`: 기록장 활동 읽기에서 `:deck` 행 제외.
- `src/v3/Preview.tsx`: 기존 기록 칸 바깥, 6단계 아래에 DeckMaker 추가. TeacherSiteLinks 옆에 보기 전용 DeckMaker 추가.
- `src/v3/DeckMakerPreview.tsx`, `src/main.tsx`: `/preview/deck-maker` 가상 9팀 흐름. 가짜 AI/저장 오류 시험. 운영 서버에 쓰지 않는다.
- `src/v3/DeckSlide.tsx`, `deck-view.ts`, `deck.css`: B 보완 내용 및 기존 .v3 제목·푸터 CSS와 충돌 방지. 마지막 장 본문은 최대 두 줄만 표시한다(데이터의 세 번째 줄은 삭제하지 않음).
- `tests/v3-deck-state.test.ts`: 새 테스트 6개. payload·길이, 최신 서버 시간 및 증분 병합, 마이크로초, 잘못된/가림된 자료 제외, 기존 활동·기록장 분리, 9팀 개발 역할 본인 행 저장/다른 id 거절/잠금 미호출, 발표 키.
- `tests/v3-deck-view.test.ts`: 보완된 길이별 크기 기준 반영.
- `tests/v3-roster-teams.test.ts`: 기존 teacher 카드 fixture에 새 DeckMaker mock 추가. 기존 집계 검증은 유지.

## 저장 권한 근거
`supabase/migrations/20261107_team_record_everyone.sql:3`은 여전히 `wanted_step between 0 and 5`다. 따라서 shared step 6 저장은 사용하지 않는다.

`supabase/v3-schema.sql:77–93`, `v3_save_workspace`:
```sql
sid uuid:=v3_my_student(); cid uuid:=v3_my_class(); t integer:=v3_my_team();
if sid is null or cid is null then raise exception '학생 입장이 필요해요.'; end if;
if octet_length(body::text)>20000 then raise exception '글이 너무 길어요.'; end if;
if old.id is not null and (old.kind<>record_kind or old.step<>wanted_step)
then raise exception '기록 종류를 바꿀 수 없어요.'; end if;
if old.id is not null and (old.class_id<>cid or
 (old.student_id<>sid and not (old.kind='shared' and old.team=t)))
then raise exception '다른 친구 기록은 바꿀 수 없어요.'; end if;
```
잠금·역할 검사는 `record_kind='shared'` 분기에만 있다. activity는 로그인한 학생 자신의 행을 저장할 수 있고, insert의 class_id/team/student_id는 함수가 현재 학생 값으로 채운다. 앱에서도 액션 id가 현재 학생 id와 같음을 확인한다. 역할 검사 없이 9팀 개발 역할 저장을 모의 어댑터로 검증했다.

저장 형태:
```ts
saveWorkspace(`${me.id}:deck`, 'activity', 0, {deck, template, at})
```
본문을 포함한 JSON 바이트를 앱에서도 제한한다. `at`은 기록용이며 최신 선택에 사용하지 않는다. 기존 on conflict 업데이트는 서버 `updated_at=now()`를 적용한다.

`supabase/v3-schema.sql:71`의 workspace_read는 `v3_is_teacher(class_id)` 또는 같은 반의 `team=v3_my_team()`을 허용한다. 팀원과 선생님은 같은 자료를 읽을 수 있다. `mapLiveRows`가 매번 전체 보유 workspace를 재매핑하고, 기존 증분 `mergeDelta('workspace', ...)`가 id별 행을 유지하므로 다른 학생의 최신 자료가 증분 읽기에서도 보존된다. 잘못된 deck/템플릿/시간은 건너뛴다. 읽을 때 `parseDeck`으로 검증·정리하며, 수정된 조각 없는 글에는 새 `|`를 노출하지 않는다.

## 기존 기록과 분리
step 6 행을 만들지 않으므로 단계 목록/집계에서 step 6을 건너뛰도록 바꾼 곳은 없다.
- `mapLiveRows`: id가 `:deck`이면 기존 activity switch 전에 제외하고 `state.decks`로만 읽는다. 기존 game/together 값을 빈 문자열로 덮어쓰지 않는다.
- `liveBookState`: `:deck` 행을 건너뛴다. 기록장 활동으로 섞이지 않는다.
- `worker/student-ai.ts`: 이미 shared 0~5와 test만 읽으므로 activity deck은 대상이 아니다. 수정 없음.
- `worker/index.ts`의 workbook: v3_entries 원문만 읽는다. 수정 없음.
- `src/v3/resume-kit.ts`, export 및 모아 보기: 기존 entries/activities와 steps 목록을 읽는다. decks를 활동에 싣지 않으므로 섞이지 않는다.
- 개인정보 가림 트리거 뒤 읽기 검증 실패한 행은 최신 자료 후보에서 제외한다.

## B 보완
- 작은 제목 6종을 단계별 문구로 변경하고 deckTitles는 유지했다.
- 보통 길이 제목/본문/카드/전후/표지 크기를 목업 기준으로 복구. 제목과 본문 길이 단계를 분리했다. 최대 길이 목록은 2.5cqw, 마지막 장은 2.4cqw다.
- 카드와 흐름 상자는 실제 개수에 맞춰 전체 폭을 균등 분할한다.
- 주소 4.6cqw(긴 주소 3cqw), QR22cqw, 팀원 주소1.9cqw 가로 나열. 본문 두 줄을 주소 위에 둔다.
- 표지 팀원2.1cqw, 쪽 번호는 왼쪽 팀/앱 이름 옆으로 이동하고 반투명 바탕을 유지했다.
- 1280/700 너비에서 보통·최대 길이 10종×7장씩 280장 재캡처. `_tasks/발표자료_B/sheet-*.jpg` 갱신, DOM 넘침·푸터 겹침 0건. 모음 이미지로 10종을 직접 확인했다.

## 검증
- `npm run check`: **263개 모두 통과**, TypeScript/Vite 빌드 포함.
- 로컬 ego-browser: 생성, 모양 선택, 제목 클릭 편집, 17자 앱 이름 저장 거절(저장 횟수 유지), 정상 수정 저장, 저장 실패 후 재시도, 선생님 보기(편집 칸 없음), 다시 만들기 취소/수락, fallback 안내, 빈 기록 오류 메시지 확인.
- 전체 화면 진입 확인. →/Space/←/Esc 이동·종료, 마지막 장 링크 target=_blank 확인. 발표 도구는 푸터를 가리지 않도록 오른쪽 위에 둔다.
- 초기 window.print() 호출은 ego 탭을 멈추게 했다. 이후 t1d 지시에 따라 실제 호출을 반복하지 않았다. 새 작업 공간 승인 후 테스트용 window.print 함수로 버튼 호출을 확인했고, Emulation.setEmulatedMedia + Page.printToPDF로 실제 인쇄 결과를 검증했다.
- PDF **7쪽, 각 906.96×510pt(반올림 오차를 포함한 가로16:9)**. 배경 포함. 7쪽 모두 렌더링해 글·배경·QR을 직접 확인. afterprint 후 발표 전용 body class 해제도 확인했다.
- 운영 DB 저장/실제 Solar 응답은 미검증이며 지시대로 배포 후 Claude Code가 확인할 범위다.

## 캡처·증거
`_tasks/발표자료_CD/`
- `01-edited.png`, `02-presentation.png`, `03-print-preview.png`
- `04-save-error.png`, `05-teacher.png`, `06-empty-error.png`
- `07-classroom-css.png`, `08-last-slide.png`
- `deck-print.pdf`, `pdf-info.txt`, `pdf-1.png`~`pdf-7.png`, `pdf-sheet.jpg`, `check.log`

## 새 문구
- 발표 자료 만들기 / 다시 만들기 / 만들고 있어요. / 고친 글이 사라져요. 다시 만들까요?
- 모양을 고르고 우리 팀 글로 발표 자료를 만들어요. / 우리 팀 글로 발표 자료를 만들고 있어요.
- AI가 바빠서 우리 팀 글을 그대로 넣었어요. 글자를 눌러 고쳐요.
- 저장하고 있어요. / 팀 발표 자료를 저장했어요. / 저장하지 못했어요. 다시 눌러요. / 다시 저장
- 이 장의 글 고치기 / 글을 고친 뒤 저장해요. / 고친 글 저장 / 취소 / 줄 더하기
- 앱 이름 · 16자 / 한 줄 소개 · 34자 / 장 제목 · 24자 / 본문 N · 34자
- 앱 이름은 1~16자로 써요. / 한 줄 소개는 1~34자로 써요. / N단계 제목은 1~24자로 써요. / N단계 글은 34자씩 세 줄까지 써요.
- 긴 낱말은 띄어 쓰거나 짧게 고쳐요. / 발표 글을 조금 줄여요. / 모양을 다시 골라요. / 발표 자료를 다시 만들어요.
- 앞 장 / 다음 장 / 발표하기 / 발표 끝내기 / PDF로 저장 / N장 보기
- N팀 발표 자료 열기 / 아직 만들지 않았어요.
- 잠시 뒤 다시 만들어요. / 자료를 만들지 못했어요. 다시 눌러요. / 인쇄 창을 열지 못했어요. 다시 눌러요. / 내 발표 자료만 저장해요.
- 가상 미리보기 전용: 발표 만들기 흐름을 확인해요 / 가상 9팀이에요. 서버에는 저장하지 않아요. / 가짜 AI 응답 / 정상 / 대체본 / 빈 기록 오류 / 저장 실패 시험 / 가상 저장 N회 / 선생님 보기 / 팀 기록을 먼저 써 주세요.

## 남은 문제·범위
운영 데이터와 Solar, 여러 실제 기기의 동시 편집은 이번 지시 범위 밖이다. 저장 payload·최신 선택·증분 읽기·권한 경로는 단위 테스트와 로컬 가상 흐름으로 확인했다. DB 함수·스키마는 그대로다. 공백 없이 14자를 넘는 낱말은 공유 parseDeck 규칙에 따라 저장 전에 짧게 쓰거나 띄어 쓰도록 안내한다.
