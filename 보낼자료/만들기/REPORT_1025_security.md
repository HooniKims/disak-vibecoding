# 10/25 보안 점검 결과

최신 사용자 지시의 **6개 기준**으로 재평가했습니다. **수정 전 88점 → 로컬 수정안 96점/100점**입니다. 운영에 적용된 점수가 아닙니다. 비용 한도의 실제 Supabase·Worker·구 Vercel 연동 미검증에 4점을 남겼습니다.

| 기준 | 배점 | 전 → 후 | 근거·처리 |
| --- | ---: | ---: | --- |
| 키·비밀 값 노출 | 20 | 20 → 20 | 소스·dist 검사에서 발견 0건. 비밀 값은 출력하지 않음. 정적 자산에서 환경 파일·소스맵을 제외하는 규칙 추가. |
| 반 코드 모르는 외부인의 글 접근 | 25 | 25 → 25 | 제공된 운영 RLS/RPC를 로컬 DB에 재현: anon·미입장 사용자의 읽기·쓰기·삭제 차단 확인. 기존 권한 유지. |
| 익명·가입 사용자의 선생님 권한 획득 | 20 | 20 → 20 | `staff_self`는 자기 행 SELECT만 허용. 선생님 행 삽입과 선생님 RPC 우회 차단 확인. |
| 학생 글 XSS | 15 | 15 → 15 | 화면은 React 텍스트, 내보내기는 Canvas/PDF/PNG. 위험한 HTML 삽입 경로를 찾지 못함. 저장된 앱 주소도 출력 때 재검사하고 AI 결과를 제한된 텍스트 필드로 정리하도록 보강. |
| 기록장 API 비용 남용 | 15 | 7 → 11 | **High −8**: 선생님 인증 뒤 반복 호출 한도 없음. 반별 하루 6회·120초 간격·회당 30명 상한 추가. Worker·Vercel 공통 DB 한도. SQL 미적용/오류면 AI 호출 없이 503. 로컬 한도/권한/되돌리기 통과, 운영 연동은 **Medium −4**로 남김. |
| 간단한 보안 헤더 | 5 | 1 → 5 | **Medium −4**: 헤더 없음. HSTS·nosniff·동일 출처 프레임·Referrer/Permissions·최소 CSP 추가. 게임·읽어 주기·YouTube를 막는 script/connect 제한은 추가하지 않음. |
| **합계** | **100** | **88 → 96** | **학생 입장·선택·저장 흐름에 단계나 제한을 추가하지 않음.** |

## 바꾼 곳과 검증

- `worker/index.ts:9`, 새 `worker/security.ts`, `api/workbook.ts`: 공통 인증·비용 한도·요청 크기·응답 정리·오류 비밀 보호. 서버가 확인한 선생님의 반만 읽음.
- 새 `supabase/migrations/20261025_security.sql` 및 `_down.sql`: 비용 표와 service-role 전용 RPC만 추가. 기존 학생 RLS/RPC와 실시간 구조는 변경하지 않음. 학생 조회 비용 증가 없음; 기록장 생성 시에만 반 PK 행 1개를 원자적으로 갱신.
- `src/v3/audit-model.ts:27`, `Preview.tsx:43`, `LiveWorkspace.tsx:8`, `export.ts:16`: 출력 URL 재검사. `supabase.ts:35`, `server/app.ts:36`: 원시 오류 콘솔 출력 제거.
- 새 `public/_headers`, `public/.assetsignore`: 정적 응답에도 헤더·자산 제외 규칙. `wrangler.jsonc` 설정은 그대로. Worker가 처리하는 응답에도 별도로 헤더를 붙였습니다. [Cloudflare 공식 동작](https://developers.cloudflare.com/workers/static-assets/headers/)
- `package-lock.json`: body-parser **2.3.0 → 2.4.0**. 운영 의존성 High 1건을 해결. [해당 권고](https://github.com/advisories/GHSA-27r3-jxmh-p828)
- `tests/security-1025.test.ts`, `tests/v3-workbook-api.test.ts`, 새 `scripts/security/` 점검·시험·정리 도구. 백업: `.bak-1025-sec/`.
- **`npm test` 145개 통과 / 격리 PGlite DB 검사 11개 통과 / `npm run build` 성공 / `npm audit --omit=dev` 전체 취약점 0개(High·Critical 0)**. 빌드의 기존 번들 크기 경고는 남음. 브라우저·실제 Supabase 연동은 Claude 확인 필요.
- 증거: [테스트](../../happy-ai-platform/artifacts/security-1025/test.log), [격리 DB](../../happy-ai-platform/artifacts/security-1025/local-db.json), [빌드](../../happy-ai-platform/artifacts/security-1025/build.log), [의존성](../../happy-ai-platform/artifacts/security-1025/npm-audit-after.json), [비밀 값 검사](../../happy-ai-platform/artifacts/security-1025/secrets-after.json). 비밀 값 검사는 패턴·알려진 환경 값 대조이며 절대적 부재 증명은 아님.

## 유지·수용한 것

- 같은 반 글 공유는 수업 설계이므로 감점하지 않았습니다. 이름 선점·여러 기기 연결·4자리 코드 추측 가능성은 짧은 교실 수업의 운영으로 수용하며, 승인·개인 코드·기기 묶기·추가 횟수 제한을 만들지 않았습니다.
- 공개 프로젝터 채널, 이메일/익명 가입 설정, 비밀번호 정책, 기존 리디렉트 목록은 최신 범위 지시에 따라 유지했습니다. 공개 채널 위조 가능성은 남습니다. 수업 후 종료 시 구 Vercel 주소까지 함께 닫아야 합니다.
- 저장소 SQL과 운영 덤프 차이: 기본 `v3-schema.sql`의 의견 반영 조건보다 운영 `v3_resolve_comment`가 좁으며 `updated_at`도 갱신합니다(후속 live_ui 마이그레이션에 반영됨). 운영 HBM은 9999층·장면 재입장 초기화 버전입니다(후속 마이그레이션과 일치). 운영 덤프에는 기본 SQL의 명시적 grant보다 넓은 표 권한이 있으나, 재현한 RLS에서 외부 접근은 차단됐습니다. 이번 작업에서 이 권한들은 바꾸지 않았습니다.

## 사용자/Claude가 할 일

1. 시험용 **0429 반만** 대상으로 [도구 안내](../../happy-ai-platform/scripts/security/README.md)를 읽고 fixture 준비 → `probe --phase=before` → 시험 계정 정리.
2. 비용 한도 SQL을 검토·수동 적용. **Auth·Cloudflare 설정 변경은 필요 없음.** 사용자 배포 후 `probe --phase=after` 실행. probe는 선생님 AI 생성 요청을 보내지 않으므로 비용 한도 자체는 선생님의 정상 생성 때 별도 확인.
3. 구 Vercel에도 같은 API를 반영하거나 폐쇄. 구 API를 남기면 새 한도를 우회할 수 있음. 학생·선생님·프로젝터와 게임·읽어 주기·영상·내보내기 화면은 Claude 확인.
4. 문제 시 코드 백업으로 복원. DB 되돌리기는 API를 먼저 닫거나 되돌린 뒤 `_down.sql` 수동 적용(비용 제한도 없어짐). 시험 익명 계정은 probe JSON의 ID만 `cleanup.sql`에 넣어 삭제.

**학생 화면 문구 변경 없음.** 선생님 기록장 요청에만 새 실패 안내를 추가했습니다: 기존 안내 없음 → “기록장 요청이 많아요. 잠시 뒤 다시 만들어요.” / “기록장 요청 제한을 준비하고 있어요. 선생님께 알려요.”

**운영 DB 쓰기·마이그레이션 적용·배포·설정 변경·운영 probe 실행·Playwright 실행은 하지 않았습니다.**
