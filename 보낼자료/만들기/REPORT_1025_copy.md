# REPORT 10/25 — 문구 10개 반영

브리프의 문구 **10종을 10개 파일, 13곳**에 반영했습니다. 백업과 바이트 단위로 대조하여 지정 문자열 외 변경이 없음을 확인했습니다. 기기 보관 실패 안내의 뒤 문장도 유지했습니다.

파일 위치는 `happy-ai-platform` 기준입니다.

| 번호 | 바꾼 문구 | 파일:줄 |
| --- | --- | --- |
| 1 | 인터넷 끊김 안내 | `src/v3/ConnectionNotice.tsx:3` · `src/v3/ConnectionNotice.tsx:4` |
| 2 | 재연결 안내 | `src/v3/Live.tsx:56` |
| 3 | 기기 보관 실패 안내(모든 위치) | `src/v3/SavedField.tsx:12` · `src/v3/Preview.tsx:40` · `src/v3/Shared.tsx:11` |
| 4 | 마지막 기록으로 돌아가기 | `src/v3/Preview.tsx:40` |
| 5 | 마지막 내용으로 돌아가기 | `src/v3/SavedField.tsx:13` |
| 6 | 읽어 주기 실패 안내 | `src/v3/ReadAloud.tsx:12` |
| 7 | 수업 연결 준비 안내 | `src/v3/motion-live.ts:8` |
| 8 | 칩 관찰 안내 | `src/V3HBM.tsx:48` |
| 9 | 저장한 글 유지 안내 | `src/main.tsx:20` |
| 10 | HBM 체험 안내 | `src/V3Motion.tsx:136` |

- `npm test`: **137개 통과, 실패 0개**. 테스트 기대값 수정은 필요하지 않았습니다.
- `npm run build`: **성공**. 기존 500kB 초과 번들 경고는 남아 있습니다.
- 백업: `happy-ai-platform/.bak-1025-copy/`.
- 로그: [테스트](../../happy-ai-platform/artifacts/copy-1025/test.log), [빌드](../../happy-ai-platform/artifacts/copy-1025/build.log).
