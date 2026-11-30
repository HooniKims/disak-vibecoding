# 내 기록 고치기 UI 문구 검토

8개 기본 문구와 미리보기용 추가 문구 1개를 검토했다. 7번 첫 문장만 **‘친구 글은 의견으로 알려 줘요.’ → ‘친구 글에는 의견을 남겨요.’**로 수정했다. 나머지는 유지했다. [최종 문구](final-copy.md)에 입력 순서대로 9개를 저장했다.

## 적용 위치

| 줄 | 용도 | 판정 |
| --- | --- | --- |
| 1 | 개인 기록 수정·재저장 안내 | 수정 가능성과 재저장 순서 보존 |
| 2 | 내 생각 카드 제목 | 명사형 제목 유지 |
| 3 | 빈 기록 상태 | ‘아직 쓰지 않았어요.’ 유지 |
| 4 | 수정 버튼 | ‘고치기’ 유지 |
| 5 | 미저장 상태 | 저장되지 않은 수정 내용을 알리는 문구 유지 |
| 6 | 받은 의견에서 수정 버튼 | ‘내 생각 고치기’ 유지 |
| 7 | 친구 글 아래 안내 | 의견을 남길 대상과 행동 명확화. ‘내 글은 위 [내 생각]에서 고쳐요.’ 유지 |
| 8 | **운영 화면용** 팀 약속 안내 | ‘팀 약속도 [함께 쓰기]를 눌러 고칠 수 있어요.’ 유지 |
| 9 | **미리보기용** 팀 약속 안내 | ‘팀 약속도 고칠 수 있어요. 고친 뒤 [팀 약속 저장]을 눌러요.’ 원문 승인 |

8번과 9번은 화면별 대안이다. 함께 쓰기 버튼이 없는 미리보기에는 9번을 사용한다. 화면 구분은 사용자가 제공한 설명에 근거하며 실제 화면 검증은 하지 않았다.

## 여섯 스킬 적용과 실행

이전 전문·역할 계약을 재사용하고 새 입력에 적용했다. 새 스킬은 추가하지 않았다.

| 스킬 | 실제 적용·결과 |
| --- | --- |
| humanize-korean | 8개 입력 prepare/게이트 후, 추가 문구 포함 새 run에서 9개 전체 prepare→결합 입력 검토→단독 monolith→verify_gates. 최종 light, 변경률 3.0%(rate 0.0302), exit 0, 자체검증 6/6, B |
| humanizer | 33개 패턴으로 초안→잔존 감사→최종 대조. 상투구·과장 없음. 짧은 제목과 버튼을 문장으로 늘리지 않음 |
| review-ai-expressions | 누가 어느 글에 어떤 행동을 하는지 검토. 친구 글에는 의견을 남기고 내 글을 고친다는 구별 유지. 운영/미리보기 버튼을 구분 |
| korean-humanizer | 이번 작업에서 캐시 instruct 실제 실행, A~J 및 자체검증을 통합 9개에 적용. 기능 가능 표현·상태 구분·해요체 유지 |
| korean-spell-check | 캐시 instruct와 번들 helper --help 실제 실행. 9개 문구 수동 맞춤법·띄어쓰기 교열. 공식 외부 검사 미실행 |
| patina | 배포 로컬 scoreText와 패턴 어휘 대조를 원문/초안 및 개별 문구에 실행. 추가 문구 포함 전체 재실행. 전후 patternHits 0, paragraphs<=2로 통계 생략 |

## 범위와 한계

- `_tasks/내기록고치기_지시.md`와 제공된 9개 문구만 검토했다. 앱 코드·운영 데이터·키·토큰을 읽거나 수정하지 않았다. 배포·외부 메시지 전송 없음.
- ‘언제든 고칠 수 있어요’, 저장 동작, 미저장 표시, 포커스 이동, 좁은 화면, ‘위 [내 생각]’의 위치는 구현자가 확인할 사항이다. 문구 검토를 기능 검증으로 보고하지 않는다.
- 단독 monolith 검토이며 별도 에이전트 컨텍스트 검증은 아니다. light 게이트 통과로 별도 진단·finalizer 승급은 불필요했다. essay는 기타 장르 실행 키다.
- **못 돌린 것:** Nara/PNU 외부 맞춤법 검사, Patina 외부 모델 CLI 재작성·receipt 검증. 공식 맞춤법 검사 통과나 여섯 엔진 자동 검증 완료로 보고하지 않는다.
- Patina 표기: **local deterministic analysis only; CLI rewrite not run; no CLI verification**. 짧은 문구 통계 생략과 0점을 작성 주체·품질 보증으로 해석하지 않는다.
- 외부 API·서비스·다운로드·업데이트를 실행하지 않았다. 캐시 k-skill에 KSKILL_ANALYTICS_DISABLED=1을 설정했다. 설치본 최신성은 확인하지 않았다.

## 현재 증거

- 최종 run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-011-3b91`. 초기 8개 run은 initial-run-path.txt에 보존했다.
- [9개 통합 prepare](logs/combined-prepare.log), [9개 통합 게이트](logs/combined-gates.log), [명령·종료 코드](logs/executions.json)
- [9개 통합 Patina](logs/combined-patina-local.json), [최종 저장·보존 검사](logs/copy-check.json)
- `logs/korean-humanizer-instruct.log`, `logs/korean-spell-check-instruct.log`, `logs/spell-helper-help.log`
- run의 `01_input.txt`, `00_metrics.json`, `01_input_with_metrics.txt`, `draft.md`, `final.md`, `role-review.md`, `patina-local-review.mjs`, `verify-copy.py`
- logs의 combined 접두사 없는 게이트·Patina는 초기 8개 입력의 기록이다. 현재 최종 판정은 combined 로그를 따른다.


## 추가: 저장 버튼 옆 차단 사유 2개

사용자 제공 문구 두 개 모두 **원문 유지**로 승인했다. [추가 문구](blocking-copy.md)에 별도 저장했으며 기존 final-copy.md의 9개와 줄 번호는 그대로 보존했다.

1. 내 생각을 한 줄 적으면 저장할 수 있어요.
2. [입력을 도와받았나요?]에서 내용을 직접 확인했다는 칸에 체크해요.

표현·기능 조건: 첫 문구는 입력 부족이라는 차단 사유를 알려 준다. 다른 차단 조건도 남아 있으면 한 줄만 적어도 저장된다고 보장하는 뜻으로 읽힐 수 있으므로 표시 조건을 확인해야 한다. 두 번째 문구는 실제 내용을 직접 확인한 뒤 해당 칸에 체크하는 안내다. [입력을 도와받았나요?]는 사용자 지정 제목으로 보존했다. 필요한 details 자동 펼침, 실제 체크 항목 명칭·위치, 저장 가능 여부는 이번에 검사하지 않았다. 자동 체크를 제안하거나 추가 승인 단계를 만든 것이 아니다.

| 스킬 | 추가 수행 |
| --- | --- |
| humanize-korean | 새 prepare, 결합 입력 읽기, 단독 monolith, 실제 게이트 실행. light, 변경률 0%, exit 0, 자체검증 6/6, B |
| humanizer | 초안→잔존 표현 감사→최종 대조. 두 문구 수정 불필요 |
| review-ai-expressions | 사용자 행동·조건·UI 제목 대조. 조건 충족 안내와 실제 기능 검증을 구분 |
| korean-humanizer | 캐시 instruct 재실행. A~J 검토, 해요체·직접 확인 의미 보존 |
| korean-spell-check | 캐시 instruct 재실행. 수동 띄어쓰기·문맥 교열. Nara/PNU 외부 검사는 미실행 |
| patina | 배포 로컬 scoreText로 원문·초안·개별 문구 실행. CLI 재작성·receipt 검증 미실행. 초단문 통계 생략은 점수로 품질을 보증하지 않음 |

이전 여섯 SKILL.md 전문과 역할 계약을 재사용했다. 단독 역할 검토이며 별도 에이전트 이중 검증은 아니다. 외부 서비스·API·키 접근·업데이트·배포·앱 코드 편집 없음. 캐시 CLI 텔레메트리는 KSKILL_ANALYTICS_DISABLED=1로 비활성화했다. Patina는 **local deterministic analysis only; CLI rewrite not run; no CLI verification**이며, 외부 맞춤법 통과로 보고하지 않는다.

run: `/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_workspace/2026-11-14-012-7e2c`. [게이트](blocking-logs/gates.log), [실행 명령·종료 코드](blocking-logs/executions.json), [Patina 출력](blocking-logs/patina-local.json), [저장 보존 검사](blocking-logs/copy-check.json). 기존 9개 게이트와 별개로 이번 2개만 검사했다. 원문·초안·역할 기록은 run에 보존했다.
