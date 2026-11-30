import {seed,type Person,type State} from './store';
const previewExamples=seed();
export const avatarNames=['헤드폰','모자','안경','책','축구공','붓','카메라','게임패드','보드','별','음악','우주','새싹','농구공','노트북','탐험'];
export const avatarFiles=['01-headphones','02-cap','03-glasses','04-book','05-football','06-brush','07-camera','08-gamepad','09-skate','10-star','11-music','12-space','13-plant','14-basketball','15-laptop','16-compass'];
export const avatarKey=(id:string)=>`${id}:avatar`;
export function avatarIndex(s:State,p:Person){const saved=Number(s.activities[avatarKey(p.id)]);return s.activities[avatarKey(p.id)]!==undefined&&Number.isInteger(saved)&&saved>=0&&saved<16?saved:Array.from(p.name).reduce((n,c)=>n+c.charCodeAt(0),0)%16}
export const avatarPath=(i:number)=>`/assets/v3/avatars/${avatarFiles[i]||avatarFiles[0]}.webp`;
export const hasAvatar=(s:State,p:Person)=>s.activities[avatarKey(p.id)]!==undefined;
export function avatarOwners(s:State,p:Person,i:number){return s.people.filter(x=>x.team===p.team&&x.id!==p.id&&hasAvatar(s,x)&&avatarIndex(s,x)===i)}
export const topicKey=(team:number)=>`team${team}:0`;
export const isExample=(s:State,key:string,live:boolean)=>!live&&s.activities[`${key}:authored`]!=='yes'&&!!previewExamples.entries[key]&&s.entries[key]?.text===previewExamples.entries[key].text;
export const isExampleTopic=(s:State,team:number,live:boolean)=>!live&&s.activities[`team${team}:0:chosen`]!=='yes'&&!!s.activities[topicKey(team)]&&s.activities[topicKey(team)]===previewExamples.activities[topicKey(team)];
export const topicIdeas=['급식 줄이 어디서 시작하는지 헷갈려요.','과제 마감 날짜를 잊어버려요.','잃어버린 물건을 어디서 찾을지 몰라요.','체육복을 챙기는 날을 자꾸 잊어요.','방과 후 수업 교실을 찾기 어려워요.','동아리 신청 날짜와 자리를 놓쳐요.','수업 준비물을 빠뜨리고 와요.','바뀐 시간표를 늦게 확인해요.'];
/** One tap is one class layer; the idle demo is never counted as participation. */
export function hbmStacks(count:number){const total=Number.isFinite(count)?Math.max(0,Math.floor(count)):0;return {total,stacks:Array.from({length:Math.min(6,Math.ceil(total/12))},(_,i)=>Math.min(12,total-i*12)),milestone:Math.floor(total/50)*50}}
export function participation(segment:string){return segment==='hbm'?'지금 내 기기에서 눌러요':segment.startsWith('chapter-')?'내 기기에서 이야기 질문을 골라요':'선생님이 넘겨요'}
