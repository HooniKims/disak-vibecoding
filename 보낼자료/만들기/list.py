"""보낼파일 목록.md: 파일·크기·고친 시각·해시 + 원고와 검사 결과."""
import hashlib,json,datetime
from pathlib import Path
B=Path(__file__).resolve().parent;HOME=B.parent;SEND=HOME/'보낼파일'
def row(p):
    st=p.stat();h=hashlib.sha256(p.read_bytes()).hexdigest()[:10]
    return f"| {p.relative_to(SEND)} | {st.st_size/1e6:.1f}MB | {datetime.datetime.fromtimestamp(st.st_mtime):%m/%d %H:%M} | {h} |"
v=json.loads((B/'check/validation.json').read_text())
lines=['# 보낼 파일 목록','',f'갱신: {datetime.datetime.now():%Y-%m-%d %H:%M} · `bash 만들기.sh list`가 자동으로 씀','',
 '| 파일 | 크기 | 고친 시각 | 해시 |','|---|---|---|---|']+[row(p) for p in sorted(SEND.rglob('*')) if p.is_file() and not p.name.startswith('.')]
lines+=['',f"검사: 안내서 {v['pdf_pages']}쪽 · 원고 빠진 글 {len(v['copy_missing'])}건 · 영상 {v['video_seconds']:.0f}초 {v['video_bytes']/1e6:.1f}MB {v['video_codec']}",
 '','카톡 본문: `원고/카톡_본문.md`']
(HOME/'목록.md').write_text('\n'.join(lines)+'\n');print('\n'.join(lines))
