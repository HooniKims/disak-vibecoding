import test from 'node:test';
import assert from 'node:assert/strict';
import { autofix, BUILD_MESSAGE } from '../src/autofix.js';
import { createZip } from '../src/zip.js';
import { MAX_BYTES } from '../src/validation.js';
const good = body => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body>${body}</body></html>`;
const f = (name,data='') => ({name,data:Buffer.from(data)});
const get = (result,name='index.html') => result.files.find(f=>f.name===name).data.toString();
function unchanged(files) { const result=autofix(files,'시험'); for(const file of files)assert.deepEqual(result.files.find(f=>f.name===file.name).data,file.data); assert.deepEqual(result.fixed,[]);return result; }
test('A encoding: UTF8 BOM, UTF16 LE/BE and EUC-KR become UTF8; valid and undecodable bytes stay identical',()=>{
  const text=good('한글');
  const be=Buffer.from(text,'utf16le');be.swap16();
  for(const data of [Buffer.concat([Buffer.from([239,187,191]),Buffer.from(text)]),Buffer.concat([Buffer.from([255,254]),Buffer.from(text,'utf16le')]),Buffer.concat([Buffer.from([254,255]),be])])assert.equal(get(autofix([f('index.html',data)])),text);
  const kr=Buffer.concat([Buffer.from(good('TOKEN').split('TOKEN')[0]),Buffer.from([0xc7,0xd1,0xb1,0xdb]),Buffer.from(good('TOKEN').split('TOKEN')[1])]);
  assert.equal(get(autofix([f('index.html',kr)])),text);
  unchanged([f('index.html',text),f('bad.txt',Buffer.from([0xff]))]);
});
test('B outer answer: largest HTML fence and separate CSS/JS; real documents and embedded script fences untouched',()=>{
  const result=autofix([f('index.html','설명\n```html\n<p>작음</p>\n```\n```html\n'+good('<h1>큰 화면</h1>')+'\n```\n```css\nbody{color:red}\n```\n```js\nconsole.log(1)\n```\n끝')]);
  assert.match(get(result),/큰 화면/);assert.doesNotMatch(get(result),/작음|설명|```/);assert.match(get(result),/<style>body\{color:red\}/);assert.match(get(result),/<script>console.log\(1\)/);assert.equal(result.files.length,1);
  unchanged([f('index.html',good('<script>const x="```html";</script><pre>```</pre>'))]);
});
test('C rename txt/md/extensionless HTML or generate page for every CSS/JS; healthy page unchanged',()=>{
  for(const name of ['answer.txt','answer.md','answer'])assert.equal(get(autofix([f(name,good('yes'))])),good('yes'));
  const result=autofix([f('css/a.css'),f('css/b.css'),f('js/a.js'),f('b.mjs'),f('a.png')],'나의게임');
  assert.match(get(result),/<title>나의게임<\/title>/);for(const name of ['css/a.css','css/b.css','js/a.js','b.mjs'])assert.ok(get(result).includes(name));
  assert.match(get(autofix([f('a.png')])),/<img src="a.png"/);unchanged([f('index.html',good('yes'))]);
});
test('D fragments get four structural defaults; complete HTML with alternate quoting/case stays byte-identical',()=>{
  const result=autofix([f('index.html','<h1>안녕</h1>')]);
  assert.match(get(result),/^<!doctype html><html lang="ko"><head><meta charset="utf-8">/);assert.match(get(result),/<body><h1>안녕<\/h1><\/body>/);
  unchanged([f('index.html',"<!DOCTYPE HTML>\r\n<HTML><HEAD><META CHARSET='UTF-8'><meta name='viewport' content='width=device-width'></HEAD><BODY>그대로</BODY></HTML>")]);
});
test('E repair root, case, Unicode/encoding, backslash, unique basename, local paths, CSS and srcset without touching JS',()=>{
  const body='<link href="/style.css"><img src="IMG.PNG"><img src="wrong/한글.png"><img src="images\\img.png"><img src="C:\\Users\\me\\img.png"><img src="file:///tmp/img.png"><img poster="%ED%95%9C%EA%B8%80.png" srcset="IMG.PNG 1x, wrong/img.png 2x"><style>.a{background:url(/img.png)}</style><div style="background:url(IMG.PNG)"></div><script>const p="/img.png";</script>';
  const result=autofix([f('index.html',good(body)),f('style.css','@import "OTHER.CSS"; a{background:url(/img.png)}'),f('other.css'),f('img.png'),f('한글.png')]);
  assert.deepEqual(result.missing,[]);assert.doesNotMatch(get(result),/C:|file:|IMG.PNG|wrong\//);assert.match(get(result),/const p="\/img.png"/);assert.match(get(result,'style.css'),/@import "other.css"/);
  const nfd='한글.png'.normalize('NFD');assert.match(get(autofix([f('index.html',good(`<img src="${nfd}">`)),f('한글.png')])),/%ED%95%9C%EA%B8%80/);
});
test('E safe links: externals, anchors, data, existing relative/query, comments/script strings and ambiguous basenames unchanged',()=>{
  const body='<a href="#x">x</a><a href="https://example.com/a">x</a><img src="//cdn.test/a"><img src="data:image/png;base64,AAAA"><a href="mailto:a@b">x</a><a href="javascript:void(0)">x</a><img src="blob:test"><img src="./ok.png?v=2&amp;x=1#y"><img src="bad/a.png"><!-- <img src="/ok.png"> --><script>const html=`<img src="/ok.png">`;</script>';
  const result=unchanged([f('index.html',good(body)),f('ok.png'),f('one/a.png'),f('two/a.png'),f('app.js','const a="/ok.png";')]);
  assert.equal(result.missing.length,1);assert.match(result.missing[0],/bad\/a.png/);
});
test('E auto attach only one common CSS AND JS when neither is referenced',()=>{
  const result=autofix([f('index.html',good('x')),f('style.css'),f('app.js')]);assert.match(get(result),/href="style.css"/);assert.match(get(result),/src="app.js"/);
  unchanged([f('index.html',good('<script src="app.js"></script>')),f('style.css'),f('app.js')]);
  unchanged([f('index.html',good('x')),f('a.css'),f('app.js')]);
  unchanged([f('index.html',good('x')),f('style.css'),f('main.css'),f('app.js')]);
});
test('F whitespace and duplicate last wins; collision/traversal still rejected; normal names unchanged',()=>{
  const result=autofix([f(' index.html ',good('old')),f('index.html',good('new'))]);assert.equal(get(result),good('new'));assert.equal(result.fixed.length,2);
  for(const name of ['../index.html','folder/../index.html','folder/\u0000index.html'])assert.throws(()=>autofix([f(name,good('x'))]),{status:400});
  assert.throws(()=>autofix([f('index.html',good('x')),f('foo.js'),f('foo.js/a.css')]),/이름이 겹쳐요/);
  unchanged([f('index.html',good('x')),f('a.js')]);
});
test('G zip inside zip and folder zip expanded once; archive errors and combined limits maintained',()=>{
  const zip=createZip([f('inner.zip',createZip([f('index.html',good('x')),f('a.css')]))]);
  assert.equal(get(autofix([f('site.zip',zip)])),good('x'));
  assert.equal(get(autofix([f('folder/site.zip',createZip([f('index.html',good('x'))]))])),good('x'));
  for(const name of ['a.rar','a.7z','a.alz','a.egg'])assert.throws(()=>autofix([f(name)]),/zip으로 다시/);
  assert.throws(()=>autofix([f('outer.zip',createZip([f('middle.zip',zip)]))]),/여러 겹/);
  const part=Array.from({length:151},(_,i)=>f(`a${i}.css`));
  assert.throws(()=>autofix([f('one.zip',createZip(part)),f('two.zip',createZip(part))]),{status:413});
  assert.throws(()=>autofix([f('index.html',good('x')),f('a.txt',Buffer.alloc(MAX_BYTES))]),{status:413});
  unchanged([f('index.html',good('x')),f('image.png')]);
});
test('H source projects including CRA blocked; build/dist/out result preferred; plain static package harmless',()=>{
  for(const pages of [[],[f('public/index.html',good('source'))],[f('index.html',good('source'))]])assert.throws(()=>autofix([f('package.json','{}'),f('src/app.tsx'),...pages]),{message:BUILD_MESSAGE});
  for(const dir of ['dist','build','out'])assert.equal(get(autofix([f('project/package.json','{}'),f('project/src/app.tsx'),f('project/index.html',good('source')),f(`project/${dir}/index.html`,good('built'))])),good('built'));
  unchanged([f('index.html',good('x')),f('package.json','{}')]);
});
test('I pasted answer uses same pure pipeline and normal pasted HTML stays identical; notices capped',()=>{
  assert.match(get(autofix([f('index.html','설명\n```html\n<h1>붙임</h1>\n```\n끝')])),/붙임/);
  unchanged([f('index.html',good('붙임'))]);
  const result=autofix([f('index.html',good(Array.from({length:30},(_,i)=>`<img src="lost${i}.png">`).join('')))]);assert.equal(result.missing.length,8);assert.ok(result.fixed.length<=12);
});

test('E no false rewrites inside CSS strings or script markup; srcset data candidates remain intact',()=>{
  unchanged([f('index.html',good('<script>const meta="<meta charset=latin1>";</script>')),f('style.css',`a::before{content:"url(/img.png)"}/* url(/img.png) */`),f('img.png')]);
  const result=autofix([f('index.html',good('<img srcset="data:image/png;base64,AAAA 1x, IMG.PNG 2x"><img srcset="IMG.PNG,IMG.PNG 2x">')),f('img.png')]);
  assert.match(get(result),/data:image\/png;base64,AAAA 1x, img.png 2x/);assert.match(get(result),/srcset="img.png,img.png 2x"/);assert.deepEqual(result.missing,[]);
});
test('A/D stale non-UTF8 charset is corrected and valid UTF8 declaration stays identical',()=>{
  assert.match(get(autofix([f('index.html',good('hello').replace('charset="utf-8"','charset="euc-kr"'))])),/charset="utf-8"/);
  unchanged([f('index.html',good('hello'))]);
});
test('F duplicate ZIP entries use last, normalization is pure, control chars stay rejected before trim',()=>{
  const input=[f(' answer.txt ',good('same'))],before=input.map(file=>({...file,data:Buffer.from(file.data)}));
  autofix(input);assert.deepEqual(input,before);
  const result=autofix([f('dupes.zip',createZip([f('index.html',good('old')),f('index.html',good('new'))]))]);assert.equal(get(result),good('new'));assert.ok(result.fixed.some(line=>line.includes('나중')));
  for(const name of ['\nindex.html','folder/\tindex.html','folder/.. /index.html'])assert.throws(()=>autofix([f(name,good('x'))]),{status:400});
});

test('E links to a page or folder are left alone without a missing-file note', async () => {
  const { autofix } = await import('../src/autofix.js');
  const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body><a href="/">홈</a><a href="/about">소개</a><img src="none.png"></body></html>';
  const result = autofix([{ name: 'index.html', data: Buffer.from(html) }], 'page');
  assert.equal(result.files[0].data.toString(), html);
  assert.deepEqual(result.missing, ['none.png 파일을 찾지 못했어요.']);
});
