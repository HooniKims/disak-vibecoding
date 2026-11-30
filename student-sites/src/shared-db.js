import * as fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {HttpError,validateSlug} from './validation.js';
export const DB_LIMIT=1024*1024,VALUE_LIMIT=20*1024;
const forbidden=new Set(['__proto__','prototype','constructor']);
export function dbKey(key){if(typeof key!=='string'||!(/^[가-힣a-zA-Z0-9_-]{1,40}$/u.test(key))||forbidden.has(key))throw new HttpError(400,'저장할 이름은 한글·영문·숫자·-·_로 1~40자 안에 써요.');return key}
export function checkValue(value,depth=0){if(depth>40)throw new HttpError(400,'저장할 내용을 조금 단순하게 줄여요.');if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){if(forbidden.has(key))throw new HttpError(400,'저장할 내용의 이름을 확인해요.');checkValue(child,depth+1)}}
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export async function readDbBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new HttpError(415,'저장할 내용은 JSON으로 보내요.');
 if(Number(req.headers['content-length'])>VALUE_LIMIT)throw new HttpError(413,'한 번에 저장할 내용은 20KB까지예요.');
 let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>VALUE_LIMIT)throw new HttpError(413,'한 번에 저장할 내용은 20KB까지예요.');parts.push(chunk)}
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)))}catch{throw new HttpError(400,'JSON 내용을 확인해요.')}checkValue(value);return value;
}
export async function createSharedDb(dataDir){
 const root=path.join(dataDir,'_store');await fs.mkdir(root,{recursive:true});const queues=new Map();
 function ordered(slug,fn){const before=queues.get(slug)||Promise.resolve();const run=before.catch(()=>{}).then(fn);queues.set(slug,run);return run.finally(()=>{if(queues.get(slug)===run)queues.delete(slug)})}
 const location=slug=>path.join(root,validateSlug(slug)+'.json');
 async function read(slug){try{const value=JSON.parse(await fs.readFile(location(slug),'utf8'));if(!plain(value))throw Error('Invalid store');return Object.assign(Object.create(null),value)}catch(error){if(error.code==='ENOENT')return Object.create(null);throw error}}
 async function write(slug,db){if(Object.keys(db).length>100)throw new HttpError(413,'저장할 이름은 100개까지예요.');if(bytes(db)>DB_LIMIT)throw new HttpError(413,'이 주소의 저장소는 1MB까지예요. 오래된 내용을 지워요.');const target=location(slug),temp=target+'.'+randomBytes(12).toString('hex')+'.tmp';try{await fs.writeFile(temp,JSON.stringify(db),{flag:'wx',mode:0o600});await fs.rename(temp,target)}finally{await fs.rm(temp,{force:true})}}
 return {
  async get(slug,key){slug=validateSlug(slug);if(key!==undefined)dbKey(key);return ordered(slug,async()=>{const db=await read(slug);return key===undefined?db:db[key]??null})},
  async mutate(slug,key,method,value,id){slug=validateSlug(slug);dbKey(key);if(id!==undefined&&!/^[a-zA-Z0-9_-]{1,40}$/.test(id))throw new HttpError(400,'항목 번호를 확인해요.');if(['PUT','POST','PATCH'].includes(method)){checkValue(value);if(bytes(value)>VALUE_LIMIT)throw new HttpError(413,'한 번에 저장할 내용은 20KB까지예요.')}
   return ordered(slug,async()=>{const db=await read(slug);let result=null;
    if(method==='PUT'){if(Array.isArray(value)&&value.length>500)value=value.slice(-500);db[key]=value;result=value}
    else if(method==='POST'){if(!plain(value))throw new HttpError(400,'추가할 항목은 JSON 객체로 보내요.');const list=Object.hasOwn(db,key)?db[key]:[];if(!Array.isArray(list))throw new HttpError(400,'이 이름에는 목록이 아닌 값이 있어요.');result={...value,id:randomBytes(9).toString('base64url'),at:new Date().toISOString()};if(bytes(result)>VALUE_LIMIT)throw new HttpError(413,'자동으로 붙는 정보까지 포함해 항목은 20KB까지예요. 내용을 줄여요.');db[key]=[...list,result].slice(-500)}
    else if(method==='PATCH'){if(!plain(value))throw new HttpError(400,'고칠 항목은 JSON 객체로 보내요.');const list=db[key];if(!Array.isArray(list))throw new HttpError(400,'고칠 목록을 확인해요.');const index=list.findIndex(item=>plain(item)&&item.id===id);if(index<0)throw new HttpError(404,'항목을 찾지 못했어요.');result={...list[index],...value,id:list[index].id,at:list[index].at};if(bytes(result)>VALUE_LIMIT)throw new HttpError(413,'자동으로 붙는 정보까지 포함해 항목은 20KB까지예요. 내용을 줄여요.');list[index]=result}
    else if(method==='DELETE'){if(id===undefined)delete db[key];else{if(!Array.isArray(db[key]))throw new HttpError(400,'지울 목록을 확인해요.');db[key]=db[key].filter(item=>!plain(item)||item.id!==id)}result={ok:true}}
    else throw new HttpError(405,'요청 방법을 확인해요.');
    await write(slug,db);return result;
   });
  },
  async clear(slug){slug=validateSlug(slug);return ordered(slug,()=>fs.rm(location(slug),{force:true}))},
  async list(){const result=[];for(const name of await fs.readdir(root)){if(!name.endsWith('.json'))continue;const slug=name.slice(0,-5);try{validateSlug(slug)}catch{continue}await ordered(slug,async()=>{try{const db=await read(slug),stat=await fs.stat(location(slug));result.push({slug,bytes:stat.size,keys:Object.keys(db).length,items:Object.values(db).reduce((n,v)=>n+(Array.isArray(v)?v.length:1),0)})}catch(error){if(error.code!=='ENOENT')throw error}})}return result.sort((a,b)=>a.slug.localeCompare(b.slug))},
 };
}
