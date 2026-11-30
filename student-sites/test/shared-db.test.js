import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createApp} from '../src/server.js';
import {createSharedDb,VALUE_LIMIT} from '../src/shared-db.js';
import {autofix} from '../src/autofix.js';
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'shared-db-'));let clock=0;const app=await createApp({dataDir:dir,now:()=>clock,config:{supabaseUrl:'https://auth.invalid',anonKey:'fixture',adminToken:'fixture',allowedOrigins:[]}});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${app.server.address().port}`;t.after(async()=>{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await fs.rm(dir,{recursive:true,force:true})});return {...app,dir,base,tick:()=>clock+=60000,call:(url,method='GET',value,extra={})=>fetch(base+url,{method,headers:{'Content-Type':'application/json',...extra},body:value===undefined?undefined:JSON.stringify(value)})}}
test('shared DB all verbs, open CORS, server metadata, durable JSON and no HTML responses',async t=>{
 const {call,dir}=await fixture(t),root='/_api/db/new-site';assert.deepEqual(await(await call(root)).json(),{});assert.equal(await(await call(root+'/missing')).json(),null);
 const pre=await call(root,'OPTIONS',undefined,{Origin:'null'});assert.equal(pre.headers.get('access-control-allow-origin'),'*');assert.equal(pre.headers.get('access-control-allow-credentials'),null);
 const put=await call(root+'/settings','PUT',{color:'red'});assert.equal(put.status,200);assert.deepEqual(await put.json(),{color:'red'});assert.equal(put.headers.get('content-type'),'application/json; charset=utf-8');assert.equal(put.headers.get('x-content-type-options'),'nosniff');assert.equal(put.headers.get('cache-control'),'no-store');
 const item=await(await call(root+'/'+encodeURIComponent('글'),'POST',{text:'<script>alert(1)</script>',id:'bad',at:'bad'})).json();assert.notEqual(item.id,'bad');assert.ok(Number.isFinite(Date.parse(item.at)));assert.deepEqual(await(await call(root+'/글')).json(),[item]);
 const edited=await(await call(root+'/글/'+item.id,'PATCH',{likes:3,id:'replace',at:'replace'})).json();assert.equal(edited.likes,3);assert.equal(edited.id,item.id);assert.equal(edited.at,item.at);
 assert.equal((await call(root+'/settings','POST',{})).status,400);await call(root+'/nil','PUT',null);assert.equal((await call(root+'/nil','POST',{})).status,400);
 await call(root+'/글/'+item.id,'DELETE');assert.deepEqual(await(await call(root+'/글')).json(),[]);await call(root+'/settings','DELETE');assert.equal(await(await call(root+'/settings')).json(),null);
 const reopened=await createSharedDb(dir);assert.deepEqual(await reopened.get('new-site','글'),[]);
});
test('20 concurrent additions lose no items and admin deletion removes only the intended store',async t=>{
 const {call,store}=await fixture(t);await Promise.all(Array.from({length:20},(_,n)=>call('/_api/db/demo/posts','POST',{n})));const list=await(await call('/_api/db/demo/posts')).json();assert.equal(list.length,20);assert.equal(new Set(list.map(x=>x.n)).size,20);
 assert.equal((await call('/_api/db-admin')).status,401);const stats=await(await call('/_api/db-admin','GET',undefined,{'X-Admin-Token':'fixture'})).json();assert.equal(stats[0].items,20);assert.ok(stats[0].bytes>0);
 await call('/_api/db/keep/settings','PUT',1);await call('/_api/db-admin/demo','DELETE',undefined,{'X-Admin-Token':'fixture'});assert.deepEqual(await(await call('/_api/db/demo')).json(),{});assert.equal(await(await call('/_api/db/keep/settings')).json(),1);
 await store.publish('demo',{key:'fixture',student:true},[{name:'index.html',data:Buffer.from('<h1>test</h1>')}]);await call('/_api/db/demo/posts','POST',{text:'erase'});assert.equal((await call('/_api/sites/demo','DELETE',undefined,{'X-Admin-Token':'fixture'})).status,204);assert.deepEqual(await(await call('/_api/db/demo')).json(),{});
});
test('store bounds: 500 recent items, 100 keys, 20KB values, 1MB total; failures leave file unchanged',async t=>{
 const {dir}=await fixture(t),db=await createSharedDb(dir);for(let n=0;n<502;n++)await db.mutate('list-test','posts','POST',{n});const list=await db.get('list-test','posts');assert.equal(list.length,500);assert.equal(list[0].n,2);assert.equal(list.at(-1).n,501);
 for(let n=0;n<100;n++)await db.mutate('keys-test','k'+n,'PUT',n);await assert.rejects(db.mutate('keys-test','extra','PUT',1),{status:413});assert.equal(Object.keys(await db.get('keys-test')).length,100);
 await assert.rejects(db.mutate('big-test','value','PUT','a'.repeat(VALUE_LIMIT)),{status:413});let count=0;for(;count<100;count++){try{await db.mutate('total-test','k'+count,'PUT','a'.repeat(20000))}catch(e){assert.equal(e.status,413);break}}assert.ok(count>40&&count<60);assert.equal(Object.keys(await db.get('total-test')).length,count);
});
test('bad keys, prototype pollution, malformed paths/body and rate limit are rejected',async t=>{
 const {call,base,tick}=await fixture(t);
 for(const route of ['/_api/db/upload/x','/_api/db/bad%2Fslug/x','/_api/db/demo/__proto__','/_api/db/demo/constructor','/_api/db/demo/a%2Fb','/_api/db/demo/%00','/_api/db/demo/'+('a'.repeat(41))])assert.equal((await call(route,'PUT',{})).status,400,route);
 const malformed=await fetch(base+'/_api/db/demo/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"__proto__":{"polluted":true}}'});assert.equal(malformed.status,400);assert.equal({}.polluted,undefined);
 assert.equal((await fetch(base+'/_api/db/demo/x',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{'})).status,400);
 assert.equal((await call('/_api/db/demo/x','PUT','a'.repeat(21000))).status,413);
 tick();for(let n=0;n<240;n++)assert.equal((await call('/_api/db/rate')).status,200);assert.equal((await call('/_api/db/rate')).status,429);tick();assert.equal((await call('/_api/db/rate')).status,200);
});
test('db helper download and browser functions use script origin, explicit slug, polling and unsubscribe',async t=>{
 const {call}=await fixture(t),res=await call('/_db.js');assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/javascript/);const script=await res.text();const requests=[],timers=[],errors=[];let data=null;const context={window:{},document:{currentScript:{src:'https://alluser.kr/_db.js'}},location:{origin:'https://preview.test',href:'https://preview.test/',pathname:'/'},URL,console:{error:m=>errors.push(m)},setInterval:(fn,ms)=>{assert.equal(ms,3000);timers.push(fn);return 1},clearInterval:()=>timers.pop(),fetch:async(url,init)=>{requests.push({url,init});return {ok:true,json:async()=>data}}};vm.runInNewContext(script,context);const db=context.window.db;await assert.rejects(db.list('글'),/주소 이름/);assert.ok(errors.length);db.use('시험');await db.add('글',{내용:'안녕'});assert.equal(requests[0].url,'https://alluser.kr/_api/db/%EC%8B%9C%ED%97%98/%EA%B8%80');assert.equal(requests[0].init.credentials,'omit');assert.deepEqual(Array.from(await db.list('글')),[]);
 const changes=[];const stop=db.watch('글',x=>changes.push(x));await new Promise(r=>setImmediate(r));await timers[0]();assert.equal(changes.length,1);data=[{id:'one'}];await timers[0]();assert.equal(changes.length,2);stop();assert.equal(timers.length,0);
 const auto={...context,window:{},location:{origin:'https://alluser.kr',href:'https://alluser.kr/my-site/',pathname:'/my-site/'}};vm.runInNewContext(script,auto);await auto.window.db.get('x');assert.ok(requests.at(-1).url.includes('/my-site/x'));
});
test('autofix leaves shared-store helper and API references unchanged without missing warnings',()=>{const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body><script src="/_db.js"></script><script src="https://alluser.kr/_db.js"></script><a href="/_api/db/demo/posts">자료</a></body></html>';const result=autofix([{name:'index.html',data:Buffer.from(html)}]);assert.equal(result.files[0].data.toString(),html);assert.deepEqual(result.fixed,[]);assert.deepEqual(result.missing,[])});
