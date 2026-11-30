/* The browser helper is served as-is at /_db.js. No build or dependencies. */
(function(){
 'use strict';
 const script=document.currentScript;
 const origin=new URL(script&&script.src||'https://alluser.kr/_db.js',location.href).origin;
 let slug=location.origin===origin?decodeURIComponent(location.pathname.split('/')[1]||''):'';
 if(!/^[가-힣a-z0-9][가-힣a-z0-9-]{0,28}[가-힣a-z0-9]$/.test(slug)||slug.startsWith('_')||['upload','admin','api','login','logout'].includes(slug))slug='';
 function selected(){if(slug)return slug;const message="저장소 주소 이름을 먼저 정해요. db.use('내주소')를 써요.";console.error(message);throw Error(message)}
 async function request(method,key,value,id,chosen=selected()){
  const url=origin+'/_api/db/'+encodeURIComponent(chosen)+(key===undefined?'':'/'+encodeURIComponent(key))+(id===undefined?'':'/'+encodeURIComponent(id));
  const response=await fetch(url,{method,credentials:'omit',cache:'no-store',headers:value===undefined?undefined:{'Content-Type':'application/json'},body:value===undefined?undefined:JSON.stringify(value)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'요청을 처리하지 못했어요. 잠시 뒤 다시 해요.');return data;
 }
 window.db={
  use(name){if(typeof name!=='string'||!name.trim())throw Error('저장소 주소 이름을 적어요.');slug=name.trim().normalize('NFC').toLowerCase();return this},
  get(key){return request('GET',key)},set(key,value){return request('PUT',key,value)},add(key,value){return request('POST',key,value)},update(key,id,value){return request('PATCH',key,value,id)},remove(key,id){return request('DELETE',key,undefined,id)},
  async list(key){const value=await request('GET',key);if(value===null)return [];if(!Array.isArray(value))throw Error('이 이름에는 목록이 아닌 값이 있어요.');return value},
  watch(key,callback){const chosen=selected();let stopped=false,busy=false,previous;const poll=async()=>{if(stopped||busy)return;busy=true;try{const value=await request('GET',key,undefined,undefined,chosen),list=value===null?[]:value,signature=JSON.stringify(list);if(!stopped&&signature!==previous){previous=signature;callback(list)}}catch{if(!stopped)console.error('저장소를 읽지 못했어요. 연결을 확인해요.')}finally{busy=false}};void poll();const timer=setInterval(poll,3000);return()=>{stopped=true;clearInterval(timer)}}
 };
})();
