import {autofix,NeedsSiteFix,textFile,decodeText,looksHTML} from './autofix.js';
export const SITE_FIX_URL='https://hy.alluser.kr/api/site-fix';
export const AI_FIXED='HTML 파일이 없어서 AI가 첫 화면(index.html)을 만들었어요. 열어서 꼭 확인해요.';
export function siteFixInput(files,slug){
 const texts=[],assets=[];
 for(const f of files){const content=textFile(f.name)&&!/[.]svg$/i.test(f.name)?decodeText(f.data):null;if(content!==null)texts.push({name:f.name,content});else assets.push(f.name)}
 let excess=texts.reduce((n,f)=>n+f.content.length,0)-60000;
 for(const f of [...texts].sort((a,b)=>b.content.length-a.content.length)){if(excess<=0)break;const cut=Math.min(excess,f.content.length);f.content=f.content.slice(0,f.content.length-cut);excess-=cut;}
 return {slug,files:texts,assets};
}
export async function prepareUpload(input,slug,{uploadCode,fetchImpl=fetch,signal,timeoutMs=40000}={}){
 let original;
 try{return autofix(input,slug)}catch(error){if(!(error instanceof NeedsSiteFix))throw error;original=error}
 if(!uploadCode)throw original;
 const controller=new AbortController();let timer;
 const aborted=new Promise((_,reject)=>{const stop=()=>{controller.abort();reject(Error('timeout'))};timer=setTimeout(stop,timeoutMs);controller.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true})});
 const cancel=()=>controller.abort();signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 let html;
 try{
  html=await Promise.race([aborted,(async()=>{
   const response=await fetchImpl(SITE_FIX_URL,{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Code':uploadCode},body:JSON.stringify(siteFixInput(original.files,slug)),signal:controller.signal,redirect:'error'});
   if(!response.ok)throw Error('upstream');const reader=response.body.getReader();let size=0;const chunks=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2*1024*1024){await reader.cancel();throw Error('size')}chunks.push(value)}}finally{reader.releaseLock()}
   const result=JSON.parse(Buffer.concat(chunks).toString());if(typeof result.html!=='string'||Buffer.byteLength(result.html)>300*1024||!looksHTML(result.html)||[...result.html.matchAll(/<script\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)].some(m=>(m[1]??m[2]??m[3])!=='https://alluser.kr/_db.js'))throw Error('shape');return result.html;
  })()]);
 }catch{throw original}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
 // Keep originals downloadable, including a framework's index.html, without replacing the new entry.
 const names=new Set(original.files.map(f=>f.name));const originals=original.files.map(f=>{if(f.name!=='index.html')return f;let name='original-index.html';for(let n=2;names.has(name);n++)name=`original-index-${n}.html`;names.add(name);return {...f,name}});
 const result=autofix([{name:'index.html',data:Buffer.from(html)},...originals],slug,{generated:true});
 const preserved=new Map(originals.map(f=>[f.name,f]));result.files=result.files.map(f=>preserved.get(f.name)||f);
 result.fixed=[AI_FIXED,...result.fixed].slice(0,12);return result;
}
