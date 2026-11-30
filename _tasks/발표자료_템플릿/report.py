from pathlib import Path
from PIL import Image
import json
p=Path('_tasks/발표자료_템플릿');d=Path('happy-ai-platform/public/deck')
rows=json.loads((p/'files.json').read_text());assert len(rows)==20
regen={'note','chalk','mint','news','poster','block','chip'}
for r in rows:
 im=Image.open(d/r['file']);assert im.size==(1600,900) and im.format=='WEBP' and (d/r['file']).stat().st_size<=250000
assert len(json.loads((d/'templates.json').read_text()))==10
assert len(list(p.glob('미리보기_*.png')))==10
s='# 발표자료 T 결과\n\n10종 × 표지·본문 20장 완료. 최종 WebP는 모두 1600×900, 250,000바이트 이하입니다.\n\n'
s+='## 결과물\n\n- 최종 배경: `happy-ai-platform/public/deck/`\n- 색상 목록: `happy-ai-platform/public/deck/templates.json`\n- PNG 원본: `_tasks/발표자료_템플릿/원본/`\n- [20장 견본](발표자료_템플릿/견본.png)\n- [목업 미리보기](발표자료_템플릿/미리보기.html)\n- 템플릿별 표지·본문 캡처: `발표자료_템플릿/미리보기_<id>.png` (10장)\n- 생성 프롬프트 구성 및 수정 요청: `발표자료_템플릿/생성_프롬프트.json`\n\n'
s+='## 확인\n\n원본 목업을 ego-browser로 먼저 확인한 뒤 배경을 생성했습니다. 복사한 목업에 새 배경과 색상을 적용하고, 10종 모두 표지와 첫 본문을 캡처하여 제목·본문·하단 쪽번호를 확인했습니다. 배경 자체에는 글자·숫자·로고·상표·얼굴이 보이지 않습니다. 본문 장식은 가장자리에 작게 배치했습니다.\n\n첫 미리보기에서 하단 쪽번호와 장식이 겹치거나 가까운 본문 7장(note, chalk, mint, news, poster, block, chip)을 각각 1회 다시 생성하여 하단 장식을 제거했습니다. 표지 10장과 나머지 본문 3장은 재생성하지 않았습니다. 총 최초 생성 20회, 수정 생성 7회입니다.\n\n'
s+='## 장별 파일 크기와 재생성 횟수\n\nKB는 1,000바이트 기준입니다.\n\n| 파일 | 바이트 | KB | 재생성 |\n|---|---:|---:|---:|\n'
for r in rows:
 count=int(r['file'].endswith('-body.webp') and r['file'].split('-')[0] in regen)
 s+=f"| {r['file']} | {r['bytes']:,} | {r['bytes']/1000:.1f} | {count} |\n"
s+='\n## 아쉬운 점과 확인 범위\n\n- news는 글자 없는 신문이라는 조건 때문에 종이 질감과 검은 선으로만 표현하여 고전적인 테두리 느낌도 납니다.\n- note의 옅은 공책 줄과 chalk·news의 종이/분필 질감은 남겨 두었습니다. 목업 글자는 읽히지만 실제 프로젝터의 밝기·초점에 따른 질감과 색 표현은 현장에서 확인하지 못했습니다.\n- mint·block 등 수정한 본문은 하단 장식을 없애 표지보다 많이 절제된 구성입니다.\n- 실제 목업의 표지와 첫 본문으로 확인했으며, 이후 사용자가 넣는 모든 길이의 문장을 보장하는 레이아웃 검사는 이번 배경 작업 범위에 포함하지 않았습니다.\n\n`src`·`worker` 코드는 수정하지 않았고 배포하지 않았습니다. 이미지 생성 요청에는 그림 설명만 사용했습니다.\n'
Path('_tasks/발표자료_T_결과.md').write_text(s)
print('PASS: 20 webp, 10 palette entries, 10 preview captures; max bytes',max(r['bytes'] for r in rows))
