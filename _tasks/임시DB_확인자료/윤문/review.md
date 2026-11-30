# 임시DB UI 문구 검토

14개 중 두 문구만 수정했다. 나머지 12개는 유지했다. [최종 문구](final-copy.md)에 원래 순서대로 저장했다.

| 번호 | 원문 → 최종 | 이유 |
| --- | --- | --- |
| 3 | 아직 내 주소가 없으면 → 아직 내 저장소 주소가 없으면 | 주소가 저장소 주소임을 명시한다. 뒤의 ‘붙여 넣은 글의 주소 이름을 먼저 바꿔요.’는 유지한다. |
| 7 | 아래 글을 직접 골라 복사해요. → 아래 글을 직접 선택해서 복사해요. | 텍스트 선택 조작을 직접 안내한다. ‘복사하지 못했어요.’는 유지한다. |

## 유지한 문구의 판단

- 1번은 안내 제목이라 ‘~하려면’으로 끝내도 자연스럽다. 5번 ‘ChatGPT에 붙일 글 복사하기’는 짧은 버튼명으로 유지한다.
- 2번은 공유 목적과 붙여 넣을 곳·요청할 일을 설명한다. 6번은 복사 완료 후 행동을 안내한다.
- 4번은 누구나 쓰고 지울 수 있다는 접근 범위와 개인정보를 적지 말라는 안내다. 어느 쪽도 약화하거나 삭제하지 않았다.
- 8번의 `db.use('내주소')`는 코드 예시라 문자 그대로 보존했다. 9번 읽기 실패와 연결 확인, 10번 JSON 형식 안내도 유지했다.
- 11번은 한 번에 20KB, 12번은 주소별 1MB, 13번은 저장 이름 100개, 14번은 1분 뒤 재시도다. 제한의 대상·수치·단위를 보존했다. ‘100개’를 이름 길이 100자로 바꾸지 않았다.

## 여섯 스킬 실제 적용

이전 턴에서 전문을 읽은 여섯 SKILL.md와 역할 계약을 재사용했다. 새 입력으로 검토·로컬 실행했다.

| 스킬 | 실제 수행 및 결과 |
| --- | --- |
| humanize-korean | prepare → 결합 입력 검토 → 단독 monolith → verify_gates. light / risk low / 변경률 1.2%(rate 0.0117) / gate exit 0 / 자체검증 6/6 / B |
| humanizer | 33개 패턴으로 초안→잔존 감사→최종 대조. 과장·상투 결론·챗봇 잔재 없음. 새로운 어조나 동의어 반복을 추가하지 않음 |
| review-ai-expressions | 독자 행동·생략·대상 명확성·내부 용어·조건을 확인. 주소 대상과 텍스트 선택 동작 두 곳만 국소 수정 |
| korean-humanizer | 캐시 CLI instruct 실제 재실행. A~J 검토, 의미·수치·코드·해요체 보존, 자체검증 6/6. 등급 B |
| korean-spell-check | instruct와 번들 helper --help 실제 실행. 수동 맞춤법·띄어쓰기 교열. ‘붙여 넣기’, ‘모아 볼 수’, ‘한 번에’, ‘1분 뒤’, ‘까지예요’ 유지. 외부 검사 미실행 |
| patina | 배포 scripts/prose-score.mjs의 scoreText와 패턴 어휘 대조를 원문·초안 전체와 각 14개 문구에 실행. 전후 patternHits 0. paragraphs<=2 조건으로 통계 생략 |

단독 monolith가 새 입력을 검토했으며 별도 에이전트의 독립 컨텍스트 검증은 아니다. ‘아직 AI 같은 점’ 재검수에서는 추가 수정할 항목을 찾지 못했다. light 게이트 통과로 별도 diagnostician 및 finalizer 승급은 불필요했다.

## 범위·한계

- 이번 작업은 제공된 14개 UI 문자열의 윤문이다. 앱 코드를 읽거나 변경하지 않았다. 실제 저장소 권한, 주소 공유 방식, JSON 처리, 단위 계산, 요청 제한의 적용 범위·재시도 가능 시간은 확인하지 않았다. 문구에 제시된 조건을 보존했을 뿐 기능 검증은 아니다.
- ‘주소 이름’이 실제 화면·붙여 넣을 글·코드 예시에서 같은 대상을 가리키는지는 구현 확인 사항이다. 주소가 이미 있을 때의 동작이나 누가 주소를 정하는지 추측하지 않았다.
- 개인정보 안내는 사용자가 준 문구를 보존한 것이며 보안·법률 적합성 심사가 아니다.
- humanize-korean의 essay는 기타 장르 실행 키다. UI를 에세이 문체로 늘리지 않았다. 자동 게이트만으로 의미 보존 전부를 증명하지 않으며 수치·조건·코드 예시를 별도 대조했다.
- Nara/PNU helper에는 오프라인 맞춤법 검사 기능이 없어 수동 교열까지 수행했다. 도움말 실행을 공식 맞춤법 검사 통과로 보고하지 않는다.
- Patina: **local deterministic analysis only; CLI rewrite not run; no CLI verification**. 외부 모델·receipt 검증은 미실행. 짧은 입력의 통계 생략과 그에 따른 0점은 작성 주체 판정이나 품질 보증이 아니다.
- 캐시 k-skill 실행 시 KSKILL_ANALYTICS_DISABLED=1로 텔레메트리를 껐다. 외부 API·서비스·다운로드·업데이트·비밀키·토큰 접근·배포·메시지 전송 없음. 설치본 최신성은 확인하지 않았다.

## 실행 증거

- run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-008-0cea`
- [prepare](logs/prepare.log), [게이트 원출력](logs/gates.log), [명령·종료 코드](logs/executions.json)
- [Patina 로컬 출력](logs/patina-local.json), [최종 문구·수치·코드 보존 검사](logs/copy-check.json)
- `logs/korean-humanizer-instruct.log`, `logs/korean-spell-check-instruct.log`, `logs/spell-helper-help.log`
- run의 `01_input.txt`, `00_metrics.json`, `01_input_with_metrics.txt`, `draft.md`, `final.md`, `role-review.md`
- 재현 스크립트: run의 `patina-local-review.mjs`, `verify-copy.py`. gates.log는 안내문과 JSON을 함께 저장한 원출력이다.


## 추가 검토: 서버 오류·복사본문

지정된 `student-sites/src/shared-db.js`, `student-sites/src/db-client.js`, `happy-ai-platform/src/v3/shared-store-help.ts`만 읽었다. 오류 문자열은 중복을 제외해 21개다. 도움말 UI 7개도 기존 승인 문구 반영을 확인했다. 원래 `final-copy.md`와 앱 코드는 수정하지 않았다. 아래는 **미반영 수정 제안**이다.

### 기능 의미에 맞춰 고칠 세 곳

| 위치 | 원문 | 권장 문구·이유 |
| --- | --- | --- |
| db-client.js request 공통 오류 | 저장하지 못했어요. 잠시 뒤 다시 해요. | **요청을 처리하지 못했어요. 잠시 뒤 다시 해요.** GET·DELETE 등에도 쓰는 fallback이므로 저장 실패로 한정하지 않는다. |
| shared-db.js POST/PATCH 결과 크기 검사(두 곳) | 항목은 20KB보다 작게 써요. | **자동으로 붙는 정보까지 포함해 항목은 20KB까지예요. 내용을 줄여요.** 실제 검사는 id·at를 포함한 result가 20×1024바이트를 초과할 때 거부한다. 정확히 상한과 같은 크기도 허용하므로 ‘보다 작게’와 다르다. |
| shared-store-help.ts 복사본문의 Promise 안내 | 아래 함수는 Promise를 돌려주니 await로 결과를 기다려요. | **db.watch를 제외한 아래 함수는 Promise를 돌려주니 await로 결과를 기다려요. db.watch는 멈출 때 쓸 함수를 바로 돌려줘요.** watch는 중지 함수를 동기 반환한다. 이를 Promise로 안내하면 stop 사용을 잘못 이해할 수 있다. |

### 전체 오류 문구 판정

| 읽은 위치 | 문구 | 판정 |
| --- | --- | --- |
| student-sites/src/shared-db.js:7 | 저장할 이름은 한글·영문·숫자·-·_로 1~40자 안에 써요. | 유지 |
| student-sites/src/shared-db.js:8 | 저장할 내용을 조금 단순하게 줄여요. | 유지 |
| student-sites/src/shared-db.js:8 | 저장할 내용의 이름을 확인해요. | 유지 |
| student-sites/src/shared-db.js:12 | 저장할 내용은 JSON으로 보내요. | 유지 |
| student-sites/src/shared-db.js:13 | 한 번에 저장할 내용은 20KB까지예요. | 유지 |
| student-sites/src/shared-db.js:15 | JSON 내용을 확인해요. | 유지 |
| student-sites/src/shared-db.js:22 | 저장할 이름은 100개까지예요. | 유지 |
| student-sites/src/shared-db.js:22 | 이 주소의 저장소는 1MB까지예요. 오래된 내용을 지워요. | 유지 |
| student-sites/src/shared-db.js:25 | 항목 번호를 확인해요. | 유지 |
| student-sites/src/shared-db.js:28 | 추가할 항목은 JSON 객체로 보내요. | 유지 |
| student-sites/src/shared-db.js:28 | 이 이름에는 목록이 아닌 값이 있어요. | 유지 |
| student-sites/src/shared-db.js:28 | 항목은 20KB보다 작게 써요. | 수정 제안 |
| student-sites/src/shared-db.js:29 | 고칠 항목은 JSON 객체로 보내요. | 유지 |
| student-sites/src/shared-db.js:29 | 고칠 목록을 확인해요. | 유지 |
| student-sites/src/shared-db.js:29 | 항목을 찾지 못했어요. | 유지 |
| student-sites/src/shared-db.js:30 | 지울 목록을 확인해요. | 유지 |
| student-sites/src/shared-db.js:31 | 요청 방법을 확인해요. | 유지 |
| student-sites/src/db-client.js:8 | 저장소 주소 이름을 먼저 정해요. db.use('내주소')를 써요. | 유지 |
| student-sites/src/db-client.js:12 | 저장하지 못했어요. 잠시 뒤 다시 해요. | 수정 제안 |
| student-sites/src/db-client.js:15 | 저장소 주소 이름을 적어요. | 유지 |
| student-sites/src/db-client.js:18 | 저장소를 읽지 못했어요. 연결을 확인해요. | 유지 |

‘항목 번호’는 숫자만이 아니라 id 문자열을 가리키지만 이번에는 API 변수명으로 일괄 치환하지 않았다. ‘내용의 이름’, ‘연결을 확인해요’ 같은 넓은 표현은 짧은 오류 안내로 유지하며, 더 구체적인 원인·복구 방법은 코드 범위 밖에서 추측하지 않았다.

### 복사본문 기능 지시 보존

스크립트 URL과 삽입 순서, `${slug}`와 정할주소이름 치환, add/list/update/remove/set/get 호출 예시, id·at, 없는 목록의 [], id 생략 시 키 전체 삭제, watch의 3초 조회와 stop(), localStorage·다른 서버·Firebase 금지, 개인정보 칸 금지, 임시 저장소 접근 범위 안내, innerHTML 대신 textContent 사용, 저장 실패 알림, 키 이름 문자·1~40자, 20KB·1MB·100개·최근 500개 지시는 그대로 보존했다. Promise 반환 설명만 예외를 추가하는 안이다. 코드 예시나 함수명을 실행하지 않았다.

### 여섯 스킬과 실행 결과

| 스킬 | 추가 작업 |
| --- | --- |
| humanize-korean | 새 추출 입력 prepare, 결합 입력 검토, 단독 monolith, 실제 verify_gates. light / 변경률 3.4%(rate 0.0338) / exit 0 / 자체검증 6/6 / B |
| humanizer | 초안→잔존 감사→최종 대조. 기술 명칭·예시를 장식이나 기계적 나열로 삭제하지 않음 |
| review-ai-expressions | 실제 호출 대상·크기 조건·함수 반환 방식과 설명 대조. 세 수정 제안 도출 |
| korean-humanizer | 캐시 CLI instruct 재실행, A~J 재검토. 해요체 및 핵심 용어·조건 보존 |
| korean-spell-check | 캐시 CLI instruct 재실행, 수동 맞춤법·띄어쓰기 점검. 공식 외부 검사는 미실행 |
| patina | 원문·제안 전체 및 개별 줄을 로컬 scoreText로 재분석. 전후 patternHits 0. **전체 overGate=true 경고가 있어 Patina 통과로 보고하지 않음** |

Patina 원출력은 analysisSkipped=true, skipReason=paragraphs<=2와 함께 hotCount/score/overGate도 반환한다. 전체 전후 결과는 각각 score=50, 50, overGate=true, true다. 일부 통계 생략과 남은 자동 경고를 함께 기록한다. 기술 지시·코드 예시가 섞인 입력이므로 기능을 훼손하며 점수를 낮추지 않았다. **local deterministic analysis only; CLI rewrite not run; no CLI verification**.

게이트는 추출한 오류 문자열+복사본문 원문과 세 수정 제안을 담은 텍스트 사이에 실행했다. 앱 코드 전체, 런타임 요청, 네트워크, 권한, 보안, 배포를 검사한 것은 아니다. 가져온 파일의 해시 대조로 읽기 전후 미변경 여부만 확인했다. 외부 API·키·환경 파일 접근·업데이트·배포 없음. 캐시 instruct 실행은 KSKILL_ANALYTICS_DISABLED=1을 적용했다.

추가 run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-009-1d12`. [추가 게이트](extra-logs/gates.log), [실행 명령·종료 코드](extra-logs/executions.json), [Patina 경고 원출력](extra-logs/patina-local.json), [소스·기능 지시 보존 검사](extra-logs/preservation-check.json). 제안 전문은 run의 draft.md/final.md, 원문·출처는 01_input.txt/locations.json, 역할 검토는 role-review.md에 보존했다. 기존 logs/와 final-copy.md는 앞선 14개 UI 문구의 결과이며 이번 제안은 소스에 적용하지 않았다.
