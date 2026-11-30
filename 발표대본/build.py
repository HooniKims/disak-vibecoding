import sys,json,pymupdf,os,re
D,src,scr,out,title=sys.argv[1:6]
F=os.path.expanduser('~/Library/Fonts/Pretendard-Regular.otf'); FB=os.path.expanduser('~/Library/Fonts/Pretendard-SemiBold.otf')
slides=pymupdf.open(src); S={d['slide']:d['script'].strip() for d in json.load(open(scr))}
doc=pymupdf.open(); W,H=595,842; M=36; IW=255; IH=IW*540/960; G=14; TX=M+IW+G; TW=W-M-TX; FS=11.5
page=None; y=H
def newpage():
    global page,y
    page=doc.new_page(width=W,height=H); page.insert_font(fontname='R',fontfile=F); page.insert_font(fontname='B',fontfile=FB); y=M
    if doc.page_count==1:
        page.insert_textbox(pymupdf.Rect(M,M,W-M,M+24),title,fontname='B',fontsize=15); y=M+30
def fit(text):
    # measure needed height by trial in a scratch page
    t=pymupdf.open(); p=t.new_page(width=W,height=2000); p.insert_font(fontname='R',fontfile=F)
    r=p.insert_textbox(pymupdf.Rect(0,0,TW,2000),text,fontname='R',fontsize=FS,lineheight=1.55)
    return 2000-r
for n in range(1,slides.page_count+1):
    s=S.get(n,'')
    if not s: continue
    h=max(IH,fit(s)+4)
    if page is None or y+h>H-M: newpage()
    pix=slides[n-1].get_pixmap(dpi=110)
    page.insert_image(pymupdf.Rect(M,y,M+IW,y+IH),pixmap=pix)
    page.draw_rect(pymupdf.Rect(M,y,M+IW,y+IH),color=(.8,.8,.8),width=.5)
    page.insert_textbox(pymupdf.Rect(TX,y,TX+TW,y+h+20),s,fontname='R',fontsize=FS,lineheight=1.55)
    y+=h+G
    page.draw_line((M,y-G/2),(W-M,y-G/2),color=(.88,.88,.88),width=.5)
doc.save(out,garbage=4,deflate=True); print(out,doc.page_count)
