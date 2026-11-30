"""Check outputs without network access; save a compact review record."""
from pathlib import Path
import re,json,subprocess,hashlib
from pptx import Presentation
import pymupdf as fitz
B=Path(__file__).resolve().parent;HOME=B.parent;ROOT=HOME.parent;SEND=HOME/'보낼파일';SRC=HOME/'원고'
r=Presentation(B/'03_플랫폼_체험_안내.pptx');doc=fitz.open(SEND/'03_플랫폼_체험_안내.pdf')
chunks=re.split(r'^## 쪽 (\d+) · (.+)$',(SRC/'안내서_원고.md').read_text(),flags=re.M)
norm=lambda s:re.sub(r'\s+','',s.replace('**',''))
missing=[]
for i in range(1,len(chunks),3):
 n=int(chunks[i]);texts=[]
 for sh in r.slides[n-1].shapes:
  if sh.has_text_frame:texts.append(sh.text)
  if sh.has_table:texts.extend(c.text for row in sh.table.rows for c in row.cells)
 actual=norm(' '.join(texts))
 for line in chunks[i+2].splitlines():
  if re.match(r'^\s*(?:- |\d+\. )',line):
   val=re.sub(r'^\s*(?:- |\d+\. )','',line)
   if n==1:val=val.split(': ',1)[1]
   if norm(val) not in actual:missing.append({'page':n,'text':val})
  elif line.startswith('|') and not re.match(r'^\|[-\s|]+\|$',line):
   for val in line.strip('|').split('|'):
    if norm(val) not in actual:missing.append({'page':n,'text':val})
video=SEND/'04_플랫폼_체험_영상.mp4';probe=json.loads(subprocess.check_output(['ffprobe','-v','quiet','-show_format','-show_streams','-of','json',str(video)]));v=probe['streams'][0]
assert len(r.slides)==len(doc)==18
assert not missing,missing
assert v['codec_name']=='h264' and v['pix_fmt']=='yuv420p'
assert (v['width'],v['height'],v['r_frame_rate'])==(1920,1080,'30/1')
assert 120<=float(probe['format']['duration'])<=150
assert video.stat().st_size<30000000
result={'slides':18,'pdf_pages':18,'copy_missing':missing,'tables':[i+1 for i,s in enumerate(r.slides) if any(sh.has_table for sh in s.shapes)],'video_seconds':float(probe['format']['duration']),'video_bytes':video.stat().st_size,'video_codec':v['codec_name'],'video_fps':v['r_frame_rate'],'source_sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in SRC.glob('*.md')}}
(B/'check/validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False,indent=2))
