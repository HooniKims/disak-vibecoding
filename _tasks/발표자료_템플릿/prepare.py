from pathlib import Path
from PIL import Image,ImageDraw
import json
root=Path.cwd();out=root/'_tasks/발표자료_템플릿';deck=root/'happy-ai-platform/public/deck'
ids=['red','note','chalk','night','mint','news','poster','block','peach','chip'];names=['빨간 띠','공책','칠판','밤하늘','민트','신문','포스터','블록','살구','회로']
colors=[['#332b26','#62564e','#c90026','#f6f2ec'],['#3b3024','#68583f','#a83c13','#ffffff'],['#f4f1e6','#d0e1d7','#ffd86b','#2d5449'],['#ffffff','#c5cbea','#8fd3ff','#222a52'],['#17332c','#3c6055','#076b51','#ffffff'],['#151515','#444444','#151515','#f7f5f0'],['#1b1b1b','#453807','#1b1b1b','#ffffff'],['#1d2b53','#465575','#2253c5','#ffffff'],['#4a2c1a','#72503d','#b2470b','#ffffff'],['#ffffff','#c5d7e7','#8fdfff','#20334a']]
manifest=[dict(id=id,name=name,**dict(zip(['ink','sub','accent','panel'],c))) for id,name,c in zip(ids,names,colors)];(deck/'templates.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
contact=Image.new('RGB',(800,2500),'#eeeeee');draw=ImageDraw.Draw(contact);stats=[]
for row,id in enumerate(ids):
 for col,kind in enumerate(['cover','body']):
  p=out/'원본'/f'{id}-{kind}.png'
  if not p.exists():continue
  im=Image.open(p).convert('RGB').resize((1600,900),Image.Resampling.LANCZOS)
  dest=deck/f'{id}-{kind}.webp'
  for q in [90,85,80,75,70,60]:
   im.save(dest,'WEBP',quality=q,method=6)
   if dest.stat().st_size<=250000:break
  assert dest.stat().st_size<=250000
  contact.paste(im.resize((400,225)),(col*400,row*250+25));draw.text((col*400+8,row*250+7),f'{id} {kind}',fill='black');stats.append(dict(file=dest.name,bytes=dest.stat().st_size,width=1600,height=900))
contact.save(out/'견본.png');(out/'files.json').write_text(json.dumps(stats,indent=2))
html=(root/'_tasks/발표자료_목업.html').read_text().replace("['mono','흑백']","['chip','회로']")
css='\n.slide{background-size:100% 100%!important}.slide .in{border-left:0!important;background:none!important}.slide .in::before,.slide .in::after{display:none!important}\n'
for t in manifest:
 id=t['id'];css+=f'[data-t={id}]'+'{'+''.join('--'+k+':'+t[k]+';' for k in ['ink','sub','accent','panel'])+f'background-image:url("../../happy-ai-platform/public/deck/{id}-body.webp")!important'+'}\n'+f'[data-t={id}].cover'+'{'+f'background-image:url("../../happy-ai-platform/public/deck/{id}-cover.webp")!important'+'}\n'
html=html.replace('</style>',css+'[data-t=chip]{--bg:#151a33}</style>')
html=html.replace('draw();\n</script>', '''draw();
const previewId=new URLSearchParams(location.search).get('id');
if(previewId){document.body.innerHTML='<div id="pair-preview" style="width:1200px;padding:20px;background:#ddd"><div style="margin-bottom:12px">'+previewId+' · cover / body</div>'+slide(0,previewId)+ '<div style="height:16px"></div>'+slide(1,previewId)+'</div>';}
</script>''')
(out/'미리보기.html').write_text(html)
print(len(stats),'images prepared')
