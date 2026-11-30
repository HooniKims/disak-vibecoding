// Two new scenes come before the original five (frontend … our class app), one after.
export const PRE = 2;
export const scenes = [
  { title: '말로 부탁해서 만들어요', tag: '바이브코딩', duration: 15, color: '#6b5bb0' },
  { title: '화면을 만드는 세 가지 재료', tag: 'HTML · CSS · JS', duration: 21, color: '#168675' },
  { title: '내 눈에 보이는 세계', tag: '프론트엔드', duration: 16, color: '#168675' },
  { title: '화면 뒤에서 일어나는 일', tag: '백엔드', duration: 20, color: '#d06928' },
  { title: '내 기록이 머무는 곳', tag: 'DB · 데이터베이스', duration: 18, color: '#4565be' },
  { title: '다시 만나도, 내 기록 그대로', tag: '세 부분의 연결', duration: 18, color: '#168675' },
  { title: '우리 수업 앱도 같아요', tag: '게임에서 수업으로', duration: 8, color: '#4565be' },
  { title: '이제 내가 부탁할 차례', tag: '바이브코딩으로 시작', duration: 10, color: '#6b5bb0' },
];
export const TOTAL = scenes.reduce((sum, scene) => sum + scene.duration, 0);
export const starts = scenes.map((_, i) => scenes.slice(0, i).reduce((sum, s) => sum + s.duration, 0));
export const captions = [
  [[0, '원하는 것을 말로 부탁하면 AI가 코드를 써 줘요.', '이렇게 만드는 방법을 바이브코딩이라고 해요.'], [7.5, '나온 화면을 눌러 보고, 이상하면 다시 부탁해요.', '코드는 AI가 쓰고, 무엇을 만들지는 내가 정해요.']],
  [[0, '화면에 무엇이 있는지는 HTML로 적어요.', '캐릭터와 코인, 점수판이 들어갈 자리를 만들어요.'], [7, '색과 모양은 CSS로 꾸며요.', '옷 색과 금색 코인, 둥근 모양이 입혀져요.'], [14, '누르면 일어나는 일은 JS(자바스크립트)가 맡아요.', '캐릭터가 점프하고, 코인이 빙글빙글 돌아요.']],
  [[0, '내가 보는 캐릭터와 아이템, 점수판을 살펴봐요.', 'HTML·CSS·JS로 만든 이 화면을 프론트엔드라고 해요.'], [8, '내가 걷고 점프하면 화면 속 캐릭터도 움직여요.', '캐릭터의 움직임과 아이템 모양도 화면에서 보여 줘요.']],
  [[0, '내가 코인에 닿으면 서버로 신호를 보내요.', '화면 뒤에서 규칙을 확인하는 곳을 백엔드라고 해요.'], [9, '서버가 정말 닿았는지 확인하고 보상을 계산해요.', '결과가 돌아오면 내 화면의 점수가 바뀌어요.']],
  [[0, '내 코인과 보석, 레벨과 경험치를 창고에 넣어요.', '기록을 오래 보관하는 곳을 DB라고 해요.'], [8, '내 경험치가 꽉 차면 레벨이 올라가요!', '바뀐 레벨도 DB에 보관해요.']],
  [[0, '게임을 껐다 다시 켜도 내 기록을 불러와요.', '서버가 DB에서 기록을 꺼내 내 화면으로 보내요.'], [10, '내 화면은 서버와 이야기하고 서버는 DB에 기록해요.', '세 부분이 함께 움직여 내 게임을 이어 줘요.']],
  [[0, '내가 글을 쓰고 저장할 때도 같은 일이 일어나요.', '화면에서 쓰고, 서버가 확인하고, DB에 보관해요.']],
  [[0, 'HTML 파일 하나에 HTML·CSS·JS가 함께 들어 있어요.', '오늘은 AI에게 부탁해서 이 파일부터 만들어요.'], [5, '나온 화면을 눌러 보고, 바꿀 곳 하나를 내가 정해요.', '코드는 AI가, 결정은 내가!']],
];
export function stateAt(seconds) {
  const time = Math.max(0, Math.min(TOTAL, seconds));
  let scene = starts.findIndex((start, i) => time < start + scenes[i].duration);
  if (scene < 0) scene = scenes.length - 1;
  const local = time - starts[scene];
  const caption = captions[scene].filter(c => local >= c[0]).at(-1).slice(1);
  const at = (original, sec) => starts[original + PRE] + sec;
  const j = scene - PRE;
  const reward = time >= at(1, 15);
  const levelUp = time >= at(2, 10);
  const off = j === 3 && local >= 1.5 && local < 4.5;
  const restoring = j === 3 && local >= 4.5 && local < 9;
  return { time, scene, local, caption, coins: reward ? 8 : 7, gems: 2,
    level: levelUp ? 4 : 3, xp: levelUp ? 0 : reward ? 100 : 90,
    saved: time >= at(2, 4), off, restoring, restored: j >= 3 && local >= 9,
    progress: time / TOTAL };
}
