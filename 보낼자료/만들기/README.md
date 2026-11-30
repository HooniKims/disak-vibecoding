> 위치를 `보낼자료/만들기/`로 옮겼습니다(10/23). 평소에는 상위의 `bash 만들기.sh`를 쓰세요.

# 공유 묶음 다시 만들기

원고는 `../원고/영상_자막.md`, `../원고/안내서_원고.md`를 매번 읽습니다. 원고 파일을 덮어쓴 뒤 실행하세요. 제작 스크립트는 원고를 수정하지 않습니다.

```bash
cd '/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/보낼자료'
bash 만들기/rebuild.sh all    # 영상 + PPTX + PDF + 검토 이미지
bash 만들기/rebuild.sh video  # 영상만
bash 만들기/rebuild.sh guide  # 안내서 PPTX + PDF만
만들기/.venv/bin/python 만들기/validate.py  # 두 결과물 규격과 원고 누락 검사
```

- 필요 환경: macOS, Microsoft PowerPoint, ffmpeg/ffprobe, Freesentation 글꼴. Python 패키지는 `만들기/.venv`에 설치되어 있으며 재설치 목록은 `requirements.txt`입니다.
- PDF는 브리프에 지정된 `happy-ai-platform/scripts/pptx/render.applescript`로 PowerPoint에서 렌더합니다. 새 컴퓨터에서 PowerPoint가 출력 폴더 권한을 물으면 `만들기/check`를 선택하세요. 입력 PPTX와 템플릿은 저장·변경하지 않습니다.
- 녹화 원본은 `recordings/frames`와 `recordings/events.json`에 보관했습니다. 임시 폴더 삭제 후에도 재생성할 수 있습니다. 다른 녹화는 Python 스크립트의 `--recordings /경로`로 지정할 수 있습니다.
- 템플릿: `이○○_SK하이닉스_자료/단톡방_1021_자료/sk하이닉스_교안_템플릿.pptx`; 영상 로고: `happy-ai-platform/public/assets/template/image2.png`.
- 영상은 무음, 3초 시작 카드 + 타임스탬프에 맞춘 11장면 + 4초 끝 카드입니다. 프레임 사이 1.5초를 넘는 녹화 지연만 제한합니다. 장면 사이 크림색으로 0.15초씩 나갔다 들어오는 페이드(합계 0.3초)를 사용합니다.
- 클릭 원과 라벨은 기록된 시간·좌표를 따라 0.5초 동안 표시합니다. 화면을 1680×945로 비례 축소해 자막이 화면 아래 버튼을 가리지 않게 했습니다.
- 안내서 본문/표는 편집 가능한 텍스트·표 객체이며 최소 18pt입니다(쪽 번호 12pt 제외). 원고 글이 넘치면 18pt 미만으로 줄이거나 문구를 삭제하지 않고 오류를 냅니다. 영상 자막은 두 줄을 넘으면 오류를 냅니다.
- 안내서 8쪽은 입장 후 화면 대신 이름 격자가 보이는 6.4초 프레임, 나머지는 결과가 보이는 마지막 프레임을 기본으로 선택합니다. 10쪽 두 그림은 의견 영역을 확대했습니다. 선택한 원본은 `guide-manifest.json`에 기록합니다.
- 검토: `check/guide-page-01.png` ~ `18.png`, `guide-grid-1.png` ~ `3.png`, `video-장면.png`, `video-probe.json`, `validation.json`.
- `만들기/`는 제작용 자료입니다. 전송은 `../보낼파일/`만 사용하세요. 안내서 PPTX 원본은 이 폴더(`03_플랫폼_체험_안내.pptx`)에 있습니다.
