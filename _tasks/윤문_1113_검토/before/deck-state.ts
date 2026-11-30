import {parseDeck,type Deck} from './deck';
import {deckTemplates,type DeckTemplate} from './deck-templates';
export type TeamDeck={deck:Deck;template:DeckTemplate;by:string};
export const isDeckRow=(r:{id?:string})=>typeof r.id==='string'&&r.id.endsWith(':deck');
export function validateEditedDeck(deck:Deck):string{
 const size=(s:string)=>[...s.replaceAll('|','')].length;
 if(!deck.name.trim()||size(deck.name)>16)return '앱 이름은 1~16자로 써요.';
 if(!deck.tagline.trim()||size(deck.tagline)>34)return '한 줄 소개는 1~34자로 써요.';
 if(deck.slides.length!==6)return '발표 자료를 다시 만들어요.';
 for(const [i,s] of deck.slides.entries()){
  if(!s.title.trim()||size(s.title)>24)return `${i+1}단계 제목은 1~24자로 써요.`;
  if(s.lines.length>3||s.lines.some(l=>size(l)>34))return `${i+1}단계 글은 34자씩 세 줄까지 써요.`;
 }
 try{parseDeck(deck)}catch{return '긴 낱말은 띄어 쓰거나 짧게 고쳐요.'}
 return '';
}
export function deckPayload(deck:Deck,template:DeckTemplate,at=new Date().toISOString()){
 const error=validateEditedDeck(deck);if(error)throw Error(error);
 if(!deckTemplates.some(t=>t.id===template))throw Error('모양을 다시 골라요.');
 const payload={deck,template,at};if(new TextEncoder().encode(JSON.stringify(payload)).length>19000)throw Error('발표 글을 조금 줄여요.');return payload;
}
export function readTeamDecks(rows:Record<string,any>[]):Record<number,TeamDeck>{
 const out:Record<number,TeamDeck>={},dates:Record<number,bigint>={};
 for(const r of [...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)))){
  if(!isDeckRow(r)||r.kind!=='activity'||r.step!==0||!Number.isInteger(r.team))continue;
  const millis=Date.parse(r.updated_at);if(!Number.isFinite(millis))continue;const micros=String(r.updated_at).match(/\.(\d+)/)?.[1]||'';const stamp=BigInt(millis)*1000n+BigInt(micros.slice(3,6).padEnd(3,'0'));if(dates[r.team]!==undefined&&stamp<dates[r.team])continue;
  try{const deck=parseDeck(r.payload?.deck);const template=deckTemplates.find(t=>t.id===r.payload?.template)?.id;if(!template)continue;
   // The parser checks/sanitizes the row; manually edited fields keep ordinary spaces.
   const plainEdit=(clean:string,raw:string)=>raw.includes('|')?clean:clean.replaceAll('|',' ');
   deck.name=plainEdit(deck.name,r.payload.deck.name);deck.tagline=plainEdit(deck.tagline,r.payload.deck.tagline);
   deck.slides=deck.slides.map((slide,i)=>{const raw=r.payload.deck.slides[i];const lines=raw.lines.filter((x:string)=>x.trim()).slice(0,3);return {...slide,title:plainEdit(slide.title,raw.title||''),lines:slide.lines.map((line,j)=>plainEdit(line,lines[j]||''))}});
   out[r.team]={deck,template,by:r.student_id};dates[r.team]=stamp;
  }catch{/* A masked or malformed row cannot replace the team's valid deck. */}
 }
 return out;
}
export function presentationKey(key:string,index:number):number|'close'|null{return key==='Escape'?'close':key==='ArrowRight'||key===' '||key==='Spacebar'?Math.min(6,index+1):key==='ArrowLeft'?Math.max(0,index-1):null}
