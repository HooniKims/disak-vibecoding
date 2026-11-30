# REPORT 10/25 2차 — Claude 지적 14개 수정

작성일: 2026-10-25  
작업 폴더: `happy-ai-platform`  
기준: `BRIEF_1025_audit95_r2.md`

**14개 항목의 코드 수정을 반영했다. 로컬 테스트 137개 통과, TypeScript 검사 및 Vite 빌드 성공. 브라우저 재채점은 Claude 확인 필요.**

직전 브라우저 점수는 **A 22.5 / B 23.5 / C 16 / D 8 / E 14.5 / F 4.5 = 89점**이다. 이번 수정 후의 브라우저 점수는 아직 없다. 1차 자체평가 95점을 최종 합격 근거로 쓰지 않는다. 아래 처리 결과는 코드·CSS·테스트로 확인한 내용이며, 실제 배치와 교실 뒤 가독성은 재검증해야 한다.

## 1. 14개 항목 처리 결과

| 번호 | 지적 | 수정 내용 / 근거 | 상태 |
|---|---|---|---|
| 1 | 머리글 제목이 붙어 보임 | `.v3-header`의 브랜드 링크를 명시적인 세로 flex로 지정하고 4px 간격·왼쪽 정렬 적용. 일반 헤더 링크의 `inline-flex` 규칙보다 구체적인 선택자로 고정. `/preview`, `/classroom`, 약관의 공통 머리글에 적용. | 반영, 네 너비 재확인 필요 |
| 2 | 체크박스·글이 세로/가운데 정렬 | 바로 아래 checkbox가 있는 label에 `flex-direction:row`, `justify-content:flex-start`, `text-align:left`, 44px 최소 높이 지정. checkbox는 19px, 글과 간격 10px. 전역 label의 세로 규칙을 명시적으로 덮음. | 반영, 도우미 켠 상태도 재확인 필요 |
| 3 | 프로젝터에 남은 ‘노트북’ | 장 참여 안내·HBM 단계 설명·HBM 하단의 세 사용처 수정. ‘내 기기’, ‘이야기 질문’, ‘층 올리기’로 맞춤. `v3-motion-data.ts`에는 대상 문구가 없어 변경하지 않음. | 반영, 검색 목록은 3절 |
| 4 | HBM에 선생님 설명 노출 | 학생 영역 하단에는 현재 할 일과 모형에 관한 학생용 설명만 표시. 선생님 누르는 방법, 체험 자동 8층 안내, 실제 크기/통로 예시 설명은 조작 막대의 기본 닫힘 ‘선생님 도움말’로 이동. 소개 단계에는 층 올리기를 지시하지 않음. | 반영 |
| 5 | 1920×1080 글자 크기와 mission 빈 공간 | 큰 화면 머리글 22px, HBM 하단 행동 문장 28px·모형 설명 22px. 1600px 이상에서 장 카드 보조 문구·이름표·핀 번호·참여 안내·장 번호·하단 출처를 확대. `SlideCanvas`가 실제 축소 비율을 바탕으로 글자 크기 변수를 계산해 확대 대상이 화면상 최소 22px가 되도록 보정. mission은 세로 중앙 배치, 제목 72px·질문 46px·번호 64px. | 반영, 모든 장/박자 가독성·잘림은 Claude 확인 필요 |
| 6 | 다음 버튼·현재 번호·예시 대비 | 다음 버튼, 현재 장 번호, 현재 만들기 단계 번호, mission 현재 번호에 흰 글자/`#a90024`. 다음 버튼 hover는 `#87001d`. 예시 표시는 `#51453c`/`#eee8df`. 색 조합 대비 계산은 각각 **7.74:1, 10.25:1, 7.61:1**. | 계산 및 테스트 통과, 실제 CSS 적용 재확인 필요 |
| 7 | 프로젝터 링크 27px | 바로 아래 링크뿐 아니라 헤더 안의 모든 `a[href]`에 `min-height:44px`, inline-flex 정렬 적용. 중첩된 ‘선생님 프로젝터 화면 ↗’ 포함. | 반영 |
| 8 | 학생 문장의 격식체 | 공정 안내, 이야기 시작, 오류 초안 안내, 기존 학생 화면 재접속 안내, 교안 휴식 문장, 첫 만들기 교안 문장 수정. 교사용 메모·약관·공식 내용은 보존. 전/후 및 남은 검색 결과는 2·3절. | 학생용 검색 결과 처리 |
| 9 | 소개 없는 ‘차곡’ | 캐릭터 선택 안내, 중복 선택 안내, 아바타 대체 텍스트의 ‘차곡’을 ‘캐릭터’로 수정. | 반영 |
| 10 | 폰 이름 목록 안쪽 스크롤·배지 잘림 | 700px 이하 명단의 `max-height:none`, `overflow:visible`. 페이지와 함께 스크롤. 목록 위 여백 20px 확보, ‘눌러요’ 배지를 목록 안쪽 상단 2px로 배치해 목록 경계 밖으로 나가지 않게 함. | 반영, 360px 전체 30명 확인 필요 |
| 11 | `/preview` 재입장 때 처음부터 | sessionStorage의 학생이 현재 명단에 있으면 기본 화면을 팀 공간으로 선택. 삭제되었거나 저장된 학생이 없으면 입장 화면. 명시적 `?view=join`, `teacher`, `book` 등은 존중. 아바타 미선택 학생은 기존 선택 절차 유지. | 회귀 테스트 통과 |
| 12 | 개인 기록 저장 알림 중복 | 개인 기록 저장 함수의 별도 ‘내 기록을 저장했어요. ✓’ 상태 설정 제거. 공통 버튼의 ‘저장했어요.’ 알림 한 곳을 사용. 버튼 자체 성공 표시와 초안 보관 상태는 유지. | 반영 |
| 13 | 선생님 화면 학생 줄이 지나치게 김 | 선생님 팀 격자에 전용 클래스 부여. 768~1199px 2열, 1200px 이상 3열. 학생 이름/역할/기기 수를 정보 영역으로 묶고 팀 선택·기기 해제·기록 삭제를 같은 grid 행에 배치. 모바일은 기존 세로 배치 유지. 학생 전시 카드에는 영향을 주지 않음. | 반영, 768·1366px에서 긴 이름 확인 필요 |
| 14 | 음량 슬라이더 16px | ‘프로젝터 소리’의 음악·효과음 range input에 높이/최소 높이 44px. 값 범위·음량 저장·키보드 조작 유지. | 반영 |

## 2. 바뀐 문구 전/후

| 위치 | 전 | 후 |
|---|---|---|
| 장 카드 참여 안내 | 장 끝에서 내 노트북 질문을 골라요. | 장 끝에서 내 기기로 이야기 질문을 골라요. |
| HBM 단계 설명 | 내 노트북에서 ‘층 올리기’를 눌러요. | 내 기기에서 ‘층 올리기’를 눌러요. |
| HBM 하단 | 우리 반이 누른 횟수 N번 · 학생은 노트북 화면 맨 위 ‘층 올리기’, 선생님은 이 화면을 눌러요 | 소개: **큰 화면에서 칩의 모습을 살펴봐요.** / 참여: **내 기기에서 층 올리기를 누르면 한 층씩 쌓여요.** 누적 층 수는 기존 참여 영역에 유지. |
| HBM 자동 연출 안내 | 처음에는 8층까지 보여 줘요 · 한 번 누를 때마다 1층씩 쌓아요 | 조작 막대 도움말: **체험은 참여 전 그림을 8층까지 자동으로 보여 줘요. 한 번 누를 때마다 전체 층 수가 1층씩 올라가요.** |
| HBM 선생님 조작 안내 | 학생/선생님 안내가 하단 한 줄에 섞임 | 조작 막대 도움말: **학생은 자기 기기 화면 맨 위의 ‘층 올리기’를 눌러요. 선생님은 큰 화면의 ‘＋ 층 올리기’나 그림을 눌러요.** |
| HBM 실제/모형 구분 | 크기는 실제와 달라요. 1,024개 통로는 HBM의 한 예예요. | 도움말: **그림의 크기는 실제와 달라요. 1,024개 통로는 HBM의 한 예예요.** 학생 영역의 ‘함께 쌓는 연습 그림이에요. 전체 층 수가 HBM 한 개의 높이는 아니에요.’는 유지. |
| 새 도움말 버튼 | 없음 | 선생님 도움말 |
| 공정 설명 | 실제 공정은 여러 번 반복합니다. | 실제 공정은 여러 번 반복해요. |
| 이야기 시작 | 한 번 클릭하면 이야기가 시작됩니다. | 한 번 누르면 이야기가 시작돼요. |
| 오류 화면 | 저장된 초안은 유지됩니다. | 저장한 초안은 그대로 남아요. |
| 기존 학생 화면 재접속 | 이 기기는 자동으로 이어집니다. 다른 기기에서는 선생님에게 복구 코드를 받아 주세요. | 이 기기에서는 하던 활동을 이어서 해요. 다른 기기에서는 선생님께 복구 코드를 받아요. (뒤의 집 기기 확인 문장은 유지) |
| 첫 만들기 교안 | 우리 문제와 가까운 뼈대를 고릅니다. | 우리 문제와 가까운 뼈대를 골라요. |
| 교안 휴식 안내 | 14:45부터 우리 팀 문제를 고릅니다. | 14:45부터 우리 팀 문제를 골라요. |
| 캐릭터 선택 | 내 이름 옆에 보일 차곡을 골라요. 팀 공간에서 바꿀 수 있어요. | 내 이름 옆에 보일 캐릭터를 골라요. 팀 공간에서 바꿀 수 있어요. |
| 캐릭터 중복 안내 | 다른 차곡을 고르면 친구가 나를 찾기 쉬워요. | 다른 캐릭터를 고르면 친구가 나를 찾기 쉬워요. |
| 아바타 대체 텍스트 | {이름}의 {캐릭터 종류} 차곡 | {이름}의 {캐릭터 종류} 캐릭터 |
| 개인 기록 저장 | 공통 ‘저장했어요.’ + 별도 ‘내 기록을 저장했어요. ✓’ | 공통 ‘저장했어요.’만 알림으로 사용 |

교육목표 원문 및 SK하이닉스 공식 내용은 변경하지 않았다. `content/course.ts`의 변경은 위 휴식 안내 한 문장뿐이다. `content/beginner-schedule.ts` 역시 위 한 문장만 바꿨다.

## 3. 전체 검색 목록

검색 범위: `src/`, `content/`, `public/`의 TS/TSX/JS/JSX/HTML. `src/v3/Legal.tsx`의 약관·개인정보 내용은 제외했다. `rg` 전체 검색 후 TypeScript AST로 문자열·JSX 본문·템플릿 문자열을 추출해 사용처를 분류했다. 주석은 UI 문구로 세지 않았다.

원자료: [변경 전 검색](../../happy-ai-platform/artifacts/audit-1025-r2/copy-search-before.json), [변경 후 검색](../../happy-ai-platform/artifacts/audit-1025-r2/copy-search-after.json), [문구 변경 목록](../../happy-ai-platform/artifacts/audit-1025-r2/copy-changes.json).

### ‘노트북’

| 위치 | 검색 문구 | 처리 |
|---|---|---|
| `src/SemiconductorLayout.tsx` ParticipationStrip | 장 끝에서 내 노트북 질문을 골라요. | 내 기기/이야기 질문으로 수정 |
| `src/V3HBM.tsx` lines | 내 노트북에서 ‘층 올리기’를 눌러요. | 내 기기로 수정 |
| `src/V3HBM.tsx` 하단 | 학생은 노트북 화면 맨 위 ‘층 올리기’… | 학생 문장으로 교체, 선생님 안내는 도움말로 이동 |
| `src/v3/review-model.ts` avatarNames | 노트북 | **캐릭터 종류 이름이므로 변경 대상 제외·유지** |

수정 후 남은 문자열 검색 결과는 캐릭터 이름 ‘노트북’ 1곳이다. 학생의 참여 기기를 노트북으로 한정하는 안내는 검색 범위에서 남지 않았다.

### ‘-습니다/-ㅂ니다’ 등 ‘니다’ 검색

학생에게 표시하는 다음 6개 문장은 2절처럼 수정했다.

| 위치 | 변경 전 문장 |
|---|---|
| `src/NarrativeScene.tsx` | 한 번 클릭하면 이야기가 시작됩니다. |
| `src/SemiconductorScene.tsx` | 실제 공정은 여러 번 반복합니다. |
| `src/Student.tsx` | 이 기기는 자동으로 이어집니다. … |
| `src/main.tsx` | 저장된 초안은 유지됩니다. |
| `content/beginner-schedule.ts` | 우리 문제와 가까운 뼈대를 고릅니다. |
| `content/course.ts` | 14:45부터 우리 팀 문제를 고릅니다. |

남은 검색 결과와 유지 이유:

| 위치 | 검색 결과 | 분류·이유 |
|---|---|---|
| `src/S4Participation.tsx` | 이 박자는 강사 카메라 연출입니다. | `S4TeacherControls`의 교사 전용 조작 안내 |
| `src/SemiconductorScene.tsx` | 강사 설명 박자 · 다음 클릭까지 장면이 멈춥니다. | `SceneTools`의 교사 조작 안내. `/preview/motion`에는 해당 portal 대상이 없음 |
| `src/Teacher.tsx` | 학생의 확인이 쌓이고, 우리의 수업이 움직입니다. | 기존 교사 화면 소개 |
| `src/Teacher.tsx` | 반도체 60분은 자료 수령 후 내용을 채워야 합니다. 현재는 자리만 마련되어 있어요. | 기존 교사 진행 메모 |
| `src/Teacher.tsx` | 숨겼어요. 무대에서도 내려갑니다. | 기존 교사 관리 알림 |
| `src/Teacher.tsx` | 1반 6팀 기본, 중등 대표 1팀을 선정합니다. … 자동 선정하지 않습니다. | 기존 교사 심사 안내. 이번 v3 수업 구성과 별도인 화면의 운영 내용을 임의 수정하지 않음 |
| `content/course.ts` | 활동별 힌트가 없습니다: {a.id} | 콘텐츠 구성 검증용 내부 예외 |
| `content/semiconductor-course.ts` S6 note | 와플은 비유예요. 실제 바탕 재료는 실리콘입니다. | 교사 메모 `note` |
| 같은 파일 S6 note | 노광과 식각 등을 여러 번 반복해 복잡한 회로를 만듭니다. | 교사 메모 `note` |
| 같은 파일 S7 note | 공개와 양산은 다른 말이에요. 여기서는 전시·공개 사실만 말합니다. | 교사 메모 `note`, 공식 사실을 다루는 내용 보존 |
| 같은 파일 S7 note | 내가 만들 앱도 이 연결을 통해 작동합니다. | 교사 메모 `note` |
| 같은 파일 S8 note | 활동 열기를 누르고 개인 설명을 받습니다. 실명·학교명 없이 별칭만 써요. | 교사 진행 메모 `note` |
| 같은 파일 S8 note | 세 문제를 한 개씩 열어요. 빠른 정답이나 개인 순위 없이 함께 이유를 설명합니다. | 교사 진행 메모 `note` |
| 같은 파일 S9 note | 다음 M3에서는 오류·편향·개인정보를 직접 확인해요. 기술의 가능성과 한계를 함께 다룹니다. | 교사 진행 메모 `note` |
| `content/beginner-schedule.ts` | …처음부터 전체 문서를 새로 읽는 시간이 아니다. | ‘아니다’에 대한 부분 문자열 검색 결과. 격식체가 아닌 교사 진행 메모 |

법률 화면과 교사용 메모까지 ‘검색 결과 0’으로 만들기 위한 일괄 치환은 하지 않았다. 특히 `content/semiconductor-course.ts`는 원본과 byte 단위로 동일하다.

## 4. 검증 결과

| 검사 | 결과 | 근거 |
|---|---|---|
| 첫 수정 후 기존 테스트 | 136개 통과, 실패 0 | [test-first.log](../../happy-ai-platform/artifacts/audit-1025-r2/test-first.log) |
| 최종 `npm test` | **137개 통과, 실패 0, 건너뜀 0** | [test-final.log](../../happy-ai-platform/artifacts/audit-1025-r2/test-final.log) |
| 최종 `npm run build` | **TypeScript + Vite 통과** | [build-final.log](../../happy-ai-platform/artifacts/audit-1025-r2/build-final.log) |
| 재입장 회귀 검사 | 현재 명단의 저장 학생·2주차·명시적 join/teacher/book·삭제된 학생·알 수 없는 view 검사 | `tests/v3-audit95.test.ts`의 신규 테스트 1개, 총 8개 경우 |
| 색 대비 | 기본/현재 표시 7.74:1, hover 10.25:1, 예시 7.61:1 | [contrast.json](../../happy-ai-platform/artifacts/audit-1025-r2/contrast.json). 기존 대비 테스트에도 새 색 조합 추가 |
| 그림 이름표 폭 | 실제 Paperlogy SemiBold 26px, 자간 −0.04em으로 41개 이름표 확인. 최대 약 338.55px / 텍스트 공간 392px | [label-widths.json](../../happy-ai-platform/artifacts/audit-1025-r2/label-widths.json). macOS CoreText 폰트 폭 검사이며 브라우저 레이아웃 검사는 아님 |
| 보존 검사 | 교육목표 블록 동일, 공식 내용·실시간 관련 11개 파일 동일 | [protected-files.json](../../happy-ai-platform/artifacts/audit-1025-r2/protected-files.json) |
| 브라우저·프로젝터 실측 | **미실시 — Claude 확인 필요** | Playwright·브라우저 자동화 미사용 |

빌드에 기존 npm `store-dir` 설정 경고와 Vite 500kB 초과 청크 경고는 남아 있다. 이번 앱 주 번들은 약 1.524MB, gzip 약 442kB다. 직전 브라우저 검사에서 확인한 콘솔 0건을 이번 빌드의 새 실측 결과로 기록하지 않았다.

교육목표는 `content/course.ts`의 `objectives` 원문을 비교했다. `src/v3-motion-data.ts`, `src/v3/learning-copy.ts`, `content/semiconductor-course.ts`, `content/narrative.ts`, 약관, `live-polling.ts`, `room-realtime.ts`, `room-signal.ts`, `supabase.ts`, `live-source.ts`, `motion-live.ts`는 수정하지 않았다. `Stage.tsx`에는 글자 크기용 CSS 변수만 추가했고 타이머나 조회 코드는 변경하지 않았다.

배포, 운영 DB 쓰기, 마이그레이션, Supabase 설정 변경, 부하 시험은 수행하지 않았다.

## 5. Claude 재확인 순서

1. **360·768·1366·1920px 공통**: `/preview`, `/classroom` 상단의 두 줄 브랜드와 44px 프로젝터 링크. 팀 공간에서 직접 확인/도움받은 내용 확인/다 썼어요 체크박스가 글 왼쪽에 붙는지 확인한다.
2. **360px 체험**: 다른 이름으로 입장 → 30명 전체가 페이지 스크롤에 포함되고 ‘눌러요’가 잘리지 않는지. 이름·캐릭터 선택 후 같은 탭에서 주소를 `/preview`로 바꾸면 팀 공간으로 이어지는지 확인한다. `?view=join`은 입장 화면이어야 한다.
3. **개인 기록 저장**: 저장 알림이 한 곳에 표시되는지, 기존 초안 복원·저장·되돌리기가 정상인지 확인한다.
4. **768·1366px 선생님**: 팀 카드 2/3열과 학생별 이름·팀 선택·두 관리 버튼이 같은 행인지. 20자 이름·3명 팀 역할·키보드 조작에서 넘침이나 잘림이 없는지 확인한다.
5. **1920×1080 프로젝터**: mission의 세로 중심, 머리글, 모든 chapter와 박자의 보조 글·이름표·핀 번호·현재 장 번호·공정 안내·참여 안내를 확인한다. 확대된 글이 기존 1600×900 교안 영역 안에 들어오는지, 특히 chapter-2/6 및 긴 이름표를 확인한다.
6. **HBM 소개/참여**: 학생 하단에 선생님 조작 설명이 사라졌는지, 소개 때는 관찰 안내이고 참여 때는 층 올리기 안내인지 확인한다. 선생님 도움말은 처음에 닫혀 있고 조작 막대에서 열리는지, 9999층·실시간 구조가 유지되는지 확인한다.
7. **대비·터치**: 다음/다음 이야기 버튼의 기본·hover·focus, 현재 장/현재 만드는 단계, 예시 표시의 실제 computed color와 대비를 확인한다. 음악·효과음 slider의 실제 높이와 터치 영역이 44px인지 확인한다.

Claude 재채점: A __/25 · B __/25 · C __/20 · D __/10 · E __/15 · F __/5 = **__/100**. 재채점 전에는 전체 95점 완료로 판정하지 않는다.

## 6. 백업과 변경 파일

수정 전 `src/`, `tests/`, `content/`를 **`happy-ai-platform/.bak-1025-audit2/`**에 복사했다. 1차 백업 `.bak-1025-audit/`도 유지했다.

변경 파일은 **16개**다.

- [src/NarrativeScene.tsx](../../happy-ai-platform/src/NarrativeScene.tsx)
- [src/SemiconductorLayout.tsx](../../happy-ai-platform/src/SemiconductorLayout.tsx)
- [src/SemiconductorScene.tsx](../../happy-ai-platform/src/SemiconductorScene.tsx)
- [src/Stage.tsx](../../happy-ai-platform/src/Stage.tsx)
- [src/Student.tsx](../../happy-ai-platform/src/Student.tsx)
- [src/V3HBM.tsx](../../happy-ai-platform/src/V3HBM.tsx)
- [src/V3Motion.tsx](../../happy-ai-platform/src/V3Motion.tsx)
- [src/main.tsx](../../happy-ai-platform/src/main.tsx)
- [src/v3/Preview.tsx](../../happy-ai-platform/src/v3/Preview.tsx)
- [src/v3/Review.tsx](../../happy-ai-platform/src/v3/Review.tsx)
- [src/v3/preview.css](../../happy-ai-platform/src/v3/preview.css)
- [src/v3/student-session.ts](../../happy-ai-platform/src/v3/student-session.ts)
- [src/v3-motion.css](../../happy-ai-platform/src/v3-motion.css)
- [content/beginner-schedule.ts](../../happy-ai-platform/content/beginner-schedule.ts)
- [content/course.ts](../../happy-ai-platform/content/course.ts)
- [tests/v3-audit95.test.ts](../../happy-ai-platform/tests/v3-audit95.test.ts)

검색·대비·폰트 폭·보존 확인 원자료와 실행 로그는 [artifacts/audit-1025-r2](../../happy-ai-platform/artifacts/audit-1025-r2)에 보관했다.
