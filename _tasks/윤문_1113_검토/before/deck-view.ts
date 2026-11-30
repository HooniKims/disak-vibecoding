import {safeAppHref} from './audit-model';
export function deckShape(index:number,lines:string[]){return index===0?'cover':index===2?'cards':index===3?'flow':index===4&&lines.length>0&&lines.every(x=>x.includes('→'))?'pairs':index===6?'link':'points'}
export const deckChunks=(text:string)=>text.split('|').map(x=>x.trim()).filter(Boolean);
export function deckSize(title:string,lines:string[]=[]){const n=title.replaceAll('|','').length,m=Math.max(0,...lines.map(x=>x.replaceAll('|','').length));return n>23||m>29?'is-xlong':n>20||m>22?'is-long':''}
export function readableDeckUrl(url:string){try{return decodeURI(url).replace(/^https:\/\//,'')}catch{return url.replace(/^https:\/\//,'')}}
export function deckLinks(main:string,sites:string[]){const valid=sites.filter(x=>!!safeAppHref(x,true));return {main:safeAppHref(main,true)||valid[0]||'',sites:valid.slice(0,4),extra:Math.max(0,valid.length-4)}}

export const deckKickers=['불편한 순간','꼭 넣을 것','화면과 버튼','AI와 만들고 고치기','눌러 본 결과','우리 앱'];
