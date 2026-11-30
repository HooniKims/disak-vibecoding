import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,writeFile,copyFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../../student-sites/src/server.js';
const here=path.dirname(fileURLToPath(import.meta.url)),dataDir=await mkdtemp(path.join(os.tmpdir(),'autofix2-local-'));
const cases={a:{'page.txt':'설명 글이에요.\n```html\n<h1>안녕</h1><p>본문이 그대로 보여요.</p>\n```\n끝이에요.','style.css':'body{font:24px sans-serif;background:#edf6ee;padding:48px}h1{color:#245536}','app.js':'document.body.dataset.ready="yes";'},b:{'readme.md':'# 준비물 안내\n\n필통과 공책을 챙겨요.'},jsx:{'App.jsx':'export default function App(){ return <h1>우리 반 준비물</h1> }'},python:{'main.py':'print("오늘의 준비물")'}};
for(const [key,files] of Object.entries(cases)){await mkdir(path.join(here,'fixtures',key),{recursive:true});for(const [name,text] of Object.entries(files))await writeFile(path.join(here,'fixtures',key,name),text)}
await mkdir(path.join(here,'fixtures','image'),{recursive:true});await copyFile(path.join(here,'../../happy-ai-platform/public/deck/sample-school.png'),path.join(here,'fixtures/image/picture.png'));
const calls=[];const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fake=http.createServer(async(req,res)=>{let raw='';for await(const part of req)raw+=part;const input=JSON.parse(raw);calls.push({slug:input.slug,files:input.files.map(f=>f.name),assets:input.assets});await writeFile(path.join(here,'local-ai-calls.json'),JSON.stringify(calls,null,2));const title=input.files[0].name.endsWith('.md')?'준비물 안내':input.files[0].name.endsWith('.jsx')?'우리 반 준비물':'오늘의 준비물';const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font:24px sans-serif;background:#edf6ee;padding:48px}pre{white-space:pre-wrap;background:white;padding:24px;border-radius:16px}h1{color:#245536}</style></head><body><h1>${title}</h1><p>로컬 가짜 AI 응답으로 업로드 경로를 확인해요.</p><pre>${esc(input.files.map(f=>f.content).join('\n'))}</pre></body></html>`;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({html}))});
await new Promise(r=>fake.listen(8098,'127.0.0.1',r));
const app=await createApp({dataDir,config:{supabaseUrl:'https://auth.invalid',anonKey:'fixture',adminToken:'fixture',uploadCode:'fixture',allowedOrigins:[]},fetchImpl:async(url,init)=>{if(url==='https://hy.alluser.kr/api/site-fix')return fetch('http://127.0.0.1:8098/',init);throw Error('Unexpected network request')}});
await new Promise(r=>app.server.listen(8097,'127.0.0.1',r));console.log('Local fixture ready on 8097; fake AI on 8098.');
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{app.server.close();fake.close();process.exit(0)});
