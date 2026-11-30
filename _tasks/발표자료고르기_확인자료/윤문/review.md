# 발표 자료 고르기 문구 검토

15개 문구 중 두 곳만 다듬었다. [final-copy.md](final-copy.md)에 원래 순서대로 저장했다.

| 번호 | 원문 → 최종 | 이유 |
| --- | --- | --- |
| 2 | 팀이 이야기해서 → 팀원끼리 이야기해서 | 이야기하고 고르는 사람을 명시한다. 뒤의 ‘고른 자료가 선생님 발표 순서에 나와요.’는 유지한다. |
| 11 | 후보 4개 · 가온 자료로 발표해요 → 후보 4개 · 가온의 자료로 발표해요 | 이름과 자료의 관계를 조사로 연결한다. 후보 수와 이름은 그대로다. |

나머지 13개는 유지했다. ‘미리 보기’, ‘내 발표 자료 만들기’, ‘미리 보기 닫기’, ‘선택 풀기’는 짧은 버튼명이다. ‘발표할 자료 ✓’와 ‘선생님이 골랐어요 ✓’의 체크 표시는 선택 상태에 필요하다. 개인 자료 저장을 팀의 발표 자료 선택과 같은 뜻으로 바꾸지 않았다.

## 기능 의미 확인

지시문에서 선생님 선택이 학생 선택보다 우선하므로 ‘선생님이 고른 자료로 발표해요. 다른 자료로 바꾸려면 선생님께 알려요.’를 보존했다. ‘선택 풀기’는 선생님 선택 해제이며 학생 선택으로 돌아갈 수 있으므로 자료 삭제나 무조건 최신 자료 선택으로 표현하지 않았다. ‘최신 자료로 발표해요’의 최신은 지시문상 가장 최근에 저장한 자료를 가리킨다.

11번의 4개·가온은 제공된 표시 예시다. 실제 후보 수와 선택된 자료의 학생 이름으로 표시하는지는 구현자가 확인해야 한다. 선택 성공·실패, 권한, 미리 보기, 실시간 반영과 버튼 상태는 검사하지 않았다.

## 여섯 스킬 실제 적용

이전 전문·역할 계약을 재사용했다. 새 스킬은 추가하지 않았다.

| 스킬 | 수행·결과 |
| --- | --- |
| humanize-korean | prepare 실제 실행 → 결합 입력 검토 → 단독 monolith → verify_gates 실제 실행. light / low / 변경률 1.0%(rate 0.0103) / exit 0 / 자체검증 6/6 / B |
| humanizer | 33개 패턴으로 초안→잔존 감사→최종 대조. 과장·챗봇 잔재·상투 결론 없음. 짧은 버튼명을 불필요하게 늘리지 않음 |
| review-ai-expressions | 주체·소유 관계·선택 주체·저장/미리 보기/선택의 차이 검토. 두 국소 수정 도출 |
| korean-humanizer | 이번 입력 검토용 캐시 instruct 실행, A~J 및 6항 자체검증. 이름·수량·해요체·선택 의미 유지 |
| korean-spell-check | 캐시 instruct 및 번들 helper --help 실행, 수동 띄어쓰기·조사 교열. 외부 Nara/PNU 미실행 |
| patina | 배포된 scoreText·패턴 어휘 대조로 원문/초안 전체 및 각 15개 문구 분석. 전후 patternHits 0. paragraphs<=2로 통계 생략 |

## 범위와 못 실행한 것

- `_tasks/발표자료고르기_지시.md`와 제공된 문구만 읽었다. 앱 코드 수정·운영 데이터 조작·키 접근·배포·외부 메시지 전송 없음.
- 단독 monolith 검토이며 독립 에이전트 이중 검증은 아니다. light 게이트 통과로 별도 diagnostician·finalizer 승급은 불필요했다. essay는 기타 장르 실행 키다.
- **Nara/PNU 외부 맞춤법 검사, Patina 외부 모델 CLI 재작성·receipt 검증은 실행하지 못했다.** 도움말 실행이나 수동 교열을 공식 검사 통과로 보고하지 않는다.
- Patina: **local deterministic analysis only; CLI rewrite not run; no CLI verification**. 통계 생략에 따른 0점을 작성 주체·품질 보증으로 해석하지 않는다.
- 캐시 k-skill 실행에 KSKILL_ANALYTICS_DISABLED=1을 설정했다. 외부 API·서비스·업데이트·다운로드 없음. 설치본 최신성은 확인하지 않았다.
- 브라우저·레이아웃·클릭 동작·저장·실시간 갱신 검사는 이번 윤문 범위 밖이다. 문구 검토를 구현 검증으로 보고하지 않는다.

## 증거

- run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-013-7ac9`
- [prepare](logs/prepare.log), [게이트 원출력](logs/gates.log), [실행 명령·종료 코드](logs/executions.json)
- [Patina 출력](logs/patina-local.json), [최종 저장·내용 보존 검사](logs/copy-check.json)
- `logs/korean-humanizer-instruct.log`, `logs/korean-spell-check-instruct.log`, `logs/spell-helper-help.log`
- run의 01_input.txt, 00_metrics.json, 01_input_with_metrics.txt, draft.md, final.md, role-review.md
- 재현 스크립트: run의 patina-local-review.mjs, verify-copy.py. gates.log는 안내문과 JSON이 함께 있는 원출력이다.


## 추가 검토: 선택자·최종 자료·미선택·선생님 변경

[추가 최종 문구](extra-copy.md)에 아래 4개를 저장했다. 기존 final-copy.md 15개는 변경하지 않았다.

1. 발표할 자료 ✓ (가온이 골랐어요)
2. 최종 발표 자료 · 가온의 자료
3. 아직 팀이 고르지 않았어요. 지금은 최신 자료로 발표해요.
4. 선생님이 바꿔요

2번은 ‘가온 자료’에 소유 조사를 보충했고, 3번은 괄호 설명을 해요체 문장으로 풀었다. 1·4번은 원문 유지다. ‘가온이’는 받침 있는 이름에 맞는 조사다. 이름 뒤 ‘가’를 고정하지 않도록 구현에서 처리한다는 사용자 설명을 확인했다. 이름별 조사 처리 코드는 검사·수정하지 않았다.

**선택자와 작성자:** ‘가온이 골랐어요’의 가온은 선택한 사람, ‘가온의 자료’의 가온은 자료를 만든 사람이다. 서로 다를 수 있으므로 같은 이름 필드라고 가정하지 않는다. 3번은 선생님의 유효한 선택도 없고 최신 자료를 실제 사용 중인 상태에만 맞다. 선생님이 고른 자료가 있는데 학생 선택만 없다는 이유로 미선택 안내를 표시하면 모순된다. ‘선생님이 바꿔요’는 선생님이 변경한다는 안내이며 학생의 변경 완료를 뜻하지 않는다.

**후보 미리보기:** 기존 6장 전체 화면을 읽기 전용으로 재사용한다는 사용자 설명을 기록했다. ‘미리 보기’를 편집이나 선택 완료로 바꾸지 않는다. 6장 표시, 읽기 전용, 닫기·다음 장 조작은 실행 검증하지 않았다.

| 스킬 | 추가 적용 |
| --- | --- |
| humanize-korean | 새 prepare, 결합 입력 검토, 단독 monolith, 실제 게이트. light / 변경률 7.3%(rate 0.0728) / exit 0 / 자체검증 6/6 / B |
| humanizer | 초안→잔존 표현 감사→최종 대조. 이름과 상태 표시는 유지 |
| review-ai-expressions | 선택 주체·자료 소유 관계·미선택 표시 조건 검토. 두 국소 수정 |
| korean-humanizer | 캐시 instruct 재실행, A~J와 의미·해요체 보존 검토 |
| korean-spell-check | 캐시 instruct 재실행, ‘가온이/가온의’와 문장 띄어쓰기 수동 교열. Nara/PNU 외부 검사 미실행 |
| patina | 원문·초안·각 줄에 배포 로컬 분석 실행. patternHits 0이나 **전체 overGate 경고가 있어 통과로 보고하지 않음** |

Patina 전체 점수는 전후 0→100이며, analysisSkipped=true/paragraphs<=2와 함께 overGate=true를 반환한다. 일부 통계 생략과 남아 있는 경고를 모두 기록한다. 매우 짧은 상태 문구 묶음이므로 점수를 낮추려고 이름·상태·기능을 훼손하지 않았다. **local deterministic analysis only; CLI rewrite not run; no CLI verification**. 외부 맞춤법·Patina 외부 모델/receipt 검증은 미실행이다.

단독 검토이며 별도 에이전트 이중 검증은 아니다. 앱 코드 읽기·편집, 외부 서비스·키 접근·배포 없음. 캐시 instruct 텔레메트리는 비활성화했다. 문장 터치율 50%는 4개 중 2개 변경이라는 보고용 수치이며, 문자 변경률 7.3%와 구분한다.

run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-014-ca5e`. [추가 게이트](extra-logs/gates.log), [명령·종료 코드](extra-logs/executions.json), [Patina 경고 원출력](extra-logs/patina-local.json), [보존 검사](extra-logs/copy-check.json). 원문·초안·게이트 대상·역할 기록은 run에 저장했다.
