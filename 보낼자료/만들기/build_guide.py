#!/usr/bin/env python3
"""Editable template-based 18-page guide; source copy is never rewritten."""
from pathlib import Path
import argparse,re,json,copy,subprocess,shutil,sys
from pptx import Presentation
from pptx.util import Inches,Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR,MSO_AUTO_SIZE,PP_ALIGN
from pptx.oxml.xmlchemy import OxmlElement
from PIL import Image,ImageFont,ImageDraw
import pymupdf as fitz
from build_video import DEFAULT
B=Path(__file__).resolve().parent;HOME=B.parent;ROOT=HOME.parent;SEND=HOME/'보낼파일';SRC=HOME/'원고';CHECK=B/'check'
sys.path.insert(0,str(ROOT/'happy-ai-platform/scripts/pptx'))
from character_art import decorate
T=ROOT/'이○○_SK하이닉스_자료/단톡방_1021_자료/sk하이닉스_교안_템플릿.pptx'
C={'red':'EA002C','orange':'F47725','ink':'332B26','muted':'6B6058','white':'FFFFFF','pale':'FFF4E5'}
FONT=Path.home()/'Library/Fonts/Freesentation-4Regular.ttf';BOLD=FONT.with_name('Freesentation-7Bold.ttf')
def clean(s):return s.replace('**','')
def wrapped(s,size,width):
 f=ImageFont.truetype(str(BOLD),round(size*4));out=[];limit=width*288*.92
 for line in clean(s).split('\n'):
  buf=''
  for word in line.split(' '):
   if buf and f.getlength(buf+' '+word)>limit:out.append(buf);buf=''
   if f.getlength(word)>limit:
    for part in re.split(r'(?<=/)',word):
     if buf and f.getlength(buf+part)>limit:out.append(buf);buf=''
     for ch in part:
      if buf and f.getlength(buf+ch)>limit:out.append(buf);buf=''
      buf+=ch
   else:buf=(buf+' '+word).strip()
  out.append(buf)
 return out

def style(p,size=22,major=False,color='ink'):
 p.font.name='Freesentation';p.font.size=Pt(size);p.font.bold=major;p.font.color.rgb=RGBColor.from_string(C.get(color,color));p.space_after=Pt(0);p.line_spacing=1.18
 for r in p.runs:
  r.font.name='Freesentation';r.font.bold=major
  rp=r._r.get_or_add_rPr()
  for tag in ['latin','ea','cs']:
   el=rp.find('{http://schemas.openxmlformats.org/drawingml/2006/main}'+tag)
   if el is None:el=OxmlElement('a:'+tag);rp.append(el)
   el.set('typeface','Freesentation')

def text(sl,txt,x,y,w,h,size=22,major=False,color='ink',middle=True,center=False):
 sh=sl.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h));tf=sh.text_frame
 tf.word_wrap=True;tf.auto_size=MSO_AUTO_SIZE.NONE;tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0
 tf.vertical_anchor=MSO_ANCHOR.MIDDLE if middle else MSO_ANCHOR.TOP
 for i,line in enumerate([txt] if re.fullmatch(r'\d+',txt) else wrapped(txt,size,w)):
  p=tf.paragraphs[0] if not i else tf.add_paragraph();p.text=line;style(p,size,major,color)
  if center:p.alignment=PP_ALIGN.CENTER
 return sh

def box(s,x,y,w,h,fill='white',border='orange'):
 sh=s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,Inches(x),Inches(y),Inches(w),Inches(h));sh.adjustments[0]=.04;sh.fill.solid();sh.fill.fore_color.rgb=RGBColor.from_string(C.get(fill,fill));sh.line.color.rgb=RGBColor.from_string(C.get(border,border));return sh

def page(r,title,n):
 s=r.slides.add_slide(r.slide_layouts[4])
 for ph in list(s.placeholders):
  idx=ph.placeholder_format.idx
  if idx==10:
   ph.text=title;ph.left=Inches(.65);ph.top=Inches(.29);ph.width=Inches(10.3);ph.height=Inches(.55);ph.text_frame.vertical_anchor=MSO_ANCHOR.MIDDLE
   for p in ph.text_frame.paragraphs:style(p,27,True)
  elif idx==11:ph.text=''
  elif idx==2:ph.text=str(n)
 text(s,str(n),6.3,7.08,.7,.25,12,color='muted',center=True)
 return s

def paragraphs(s,items,x,y,w,h,size=22):
 # Fit by measured line count; never reduce body below 18pt.
 while size>=18:
  heights=[len(wrapped(v,size,w-.55))*size*1.28/72+.17 for v in items]
  if sum(heights)<=h:break
  size-=1
 if sum(heights)>h:raise ValueError(f'원고 넘침: {items[0]}')
 for i,(v,hh) in enumerate(zip(items,heights)):
  text(s,f'{i+1:02}',x,y,.43,hh-.05,size,True,'orange')
  text(s,v,x+.55,y,w-.55,hh-.05,size,'**' in v)
  y+=hh+.035

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--recordings',default=DEFAULT);ap.add_argument('--no-render',action='store_true');args=ap.parse_args();rec=Path(args.recordings)
 src=(SRC/'안내서_원고.md').read_text();chunks=re.split(r'^## 쪽 (\d+) · (.+)$',src,flags=re.M);pages=[(int(chunks[i]),chunks[i+1],chunks[i+2]) for i in range(1,len(chunks),3)];assert len(pages)==18
 r=Presentation(T)
 for sid in list(r.slides._sldIdLst)[1:]:r.part.drop_rel(sid.rId);r.slides._sldIdLst.remove(sid)
 manifest=[]
 # Select a name-grid frame for entry (the last frame has already entered the room).
 times={'01-join':6400, '03-comment':3682}
 for n,title,body in pages:
  bullets=[re.sub(r'^\s*(?:- |\d+\. )','',line).strip() for line in body.splitlines() if re.match(r'^\s*(?:- |\d+\. )',line)]
  if n==1:
   s=r.slides[0];fields=dict(v.split(': ',1) for v in bullets)
   for sh in s.shapes:
    sh.top=Inches(6.13)
    if sh.name=='날짜 텍스트':sh.text=fields['아래'].split('수정본')[0].strip()
    if sh.name=='반 텍스트':sh.text='중등 바이브코딩'
    if sh.has_text_frame:
     sh.text_frame.vertical_anchor=MSO_ANCHOR.MIDDLE
     for p in sh.text_frame.paragraphs:style(p,18,True);p.alignment=PP_ALIGN.CENTER
   text(s,fields['제목'].replace(', ', ',\n',1),.72,4.34,5.9,1.15,27,True)
   text(s,fields['부제'],.78,5.45,5.9,.65,18)
   text(s,fields['아래'],.78,7.02,11.7,.32,18,color='muted')
   s.notes_slide.notes_text_frame.text=body;continue
  s=page(r,title,n);s.notes_slide.notes_text_frame.text=body
  tablelines=[line for line in body.splitlines() if line.startswith('|')]
  images=re.findall(r'\[그림:\s*([^\]]+)\]',body)
  if tablelines:
   s._character_rect=[9.9,.12,.9,.9]
   rows=[[clean(v.strip()) for v in l.strip('|').split('|')] for l in tablelines if not re.match(r'^\|[-\s|]+\|$',l)]
   tbl=s.shapes.add_table(len(rows),3,Inches(.65),Inches(1.5),Inches(12),Inches(3.9)).table
   widths=[4.25,4.1,3.65] if n==3 else [1.65,4.65,5.7]
   for col,w in zip(tbl.columns,widths):col.width=Inches(w)
   for i,row in enumerate(rows):
    for j,v in enumerate(row):
     c=tbl.cell(i,j);c.text=v;c.fill.solid();c.fill.fore_color.rgb=RGBColor.from_string(C['orange' if i==0 else 'pale' if i%2 else 'white']);c.vertical_anchor=MSO_ANCHOR.MIDDLE
     c.margin_left=c.margin_right=Inches(.13);c.margin_top=c.margin_bottom=Inches(.06)
     for p in c.text_frame.paragraphs:style(p,18,i==0 or (n==16 and i==1),'white' if i==0 else 'ink')
   paragraphs(s,bullets,.65,5.65,12,1.2,19)
  elif images:
   s._character_capture=True
   s._character_side=len(images)>1 and '03-comment' not in images
   paragraphs(s,bullets,.65,1.5,4.6,5.35,21)
   for k,key in enumerate(images):
    files=sorted((rec/'frames'/key).glob('*.jpg'),key=lambda p:int(p.stem));assert files,key
    chosen=min(files,key=lambda p:abs(int(p.stem)-times[key])) if key in times else files[-1]
    img=Image.open(chosen)
    # Two frames on one slide: crop only unused left space to make the actual action readable.
    if len(images)>1 and key=='03-comment':img=img.crop((1380,320,1665,625))
    if len(images)>1 and key=='04-friend':img=img.crop((1385,785,1660,1065))
    dest=B/f'guide-{key}.png';img.save(dest)
    if len(images)==1:x,y,w,h=5.55,1.4,7.15,3.5
    elif key in ['03-comment','04-friend']:x,y,w,h=5.55+k*3.65,1.4,3.5,3.5
    else:x,y,w,h=5.65,1.4+k*2.38,4.15,2.32
    box(s,x-.06,y-.06,w+.12,h+.12,'ink','ink')
    scale=min(w/img.width,h/img.height);iw,ih=img.width*scale,img.height*scale
    s.shapes.add_picture(str(dest),Inches(x+(w-iw)/2),Inches(y+(h-ih)/2),width=Inches(iw),height=Inches(ih))
    manifest.append({'page':n,'scene':key,'frame':str(chosen),'crop':len(images)>1 and key in ['03-comment','04-friend']})
  else:
   paragraphs(s,bullets,.7,1.55,8.05,5.25,25 if n not in [4,7] else 23)
   s._character_rect=[9.25,2.5,3.4,3.4]
 decorate(r,'guide',guide=True)
 p=B/'03_플랫폼_체험_안내.pptx';r.save(p);(B/'guide-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
 if args.no_render:return
 # Render into the explicitly authorized check directory, then copy the final PDF.
 tmp=CHECK/'guide-render.pptx';pdf=CHECK/'guide-render.pdf';shutil.copyfile(p,tmp)
 subprocess.run(['osascript',str(ROOT/'happy-ai-platform/scripts/pptx/render.applescript'),str(tmp),str(pdf)],check=True,timeout=320)
 shutil.copyfile(pdf,SEND/'03_플랫폼_체험_안내.pdf');doc=fitz.open(pdf);assert len(doc)==18
 for i,pg in enumerate(doc):pg.get_pixmap(matrix=fitz.Matrix(2,2)).save(CHECK/f'guide-page-{i+1:02}.png')
 for start in range(0,18,6):
  grid=Image.new('RGB',(1600,1450),'#eee');d=ImageDraw.Draw(grid)
  for j in range(6):
   im=Image.open(CHECK/f'guide-page-{start+j+1:02}.png');im.thumbnail((790,445));x=j%2*800;y=j//2*480;grid.paste(im,(x,y));d.text((x+12,y+447),str(start+j+1),font=ImageFont.truetype(str(FONT),24),fill='black')
  grid.save(CHECK/f'guide-grid-{start//6+1}.png')
 print('18 pages:',p,flush=True)
if __name__=='__main__':main()
