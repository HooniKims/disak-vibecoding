/** Pure helpers for the "pick up on a new computer" kit. They read a snapshot and never write student data. */
import {buildChatGPTPrompt,prefillPromptFields} from './chatgpt-prompt';
import {steps,type Person,type State} from './store';

export const resumeCopy={
 title:'새 컴퓨터에서 이어 하기',
 guide:'컴퓨터가 바뀌어도 여기 쓴 기록은 그대로 있어요. 아래 순서대로 이어서 만들어요.',
 order:['위 상자의 [부탁 글 복사하기]를 눌러요.','ChatGPT를 열고 복사한 글을 붙여 넣어 보내요.','만들어진 화면을 직접 눌러 봐요. 고칠 곳은 한 번에 하나씩 부탁해요.','다 되면 코드를 복사하거나 파일로 받아서 올려요.'],
 orderElsewhere:'4단계로 가서 [부탁 글 복사하기]를 눌러요.',
 chatgpt:'ChatGPT 열기 ↗',upload:'내 웹페이지 올리기 ↗',file:'이어 하기 자료 받기',fileDone:'자료를 받았어요. 내려받기 폴더에서 열어 봐요.',
 zip:'올려 둔 파일 다시 받기(zip)',
 ideasTitle:'무엇을 만들지 아직 못 정했나요?',
 ideasGuide:'가족이나 주변 사람을 돕는 예시예요. 하나를 누르면 AI가 우리 팀 기록에 맞춰 다섯 칸에 쓸 글을 추천해 줘요.',
 ideasWaiting:'AI가 다섯 칸에 쓸 글을 추천하고 있어요. 10~20초쯤 걸려요…',
 ideasDone:'AI가 추천한 글로 다섯 칸을 채웠어요. 팀원과 읽어 보고 우리 팀에 맞게 고쳐요.',
 ideasFallback:'AI가 답하지 못해서 미리 준비한 예시로 채웠어요. 우리 팀에 맞게 고쳐요.',
 ideasPreview:'예시로 다섯 칸을 채웠어요. 우리 팀에 맞게 고쳐요.',
 ideasConfirm:'지금 다섯 칸에 쓴 글을 새 추천 글로 바꿀까요?',
} as const;

/** Ready-to-build examples that fit the programme: an app that eases an awkward moment for family or people nearby.
 * fields = [무엇을 도울까, 누가 쓸까, 무엇이 보일까, 누르면 어떻게 될까, 무엇을 하지 않을까]. They are the fallback when AI cannot answer. */
export type StarterIdea={group:string;title:string;fields:readonly [string,string,string,string,string]};
export const starterIdeas:readonly StarterIdea[]=[
 {group:'가족을 챙겨요',title:'할머니 약 먹는 시간 챙기기',fields:['할머니가 약 먹는 시간을 잊지 않게 도와줘요.','약을 매일 드시는 할머니, 할아버지가 써요.','아침·점심·저녁 버튼과 오늘 먹을 약 목록, 먹었어요 버튼이 큰 글씨로 보여요.','먹었어요를 누르면 먹은 약에 줄이 그어지고 남은 약 수가 줄어요.','약 이름을 추천하거나 병을 알려 주는 기능은 넣지 않아요.']},
 {group:'가족을 챙겨요',title:'동생 받아쓰기 연습',fields:['동생이 받아쓰기를 혼자 연습할 수 있게 도와줘요.','초등학교 저학년 동생이 써요.','낱말 듣기 버튼, 글자를 적는 칸, 확인 버튼과 맞은 개수가 보여요.','확인을 누르면 맞았는지 알려 주고 다음 낱말로 넘어가요.','점수를 다른 사람과 비교하는 기능은 넣지 않아요.']},
 {group:'가족을 챙겨요',title:'부모님 휴대폰 사용 설명서',fields:['부모님이 휴대폰 기능을 쉽게 찾아 쓸 수 있게 도와줘요.','휴대폰 사용이 어려운 부모님, 할머니가 써요.','사진 보내기, 글자 키우기 같은 할 일 버튼이 크게 보여요.','할 일을 누르면 따라 할 순서가 한 단계씩 나와요.','비밀번호나 계좌 번호를 적는 칸은 넣지 않아요.']},
 {group:'가족을 챙겨요',title:'가족 생일 달력',fields:['가족 생일과 기념일을 잊지 않게 도와줘요.','우리 가족 모두가 써요.','날짜와 무슨 날인지 적는 칸, 추가 버튼, 날짜가 가까운 순서의 목록이 보여요.','추가를 누르면 적은 기념일이 목록에 들어가고 그날까지 며칠 남았는지 보여요.','태어난 해와 전화번호는 적지 않아요.']},
 {group:'가족을 챙겨요',title:'반려동물 돌봄 기록',fields:['반려동물 밥 주기와 산책을 빠뜨리지 않게 도와줘요.','반려동물을 함께 돌보는 가족이 써요.','밥, 물, 산책 버튼과 오늘 한 일 목록이 보여요.','버튼을 누르면 어떤 일을 언제 했는지 목록에 기록돼요.','아플 때 어떤 약을 줄지 알려 주는 기능은 넣지 않아요.']},
 {group:'집안일을 나눠요',title:'가족 집안일 나누기',fields:['집안일을 가족이 고르게 나누도록 도와줘요.','함께 사는 우리 가족이 써요.','설거지, 빨래 같은 집안일 카드와 맡은 사람 칸, 다 했어요 버튼이 보여요.','카드를 누르면 맡을 사람을 골라요. 다 했어요를 누르면 완료 표시가 생겨요.','누가 적게 했는지 순위를 매기지 않아요.']},
 {group:'집안일을 나눠요',title:'우리 집 장보기 목록',fields:['장 볼 때 살 것을 빠뜨리지 않게 도와줘요.','장을 보러 가는 가족이 써요.','살 것을 적는 칸과 추가 버튼, 장보기 목록이 보여요.','추가를 누르면 적은 물건이 목록에 들어가요. 산 물건을 누르면 줄이 그어져요.','가격 비교와 결제 기능은 넣지 않아요.']},
 {group:'집안일을 나눠요',title:'분리배출 도우미',fields:['쓰레기를 어디에 버릴지 헷갈리지 않게 도와줘요.','분리배출을 맡은 가족이 써요.','페트병, 종이 상자 같은 물건 버튼과 버리는 방법 카드가 보여요.','물건을 누르면 어느 통에 어떻게 버리는지 나와요.','우리 동네 수거 요일을 자동으로 찾는 기능은 넣지 않아요.']},
 {group:'집안일을 나눠요',title:'냉장고 속 재료 기록',fields:['냉장고 속 음식을 버리지 않고 먹게 도와줘요.','요리와 장보기를 하는 가족이 써요.','재료 이름과 먹을 날짜를 적는 칸, 추가 버튼, 날짜가 가까운 순서의 목록이 보여요.','추가를 누르면 적은 재료가 목록에 들어가고 먹을 날짜가 지나면 색이 바뀌어요.','사진 찍기와 바코드 읽기는 넣지 않아요.']},
 {group:'집안일을 나눠요',title:'오늘 저녁 메뉴 정하기',fields:['저녁에 무엇을 먹을지 빨리 정하게 도와줘요.','저녁 메뉴를 고민하는 가족이 써요.','메뉴 카드 여섯 개와 각 메뉴의 표 수가 보여요.','메뉴를 누르면 표가 하나 늘고 표를 가장 많이 받은 메뉴가 맨 위로 가요.','누가 눌렀는지는 남기지 않아요.']},
 {group:'함께 시간을 보내요',title:'가족 주말 계획 투표',fields:['주말에 가족이 함께할 일을 정하게 도와줘요.','주말 계획을 세우는 우리 가족이 써요.','하고 싶은 일을 적는 칸과 후보 목록, 표 수가 보여요.','후보를 누르면 표가 하나 늘고 표를 가장 많이 받은 후보가 맨 위로 가요.','장소 예약과 결제 기능은 넣지 않아요.']},
 {group:'함께 시간을 보내요',title:'오늘의 고마운 말',fields:['가족에게 고마운 마음을 전하게 도와줘요.','고마운 마음을 말로 전하기 쑥스러운 가족이 써요.','받는 사람을 고르는 버튼과 고마운 말을 적는 칸, 붙이기 버튼, 쪽지 목록이 보여요.','붙이기를 누르면 쪽지가 목록에 붙어요. 쪽지마다 색이 달라요.','진짜 이름은 적지 않고 엄마, 아빠 같은 호칭만 써요.']},
 {group:'함께 시간을 보내요',title:'가족 대화 질문 뽑기',fields:['밥 먹을 때 가족이 이야기를 나누게 도와줘요.','저녁을 함께 먹는 가족이 써요.','질문 뽑기 버튼과 뽑힌 질문 카드가 크게 보여요.','버튼을 누르면 새 질문이 하나 나오고 이미 나온 질문은 다시 안 나와요.','대답을 저장하는 기능은 넣지 않아요.']},
 {group:'함께 시간을 보내요',title:'가족 휴대폰 쉬는 시간',fields:['가족이 함께 휴대폰을 내려놓는 시간을 지키게 도와줘요.','휴대폰을 오래 쓰는 우리 가족이 써요.','쉬는 시간을 정하는 칸과 시작 버튼, 남은 시간을 보여 주는 시계가 보여요.','시작을 누르면 남은 시간이 줄어들고 시간이 다 되면 칭찬 글이 나와요.','누가 못 지켰는지 기록하지 않아요.']},
 {group:'함께 시간을 보내요',title:'가족 여행 준비물',fields:['여행 갈 때 짐을 빠뜨리지 않게 도와줘요.','여행 가방을 싸는 가족이 써요.','옷, 세면도구 같은 준비물 목록과 챙긴 개수가 보여요.','준비물을 누르면 줄이 그어지고 남은 개수가 줄어요.','지도와 숙소 예약 기능은 넣지 않아요.']},
 {group:'이웃과 친구를 도와요',title:'이웃 인사 쪽지',fields:['같은 층에 사는 이웃과 인사를 나누게 도와줘요.','아파트나 골목의 이웃이 써요.','고마워요, 죄송해요 같은 쪽지 고르기 버튼과 쪽지 미리 보기가 보여요.','쪽지를 누르면 글이 완성되고 인쇄하기 좋은 크기로 보여요.','집 호수와 이름은 적지 않아요.']},
 {group:'이웃과 친구를 도와요',title:'전학 온 친구 학교 안내',fields:['전학 온 친구가 학교에 빨리 익숙해지게 도와줘요.','우리 학교에 새로 온 친구가 써요.','급식실, 도서관 같은 장소 버튼과 설명 카드가 보여요.','장소를 누르면 가는 길과 이용 시간이 나와요.','선생님과 학생 이름은 적지 않아요.']},
 {group:'이웃과 친구를 도와요',title:'준비물 체크',fields:['내일 준비물을 빠뜨리지 않게 도와줘요.','우리 반 친구가 써요.','요일 버튼과 그날 준비물 목록이 보여요.','요일을 누르면 준비물이 나와요. 챙긴 준비물을 누르면 줄이 그어져요.','로그인과 알림은 넣지 않아요.']},
 {group:'이웃과 친구를 도와요',title:'분실물 게시판',fields:['잃어버린 물건을 빨리 찾게 도와줘요.','우리 학교 학생이 써요.','물건 이름과 발견한 곳을 적는 칸, 물건 목록이 보여요.','올리기를 누르면 물건이 목록에 올라가고 찾았어요를 누르면 지워져요.','이름과 전화번호는 적지 않아요.']},
 {group:'이웃과 친구를 도와요',title:'어르신 버스 타는 법',fields:['어르신이 버스 타는 방법을 쉽게 알게 도와줘요.','버스가 낯선 동네 어르신이 써요.','카드 찍기, 내릴 때 벨 누르기 같은 순서 카드와 다음 버튼이 큰 글씨로 보여요.','다음을 누르면 버스 타는 순서가 하나씩 나와요. 처음으로 돌아갈 수도 있어요.','실시간 버스 도착 시간은 넣지 않아요.']},
];
export const ideaGroups=[...new Set(starterIdeas.map(idea=>idea.group))];
const ideaKeys=['help','who','see','press','skip'] as const;
/** AI reply → five prompt fields. Reject anything empty, too long or not a string so the caller falls back to the fixed example. */
export function parseIdeaFields(value:unknown):string[]{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid idea');
 const v=value as Record<string,unknown>;
 return ideaKeys.map(key=>{const text=typeof v[key]==='string'?(v[key] as string).trim():'';if(!text||text.length>120)throw Error('Invalid idea');return text});
}

/** The student's own "내 생각" for steps 1~3; used when the team has not written shared records. */
export function ownTexts(s:Pick<State,'entries'>,id:string){return [0,1,2].map(i=>s.entries[`${id}:${i}`]?.text?.trim()||'')}

export function kitFields(s:State,p:Person,fields:readonly string[]|undefined,topicSelected=true){return prefillPromptFields(fields,s.activities,p.team,topicSelected,ownTexts(s,p.id))}

/** alluser.kr/<slug>/ → zip download address; other hosts (ChatGPT sites) have no file to fetch. */
export function siteZip(url:string|undefined){
 try{const u=new URL(url||'');if(u.hostname!=='alluser.kr')return '';const slug=decodeURIComponent(u.pathname.split('/')[1]||'');return slug&&!slug.startsWith('_')&&slug!=='upload'?`https://alluser.kr/_api/download/${encodeURIComponent(slug)}`:''}catch{return ''}
}

/** Plain-text kit a student can keep: the prompt, their own and the team's records, and the next steps. */
const readable=(url:string)=>{try{return decodeURI(url)}catch{return url}};
export function resumeText(s:State,p:Person,fields:readonly string[]|undefined,topicSelected=true){
 const values=kitFields(s,p,fields,topicSelected),line='────────────────────';
 let prompt='';try{prompt=buildChatGPTPrompt(values)}catch{prompt='(아직 부탁 글이 비어 있어요. 4단계에서 다섯 칸을 채워요.)'}
 const mine=steps.flatMap((title,i)=>{const e=s.entries[`${p.id}:${i}`];return e?.text?.trim()?[`${i+1}단계 · ${title}`,`  내 생각: ${e.text.trim()}`,...(e.decision?.trim()?[`  내가 결정한 것: ${e.decision.trim()}`]:[]),...(e.reason?.trim()?[`  고른 이유: ${e.reason.trim()}`]:[])]:[]});
 const team=steps.flatMap((title,i)=>{const text=s.activities[`team${p.team}:${i}`]?.trim();return text?[`${i+1}단계 · ${title}: ${text}`]:[]});
 const sites=[s.urls[p.team],s.siteUrls?.[p.id]].filter((x,i,a):x is string=>!!x&&a.indexOf(x)===i);
 return [
  '행복한 AI 만들기 · 이어 하기 자료',`${p.team}팀 · ${p.name}`,'',
  line,'① ChatGPT에 붙여 넣을 부탁 글',line,prompt,'',
  line,'② 이어 하는 순서',line,
  '1. chatgpt.com을 열어요.','2. 위 ①의 글을 모두 복사해서 붙여 넣고 보내요.','3. 만들어진 화면을 직접 눌러 봐요. 고칠 곳은 한 번에 하나씩 부탁해요.','4. 다 되면 코드를 복사해요. 파일로 받아도 돼요.','5. alluser.kr/upload를 열고 코드를 붙여 넣거나 파일을 올려요.',
  ...(sites.length?['',...sites.flatMap(url=>{const zip=siteZip(url);return [`우리 웹페이지 주소: ${readable(url)}`,...(zip?[`올려 둔 파일 다시 받기(zip): ${zip}`]:[])]})]:[]),'',
  line,'③ 내가 쓴 기록',line,...(mine.length?mine:['아직 쓴 기록이 없어요.']),'',
  line,'④ 우리 팀이 정한 것',line,...(team.length?team:['아직 팀 기록이 없어요.']),'',
 ].join('\n');
}
