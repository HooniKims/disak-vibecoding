import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {DeckView} from './DeckSlide';
import {deckTemplates,type DeckTemplate} from './deck-templates';
import {fallbackDeck,type Deck} from './deck';
import {presentationKey,validateEditedDeck} from './deck-state';
import {useSource} from './source';
import type {Person,State} from './store';
import './deck-maker.css';
const sample=fallbackDeck(Array(6).fill('날짜를 누르면 준비물이 보여요.'),'필요한 것을 함께 챙겨요.');
export function DeckMaker({s,p,team=p?.team||1,readOnly=false}:{s:State;p?:Person;team?:number;readOnly?:boolean}){
 const source=useSource(),saved=s.decks?.[team];
 const [deck,setDeck]=useState<Deck|undefined>(saved?.deck),[template,setTemplate]=useState<DeckTemplate>(saved?.template||'red');
 const [index,setIndex]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [open,setOpen]=useState(!readOnly),[present,setPresent]=useState(false),[printing,setPrinting]=useState(false),[dirty,setDirty]=useState(false),[editRequest,setEditRequest]=useState(0);
 const queue=useRef(Promise.resolve()),revision=useRef(0),pending=useRef(0),dirtyRef=useRef(false),printBusy=useRef(false);
 const savedKey=JSON.stringify(saved);
 useEffect(()=>{if(!dirtyRef.current&&!pending.current){setDeck(saved?.deck);if(saved)setTemplate(saved.template)}},[savedKey]);
 const members=s.people.filter(x=>x.team===team),props={team,members,mainUrl:s.urls[team]||'',siteUrls:members.map(x=>s.siteUrls?.[x.id]||'').filter(Boolean)};
 async function save(next:Deck,choice:DeckTemplate){
  if(readOnly||!p)return;
  setDeck(next);setTemplate(choice);dirtyRef.current=true;setDirty(true);
  const version=++revision.current;const problem=validateEditedDeck(next);if(problem){setError(problem);return}
  pending.current++;setError('');setNotice('저장하고 있어요.');
  const job=queue.current.catch(()=>{}).then(()=>source.dispatch({type:'deck',id:p.id,deck:next,template:choice}));queue.current=job;
  try{await job;if(version===revision.current){dirtyRef.current=false;setDirty(false);setNotice('팀 발표 자료를 저장했어요.')}}catch(e){if(version===revision.current){setError(e instanceof Error?e.message:'저장하지 못했어요. 다시 눌러요.');setNotice('')}}finally{pending.current--}
 }
 async function make(){if(deck&&!confirm('고친 글이 사라져요. 다시 만들까요?'))return;setBusy(true);setError('');setNotice('우리 팀 글로 발표 자료를 만들고 있어요.');try{
  const answer=source.deckAI?await source.deckAI():source.live?(()=>{throw Error('잠시 뒤 다시 만들어요.')})():{deck:fallbackDeck(Array.from({length:6},(_,i)=>s.activities[`team${team}:${i}`]||''),s.activities[`team${team}:0`]||'우리 팀 앱을 소개해요.'),source:'fallback'};
  setIndex(0);await save(answer.deck,template);if(answer.source==='fallback')setNotice('AI가 바빠서 우리 팀 글을 그대로 넣었어요. 글자를 눌러 고쳐요.');
 }catch(e){setError(e instanceof Error?e.message:'자료를 만들지 못했어요. 다시 눌러요.')}finally{setBusy(false)}}
 async function choose(t:DeckTemplate){setTemplate(t);if(deck)await save(deck,t)}
 useEffect(()=>{if(!printing||!deck)return;let active=true;const reset=()=>{document.body.classList.remove('printing-deck');setPrinting(false);printBusy.current=false};window.addEventListener('afterprint',reset);
 (async()=>{try{await document.fonts.ready;await Promise.all(['cover','body'].map(kind=>new Promise<void>(resolve=>{const im=new Image();im.onload=()=>resolve();im.onerror=()=>resolve();im.src=`/deck/${template}-${kind}.webp`})));
 for(let i=0;i<100;i++){const root=document.querySelector('.deck-print');const links=root?.querySelectorAll('.deck-url').length||0;const qr=root?.querySelectorAll<HTMLImageElement>('.deck-qr');if(!links||qr?.length===links&&[...qr].every(im=>im.complete))break;await new Promise(r=>setTimeout(r,50))}
 if(!active)return;document.body.classList.add('printing-deck');window.print();
 }catch{setError('인쇄 창을 열지 못했어요. 다시 눌러요.');reset()}})();return()=>{active=false;window.removeEventListener('afterprint',reset);document.body.classList.remove('printing-deck')}} ,[printing]);
 return <section className="deck-maker" aria-label={`${team}팀 발표 자료`}>
 {readOnly?<><button onClick={()=>setOpen(!open)} disabled={!saved}>{team}팀 발표 자료 열기</button>{!saved&&<p>아직 만들지 않았어요.</p>}</>:<h3>발표 자료 만들기</h3>}
 {open&&<>{!readOnly&&<><p>모양을 고르고 우리 팀 글로 발표 자료를 만들어요.</p><div className="deck-choices">{deckTemplates.map(t=><button key={t.id} aria-pressed={template===t.id} aria-label={`${t.name} 모양`} disabled={busy} onClick={()=>void choose(t.id)}><DeckView deck={deck||sample} index={0} template={t.id} {...props}/><span>{t.name}</span></button>)}</div><button disabled={busy} onClick={()=>void make()}>{busy?'만들고 있어요.':deck?'다시 만들기':'발표 자료 만들기'}</button></>}
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {deck&&<><div className="deck-stage" onClick={e=>{if(!readOnly&&(e.target as HTMLElement).closest('.deck-ttl,.deck-li,.deck-card,.deck-sub,.deck-pair'))setEditRequest(n=>n+1)}}><DeckView key={`${index}:${template}`} deck={deck} index={index} template={template} {...props}/></div>
 {!readOnly&&<DeckEditor key={`${team}:${index}`} deck={deck} index={index} request={editRequest} disabled={busy} onSave={next=>void save(next,template)}/>}
 <div className="deck-tools"><button disabled={index===0} onClick={()=>setIndex(i=>i-1)}>앞 장</button><span>{index+1} / 7</span><button disabled={index===6} onClick={()=>setIndex(i=>i+1)}>다음 장</button><button disabled={busy||!!error||dirty} onClick={()=>setPresent(true)}>발표하기</button><button disabled={busy||!!error||dirty||printing} onClick={()=>{if(!printBusy.current){printBusy.current=true;setPrinting(true)}}}>PDF로 저장</button>{!readOnly&&dirty&&<button disabled={busy} onClick={()=>void save(deck,template)}>다시 저장</button>}</div>
 <div className="deck-strip">{Array.from({length:7},(_,i)=><button key={i} aria-label={`${i+1}장 보기`} aria-current={i===index} onClick={()=>setIndex(i)}><div inert><DeckView deck={deck} index={i} template={template} {...props}/></div></button>)}</div>
 {present&&<DeckPresentation deck={deck} template={template} {...props} onClose={()=>setPresent(false)}/>}
 {printing&&createPortal(<div className="deck-print"><style media="print">{'@page {size:320mm 180mm!important;margin:0!important}'}</style>{Array.from({length:7},(_,i)=><DeckView key={i} deck={deck} index={i} template={template} {...props}/>)}</div>,document.body)}
 </>}</>}
 </section>
}
function DeckEditor({deck,index,onSave,disabled,request}:{deck:Deck;index:number;request:number;onSave:(d:Deck)=>void;disabled:boolean}){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(deck),[error,setError]=useState('');
 useEffect(()=>{if(!editing)setDraft(deck)},[deck,editing]);
 useEffect(()=>{if(request){setDraft(structuredClone(deck));setEditing(true)}},[request]);
 function update(field:'name'|'tagline'|'title'|'line',value:string,line=0){setDraft(d=>{const next=structuredClone(d);if(field==='name'||field==='tagline')next[field]=value.replaceAll('|',' ');else if(field==='title')next.slides[index-1].title=value.replaceAll('|',' ');else next.slides[index-1].lines[line]=value.replaceAll('|',' ');return next})}
 function commit(){const error=validateEditedDeck(draft);setError(error);if(error)return;onSave(draft);setEditing(false)}
 const input=(text:string,label:string,field:'name'|'tagline'|'title'|'line',line=0)=><label key={label}>{label}<textarea rows={1} aria-label={label} value={text.replaceAll('|',' ')} onChange={e=>update(field,e.target.value,line)}/></label>;
 return <div className="deck-editor">{!editing?<button disabled={disabled} onClick={()=>{setDraft(structuredClone(deck));setEditing(true)}}>이 장의 글 고치기</button>:<fieldset disabled={disabled} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))commit()}}><p>글을 고친 뒤 저장해요.</p>{index===0?<>{input(draft.name,'앱 이름 · 16자','name')}{input(draft.tagline,'한 줄 소개 · 34자','tagline')}</>:<>{input(draft.slides[index-1].title,'장 제목 · 24자','title')}{draft.slides[index-1].lines.map((l,i)=>input(l,`본문 ${i+1} · 34자`,'line',i))}{draft.slides[index-1].lines.length<3&&<button onClick={()=>setDraft(d=>{const next=structuredClone(d);next.slides[index-1].lines.push('');return next})}>줄 더하기</button>}</>}{error&&<p role="alert">{error}</p>}<button onClick={commit}>고친 글 저장</button><button onClick={()=>{setEditing(false);setError('')}}>취소</button></fieldset>}</div>
}
export function DeckPresentation({onClose,...props}:Omit<React.ComponentProps<typeof DeckView>,'index'> & {onClose:()=>void}){
 const [index,setIndex]=useState(0),ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const before=document.activeElement as HTMLElement|null,el=ref.current;el?.focus();void el?.requestFullscreen?.().catch(()=>{});const exit=()=>{if(!document.fullscreenElement)onClose()};document.addEventListener('fullscreenchange',exit);return()=>{document.removeEventListener('fullscreenchange',exit);if(document.fullscreenElement===el)void document.exitFullscreen().catch(()=>{});before?.focus()}},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Tab'){e.preventDefault();ref.current?.querySelector('button')?.focus();return}const next=presentationKey(e.key,index);if(next!==null){e.preventDefault();if(next==='close')onClose();else setIndex(next)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[index]);
 return createPortal(<div ref={ref} className="deck-presentation" role="dialog" aria-modal="true" aria-label="팀 발표" tabIndex={-1} onClick={e=>{if(!(e.target as HTMLElement).closest('a,button'))setIndex(i=>Math.min(6,i+1))}}><div className="deck-present-slide"><DeckView {...props} index={index}/></div><div className="deck-present-tools"><span>{index+1} / 7</span><button onClick={onClose}>발표 끝내기</button></div></div>,document.body)
}
