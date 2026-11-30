import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StudentSitesUpload,StudentSitesDialog,StudentSiteResult,StudentSiteUploadProgress} from '../src/v3/StudentSitesUpload';
import {StudentSitesClient,MAX_SITE_BYTES,UPLOAD_WAIT_MESSAGE,retryAfterMs,normalizeSlug,slugError,siteAddress,copySiteLink,validateSiteFiles,droppedSiteFiles,sitesMessage,type SitesClient} from '../src/v3/student-sites';

function file(name:string,path='',content='example'){
  const result=new File([content],name);
  if(path)Object.defineProperty(result,'webkitRelativePath',{value:path});
  return result;
}
const client=()=>new StudentSitesClient(undefined,async()=>'synthetic-access-token');

test('sites: slug rules match the classroom contract',()=>{
  for(const slug of ['ab','abc','my-game','a12','1ab','a'.repeat(30),'game-','Aaa','내이름'])assert.equal(slugError(slug),'');
  for(const slug of ['','a','a'.repeat(31),'-abc','a b','a/b','_api','_upload','admin','api','assets','static','www','favicon.ico','robots.txt','upload','uploads','login','logout','auth','data','sites','health','healthz','index.html'])assert.ok(slugError(slug));
});
test('sites: root and one enclosing folder work, and nested paths survive validation',()=>{
  assert.equal(validateSiteFiles([file('index.html'),file('style.css')]),'');
  assert.equal(validateSiteFiles([file('index.html','project/index.html'),file('app.js','project/js/app.js'),file('a.png','project/images/a.png')]),'');
  assert.equal(validateSiteFiles([file('site.zip')]),'');
  assert.equal(validateSiteFiles([file('index.html','project/inner/index.html')]),'');
  assert.equal(validateSiteFiles([file('Index.html')]),'');
});
test('sites: server can repair unsupported/absent index while traversal/count/bytes remain blocked',()=>{
  for(const path of ['../index.html','/index.html','x/../index.html','C:/index.html','x\\index.html','x//index.html'])assert.match(validateSiteFiles([file('index.html',path)]),/위치/);
  assert.equal(validateSiteFiles([file('index.html'),file('server.php')]),'');
  assert.equal(validateSiteFiles([file('index.html'),file('site.zip')]),'');
  assert.match(validateSiteFiles([]),/골라요/);
  assert.equal(validateSiteFiles([file('style.css')]),'');
  assert.match(validateSiteFiles(Array.from({length:301},()=>file('index.html'))),/300/);
  const big=file('site.zip');Object.defineProperty(big,'size',{value:MAX_SITE_BYTES+1});
  assert.match(validateSiteFiles([big]),/20MB/);
  assert.equal(validateSiteFiles([file('index.html'),file('index.html')]),'');
});
test('sites: upload uses multipart slug + repeated files with relative filenames and fresh Bearer token',async t=>{
  let tokenCalls=0;
  const api=new StudentSitesClient('http://localhost:8090',async()=>`synthetic-${++tokenCalls}`);
  const calls=t.mock.method(globalThis,'fetch',async(input:URL|RequestInfo,init?:RequestInit)=>{
    assert.equal(String(input),'http://localhost:8090/_api/upload');
    assert.equal(init?.method,'POST');assert.equal(init?.credentials,'omit');
    const headers=new Headers(init?.headers);
    assert.equal(headers.get('Authorization'),`Bearer synthetic-${tokenCalls}`);
    assert.equal(headers.has('Content-Type'),false); // Browser supplies the multipart boundary.
    assert.ok(init?.body instanceof FormData);
    assert.equal(init.body.get('slug'),'my-game');
    const files=init.body.getAll('files') as File[];
    assert.deepEqual(files.map(f=>f.name),['game/index.html','game/js/app.js']);
    assert.equal(await files[1].text(),'console.log("example")');
    return Response.json({url:'https://alluser.kr/my-game/'});
  });
  const files=[file('index.html','game/index.html'),file('app.js','game/js/app.js','console.log("example")')];
  assert.deepEqual(await api.upload('my-game',files),{slug:'my-game',url:'https://alluser.kr/my-game/'});
  await api.upload('my-game',files);assert.equal(calls.mock.callCount(),2);assert.equal(tokenCalls,2);
});
test('sites: me restores the owned address; check uses the same authenticated API origin',async t=>{
  let owned=false;
  t.mock.method(globalThis,'fetch',async(input:URL|RequestInfo,init?:RequestInit)=>{
    assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer synthetic-access-token');
    assert.equal(init?.method,'GET');assert.equal(init?.credentials,'omit');
    if(String(input).endsWith('/_api/me'))return Response.json(owned?{slug:'my-game',url:'https://alluser.kr/my-game/'}:null);
    assert.equal(String(input),'https://alluser.kr/_api/check?slug=my-game');
    return Response.json({available:!owned});
  });
  const api=client();assert.equal(await api.me(),null);assert.equal(await api.check('my-game'),true);
  owned=true;assert.deepEqual(await api.me(),{slug:'my-game',url:'https://alluser.kr/my-game/'});assert.equal(await api.check('my-game'),false);
});
test('sites: missing login and invalid inputs cannot send an upload',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>{throw Error('must not request')});
  await assert.rejects(new StudentSitesClient(undefined,async()=>null).me(),/수업 로그인/);
  await assert.rejects(client().upload('a',[file('index.html')]),/2~20/);
  await assert.rejects(client().upload('good-name',[]),/골라요/);
  await assert.rejects(client().check('admin'),/다른 주소/);
  assert.equal(calls.mock.callCount(),0);
});
test('sites: zip is sent as one file, without pretending to validate its expanded contents',async t=>{
  t.mock.method(globalThis,'fetch',async(_input:URL|RequestInfo,init?:RequestInit)=>{
    const files=(init?.body as FormData).getAll('files') as File[];
    assert.equal(files.length,1);assert.equal(files[0].name,'website.zip');
    return Response.json({url:'https://alluser.kr/my-game/'});
  });
  assert.equal((await client().upload('my-game',[file('website.zip')])).slug,'my-game');
});
test('sites: errors explain the next student action and never expose raw diagnostics',async t=>{
  const cases:[number,string,RegExp][]=[[401,'private-token',/수업 로그인/],[409,'private-token',/다른 이름/],[413,'private-token',/20MB/],[429,'private-token',/1분/],[400,'missing index.html private-token',/index.html/],[400,'invalid zip private-token',/다시 압축/],[503,'private-token',/선생님/]];
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({}, {status:400}));
  for(const [status,message,expected] of cases){
    mock.mock.mockImplementation(async()=>Response.json({error:message},{status,headers:{'Retry-After':'0'}}));
    await assert.rejects(client().upload('my-game',[file('index.html')]),e=>{
      const text=sitesMessage(e);assert.match(text,expected);assert.ok(!text.includes('private-token'));return true;
    });
  }
  mock.mock.mockImplementation(async()=>{throw Error('private-token')});
  await assert.rejects(client().me(),e=>{assert.match(sitesMessage(e),/연결/);assert.doesNotMatch(sitesMessage(e),/private-token/);return true});
});
test('sites: malformed responses and untrusted result URLs are never offered as links',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response('<html>proxy error</html>'));
  await assert.rejects(client().me(),/확인하지 못했어요/);
  mock.mock.mockImplementation(async()=>Response.json({url:'javascript:alert(1)'}));
  await assert.rejects(client().upload('my-game',[file('index.html')]),/확인하지 못했어요/);
  for(const url of ['https://evil.example/my-game/','https://alluser.kr/other-game/','https://alluser.kr/my-game/?token=bad']){
    mock.mock.mockImplementation(async()=>Response.json({url}));
    await assert.rejects(client().upload('my-game',[file('index.html')]),/확인하지 못했어요/);
  }
  mock.mock.mockImplementation(async()=>Response.json({available:'true'}));
  await assert.rejects(client().check('my-game'),/확인하지 못했어요/);
});
test('sites: an obsolete availability request can be aborted without a student-facing error',async t=>{
  t.mock.method(globalThis,'fetch',async(_input:URL|RequestInfo,init?:RequestInit)=>new Promise<Response>((_resolve,reject)=>{
    init?.signal?.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});
  }));
  const controller=new AbortController();const request=client().check('my-game',controller.signal);
  await Promise.resolve();controller.abort();
  await assert.rejects(request,{name:'AbortError'});
});
test('sites: the closed widget adds only one button and makes no API calls',()=>{
  const never=async()=>{throw Error('must not request during render')};
  const api:SitesClient={me:never,check:never,upload:never};
  const html=renderToStaticMarkup(createElement(StudentSitesUpload,{client:api}));
  assert.equal(html,'<button type="button">내 웹페이지 올리기</button>');
  const loading=renderToStaticMarkup(createElement(StudentSitesDialog,{client:api,onDismiss:()=>{}}));
  assert.match(loading,/aria-labelledby/);assert.match(loading,/전에 올린 웹페이지/);
  assert.doesNotMatch(loading,/type="submit"/);
});

test('sites: Korean normalization and character boundaries match the server contract',()=>{
  for(const slug of ['민수의게임','가나','한글-my-game1','가'.repeat(20),'각'.repeat(20).normalize('NFD'),'  민수의GAME  '.normalize('NFD')])assert.equal(slugError(slug),'');
  assert.equal(normalizeSlug('  민수의GAME  '.normalize('NFD')),'민수의game');
  assert.equal(normalizeSlug(' MY-GAME '),'my-game');
  assert.equal(siteAddress(' 민수의게임 '.normalize('NFD')),'https://alluser.kr/민수의게임/');
  for(const slug of ['가','가'.repeat(21),'가'+'a'.repeat(20),'민수 게임','민수\t게임','ㄱㄴ','ㅏㅓ','ᄀᄂ','민수😀','민수!','-민수','민수-','a-',' ADMIN '])assert.ok(slugError(slug),slug);
});

test('sites: Korean check encodes NFC while upload/me preserve the readable canonical URL',async t=>{
  const slug='민수의game';
  const url=`https://alluser.kr/${slug}/`;
  const nfd='  민수의GAME  '.normalize('NFD');
  t.mock.method(globalThis,'fetch',async(input:URL|RequestInfo,init?:RequestInit)=>{
    if(String(input).endsWith('/_api/me'))return Response.json({slug,url});
    if(init?.method==='POST'){
      assert.equal((init.body as FormData).get('slug'),slug);
      return Response.json({url});
    }
    assert.equal(String(input),`https://alluser.kr/_api/check?slug=${encodeURIComponent(slug)}`);
    return Response.json({available:true});
  });
  const api=client();
  assert.equal(await api.check(nfd),true);
  assert.deepEqual(await api.upload(nfd,[file('index.html')]),{slug,url});
  assert.deepEqual(await api.me(),{slug,url});
});

test('sites: Korean responses still reject a different name, origin or encoded URL contract',async t=>{
  const slug='민수의게임';
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({}));
  for(const url of [`https://evil.example/${slug}/`,'https://alluser.kr/다른이름/',`https://alluser.kr/${encodeURIComponent(slug)}/`,`https://alluser.kr/${slug.normalize('NFD')}/`]){
    mock.mock.mockImplementation(async()=>Response.json({slug,url}));
    await assert.rejects(client().upload(slug,[file('index.html')]),/확인하지 못했어요/);
    await assert.rejects(client().me(),/확인하지 못했어요/);
  }
});

test('sites: success and existing-site panels show a copy button alongside readable Korean link and open action',()=>{
  const site={slug:'민수의게임',url:'https://alluser.kr/민수의게임/'};
  for(const published of [true,false]){
    const html=renderToStaticMarkup(createElement(StudentSiteResult,{site,published}));
    assert.match(html,/>링크 복사<\/button>/);
    assert.match(html,/새로 올린 페이지 열기/);
    assert.match(html,/href="https:\/\/alluser.kr\/[^"?]+\/?\?v=\d+"/);
    assert.match(html,/href="https:\/\/alluser.kr\/민수의게임\/"/);
    assert.match(html,/>https:\/\/alluser.kr\/민수의게임\/<\/a>/);
    assert.match(html,/aria-live="polite"/);
  }
});

function selectionFixture(){
  const calls:{selected:unknown;ranges:unknown[];cleared:number}={selected:null,ranges:[],cleared:0};
  const range={selectNodeContents:(node:unknown)=>{calls.selected=node}};
  const selection={removeAllRanges:()=>{calls.cleared++},addRange:(range:unknown)=>{calls.ranges.push(range)}};
  const link={ownerDocument:{getSelection:()=>selection,createRange:()=>range}} as unknown as HTMLElement;
  return {calls,link,range};
}
test('sites: clipboard writes the human-readable Korean URL without encoding',async t=>{
  let copied='';
  t.mock.getter(globalThis,'navigator',()=>({clipboard:{writeText:async(text:string)=>{copied=text}}} as Navigator));
  const {calls,link}=selectionFixture();
  const url='https://alluser.kr/민수의게임/';
  assert.equal(await copySiteLink(url,link),true);
  assert.equal(copied,url);
  assert.equal(calls.selected,null);
});
test('sites: denied or missing clipboard selects the visible full link for manual copying',async t=>{
  const mock=t.mock.getter(globalThis,'navigator',()=>({clipboard:{writeText:async()=>{throw new Error('permission denied')}}} as unknown as Navigator));
  for(const missing of [false,true]){
    if(missing)mock.mock.mockImplementation(()=>({} as Navigator));
    const {calls,link,range}=selectionFixture();
    assert.equal(await copySiteLink('https://alluser.kr/민수의게임/',link),false);
    assert.equal(calls.selected,link);
    assert.equal(calls.cleared,1);
    assert.deepEqual(calls.ranges,[range]);
  }
});

test('sites: Retry-After accepts seconds/date and defaults absent or invalid values to three seconds',()=>{
  const now=Date.parse('2026-11-02T00:00:00Z');
  assert.equal(retryAfterMs('2',now),2000);
  assert.equal(retryAfterMs('0',now),0);
  assert.equal(retryAfterMs('Mon, 02 Nov 2026 00:00:05 GMT',now),5000);
  assert.equal(retryAfterMs('Mon, 02 Nov 2026 00:00:00 GMT',now+1000),0);
  for(const value of [null,'','not-a-date','-1','0.5','999999999999999999999'])assert.equal(retryAfterMs(value,now),3000);
});

test('sites: 503 retries after Retry-After with fresh authentication and identical Korean multipart files',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let tokens=0;
  const api=new StudentSitesClient(undefined,async()=>`token-${++tokens}`);
  let notify!:()=>void;
  const waiting=new Promise<void>(resolve=>{notify=resolve});
  const states:boolean[]=[];
  let attempts=0;
  t.mock.method(globalThis,'fetch',async(_input:URL|RequestInfo,init?:RequestInit)=>{
    attempts++;
    assert.equal(new Headers(init?.headers).get('Authorization'),`Bearer token-${attempts}`);
    const body=init?.body as FormData;
    assert.equal(body.get('slug'),'민수의게임');
    const files=body.getAll('files') as File[];
    assert.deepEqual(files.map(file=>file.name),['game/index.html','game/app.js']);
    assert.equal(await files[1].text(),'same content');
    return attempts===1?Response.json({error:'busy'},{status:503,headers:{'Retry-After':'2'}}):Response.json({url:'https://alluser.kr/민수의게임/'});
  });
  const result=api.upload('민수의게임',[file('index.html','game/index.html'),file('app.js','game/app.js','same content')],value=>{states.push(value);if(value)notify()});
  await waiting;
  t.mock.timers.tick(1999);assert.equal(attempts,1);
  t.mock.timers.tick(1);
  assert.deepEqual(await result,{slug:'민수의게임',url:'https://alluser.kr/민수의게임/'});
  assert.equal(attempts,2);assert.equal(tokens,2);
  assert.equal(states[0],true);assert.equal(states.at(-1),false);
});

test('sites: proxy HTML 503 without Retry-After waits three seconds before automatic retry',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let notify!:()=>void;
  const waiting=new Promise<void>(resolve=>{notify=resolve});
  let attempts=0;
  t.mock.method(globalThis,'fetch',async()=>++attempts===1?new Response('<html>busy</html>',{status:503}):Response.json({url:'https://alluser.kr/my-game/'}));
  const result=client().upload('my-game',[file('index.html')],value=>{if(value)notify()});
  await waiting;
  t.mock.timers.tick(2999);assert.equal(attempts,1);
  t.mock.timers.tick(1);
  await result;assert.equal(attempts,2);
});

test('sites: persistent 503 stops after three retries and restores waiting state',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({error:'busy'},{status:503,headers:{'Retry-After':'0'}}));
  const states:boolean[]=[];
  await assert.rejects(client().upload('my-game',[file('index.html')],value=>states.push(value)),/선생님/);
  assert.equal(mock.mock.callCount(),4);
  assert.equal(states.filter(Boolean).length,3);
  assert.equal(states.at(-1),false);
});

test('sites: other errors and me/check 503 never trigger automatic upload retries',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({error:'error'},{status:400}));
  for(const status of [400,401,409,413,429,500]){
    mock.mock.resetCalls();
    mock.mock.mockImplementation(async()=>Response.json({error:'error'},{status}));
    await assert.rejects(client().upload('my-game',[file('index.html')]));
    assert.equal(mock.mock.callCount(),1);
  }
  mock.mock.resetCalls();
  mock.mock.mockImplementation(async()=>Response.json({error:'busy'},{status:503}));
  await assert.rejects(client().me());await assert.rejects(client().check('my-game'));
  assert.equal(mock.mock.callCount(),2);
});

test('sites: upload request survives ninety seconds in the server queue',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let began!:()=>void,respond!:(response:Response)=>void;
  let signal:AbortSignal|undefined|null;
  const started=new Promise<void>(resolve=>{began=resolve});
  t.mock.method(globalThis,'fetch',async(_input:URL|RequestInfo,init?:RequestInit)=>{
    signal=init?.signal;began();
    return new Promise<Response>(resolve=>{respond=resolve});
  });
  const result=client().upload('my-game',[file('index.html')]);
  await started;
  t.mock.timers.tick(90_001);
  assert.equal(signal?.aborted,false);
  respond(Response.json({url:'https://alluser.kr/my-game/'}));
  assert.equal((await result).slug,'my-game');
});

test('sites: automatic retry waiting message is rendered as an accessible status',()=>{
  const html=renderToStaticMarkup(createElement(StudentSiteUploadProgress,{waiting:true}));
  assert.equal(html,`<p role="status">${UPLOAD_WAIT_MESSAGE}</p>`);
});

test('sites: repaired notices survive upload response and render safely only on success',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({url:'https://alluser.kr/my-game/',fixed:['첫 화면을 만들었어요.',4,'<script>bad</script>'],missing:['photo.png 파일을 찾지 못했어요.']}));
  const site=await client().upload('my-game',[file('style.css'),file('app.js')]);
  assert.deepEqual(site.fixed,['첫 화면을 만들었어요.','<script>bad</script>']);assert.equal(site.missing?.length,1);
  const html=renderToStaticMarkup(createElement(StudentSiteResult,{site,published:true}));
  assert.match(html,/자동으로 고친 것/);assert.match(html,/찾지 못한 파일/);assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(StudentSiteResult,{site,published:false})),/자동으로 고친 것|찾지 못한 파일/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(StudentSiteResult,{site:{slug:site.slug,url:site.url,fixed:[],missing:[]},published:true})),/자동으로 고친 것|찾지 못한 파일/);
});
test('sites: dropped nested folders read every batch, empty folders and mixed loose files survive',async()=>{
  const entry=(name:string)=>({isFile:true,isDirectory:false,fullPath:'/'+name,file:(done:(file:File)=>void)=>done(file(name.split('/').at(-1)!))});
  const dir=(batches:unknown[][])=>({isFile:false,isDirectory:true,createReader:()=>{let i=0;return {readEntries:(done:(entries:unknown[])=>void)=>done(batches[i++]||[])}}});
  const folder=dir([[entry('site/index.html')],[dir([[entry('site/nested/app.js')]])],[dir([])]]);
  const loose=file('extra.css');
  const transfer={items:[{kind:'file',webkitGetAsEntry:()=>folder,getAsFile:()=>null},{kind:'file',webkitGetAsEntry:()=>null,getAsFile:()=>loose}],files:[]} as unknown as DataTransfer;
  const found=await droppedSiteFiles(transfer);
  assert.deepEqual(found.map(f=>f.webkitRelativePath),['site/index.html','site/nested/app.js','extra.css']);
  assert.equal(await found[1].text(),'example');
  assert.deepEqual(await droppedSiteFiles({items:[{kind:'file',webkitGetAsEntry:()=>dir([]),getAsFile:()=>null}],files:[]} as unknown as DataTransfer),[]);
});
