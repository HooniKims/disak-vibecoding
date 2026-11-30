export type DeckSlide={title:string;lines:string[]};
export type Deck={name:string;tagline:string;slides:DeckSlide[]};
export const DECK_LIMITS={name:16,tagline:34,title:24,line:34,chunk:14,lines:3,slides:6} as const;
export const deckTitles=['불편한 순간 찾기','꼭 넣을 것 고르기','화면과 버튼 정하기','AI와 만들고 고치기','약속대로 되는지 눌러 보기','우리 앱과 선택 보여 주기'];
const plain=(s:string)=>s.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
function text(value:unknown,max:number){
 if(typeof value!=='string')throw Error('Invalid deck');
 const s=plain(value).split('|').map(x=>x.trim()).filter(Boolean).join('|');if(!s||[...s.replaceAll('|','')].length>max)throw Error('Invalid deck length');
 return s.split('|').flatMap(part=>{const chunks:string[]=[];let chunk='';for(const word of part.split(' ')){if([...word].length>DECK_LIMITS.chunk)throw Error('Invalid deck chunk');if([...chunk+(chunk?' ':'')+word].length>DECK_LIMITS.chunk){chunks.push(chunk);chunk=word}else chunk+=(chunk?' ':'')+word}if(chunk)chunks.push(chunk);return chunks}).join('|');
}
export function parseDeck(value:unknown):Deck{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid deck');const v=value as Deck;
 if(!Array.isArray(v.slides)||v.slides.length!==6)throw Error('Invalid slides');
 return {name:text(v.name,16),tagline:text(v.tagline,34),slides:v.slides.map((s,i)=>{if(!s||!Array.isArray(s.lines))throw Error('Invalid slide');return {title:typeof s.title==='string'&&plain(s.title).replaceAll('|','')?text(s.title,24):deckTitles[i],lines:s.lines.filter(l=>typeof l!=='string'||plain(l).replaceAll('|','')).slice(0,3).map(l=>text(l,34))}})};
}
function short(s:string,max:number){s=plain(s).replaceAll('|','');if([...s].length<=max)return s;const cut=[...s].slice(0,max-1).join(''),space=cut.lastIndexOf(' ');return (space>0?cut.slice(0,space):cut)+'…'}
export function fallbackDeck(teamTexts:string[],topic:string):Deck{return {name:'우리 팀 앱',tagline:short(topic,34)||'우리 팀이 정한 것을 소개해요',slides:deckTitles.map((title,i)=>({title,lines:(teamTexts[i]||'').split(/(?<=[.!?。])\s*|\n+/).map(s=>short(s,34)).filter(Boolean).slice(0,3)}))}}
