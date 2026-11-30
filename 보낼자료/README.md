# 보낼자료

운영 측(이○○ 연구원 등)에게 보내는 파일을 한곳에서 관리해요. 교안이나 원고를 고치면 여기 파일도 같이 바뀌어요.

## 폴더

| 폴더·파일 | 내용 |
|---|---|
| `보낼파일/` | **보낼 때는 이 폴더 안 파일만 보내요.** 교안 PDF 2개, 체험 안내서 PDF, 체험 영상, `수정용_교안_pptx/` |
| `원고/` | 고칠 글: `카톡_본문.md`, `안내서_원고.md`(18쪽), `영상_자막.md`. `_윤문작업/`은 윤문 6개를 돌린 기록 |
| `만들기/` | 안내서·영상 제작 스크립트, 녹화 원본(`recordings/`), 검토 이미지(`check/`) |
| `보낸기록/` | 실제로 보낸 날의 파일을 그대로 남긴 곳 |
| `목록.md` | 지금 `보낼파일/`의 파일·크기·고친 시각(자동) |

## 고치고 다시 만들기

```bash
cd /Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/보낼자료
bash 만들기.sh          # 전부: 교안 → 안내서 → 영상 → 검사·목록
bash 만들기.sh lesson   # 교안만 (happy-ai-platform/scripts/pptx/generate_v3.py 고친 뒤)
bash 만들기.sh guide    # 안내서만 (원고/안내서_원고.md 고친 뒤)
bash 만들기.sh video    # 영상만 (원고/영상_자막.md 고친 뒤)
bash 만들기.sh list     # 검사와 목록.md만
```

- 교안은 `happy-ai-platform/scripts/pptx/render_v3.py`로 PDF를 뽑을 때마다 `보낼파일/`에 자동으로 복사돼요.
- 플랫폼 화면이 바뀌어 영상 장면을 새로 찍어야 하면: `ego-browser nodejs < 만들기/record.mjs` → `bash 만들기.sh video`
- 원고를 고치면 윤문 6개(humanize-korean, korean-humanizer, review-ai-expressions, korean-spell-check, patina, humanizer)를 다시 돌린 뒤 만들어요.
- 안내서 글이 상자를 넘치거나 자막이 두 줄을 넘으면 만들기가 멈추고 알려 줘요(글을 몰래 줄이지 않음).

## 보낸 뒤

```bash
bash 기록하기.sh 이○○   # 보낸기록/날짜_이○○/ 에 그때 파일과 카톡 본문을 남김
```
