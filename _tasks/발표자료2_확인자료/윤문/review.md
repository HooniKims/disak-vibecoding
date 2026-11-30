# 발표 자료 2차 UI 문구 검토

13개 문구를 모두 승인한다. 권장 변경은 없다. 문장형 안내는 짧은 해요체이고, 버튼·제목은 사용자가 허용한 짧은 명사형이다. 최종 원문은 [final-copy.md](final-copy.md)에 입력 순서대로 저장했다.

## 검토 범위

`_tasks/발표자료2_지시.md`와 사용자가 제공한 13개 문구만 검토했다. 앱 소스·배포·운영 데이터·화면 캡처·실제 PDF는 검토하거나 변경하지 않았다. 구현자가 확인할 사항은 문구가 실제 상태와 맞는 위치에 표시되는지다. 이 결과는 문구 승인이고 구현 검증은 아니다.

## 여섯 스킬의 실제 적용

| 스킬 | 실제 수행 | 결과 및 근거 |
| --- | --- | --- |
| humanize-korean | SKILL.md 전문, quick-rules, 역할 파일 3종을 읽고 prepare → 결합 입력 검토 → monolith → verify_gates 실행 | 자동 light, risk low. 변경률 0%, 게이트 exit 0, 자체검증 6/6, 등급 B. `logs/prepare.log`, `logs/gates.json`, run의 `role-review.md` |
| humanizer | 33개 패턴 기준으로 초안 → 잔존 패턴 감사 → 최종본 대조 | 과장·가짜 친근함·상투 결론·동의어 돌려쓰기 없음. draft와 final 본문 동일. UI에 문장 길이 변주나 1인칭을 억지로 추가하지 않음 |
| review-ai-expressions | 학생 행동, 임의 명칭, 주어·서술어·목적어, 생략·어순, 화면/발표 대본 용어 구분을 13개 항목에 적용 | '이 장에서 할 말'의 대상이 분명함. '대본'·'그림' 일관. PDF 대기 안내는 조작 안내로 필요하며 발표 대본에 삽입할 문구가 아님 |
| korean-humanizer | 로컬 캐시 k-skill 0.10.2의 instruct 실제 실행(telemetry 비활성), A~J 트리아지·감사·6항 자체검증 적용 | S1/S2 수정 대상 0, 변경률 0%, 등급 B. 숫자·PDF·부정·조건 보존. `logs/korean-humanizer-instruct.log` |
| korean-spell-check | 로컬 instruct 및 번들 helper `--help` 실행. 외부 검사 전제와 비밀정보/외부 전송 제한 확인. 맞춤법·띄어쓰기·문맥을 직접 검토 | '할 말', '할 수', '쓸 수', '그린 뒤' 띄어쓰기 유지. '140자', '40장까지', 'PDF로' 유지. 교정 제안 없음. 외부 Nara/PNU 검사는 실행하지 않았으므로 공식 검사 통과라고 주장하지 않음. `logs/spell-helper-help.log` |
| patina | SKILL.md 전문을 읽고 기본 헬퍼의 외부 백엔드·저장 경로 제약을 확인. 사용자 지시의 로컬 지원 경로에 따라 배포된 `scripts/prose-score.mjs`의 scoreText를 전체 및 13개 항목에 실제 실행 | `logs/patina-local.json`. patternHits 1건의 실제 매칭 어휘는 4번의 ‘그리고’다. 접속어가 아니라 동사 ‘그리다’의 활용형이므로 문맥상 오탐으로 판정해 유지. 통계 분석은 `paragraphs<=2`로 생략됨. 0점은 사람 작성 판정이 아님. CLI 재작성·receipt 검증은 수행하지 않음 |

Patina 결과 표기: **local deterministic analysis only; CLI rewrite not run; no CLI verification**. 지시문 전용 전체 재작성 파이프라인을 실행했다고 주장하지 않는다. 여섯 스킬 모두 검토에 사용했지만, 여섯 외부 엔진의 자동 검증을 완료한 것은 아니다.

## 문구별 판정

| 위치 | 원문/승인 문구 | 판정 이유 |
| --- | --- | --- |
| 대본 상자 제목 | 이렇게 말해요 | 읽을 내용을 직접 안내함 |
| 발표 화면 버튼 | 대본 보기 | 사용자 지정 짧은 버튼명 |
| 발표 화면 버튼 | 대본 숨기기 | 보기와 반대 동작이 분명함 |
| 그림 생성 중 | 그림을 그리고 있어요 | 현재 진행 중인 실제 상태이므로 진행형 유지 |
| 그림 편집 버튼 | 그림 다시 그리기 | 재시도 동작이 분명함 |
| 그림 편집 버튼 | 그림 빼기 | 슬라이드에서 그림을 빼는 동작 안내 |
| PDF 제목 | 발표 대본 | 사용자 지정 제목 |
| 대본 입력 안내 | 이 장에서 할 말을 140자 안으로 써요. | 입력 대상·길이 상한 명확. '이내로'도 가능하지만 원문이 더 쉬워 유지 |
| 빈 대본 | 아직 대본이 없어요. | 현재 빈 상태 안내. 오류 원인 추측 없음 |
| 그림 생성 실패 | 그림을 만들지 못했어요. 글만으로 발표할 수 있어요. | 실패와 가능한 다음 행동을 구분함 |
| PDF 대기 | 그림을 다 그린 뒤 PDF로 저장해요. | 완료 뒤 저장이라는 선후 조건 유지 |
| 일일 한도 | 그림은 하루에 40장까지 만들 수 있어요. | 기간·수량·상한 유지. 팀당 한도라고 임의 변경하지 않음 |
| 기능 사용 불가 | 그림 만들기를 아직 쓸 수 없어요. 글로 먼저 발표해요. | 기능 불가와 글 발표 안내. 복구 시점·원인을 지어내지 않음 |

## 초안·감사·최종

초안은 run의 `draft.md`, 최종은 `final-copy.md`다. '아직 AI 같은 점' 감사에서 수정할 상투 표현은 찾지 못했다. 명사형 버튼이나 해요체 반복은 UI의 정상적인 일관성이며 과도한 명사화나 기계적 반복으로 보지 않았다. '그리고 있어요'는 실제 진행 상태라 단순 시제로 바꾸면 정보가 약해진다. 변경 before → after는 13개 모두 동일하다.

## 실행 제한과 근거

- 외부 서비스 호출 금지 및 쓰기 범위 제한 때문에 k-skill update/다운로드를 하지 않았다. 이미 설치된 캐시 CLI를 직접 호출했고 `KSKILL_ANALYTICS_DISABLED=1`로 텔레메트리를 껐다. 최신 버전 확인은 하지 않았다.
- Nara/PNU helper에는 오프라인 맞춤법 검사 모드가 없다. 도움말 실행과 직접 교열까지 수행했다. 공개 사이트·robots의 현재 상태를 조회하지 않았고 검사 결과를 꾸미지 않았다.
- Patina 기본 헬퍼는 외부 모델 호출과 `~/.patina/runs` 저장을 사용하므로 이번 제한 안에서 실행하지 않았다. 로컬 배포 분석 함수를 별도로 사용했으며 CLI receipt는 없다. 짧은 UI 문구의 통계 생략을 숨기지 않았다.
- humanize-korean의 essay는 기타 장르용 실행 키다. 짧은 UI 문구를 에세이 문장으로 재구성하지 않았다. 기초 통계의 장문 코퍼스 비교값은 문체 판정 근거로 삼지 않았다.
- 로컬 역할 실행 도구가 없어 monolith 역할을 순차 수행했다. light 경로에 진단 파일·finalizer 승급은 필수가 아니며, 게이트가 통과해 생략했다.
- 앱 소스·운영 기록·키를 읽거나 수정하지 않았으며, 배포·외부 전송·t1d 통보를 하지 않았다.

## 증거

- 실행 디렉터리: `_workspace/2026-11-14-003-809b/`
- 입력/계측/초안/최종: `01_input.txt`, `00_metrics.json`, `01_input_with_metrics.txt`, `draft.md`, `final.md`
- 역할 기록: `role-review.md`
- 검증 스크립트: `verify-copy.py`, `patina-local-review.mjs`
- 게이트 원출력: [logs/gates.json](logs/gates.json)
- 로컬 문구 검증: [logs/copy-check.json](logs/copy-check.json)
- Patina 실제 출력: [logs/patina-local.json](logs/patina-local.json)
- 로컬 CLI 지시문/도움말 출력: `logs/korean-humanizer-instruct.log`, `logs/korean-spell-check-instruct.log`, `logs/spell-helper-help.log`

`gates.json`은 스킬 스크립트의 텍스트 안내와 JSON이 함께 담긴 원출력 로그다. 순수 JSON 파싱용으로 사용하지 않는다.
