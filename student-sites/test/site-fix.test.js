import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {autofix} from '../src/autofix.js';
import {prepareUpload,siteFixInput,SITE_FIX_URL} from '../src/site-fix.js';
import {createApp} from '../src/server.js';
import {extractZip} from '../src/zip.js';
const f=(name,text)=>({name,data:Buffer.from(text)});
const page='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body><h1>AI 문서</h1></body></html>';
const html=r=>r.files.find(f=>f.name==='index.html').data.toString();
test('A fenced fragment inside text keeps body with companion CSS/JS, including html.txt and extensionless',()=>{
 for(const name of ['page.txt','readme.md','page','page.html.txt']){const r=autofix([f(name,'설명이에요\n```html\n<h1>안녕</h1>\n```\n끝이에요'),f('style.css','h1{color:red}'),f('app.js','console.log(1)')]);assert.match(html(r),/<h1>안녕<\/h1>/);assert.match(html(r),/style.css/);assert.match(html(r),/app.js/);}
});
test('multiple CSS/JS fences retain every block; CSS and JS text are detected; pictures skip AI',async()=>{
 const r=autofix([f('code.md','```html\n<h1>본문</h1>\n```\n```css\nh1{color:red}\n```\n```css\nbody{margin:0}\n```\n```js\nconsole.log(1)\n```\n```js\nconsole.log(2)\n```')]);for(const text of ['본문','h1{color:red}','body{margin:0}','console.log(1)','console.log(2)'])assert.ok(html(r).includes(text));
 const text=autofix([f('style.txt','body{color:red}'),f('app.md','document.body.textContent="test"')]);assert.ok(text.files.some(f=>f.name==='style.css'));assert.ok(text.files.some(f=>f.name==='app.js'));assert.match(html(text),/style.css/);
 let called=false;const pictures=await prepareUpload([f('a.png','image')],'pictures',{uploadCode:'fixture',fetchImpl:async()=>{called=true;throw Error()}});assert.equal(called,false);assert.match(html(pictures),/<img src="a.png"/);
});
test('B markdown and build/language originals use AI and retain bytes; trim biggest input first',async()=>{
 for(const file of [f('readme.md','# 제목'),f('App.jsx','export default ()=> <h1>제목</h1>'),f('main.py','print("제목")'),f('notes','글이에요')]){
  const r=await prepareUpload([file],'test',{uploadCode:'fixture',fetchImpl:async(url,init)=>{assert.equal(url,SITE_FIX_URL);assert.equal(init.headers['X-Upload-Code'],'fixture');return Response.json({html:page})}});assert.equal(html(r),page);assert.deepEqual(r.files.find(f=>f.name===file.name).data,file.data);assert.match(r.fixed[0],/AI/);
 }
 const input=siteFixInput([f('big.txt','a'.repeat(70000)),f('small.txt','small'),f('a.png','bytes')],'test');assert.equal(input.files[0].content.length,59995);assert.equal(input.files[1].content,'small');assert.deepEqual(input.assets,['a.png']);
});
test('AI failures, missing secret, stalled fetch and invalid responses preserve existing guidance',async()=>{
 const files=[f('readme.md','# title')];for(const fetchImpl of [async()=>{throw Error('private')},async()=>new Response('',{status:503}),async()=>Response.json({html:'not html'}),async()=>Response.json({html:'<html><script src="https://bad"></script></html>'}),()=>new Promise(()=>{})]){
  await assert.rejects(prepareUpload(files,'test',{uploadCode:'fixture',fetchImpl,timeoutMs:10}),e=>e.status===400&&/HTML 파일이 없어요/.test(e.message)&&!e.message.includes('private'));
 }
 await assert.rejects(prepareUpload(files,'test'),/HTML 파일이 없어요/);
 let called=false;await assert.rejects(prepareUpload([f('../evil.py','print(1)')],'test',{uploadCode:'fixture',fetchImpl:async()=>{called=true}}),/경로/);assert.equal(called,false);
});
test('HTTP upload + code-upload both send server code, preserve originals in ZIP and serve image/text/source cases',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'autofix2-'));let calls=0;
 const app=await createApp({dataDir,config:{supabaseUrl:'https://auth.invalid',anonKey:'fixture',adminToken:'fixture',uploadCode:'fixture',allowedOrigins:[]},fetchImpl:async(url,init)=>{
  if(url===SITE_FIX_URL){calls++;assert.equal(init.headers['X-Upload-Code'],'fixture');return Response.json({html:page})}
  if(url.includes('v3_sessions'))return Response.json([{student_id:'student'}]);if(url.includes('v3_students'))return Response.json([{id:'student',class_id:'class',name:'가상'}]);return Response.json({id:'user'});
 }});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${app.server.address().port}`;
 t.after(async()=>{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(dataDir,{recursive:true,force:true})});
 const cases=[['text-case',{'page.txt':'설명\n```html\n<h1>안녕</h1>\n```','style.css':'body{color:red}','app.js':'console.log(1)'},false],['md-case',{'readme.md':'# 제목'},true],['jsx-case',{'App.jsx':'export default ()=> <h1>JSX</h1>'},false],['py-case',{'main.py':'print(1)'},false],['img-case',{'a.png':'picture'},false]];
 for(const [slug,files,student] of cases){const form=new FormData();form.append('slug',slug);for(const [name,text] of Object.entries(files))form.append('files',new Blob([text]),name);const response=await fetch(base+(student?'/_api/upload':'/_api/code-upload'),{method:'POST',headers:student?{Authorization:'Bearer fixture'}:{'X-Upload-Code':'fixture'},body:form});assert.equal(response.status,200,await response.clone().text());const result=await response.json();assert.ok(result.fixed.length);const served=await(await fetch(`${base}/${slug}/`)).text();assert.match(served,slug==='text-case'?/안녕/:slug==='img-case'?/<img/:/AI 문서/);const zip=extractZip(Buffer.from(await(await fetch(`${base}/_api/download/${slug}`)).arrayBuffer()));if(['md-case','jsx-case','py-case'].includes(slug))for(const [name,text] of Object.entries(files))assert.equal(zip.find(f=>f.name===name).data.toString(),text);
 }assert.equal(calls,3);
});

test('CSS/JS-only fenced answer keeps both kinds and every block; markdown with a picture still uses AI',async()=>{
 const r=autofix([f('answer.md','```css\nbody{color:red}\n```\n```js\nconsole.log(1)\n```\n```js\nconsole.log(2)\n```')]);assert.ok(r.files.some(f=>f.name.endsWith('.css')));assert.ok(r.files.some(f=>f.name.endsWith('.js')&&f.data.toString().includes('console.log(1)')&&f.data.toString().includes('console.log(2)')));
 let calls=0;await prepareUpload([f('readme.md','# title'),f('a.svg','<svg/>')],'test',{uploadCode:'fixture',fetchImpl:async(_url,init)=>{calls++;const input=JSON.parse(init.body);assert.deepEqual(input.assets,['a.svg']);return Response.json({html:page})}});assert.equal(calls,1);
});

test('NAS accepts Worker HTML with the exact shared DB helper, including defer, but rejects other script sources',async()=>{
 const files=[f('readme.md','# 함께쓰기')];const allowed=page.replace('</body>','<script defer src="https://alluser.kr/_db.js"></script><script>db.use("demo");</script></body>');const result=await prepareUpload(files,'demo',{uploadCode:'fixture',fetchImpl:async()=>Response.json({html:allowed})});assert.ok(html(result).includes('https://alluser.kr/_db.js'));
 await assert.rejects(prepareUpload(files,'demo',{uploadCode:'fixture',fetchImpl:async()=>Response.json({html:allowed.replace('https://alluser.kr/_db.js','https://evil.test/_db.js')})}),/HTML 파일이 없어요/);
});
