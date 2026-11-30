import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../src/server.js';
import {siteTitle,notifySitePublished,SITE_PUBLISHED_URL} from '../src/site-notify.js';
const files = html => [{name:'index.html',data:Buffer.from(html)}];
test('title decodes entities, removes tags, normalizes space and limits Unicode characters',()=>{
 assert.equal(siteTitle(files('<title> 냉쿡 &amp; &#54620; &#x1f600; &copy; &mdash; <b>맛</b> &lt;i&gt;집&lt;/i&gt; </title>')),'냉쿡 & 한 😀 © — 맛 집');
 assert.equal(siteTitle(files('<h1>no title</h1>')),'');
 assert.equal(siteTitle(files('<!-- <title>fake</title> --><script>"<title>fake</title>"</script><TITLE>진짜</TITLE>')),'진짜');
 assert.equal(siteTitle(files('<title>'+'😀'.repeat(90)+'</title>')),'😀'.repeat(80));
 assert.equal(siteTitle([]),'');
 assert.equal(siteTitle(files('<title>&#99999999;</title>')),'�');
});
test('deadline aborts even an injected fetch that ignores abort; absent code skips fetch',async()=>{
 let signal,calls=0;
 const fetchImpl=(_url,init)=>{calls++;signal=init.signal;return new Promise(()=>{})};
 await notifySitePublished({files:[]},{fetchImpl});assert.equal(calls,0);
 const keepAlive=setTimeout(()=>{},1000);
 try {await notifySitePublished({files:[]},{uploadCode:'test-code',fetchImpl,timeoutMs:20});assert.equal(signal.aborted,true);}finally{clearTimeout(keepAlive)}
});
async function fixture(t,{worker,uploadCode='test-code',legacy=false}={}){
 const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'notify-test-'));
 const calls=[];
 const fetchImpl=(url,init)=>{
  if(url===SITE_PUBLISHED_URL){calls.push({url,init});return worker?worker(url,init):Promise.resolve(Response.json({ok:true}));}
  return Promise.resolve(Response.json(url.includes('v3_sessions')?(legacy?[]:[{student_id:'verified-student'}]):url.includes('v3_students')?[{id:'verified-student',class_id:'class',name:'학생'}]:{id:'auth-user'}));
 };
 const app=await createApp({dataDir,config:{supabaseUrl:'https://auth.invalid',anonKey:'anon',adminToken:'admin',uploadCode,allowedOrigins:[]},fetchImpl,now:()=>Date.parse('2026-11-14T01:02:03Z')});
 if(legacy) await app.store.publish('냉쿡','auth-user',files('<title>기존</title>'));
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 t.after(async()=>{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await fs.rm(dataDir,{recursive:true,force:true})});
 return {calls,upload:async(codeMode=false,bad=false)=>{
  const body=new FormData();body.append('slug','냉쿡');body.append('files',new Blob([bad?'bad':'<title>냉쿡 &amp; 우리</title><h1>hello</h1>']),bad?'bad.php':'index.html');
  return fetch(`http://127.0.0.1:${app.server.address().port}/_api/${codeMode?'code-upload':'upload'}`,{method:'POST',headers:codeMode?{'X-Upload-Code':'test-code'}:{Authorization:'Bearer test-token'},body,signal:AbortSignal.timeout(1500)});
 }};
}
for(const codeMode of [false,true]){
 test(`${codeMode?'code':'account'} upload sends exact notification after publishing`,async t=>{
  const f=await fixture(t);const r=await f.upload(codeMode);assert.equal(r.status,200);const result=await r.json();assert.equal(result.url,'https://alluser.kr/냉쿡/');
  assert.equal(f.calls.length,1);const {url,init}=f.calls[0];assert.equal(url,SITE_PUBLISHED_URL);assert.equal(init.method,'POST');assert.deepEqual(init.headers,{'Content-Type':'application/json','X-Upload-Code':'test-code'});assert.equal(init.redirect,'error');
  assert.deepEqual(JSON.parse(init.body),{slug:'냉쿡',url:result.url,title:'냉쿡 & 우리',studentId:codeMode?null:'verified-student',at:'2026-11-14T01:02:03.000Z'});
 });
 for(const failure of ['dead','slow','http-error'])test(`${codeMode?'code':'account'} upload succeeds when Worker is ${failure}`,async t=>{
  let release;
  const f=await fixture(t,{worker:()=>{if(failure==='dead')throw Error('private');if(failure==='http-error')return Promise.resolve(new Response('',{status:500}));return new Promise(r=>{release=r})}});
  try{const r=await f.upload(codeMode);assert.equal(r.status,200);assert.equal((await r.json()).url,'https://alluser.kr/냉쿡/');assert.equal(f.calls.length,1);}finally{release?.(Response.json({ok:true}))}
 });
 test(`${codeMode?'code':'account'} rejected upload never notifies`,async t=>{const f=await fixture(t);assert.equal((await f.upload(codeMode,true)).status,400);assert.equal(f.calls.length,0)});
}
test('no configured code: account upload succeeds without notification and code upload is rejected',async t=>{const f=await fixture(t,{uploadCode:null});assert.equal((await f.upload()).status,200);assert.equal(f.calls.length,0);assert.notEqual((await f.upload(true)).status,200);assert.equal(f.calls.length,0)});
test('legacy authenticated upload never treats auth user ID as student ID',async t=>{const f=await fixture(t,{legacy:true});assert.equal((await f.upload()).status,200);assert.equal(JSON.parse(f.calls[0].init.body).studentId,null)});
