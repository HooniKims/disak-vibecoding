// Isolated in-memory PostgreSQL verification. No credentials or remote connections.
// node verify_migration.mjs <project-root> <absolute-path-to-pglite/dist/index.js>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const {PGlite}=await import(pathToFileURL(resolve(process.argv[3])).href);
const db=new PGlite();
const source=readFileSync(resolve(root,'supabase/v3-schema.sql'),'utf8');
const read=name=>readFileSync(resolve(root,'supabase/migrations',name),'utf8');
const signatures=['v3_edit_team_step(integer)','v3_is_staff(uuid)','v3_is_teacher(uuid)','v3_my_class()','v3_my_student()','v3_my_team()'];
const uid=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const rows=async sql=>(await db.query(sql)).rows;
const policies=()=>rows("select tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies order by tablename,policyname");
const contents=async()=>Promise.all(['v3_classes','v3_staff','v3_students','v3_sessions'].map(t=>rows(`select * from public.${t} order by 1`)));
async function visibility(user){
 await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`);
 try{return {staff:await rows('select user_id from public.v3_staff order by 1'),sessions:await rows('select user_id from public.v3_sessions order by 1')}}
 finally{await db.exec('reset role')}
}
async function privileges(expected){
 for(const signature of signatures){
  const [r]=await rows(`select has_function_privilege('anon','public.${signature}','execute') as anon,has_function_privilege('authenticated','public.${signature}','execute') as authenticated,has_function_privilege('service_role','public.${signature}','execute') as service`);
  assert.deepEqual(r,{anon:expected,authenticated:true,service:true});
 }
 assert.equal((await rows("select has_function_privilege('anon','public.v3_roster(text)','execute') as allowed"))[0].allowed,true);
}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create schema extensions;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth,public to anon,authenticated,service_role;
 set check_function_bodies=false;`);
 for(const table of ['v3_classes','v3_staff','v3_students','v3_sessions']){
  const statement=source.split('\n').find(line=>line.startsWith(`create table if not exists public.${table}(`));
  assert.ok(statement);await db.exec(statement);
 }
 for(const name of [...signatures.map(s=>s.split('(')[0]),'v3_roster']){
  const definitions=[...source.matchAll(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`,'g'))];
  assert.ok(definitions.length);await db.exec(definitions.at(-1)[0]);
 }
 // Actual roster SQL is loaded for ACL checks only; bcrypt/auth API are not emulated.
 for(const name of ['staff_self','sessions_read','students_read','students_staff']){
  const policy=source.split('\n').find(line=>line.startsWith(`create policy ${name} `));
  assert.ok(policy);await db.exec(policy);
 }
 await db.exec(`alter table v3_staff enable row level security;alter table v3_sessions enable row level security;alter table v3_students enable row level security;
 grant select on v3_staff,v3_sessions,v3_students to authenticated;
 insert into auth.users values('${uid(1)}'),('${uid(2)}'),('${uid(3)}'),('${uid(4)}');
 insert into v3_classes(id,label,code_hash,student_until) values('${uid(11)}','fixture A','unused','2099-01-01'),('${uid(12)}','fixture B','unused','2099-01-01');
 insert into v3_staff values('${uid(3)}','${uid(11)}','teacher'),('${uid(4)}','${uid(12)}','teacher');
 insert into v3_students values('${uid(21)}','${uid(11)}','synthetic A','1',1,'기획'),('${uid(22)}','${uid(12)}','synthetic B','1',2,'기획');
 insert into v3_sessions(user_id,student_id) values('${uid(1)}','${uid(21)}'),('${uid(2)}','${uid(22)}');`);
 const beforePolicies=await policies(), beforeData=await contents();
 const users=[uid(1),uid(2),uid(3),uid(4),uid(99),''];
 const before=[];for(const user of users)before.push(await visibility(user));
 assert.equal(before[0].sessions.length,1);assert.equal(before[2].sessions.length,1);assert.equal(before[4].sessions.length,0);
 await privileges(true);
 await db.exec(read('20261031_advisor.sql'));
 await privileges(false);
 console.log('PASS: forward SQL; anon denied on six helpers; authenticated/service_role preserved; roster anon retained');
 const afterPolicies=await policies();
 for(let i=0;i<beforePolicies.length;i++){
  const {qual:oldQual,...oldRest}=beforePolicies[i],{qual:newQual,...newRest}=afterPolicies[i];
  assert.deepEqual(newRest,oldRest);
  if(['staff_self','sessions_read'].includes(oldRest.policyname))assert.match(newQual,/SELECT auth.uid\(\)/);
  else assert.equal(newQual,oldQual);
 }
 for(let i=0;i<users.length;i++)assert.deepEqual(await visibility(users[i]),before[i]);
 assert.deepEqual(await contents(),beforeData);
 console.log('PASS: both RLS policy changes preserve visibility for two students, two teachers, outsider and no UID; table data unchanged');
 const [rpc]=await rows("select prosecdef,provolatile,proconfig from pg_proc where oid='public.v3_keepalive()'::regprocedure");
 assert.equal(rpc.prosecdef,false);assert.equal(rpc.provolatile,'s');
 await db.exec('begin read only;set local role anon;');
 assert.ok((await rows('select public.v3_keepalive() as ts'))[0].ts instanceof Date);
 await db.exec('rollback');
 await db.exec('set role anon');
 await assert.rejects(()=>db.query('select public.v3_my_class()'),/permission denied/);
 await db.exec('reset role');
 assert.deepEqual(await contents(),beforeData);
 console.log('PASS: anon keepalive runs in a read-only transaction; SECURITY INVOKER/STABLE; no data changed; direct helper execution denied');
 await db.exec(read('20261031_advisor_down.sql'));
 await privileges(true);
 assert.deepEqual(await policies(),beforePolicies);assert.deepEqual(await contents(),beforeData);
 assert.equal((await rows("select to_regprocedure('public.v3_keepalive()') as rpc"))[0].rpc,null);
 console.log('PASS: down SQL restores policy expressions/effective prior access, removes keepalive, preserves all data');
 console.log('LIMIT: fixture PostgreSQL only; no hosted Supabase/PostgREST, bcrypt roster invocation, real Auth or Cloudflare Cron execution');
}finally{await db.close()}
