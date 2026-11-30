#!/usr/bin/env python3
"""Rebuild from 원고/영상_자막.md, recorded timestamps and events; no browser/DB."""
from pathlib import Path
import argparse,json,subprocess,math
from PIL import Image,ImageDraw,ImageFont
B=Path(__file__).resolve().parent;HOME=B.parent;ROOT=HOME.parent;SEND=HOME/'보낼파일';SRC=HOME/'원고'
DEFAULT=str(B/'recordings')
F=Path.home()/'Library/Fonts'; FONT=F/'Freesentation-7Bold.ttf'; REG=F/'Freesentation-4Regular.ttf'
CREAM='#FAF8F3';INK='#332B26';ORANGE='#F47725';RED='#EA002C'
def font(n,bold=True):return ImageFont.truetype(str(FONT if bold else REG),n)
def wrap(t,f,width):
 lines=[];line=''
 for word in t.split(' '):
  candidate=(line+' '+word).strip()
  if line and f.getlength(candidate)>width:lines.append(line);line=word
  else:line=candidate
 if line:lines.append(line)
 return lines

def card(text,path):
 im=Image.new('RGB',(1920,1080),CREAM);d=ImageDraw.Draw(im)
 d.rectangle((0,0,1920,18),fill=RED);d.rectangle((0,18,1920,27),fill=ORANGE)
 logo=ROOT/'happy-ai-platform/public/assets/template/image2.png'
 if logo.exists():
  pic=Image.open(logo).convert('RGBA');pic.thumbnail((500,230));im.paste(pic,((1920-pic.width)//2,110),pic)
 chunks=[x.strip() for x in text.split(' / ')];y=410
 for i,chunk in enumerate(chunks):
  sz=74 if i==0 else 44;lines=wrap(chunk,font(sz),1700)
  for line in lines:
   d.text((960,y),line,font=font(sz),fill=INK if i==0 else ORANGE,anchor='mt');y+=sz*1.3
  y+=30
 d.rounded_rectangle((830,960,1090,972),radius=6,fill=RED)
 im.save(path)

def ffmpeg(args):subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y',*args],check=True)
def encode(inp,path,duration,concat=False):
 args=['-f','concat','-safe','0','-i',str(inp)] if concat else ['-loop','1','-i',str(inp)]
 ffmpeg(args+['-t',str(duration),'-vf',f'fps=30,fade=t=in:st=0:d=0.15:color=0xFAF8F3,fade=t=out:st={duration-.15}:d=0.15:color=0xFAF8F3,format=yuv420p','-an','-c:v','libx264','-preset','fast','-crf','24','-maxrate','1500k','-bufsize','3000k','-threads','4','-movflags','+faststart',str(path)])
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--recordings',default=DEFAULT);args=ap.parse_args();r=Path(args.recordings)
 captions={}
 for line in (SRC/'영상_자막.md').read_text().splitlines():
  if line.startswith('- '):k,v=line[2:].split(':',1);captions[k]=v.strip()
 events=json.loads((r/'events.json').read_text());work=B/'video';work.mkdir(exist_ok=True);check=B/'check';check.mkdir(exist_ok=True)
 manifest=[];clips=[];offset=0
 for key,secs in [('시작 카드',3)]:
  p=work/'start.png';card(captions[key],p);clip=work/'00.mp4';encode(p,clip,secs);clips.append(clip);offset+=secs
 scenes=[f for f in sorted((r/'frames').iterdir()) if f.is_dir()];total=len(scenes)
 for index,folder in enumerate(scenes,1):
  seg=folder.name;files=sorted(folder.glob('*.jpg'),key=lambda x:int(x.stem));cap=captions[seg]
  lines=wrap(cap,font(44),1700)
  if len(lines)>2:raise ValueError(f'{seg}: 자막이 두 줄을 넘습니다. 원고 확인: {cap}')
  target=work/seg;target.mkdir(exist_ok=True);timings=[]
  for j,p in enumerate(files):
   t=int(p.stem);dt=(int(files[j+1].stem)-t)/1000 if j+1<len(files) else .1
   # Timestamp intervals preserved. Only missing/capture-stall gaps >1.5 sec are capped.
   dt=min(dt,1.5);timings.append(dt)
   canvas=Image.new('RGBA',(1920,1080),CREAM);frame=Image.open(p).convert('RGB').resize((1680,945),Image.Resampling.LANCZOS);canvas.paste(frame,(120,0))
   overlay=Image.new('RGBA',canvas.size);d=ImageDraw.Draw(overlay)
   d.rectangle((0,945,1920,1080),fill=(51,43,38,235))
   d.text((28,986),f'{index}/{total}',font=font(24),fill=(255,255,255,220))
   for k,line in enumerate(lines):d.text((110,960+k*52+(22 if len(lines)==1 else 0)),line,font=font(44),fill='white')
   for e in events:
    age=(t-e['t'])/1000
    if e['seg']!=seg or not 0<=age<=.5:continue
    x=120+e['x']*.875;y=e['y']*.875;radius=12+age*85
    d.ellipse((x-radius,y-radius,x+radius,y+radius),outline=(244,119,37,int(255*(1-age/.6))),width=6)
    label=e['label'];fw=font(27).getlength(label)+28;lx=min(1900-fw,max(20,x+28));ly=min(887,max(12,y-58))
    d.rounded_rectangle((lx,ly,lx+fw,ly+43),radius=9,fill=(51,43,38,240));d.text((lx+14,ly+4),label,font=font(27),fill='white')
   canvas=Image.alpha_composite(canvas,overlay).convert('RGB');dest=target/f'{j:05}.jpg';canvas.save(dest,quality=92)
  listing=target/'frames.ffconcat';listing.write_text('ffconcat version 1.0\n'+''.join(f"file '{j:05}.jpg'\nduration {d:.6f}\n" for j,d in enumerate(timings))+f"file '{len(files)-1:05}.jpg'\n")
  duration=sum(timings);clip=work/f'{index:02}.mp4';encode(listing,clip,duration,True);clips.append(clip)
  manifest.append({'scene':seg,'source_ms':int(files[-1].stem),'start':offset,'duration':duration,'caption':cap});offset+=duration
  print(seg,round(duration,3),'seconds',flush=True)
 p=work/'end.png';card(captions['끝 카드'],p);clip=work/'end.mp4';encode(p,clip,4);clips.append(clip)
 concat=work/'clips.txt';concat.write_text(''.join(f"file '{p.as_posix()}'\n" for p in clips))
 final=SEND/'04_플랫폼_체험_영상.mp4';ffmpeg(['-f','concat','-safe','0','-i',str(concat),'-c','copy','-movflags','+faststart',str(final)])
 (B/'video-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
 probe=subprocess.check_output(['ffprobe','-v','quiet','-show_format','-show_streams','-of','json',str(final)]);(check/'video-probe.json').write_bytes(probe)
 for m in manifest:ffmpeg(['-ss',str(m['start']+m['duration']*.75),'-i',str(final),'-frames:v','1',str(check/f"video-{m['scene']}.png")])
 print(final,final.stat().st_size,flush=True)
if __name__=='__main__':main()
