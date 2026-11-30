import * as THREE from 'three';
import { scenes, starts, TOTAL, PRE, stateAt } from './timeline.mjs';

const $ = id => document.getElementById(id);
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const vec = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const stage = $('stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
} catch (error) {
  $('error').hidden = false;
  $('error').textContent = '3D 화면을 열지 못했어요. Chrome 설정에서 그래픽 가속을 켠 뒤 다시 열어 주세요. 실행법은 README.md에 있어요.';
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('canvas-host').appendChild(renderer.domElement);
renderer.domElement.setAttribute('aria-hidden', 'true');
renderer.domElement.addEventListener('webglcontextlost', event => {
  event.preventDefault(); paused = true; syncPlay();
  $('error').hidden = false;
  $('error').textContent = '3D 화면 연결이 끊어졌어요. 페이지를 새로고침하면 다시 시작해요.';
});
const world = new THREE.Scene();
world.background = new THREE.Color('#f5f1e8');
const camera = new THREE.OrthographicCamera(-15, 15, 8, -8, .1, 100);
world.add(new THREE.HemisphereLight('#fff8df', '#99ad9c', 2.6));
const sun = new THREE.DirectionalLight('#ffffff', 3.1);
sun.position.set(-7, 17, 11); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 15, bottom: -15, near: 1, far: 50 });
sun.shadow.normalBias = .045; sun.shadow.bias = -.0003; world.add(sun);
const materials = new Map();
function mat(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({ color }));
  return materials.get(color);
}
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
function box(parent, x, y, z, w, h, d, color, shadow = true) {
  const mesh = new THREE.Mesh(boxGeometry, mat(color));
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
  mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
}
const floor = box(world, 0, -.34, 0, 150, .25, 120, '#f5f1e8', false);
const front = group(world, -8, 0, 0), server = group(world, 2, 0, -1), db = group(world, 10, 0, -1);
// One continuous diorama: a game inside a monitor, machinery behind it, then a filing vault.
box(front, 0, .1, .4, 8.7, .4, 5.4, '#97c6a4');
const studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .12, .08, 8), mat('#b0d6b0'), 88);
const dummy = new THREE.Object3D(); let studIndex = 0;
for (let x = -5; x <= 5; x++) for (let z = -3; z <= 4; z++) {
  dummy.position.set(x * .73, .34, z * .56); dummy.updateMatrix(); studs.setMatrixAt(studIndex++, dummy.matrix);
}
front.add(studs);
box(front, 0, 3.25, -1.9, 8.5, 5.9, .28, '#d2e9d8', false);
box(front, -4.4, 3.2, -.9, .3, 6.4, 2.5, '#244c42');
box(front, 4.4, 3.2, -.9, .3, 6.4, 2.5, '#244c42');
box(front, 0, 6.3, -.9, 9.1, .3, 2.5, '#244c42');
box(front, 0, .4, 2.1, 9.1, .25, .3, '#244c42');
box(front, 0, -.02, 1.9, 2, .3, 1.1, '#244c42');
// Block clouds, stepping stones and a toy tree, all local primitive geometry.
for (const [x,y] of [[-2.5,4.5],[2,4.8]]) {
  box(front,x,y,-1.66,1.6,.4,.28,'#f6fcf2',false);
  box(front,x-.2,y+.3,-1.66,.8,.4,.28,'#f6fcf2',false);
}
box(front, -3, .65, -.6, .8, .55, .8, '#71aa87');
box(front, 3.3, 1, -1, .3, 1.2, .3, '#94754d');
box(front, 3.3, 2, -1, 1.1, 1.2, 1, '#5eaa83');
const player = group(front, -1.9, .4, 1);
box(player,0,1.45,0,.96,1.05,.6,'#ef7753');
box(player,0,2.38,0,.86,.86,.82,'#ffd69a');
box(player,0,2.84,-.04,.96,.22,.9,'#344d43');
box(player,-.19,2.42,.424,.09,.12,.04,'#263b34',false);
box(player,.19,2.42,.424,.09,.12,.04,'#263b34',false);
box(player,0,2.18,.43,.24,.055,.04,'#b9714a',false);
box(player,0,1.55,.32,.43,.16,.04,'#ffcb61',false);
const limbs = [];
for (const sign of [-1,1]) {
  const arm = group(player,sign*.67,1.84,0);
  box(arm,0,-.39,0,.3,.88,.4,'#ffd69a'); limbs.push(arm);
  const leg = group(player,sign*.25,.95,0);
  box(leg,0,-.35,0,.4,.7,.46,'#3e788d');
  box(leg,0,-.72,.1,.43,.2,.65,'#f9f4dc'); limbs.push(leg);
}
const coin = group(front, 1.35, 1.25, 1);
const coinMesh = new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.16,12),mat('#ffca45'));
coinMesh.rotation.x=Math.PI/2; coinMesh.castShadow=true; coin.add(coinMesh);
box(coin,0,0,.1,.09,.45,.05,'#fff3ac',false);
const gems = [];
for (const x of [2.4,3.35]) {
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.36),mat('#62bfe0'));
  gem.position.set(x,.95,1.7); gem.castShadow=true; front.add(gem); gems.push(gem);
}
box(server,0,.05,0,5.5,.3,4.5,'#e9bf84');
box(server,0,2.35,0,4.2,4.4,3.1,'#de8950');
box(server,0,4.65,0,4.7,.35,3.6,'#b56839');
box(server,0,2.35,1.6,3.6,3.7,.1,'#ffe0ad');
box(server,1.35,5.1,-.65,.65,.7,.65,'#b56839');
const gears = [];
for (const [x,y,r] of [[-.75,3.2,.68],[.8,2.5,.51]]) {
  const gear = group(server,x,y,1.8);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r,r,.22,12),mat('#b36736'));
  hub.rotation.x=Math.PI/2; gear.add(hub);
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    const tooth=box(gear,Math.cos(a)*r,Math.sin(a)*r,0,.26,.26,.27,'#b36736');tooth.rotation.z=a;
  }
  box(gear,0,0,.2,.23,.23,.12,'#ffda8c'); gears.push(gear);
}
for(let i=0;i<3;i++)box(server,-.8+i*.8,1,1.8,.47,.2,.15,'#fff3ce',false);
box(db,0,.05,0,5.3,.3,4.5,'#aebee7');
box(db,0,2.6,0,4.3,5,3,'#6a88c6');
box(db,0,5.2,0,4.7,.3,3.4,'#405e9b');
const drawers = [];
for (let i=0;i<4;i++) {
  const drawer=group(db,0,4.42-i*1.13,1.55);
  box(drawer,0,0,0,3.8,.94,.35,i%2?'#d7e2fa':'#c6d5f1');
  box(drawer,1.45,0,.23,.23,.12,.12,'#5874b0'); drawers.push(drawer);
}
// Soft glows without post-processing or expensive real-time point lights.
const beamMaterial = new THREE.MeshBasicMaterial({color:'#ffe17a',transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,7,16,1,true),beamMaterial);
front.add(beam);
const confetti = group(front);
for(let i=0;i<34;i++)box(confetti,0,0,0,.12,.24,.12,['#ffc94b','#ef7753','#5ebcaf','#6c89ce'][i%4],false);
const blackout = box(front,0,3.18,2.3,8.45,5.8,.08,'#203a34',false);
blackout.material = new THREE.MeshBasicMaterial({color:'#203a34',transparent:true,opacity:.97});
const packet = group(world);
box(packet,0,0,0,.65,.48,.3,'#fff3b8');
const stripe=box(packet,0,0,.17,.4,.055,.025,'#ce8736',false);stripe.rotation.z=-.5;
const packetOutline = new THREE.BoxHelper(packet, '#f7ba39'); world.add(packetOutline);
const highlightPlayer = new THREE.BoxHelper(player,'#f4bd22'); front.add(highlightPlayer);
// BoxHelper vertices are in world space, so keep helpers at the world root.
front.remove(highlightPlayer); world.add(highlightPlayer);
const highlightCoin = new THREE.BoxHelper(coin,'#f4bd22');world.add(highlightCoin);
const highlightGems = gems.map(g=>{const h=new THREE.BoxHelper(g,'#f4bd22');world.add(h);return h;});
const arrowGroup=group(world);
for(const [a,b,color] of [[vec(-3,1.1,2),vec(-.6,1.1,2),'#bd753b'],[vec(4.8,1.1,2),vec(7.2,1.1,2),'#607eb8']]) {
  const direction=b.clone().sub(a);arrowGroup.add(new THREE.ArrowHelper(direction.clone().normalize(),a,direction.length(),color,.38,.25));
  const backStart=b.clone().add(vec(0,-.55,.1));
  arrowGroup.add(new THREE.ArrowHelper(direction.clone().normalize().negate(),backStart,direction.length(),'#829488',.38,.25));
}
// Scene 2 (HTML·CSS·JS) starts grey and paints in: remember each shared material's colour.
const greys=new Map(),hsl={};
for(const [hex,m] of materials){m.color.getHSL(hsl);greys.set(hex,new THREE.Color().setHSL(0,0,Math.min(.9,hsl.l*.55+.4)));}
let lastPaint=-1;
function paintWorld(paint){
  if(paint===lastPaint)return;lastPaint=paint;
  for(const [hex,m] of materials){m.color.set(hex);if(paint<1)m.color.lerp(greys.get(hex),1-paint);}
}
const fmt=sec=>`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(Math.floor(sec%60)).padStart(2,'0')}`;
const show=(id,on)=>$(id).classList.toggle('hidden-step',!on);
const vibeAsk='코인을 모으면 점수가 오르는 게임을 만들어 줘.';
const tagTexts=[
  ['<캐릭터>','<코인>','<보석>','<점수판>'],
  ['주황 옷 · 네모 머리','금색 · 둥글게','하늘색','하얀 판'],
  ['팔다리 · 점프','빙글빙글','둥실둥실','숫자 바뀜'],
];
const tagColors=['#d0692a','#3a6fc4','#b8901a'];
let width=1,height=1;
function resize(){ width=stage.clientWidth;height=stage.clientHeight;renderer.setSize(width,height); }
new ResizeObserver(resize).observe(stage); resize();
const projected = new THREE.Vector3();
const levelSaveStart = 12, levelSaveDuration = 3;
const levelSaveArrival = levelSaveStart + levelSaveDuration;
function label(id, position, visible=true) {
  const element=$(id);element.style.display=visible?'':'none'; if(!visible)return;
  projected.copy(position).project(camera);
  element.style.left=`${(projected.x*.5+.5)*width}px`;
  let top = (-projected.y*.5+.5)*height;
  // These two-line labels extend upward from their anchor. Keep the full text inside the canvas.
  if (element.classList.contains('world-label')) top = Math.max(top, element.offsetHeight + 12);
  element.style.top=`${top}px`;
}
function route(a,b,progress,text) {
  const p=ease(progress);packet.visible=progress>=0&&progress<=1;
  packet.position.copy(a).lerp(b,p);packet.position.y+=Math.sin(p*Math.PI)*2;
  packet.rotation.set(.1, p*Math.PI*2, -.15*Math.sin(p*Math.PI));
  $('packet-label').textContent=text;
}
let elapsed=0,paused=false,last=performance.now(),lastScene=-1;
function syncPlay(){ $('play').innerHTML=elapsed>=TOTAL?'↻ <span>다시 재생</span>':paused?'▶ <span>재생</span>':'Ⅱ <span>일시정지</span>'; $('play').setAttribute('aria-label',elapsed>=TOTAL?'처음부터 다시 재생':paused?'재생':'일시정지'); }
function go(i){elapsed=starts[Math.max(0,Math.min(scenes.length-1,i))];last=performance.now();lastScene=-1;syncPlay();render();}
function toggle(){if(elapsed>=TOTAL){elapsed=0;paused=false;}else paused=!paused;last=performance.now();syncPlay();render();}
$('previous').addEventListener('click',()=>go(stateAt(elapsed).scene-1));
$('next').addEventListener('click',()=>go(stateAt(elapsed).scene+1));
$('play').addEventListener('click',toggle);
scenes.forEach((s,i)=>{const b=document.createElement('button');b.textContent=i+1;b.setAttribute('aria-label',`${i+1}장면: ${s.title}`);b.addEventListener('click',()=>go(i));$('scene-dots').appendChild(b);});
document.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.code==='Space' && event.target.closest('button'))return; // Native button activation stays accessible.
  if(!['ArrowLeft','ArrowRight','Space'].includes(event.code))return;
  event.preventDefault();
  if(event.code==='Space')toggle();else go(stateAt(elapsed).scene+(event.code==='ArrowRight'?1:-1));
});
document.addEventListener('visibilitychange',()=>{last=performance.now();});
function render(){
  const s=stateAt(elapsed),t=s.local,i=s.scene,j=i-PRE; // j: original scenes 0 front … 4 class app, 5 closing
  const code=i===1,phase=code?(t<7?0:t<14?1:2):-1;
  if(i!==lastScene){
    $('title').textContent=scenes[i].title;$('tag').textContent=scenes[i].tag;
    $('chapter').textContent=`${String(i+1).padStart(2,'0')} / ${String(scenes.length).padStart(2,'0')}`;document.documentElement.style.setProperty('--accent',scenes[i].color);
    [...$('scene-dots').children].forEach((b,n)=>{if(n===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
    $('previous').disabled=i===0;$('next').disabled=i===scenes.length-1;lastScene=i;
  }
  $('caption-1').textContent=s.caption[0];$('caption-2').textContent=s.caption[1];
  $('time').textContent=`${fmt(elapsed)} / ${fmt(TOTAL)}`;
  $('progress').setAttribute('aria-valuenow',Math.floor(elapsed));$('progress').firstElementChild.style.width=`${s.progress*100}%`;
  // Ease out from the screen to reveal the buildings behind it; retain that world thereafter.
  const reveal=j<=0?0:j===1?ease(t/4):1;
  const centerX=mix(-8,0,reveal),span=mix(13.4,29.5,reveal);
  const halfH=Math.max(span/(width/height)/2,j<=0?4.75:4.7);
  camera.left=-halfH*width/height;camera.right=halfH*width/height;camera.top=halfH;camera.bottom=-halfH;
  camera.position.set(centerX+7,12.5,28);camera.lookAt(centerX,3.05,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  server.visible=db.visible=reveal>.01;arrowGroup.visible=j===3&&t>9;
  paintWorld(code?ease((t-7)/3):1);
  // Before the JS step the world is still: nothing moves until "움직임" is added.
  // In scene 2 the character stays left of the coin so the tags never cover it; JS makes it jump in place.
  const moving=j===0||phase===2,mt=code?t-14:t,spin=j>=0||phase===2;
  const walk=code?-1.7:moving?Math.sin(mt*.85)*1.2:j===1?mix(-1.9,1.35,ease(t/2.8)):1.35;
  const jump=moving?Math.max(0,Math.sin((mt-2)*1.45))*(code?.35:.8):0;
  player.position.set(walk,.4+jump,1);player.rotation.y=moving&&!code?Math.sin(mt*.85)*.15:0;
  player.visible=!s.off&&!s.restoring;
  limbs.forEach((limb,n)=>{limb.rotation.x=moving?Math.sin(mt*5+(n%2?Math.PI:0)+(n>1?Math.PI:0))*.43:j===2&&t>10&&t<14&&n%2===0?-2:0;});
  coin.position.y=1.4+(spin?Math.sin(elapsed*2)*.1:0);coin.rotation.y=spin?elapsed*1.8:0;
  coin.visible=j<=0||(j===1&&t<2.8);
  gems.forEach((g,n)=>{g.rotation.y=spin?elapsed+n:.4;g.position.y=.95+(spin?Math.sin(elapsed*2+n)*.09:0);g.visible=!s.off&&!s.restoring;});
  gears.forEach((g,n)=>{g.rotation.z=elapsed*(n===0?.6:-.8)*(j===1?2:1);});
  highlightPlayer.visible=j===0&&t>=2&&t<7;
  highlightCoin.visible=j===0&&t>=7&&t<10;
  highlightGems.forEach(h=>{h.visible=j===0&&t>=10&&t<12;h.update();});
  highlightPlayer.update();highlightCoin.update();
  $('hud').classList.toggle('highlight',j===0&&t>=12);$('hud').classList.toggle('grey',code&&t<8.5);
  $('coins').textContent=s.coins;$('level').textContent=s.level;$('xp-fill').style.width=`${s.xp}%`;$('xp-text').textContent=`경험치 ${s.xp} / 100`;
  const scoreVisible=!s.off&&!s.restoring&&j<4;
  label('hud',vec(-8,5.28,1.4),scoreVisible);
  label('front-label',vec(-8,6.8,0),j>=0&&j<4);
  label('server-label',vec(2,6.45,-1),reveal>.85&&j<4);
  label('db-label',vec(10,6.45,-1),reveal>.85&&j<4);
  let rule='';
  if(j===1){if(t>=6&&t<9)rule='정말 닿았나?';else if(t>=9&&t<11.5)rule='코인 +1';else if(t>=11.5&&t<13.5)rule='경험치 +10';else if(t>=15&&t<19)rule='확인 끝! 결과를 보냈어요';}
  if(j===2&&t<4)rule='바뀐 기록을 보관해요';
  if(j===2&&t>=9&&t<12.5)rule='경험치 100 → 레벨 +1';
  if(j===3&&t>=4.5&&t<6.3)rule='내 기록을 요청해요';
  $('rule').textContent=rule;label('rule',vec(2,5.1,2),!!rule);
  packet.visible=false;
  if(j===1&&t>=2.8&&t<6)route(vec(-6.65,1.5,1),vec(2,3,1), (t-2.8)/3.2,'코인에 닿았어요');
  if(j===1&&t>=13.5&&t<15)route(vec(2,3,1),vec(-8,3,1),(t-13.5)/1.5,'코인 +1 · 경험치 +10');
  if(j===2&&t<4)route(vec(2,3,1),vec(10,4.42,1),t/4,'기록 저장');
  if(j===2&&t>=levelSaveStart&&t<levelSaveArrival)route(vec(2,3,1),vec(10,2.16,1),(t-levelSaveStart)/levelSaveDuration,'레벨 4 저장');
  if(j===3&&t>=4.5&&t<5.5)route(vec(-8,3,1),vec(2,3,1),t-4.5,'기록을 불러와요');
  if(j===3&&t>=5.5&&t<6.5)route(vec(2,3,1),vec(10,3,1),t-5.5,'내 기록 요청');
  if(j===3&&t>=6.5&&t<7.7)route(vec(10,3,1),vec(2,3,1),(t-6.5)/1.2,'코인 8 · 보석 2 · 레벨 4');
  if(j===3&&t>=7.7&&t<9)route(vec(2,3,1),vec(-8,3,1),(t-7.7)/1.3,'내 기록 도착!');
  packetOutline.visible=packet.visible;packetOutline.update();label('packet-label',packet.position,packet.visible);
  const levelSaved=elapsed>=starts[PRE+2]+levelSaveArrival;
  const savedCoins=s.saved?8:7,savedLevel=levelSaved?4:3,savedXP=levelSaved?0:s.saved?100:90;
  const drawerTexts=[`코인  ${savedCoins}`,`보석  2`,`레벨  ${savedLevel}`,`경험치  ${savedXP} / 100`];
  drawers.forEach((d,n)=>{
    const active=j===2&&((t>=3&&t<7)||(n>=2&&t>=14&&t<17));
    d.position.z=1.55+(active?Math.sin(clamp((t>=14?t-14:t-3)/3)*Math.PI)*.65:0);
    $('drawer-'+n).textContent=drawerTexts[n];
    $('drawer-'+n).classList.toggle('just-saved',n===2&&j===2&&t>=levelSaveArrival&&t<levelSaveArrival+2);
    label('drawer-'+n,vec(10,d.position.y,d.position.z-.6),reveal>.85&&j<4);
  });
  blackout.visible=s.off;
  $('power-state').textContent=s.off?'게임을 껐어요':s.restoring?'내 기록을 불러와요…':j===3&&t>=9&&t<12?'레벨 4 · 내 아이템 그대로!':'';
  label('power-state',vec(-8,3.4,2.5),j===3&&t>=1.5&&t<12);
  const party=j===2&&t>=10&&t<14.5;
  beam.visible=confetti.visible=party;beam.position.set(player.position.x,3.6,1);
  beamMaterial.opacity=.18+Math.sin(t*8)*.07;
  confetti.children.forEach((p,n)=>{
    const age=(t-10)*(1+(n%5)*.03),a=n*2.399;
    p.position.set(player.position.x+Math.cos(a)*age*.8,1.8+age*3.1-age*age*.6+(n%4)*.2,1+Math.sin(a)*age*.7);
    p.rotation.set(age*2+n,age*3,age+n);
  });
  label('celebration',vec(front.position.x+player.position.x,3.5,1),party);
  const highlightText=t<7?'캐릭터와 움직임':t<10?'반짝이는 코인':t<12?'아이템 모양':'내 점수판';
  $('highlight-label').textContent=highlightText;label('highlight-label',vec(-8,0,3.5),j===0&&t>=2);
  $('flow').style.display=j===3&&t>=10?'flex':'none';
  const overlay=i===0||j===4||j===5;
  $('app-connection').hidden=j!==4;$('vibe').hidden=i!==0;$('finale').hidden=j!==5;
  $('labels').style.visibility=overlay?'hidden':'visible';
  // Scene 1: ask → AI writes code → I press, judge and ask again.
  if(i===0){
    $('vibe-ask').textContent=vibeAsk.slice(0,Math.floor(vibeAsk.length*clamp((t-.5)/2.5)));
    for(let n=0;n<4;n++){show('vibe-l'+n,t>=3+n);show('vibe-c'+n,t>=7.5+n);}
    show('vibe-motto',t>=11.5);
  }
  // Scene 2: tags and code rows follow the HTML → CSS → JS steps.
  $('code-card').hidden=!code;
  if(code){
    ['row-html','row-css','row-js'].forEach((id,n)=>{$(id).style.display=n<=phase?'':'none';$(id).classList.toggle('active',n===phase);$(id).classList.toggle('dim',n<phase);});
    const tags=[['tag-player',vec(front.position.x+player.position.x,player.position.y+3.1,1)],['tag-coin',vec(front.position.x+1.35,coin.position.y+.75,1)],['tag-gem',vec(front.position.x+2.9,1.65,1.7)],['tag-score',vec(-8,6.35,1.4)]];
    tags.forEach(([id,at],n)=>{$(id).textContent=tagTexts[phase][n];$(id).style.setProperty('--tagc',tagColors[phase]);label(id,at,t>=1);});
  }else ['tag-player','tag-coin','tag-gem','tag-score'].forEach(id=>label(id,null,false));
  if(j===5){for(let n=0;n<3;n++)show('fin-'+n,t>=.6+n*.8);show('fin-ask',t>=3.2);}
  $('save-status').textContent=t>=3?'✓ 확인했어요 · DB로 보내요':'내용을 확인해요';
  $('saved-writing').textContent=t>=5?'✓ 내 글을 저장했어요':'글이 도착해요';
  renderer.render(world,camera);
}
function frame(now){
  const delta=Math.max(0,(now-last)/1000);last=now;
  if(!paused&&!document.hidden){elapsed=Math.min(TOTAL,elapsed+delta);if(elapsed===TOTAL){paused=true;syncPlay();}}
  render();requestAnimationFrame(frame);
}
syncPlay();render();requestAnimationFrame(frame);
