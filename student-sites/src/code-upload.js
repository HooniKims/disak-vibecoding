import {createHash,timingSafeEqual,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';
import {HttpError,validateSlug} from './validation.js';
export const classroomProtected='수업 계정으로 만든 주소예요. 교실 화면의 [내 웹페이지 올리기]에서 다시 올려요.';
const digest=value=>createHash('sha256').update(value).digest();
export function codeSlug(value){const slug=validateSlug(value);if([...slug].length>20)throw new HttpError(400,'내 주소는 2~20글자로 정해요.');return slug}
export function codeIdentity(){return {code:true,key:`code:${randomBytes(32).toString('hex')}`}}
export function createCodeAuth(expected,now=Date.now){
 const attempts=new Map();
 return (request,response)=>{
  if(!expected)throw new HttpError(503,'업로드를 준비하고 있어요. 조금 뒤 다시 와요.');
  const origin=request.headers.origin;
  if(request.headers['sec-fetch-site']==='cross-site'||origin&&![`https://${request.headers.host}`,`http://${request.headers.host}`].includes(origin))throw new HttpError(403,'업로드 화면에서 다시 올려요.');
  const peer=request.socket.remoteAddress||'unknown',real=request.headers['x-real-ip'];
  const trusted=/^(::ffff:)?(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(peer)||peer==='::1';
  const ip=trusted&&typeof real==='string'&&isIP(real)?real:peer,time=now();
  for(const [key,value] of attempts)if(time-value.at>=60000)attempts.delete(key);
  const record=attempts.get(ip);
  if(record?.count>=6||attempts.size>=10000&&!record){response.setHeader('Retry-After','60');throw new HttpError(429,'코드를 여러 번 틀렸어요. 1분 뒤 다시 입력해요.')}
  const supplied=request.headers['x-upload-code'];
  if(typeof supplied!=='string'||!timingSafeEqual(digest(supplied),digest(expected))){attempts.set(ip,{at:record?.at??time,count:(record?.count||0)+1});throw new HttpError(401,'업로드 코드를 확인해요.')}
 };
}
