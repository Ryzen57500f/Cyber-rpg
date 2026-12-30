/* ===== Cyber-RPG: Albion-style map + game logic ===== */

/* ---- Audio ---- */
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function beep(type){
  if(audioCtx.state==='suspended') audioCtx.resume();
  const osc=audioCtx.createOscillator();
  const gain=audioCtx.createGain();
  osc.connect(gain); gain.connect(audioCtx.destination);
  const now=audioCtx.currentTime;
  if(type==='hit'){osc.type='square';osc.frequency.setValueAtTime(150,now);osc.frequency.exponentialRampToValueAtTime(60,now+0.1);gain.gain.setValueAtTime(0.1,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.1);osc.start(now);osc.stop(now+0.1);}
  else if(type==='dmg'){osc.type='sawtooth';osc.frequency.setValueAtTime(100,now);osc.frequency.exponentialRampToValueAtTime(40,now+0.15);gain.gain.setValueAtTime(0.15,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.15);osc.start(now);osc.stop(now+0.15);}
  else if(type==='xp'){osc.type='triangle';osc.frequency.setValueAtTime(400,now);osc.frequency.exponentialRampToValueAtTime(900,now+0.15);gain.gain.setValueAtTime(0.1,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.15);osc.start(now);osc.stop(now+0.15);}
  else if(type==='win'){osc.type='triangle';[400,500,600,800].forEach((f,i)=>{osc.frequency.setValueAtTime(f,now+i*0.1);});gain.gain.setValueAtTime(0.1,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.5);osc.start(now);osc.stop(now+0.5);}
  else if(type==='ui'){osc.type='sine';osc.frequency.setValueAtTime(600,now);gain.gain.setValueAtTime(0.05,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.08);osc.start(now);osc.stop(now+0.08);}
  else if(type==='heal'){osc.type='sine';osc.frequency.setValueAtTime(500,now);osc.frequency.exponentialRampToValueAtTime(900,now+0.2);gain.gain.setValueAtTime(0.08,now);gain.gain.exponentialRampToValueAtTime(0.01,now+0.2);osc.start(now);osc.stop(now+0.2);}
}

/* ---- Game data ---- */
const STATE={
  name:'Разрушитель', hp:100, maxHp:100, atk:10, def:0, lvl:1, xp:0, needXp:30,
  weapon:'Кулаки', weaponAtk:0,
  armor:'Лохмотья', armorDef:0,
  item:'—', itemBonus:0,
  servers:[false,false,false,false,false],
  day:1, log:[], enemy:null, defend:false, currentLocation:'slums',
  str:5, agi:5, int:5, vit:5, statPoints:0, skillPoints:0, skills:[],
  gold:50, skillCooldowns:{}, evadeNext:false,
  kills:0, visitedLocations:{slums:true}, questsCompleted:[]
};

const SERVERS=[
  'Север-1 (Западный сектор)',
  'Север-2 (Центральный узел)',
  'Север-3 (Восточный блок)',
  'Север-4 (Южный периметр)',
  'Север-5 (Ядро)'
];

const ENEMIES=[
  {name:'Сканер-дроид', icon:'🤖', tier:1, hp:40, atk:5, def:1, xp:18, loot:['Острый кабель', 2], dropChance:0.5},
  {name:'Чумной бот', icon:'🦠', tier:1, hp:35, atk:6, def:0, xp:20, loot:['Острый кабель', 1], dropChance:0.4},
  {name:'Киборг-охранник', icon:'🦾', tier:2, hp:65, atk:8, def:3, xp:30, loot:['Холодный клинок', 6], dropChance:0.4},
  {name:'Бронедрон', icon:'🛩️', tier:2, hp:50, atk:7, def:4, xp:28, loot:['Холодный клинок', 3], dropChance:0.35},
  {name:'Техник машин', icon:'🔧', tier:2, hp:55, atk:7, def:2, xp:24, loot:['Усиленные перчатки', 4], dropChance:0.45},
  {name:'Охранник сервера', icon:'🛡️', tier:3, hp:90, atk:11, def:5, xp:50, loot:['Кибер-нейросеть', 8], dropChance:0.35},
  {name:'Снайпер-дроид', icon:'🎯', tier:3, hp:70, atk:12, def:2, xp:45, loot:['Кибер-нейросеть', 4], dropChance:0.3},
  {name:'Прототип охотника', icon:'🐺', tier:4, hp:125, atk:15, def:8, xp:80, loot:['Плазменный резак', 12], dropChance:0.25},
  {name:'Киберзомби', icon:'🧟', tier:4, hp:150, atk:10, def:6, xp:70, loot:['Плазменный резак', 6], dropChance:0.2},
  /* Боссы серверов — tier 5 */
  {name:'Страж Север-1', icon:'👹', tier:5, hp:300, atk:18, def:10, xp:200, loot:['Плазменный резак', 20], dropChance:1.0, boss:true, serverIdx:0},
  {name:'Страж Север-2', icon:'👹', tier:5, hp:350, atk:20, def:12, xp:250, loot:['Кибер-нейросеть', 25], dropChance:1.0, boss:true, serverIdx:1},
  {name:'Страж Север-3', icon:'👹', tier:5, hp:400, atk:22, def:14, xp:300, loot:['Холодный клинок', 30], dropChance:1.0, boss:true, serverIdx:2},
  {name:'Страж Север-4', icon:'👹', tier:5, hp:450, atk:25, def:16, xp:350, loot:['Усиленные перчатки', 35], dropChance:1.0, boss:true, serverIdx:3},
  {name:'Страж Ядра', icon:'😈', tier:5, hp:600, atk:30, def:20, xp:500, loot:['Ядерный кристалл', 50], dropChance:1.0, boss:true, serverIdx:4}
];

/* Albion-style map: fixed positions for zones + connections + tier difficulty */
const MAP_POS={
  slums:{x:100,y:450}, scrap_yard:{x:220,y:370}, factory:{x:340,y:430},
  downtown:{x:470,y:280}, power_plant:{x:180,y:180}, server_alpha:{x:320,y:100},
  server_beta:{x:570,y:180}, server_gamma:{x:650,y:340}, old_city:{x:580,y:470},
  server_delta:{x:430,y:520}, core_access:{x:300,y:490}, server_omega:{x:490,y:510},
  sewers:{x:160,y:540}, outpost:{x:260,y:310}, data_hub:{x:390,y:190},
  server_farm:{x:610,y:250}, research_lab:{x:510,y:420}, black_zone:{x:390,y:580}
};

const MAP={
  slums:{name:'Бассы',tier:1,desc:'Тщетные улочки под завалами.',connections:['scrap_yard','factory','sewers'],enemy:0,resources:['металлолом'],city:false,economicValue:'низкая',visualStyle:'руины',pointsOfInterest:[]},
  scrap_yard:{name:'Свалка',tier:1,desc:'Горы металла и старых дроидов.',connections:['slums','downtown','sewers'],enemy:1,resources:['металлолом','электроника'],city:false,economicValue:'низкая',visualStyle:'индустриальный мусор',pointsOfInterest:[]},
  factory:{name:'Завод',tier:2,desc:'Сборочные линии машин.',connections:['slums','server_alpha','outpost'],enemy:2,resources:['компоненты','металл'],city:false,economicValue:'средняя',visualStyle:'заводской цех',pointsOfInterest:[]},
  downtown:{name:'Центр города',tier:2,desc:'Руины бывшего центра.',connections:['scrap_yard','power_plant','server_beta','outpost'],enemy:3,resources:['компоненты'],city:false,economicValue:'средняя',visualStyle:'городские руины',pointsOfInterest:[]},
  power_plant:{name:'Электростанция',tier:2,desc:'Энергоузел города.',connections:['downtown','server_gamma','data_hub'],enemy:2,resources:['электроника','топливо'],city:false,economicValue:'высокая',visualStyle:'энергетический узел',pointsOfInterest:[]},
  server_alpha:{name:'Сервер-Альфа',tier:3,desc:'Первый центральный сервер.',connections:['factory','data_hub'],serverIdx:0,resources:['данные','чипы'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  server_beta:{name:'Сервер-Бета',tier:3,desc:'Второй сервер узла.',connections:['downtown','server_farm'],serverIdx:1,resources:['данные','чипы'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  server_gamma:{name:'Сервер-Гамма',tier:4,desc:'Третий сервер.',connections:['power_plant','old_city','server_farm'],serverIdx:2,resources:['данные','чипы','шифры'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  data_hub:{name:'Центр данных',tier:3,desc:'Архивы машин.',connections:['power_plant','server_alpha','server_farm'],enemy:5,resources:['данные','шифры'],city:false,economicValue:'высокая',visualStyle:'архив',pointsOfInterest:['хранилище архивов']},
  server_farm:{name:'Ферма серверов',tier:3,desc:'Ряды серверных стоек.',connections:['server_beta','server_gamma','data_hub'],enemy:5,resources:['чипы','данные'],city:false,economicValue:'высокая',visualStyle:'серверная',pointsOfInterest:[]},
  old_city:{name:'Старый город',tier:4,desc:'Заброшенные кварталы.',connections:['server_gamma','server_delta','research_lab'],enemy:7,resources:['металлолом','компоненты'],city:true,economicValue:'средняя',visualStyle:'городские руины',pointsOfInterest:['пристанище сопротивления']},
  server_delta:{name:'Сервер-Дельта',tier:4,desc:'Четвёртый сервер.',connections:['old_city','core_access','research_lab','server_omega'],serverIdx:3,resources:['данные','чипы','шифры'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  core_access:{name:'Проход в ядро',tier:5,desc:'Последняя преграда перед ядром.',connections:['server_delta','server_omega','black_zone'],enemy:8,resources:['топливо','чипы'],city:false,economicValue:'критическая',visualStyle:'корidor сервера',pointsOfInterest:['шлюз ядра']},
  server_omega:{name:'Сервер-Омега (Ядро)',tier:5,desc:'Главный сервер машин.',connections:['core_access','black_zone','server_delta'],serverIdx:4,resources:['данные','чипы','шифры'],city:false,economicValue:'критическая',visualStyle:'серверная ядра',pointsOfInterest:['ядро сети']},
  sewers:{name:'Канализация',tier:1,desc:'Тёмные тоннели под городом.',connections:['slums','scrap_yard'],enemy:1,resources:['металлолом'],city:false,economicValue:'низкая',visualStyle:'тоннели',pointsOfInterest:[]},
  outpost:{name:'Застава сопротивления',tier:2,desc:'Убежище бойцов.',connections:['factory','downtown'],enemy:2,resources:['оружие','броня'],city:true,economicValue:'средняя',visualStyle:'лагерь бойцов',pointsOfInterest:['штаб сопротивления']},
  research_lab:{name:'Секретная лаборатория',tier:4,desc:'Эксперименты над киборгами.',connections:['old_city','server_delta'],enemy:7,resources:['чипы','биоматериал'],city:false,economicValue:'высокая',visualStyle:'лаборатория',pointsOfInterest:['лаборатория экспериментов']},
  black_zone:{name:'Чёрная зона',tier:5,desc:'Зона с аномалиями у ядра.',connections:['core_access','server_omega'],enemy:8,resources:['шифры','артефакты'],city:false,economicValue:'критическая',visualStyle:'аномальная зона',pointsOfInterest:['точка аномалии']}
};

const SKILLS=[
  {name:'Крепость',desc:'+25 макс.ХП за уровень',cost:1,maxLvl:5,type:'vit',effect:25},
  {name:'Силовой удар',desc:'+4 урона за уровень',cost:1,maxLvl:5,type:'str',effect:4},
  {name:'Ловкость',desc:'+2 брони за уровень',cost:1,maxLvl:5,type:'agi',effect:2},
  {name:'Кибер-интуиция',desc:'+20% опыта за уровень',cost:1,maxLvl:5,type:'int',effect:20}
];

const ITEMS=[
  {id:'cable',name:'Острый кабель',type:'weapon',atk:4,price:30,desc:'Урон +4'},
  {id:'blade',name:'Холодный клинок',type:'weapon',atk:8,price:60,desc:'Урон +8'},
  {id:'gloves',name:'Усиленные перчатки',type:'weapon',atk:12,price:100,desc:'Урон +12'},
  {id:'rags',name:'Лохмотья',type:'armor',def:0,price:0,desc:'Броня 0'},
  {id:'jacket',name:'Кожаная куртка',type:'armor',def:3,price:40,desc:'Броня +3'},
  {id:'vest',name:'Кибержилет',type:'armor',def:7,price:80,desc:'Броня +7'},
  {id:'injector',name:'Инъектор HP',type:'consumable',heal:40,price:25,desc:'Восстановить 40 HP'}
];

const QUESTS=[
  {id:'servers',name:'Разрушитель серверов',desc:'Уничтожь все центральные серверы машин.',total:5,reward:{gold:100,xp:300}},
  {id:'kills',name:'Очистка районов',desc:'Победите 20 врагов.',total:20,reward:{gold:60,xp:150}},
  {id:'explore',name:'Исследователь',desc:'Посетите 10 зон карты.',total:10,reward:{gold:80,xp:200}},
  {id:'lvl',name:'Ветеран',desc:'Достигните 5 уровня.',total:5,reward:{gold:50,xp:100}}
];

/* ---- DOM helpers ---- */
function $(id){return document.getElementById(id);}

function log(msg,cls=''){
  STATE.log.unshift('<div class="entry '+cls+'">'+msg+'</div>');
  if(STATE.log.length>50) STATE.log.pop();
  const el=$('log');
  if(el) el.innerHTML=STATE.log.join('');
}

function battleLog(msg,cls=''){
  const el=$('battleLog');
  if(!el) return;
  const div=document.createElement('div');
  div.className='entry '+(cls||'');
  div.textContent=msg;
  el.prepend(div);
  while(el.children.length>30) el.lastElementChild.remove();
}

/* ---- HUD & Hub ---- */
function renderHUD(){
  $('hudName').textContent=STATE.name;
  $('hudHp').textContent=STATE.hp;
  $('hudMaxHp').textContent=STATE.maxHp;
  $('hudLvl').textContent=STATE.lvl;
  $('hudGold').textContent=STATE.gold;
  $('hudServers').textContent=STATE.servers.filter(Boolean).length;
  $('hudDay').textContent=STATE.day;
}

function renderHub(){
  $('statName').textContent=STATE.name;
  $('statHp').textContent=STATE.hp;
  $('statMaxHp').textContent=STATE.maxHp;
  $('hpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  $('statAtk').textContent=STATE.atk+STATE.weaponAtk;
  $('statDef').textContent=STATE.def+STATE.armorDef;
  $('statLvl').textContent=STATE.lvl;
  $('statXp').textContent=STATE.xp;
  $('statNeedXp').textContent=STATE.needXp;
  $('statServers').textContent=STATE.servers.filter(Boolean).length;
  $('statStr').textContent=STATE.str;
  $('statAgi').textContent=STATE.agi;
  $('statInt').textContent=STATE.int;
  $('statVit').textContent=STATE.vit;
  $('statPoints').textContent=STATE.statPoints;
  $('skillPoints').textContent=STATE.skillPoints;
  $('statGold').textContent=STATE.gold;
  $('invWeapon').textContent=STATE.weapon+(STATE.weaponAtk?' (+'+STATE.weaponAtk+' урона)':'');
  $('invArmor').textContent=STATE.armor+(STATE.armorDef?' (+'+STATE.armorDef+' броня)':'');
  $('invItem').textContent=STATE.item+(STATE.itemBonus?' (+'+STATE.itemBonus+')':'');
  $('dayTag').textContent='День '+STATE.day;
  const s=$('serversView'); s.innerHTML='';
  SERVERS.forEach((n,i)=>{
    const d=document.createElement('div');
    d.className='server-row';
    const status = STATE.servers[i] ? 'УНИЧТОЖЕН' : 'АКТИВЕН';
    const cls = STATE.servers[i] ? 'done' : 'todo';
    d.innerHTML='<span class="name">'+n+'</span><span class="'+cls+'">'+status+'</span>';
    s.appendChild(d);
  });
  const el=$('log'); if(el) el.innerHTML=STATE.log.join('');
  renderHUD();
  renderSidebar();
  renderMiniMap();
  renderActionBar();
  renderQuestLog();
}

function addXp(amount){
  STATE.xp+=amount;
  log('Получено опыта: '+amount,'xp');
  beep('xp');
  while(STATE.xp>=STATE.needXp){
    STATE.xp-=STATE.needXp;
    STATE.lvl++;
    STATE.needXp=Math.floor(STATE.needXp*1.4);
    STATE.maxHp+=25; STATE.hp=STATE.maxHp;
    STATE.atk+=4; STATE.def+=2;
    STATE.statPoints+=2; STATE.skillPoints+=1;
    log('Повышение уровня! Теперь '+STATE.lvl+'. +2 очка характеристик, +1 очко навыка.','xp');
  }
  renderHub();
}

function giveLoot(name, atk, def, extra){
  if(name){
    if(atk>0){STATE.weapon=name; STATE.weaponAtk=atk; log('Новое оружие: '+name+' (+'+atk+' урона)','loot');}
    else if(def>0){STATE.armor=name; STATE.armorDef=def; log('Новая броня: '+name+' (+'+def+' броня)','loot');}
    else {STATE.item=name; STATE.itemBonus=extra||0; log('Найден предмет: '+name,'loot');}
    renderHub();
  }
}

function rest(){
  if(STATE.hp>=STATE.maxHp){log('Уже в полном здравии.');return;}
  STATE.hp=Math.min(STATE.maxHp,STATE.hp+30);
  STATE.day++;
  log('Вы поспали. Восстановлено 30 HP. День '+STATE.day+'.','heal');
  beep('heal');
  renderHub();
}

function saveGame(){
  localStorage.setItem('cyberrpg_save',JSON.stringify(STATE));
  log('Игра сохранена.');
}
function loadGame(){
  const raw=localStorage.getItem('cyberrpg_save');
  if(!raw){log('Сохранение не найдено.');return;}
  Object.assign(STATE,JSON.parse(raw));
  log('Игра загружена.');
  renderHub();
}
function newGame(){
  Object.assign(STATE,{
    name:$('#heroName')?$('#heroName').value||'Разрушитель':'Разрушитель',
    hp:100,maxHp:100,atk:10,def:0,lvl:1,xp:0,needXp:30,
    weapon:'Кулаки',weaponAtk:0,armor:'Лохмотья',armorDef:0,item:'—',itemBonus:0,
    servers:[false,false,false,false,false],day:1,log:[],enemy:null,defend:false,
    skillCooldowns:{},evadeNext:false,kills:0,visitedLocations:{slums:true},questsCompleted:[]
  });
  localStorage.removeItem('cyberrpg_save');
  $('prolog').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
}
function startGame(){
  const n=$('heroName').value.trim()||'Разрушитель';
  STATE.name=n;
  $('prolog').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
  beep('ui');
}
function toHub(){
  $('location').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
}

/* ---- Albion map: canvas rendering ---- */
const mapCanvas=$('mapCanvas');
const mapCtx=mapCanvas.getContext('2d');
const mapTooltip=$('mapTooltip');

let mapHoverZone=null;
let mapSelectedZone=null;

function resizeMap(){
  mapCanvas.width=mapCanvas.parentElement.clientWidth;
  mapCanvas.height=mapCanvas.parentElement.clientHeight;
  drawMap();
}
window.addEventListener('resize',resizeMap);

function drawMap(){
  const w=mapCanvas.width,h=mapCanvas.height;
  mapCtx.clearRect(0,0,w,h);

  const cur=STATE.currentLocation;
  const locData=MAP[cur];
  const conn=new Set(locData?locData.connections:[]);

  // draw connection lines
  mapCtx.strokeStyle='#3a2a16';
  mapCtx.lineWidth=2;
  Object.keys(MAP).forEach(id=>{
    const p1=MAP_POS[id];
    if(!p1) return;
    (MAP[id].connections||[]).forEach(to=>{
      const p2=MAP_POS[to];
      if(!p2) return;
      // draw each line once
      if(id>to) return;
      const active=conn.has(to) || (MAP[to]&&MAP[to].connections&&MAP[to].connections.includes(id));
      mapCtx.beginPath();
      mapCtx.moveTo(p1.x,p1.y);
      mapCtx.lineTo(p2.x,p2.y);
      mapCtx.strokeStyle=active?'#ffd36b':'#3a2a16';
      mapCtx.lineWidth=active?3:2;
      mapCtx.globalAlpha=active?0.9:0.35;
      mapCtx.stroke();
      mapCtx.globalAlpha=1;
    });
  });

  // draw zone nodes
  Object.keys(MAP).forEach(id=>{
    const p=MAP_POS[id];
    if(!p) return;
    const m=MAP[id];
    const isCur=(id===cur);
    const isConn=conn.has(id);
    const isDestroyed = (m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true) || false;

    // node glow
    if(isCur){mapCtx.fillStyle='rgba(255,211,107,0.25)';mapCtx.beginPath();mapCtx.arc(p.x,p.y,24,0,Math.PI*2);mapCtx.fill();}
    else if(isConn){mapCtx.fillStyle='rgba(255,211,107,0.12)';mapCtx.beginPath();mapCtx.arc(p.x,p.y,20,0,Math.PI*2);mapCtx.fill();}

    // node circle
    mapCtx.beginPath();
    mapCtx.arc(p.x,p.y,13,0,Math.PI*2);
    if(isCur){mapCtx.fillStyle=varSafe('--accent');mapCtx.strokeStyle='#fff';mapCtx.lineWidth=3;}
    else if(isConn){mapCtx.fillStyle='#5a4026';mapCtx.strokeStyle=varSafe('--accent');mapCtx.lineWidth=2;}
    else{mapCtx.fillStyle='#2a1d10';mapCtx.strokeStyle='#8a7048';mapCtx.lineWidth=1.5;}
    mapCtx.fill();
    mapCtx.stroke();

    // destroyed server marker
    if(isDestroyed){
      mapCtx.fillStyle=varSafe('--accent2');
      mapCtx.font='bold 14px sans-serif';
      mapCtx.textAlign='center';
      mapCtx.fillText('✖',p.x,p.y+5);
    }

    // zone icon/emoji
    mapCtx.font='16px sans-serif';
    mapCtx.textAlign='center';
    mapCtx.textBaseline='middle';
    mapCtx.fillText(zoneEmoji(id),p.x,p.y+1);

    // label under node
    mapCtx.fillStyle=isCur?'#ffd36b':(isConn?'#fff1c8':'#d6c49a');
    mapCtx.font='bold 11px sans-serif';
    mapCtx.fillText(m.name,p.x,p.y+24);
  });

  // player position dot at current location
  const cp=MAP_POS[cur];
  if(cp){
    mapCtx.fillStyle='#0aff88';
    mapCtx.beginPath();
    mapCtx.arc(cp.x,cp.y-20,6,0,Math.PI*2);
    mapCtx.fill();
    mapCtx.strokeStyle='#000';mapCtx.lineWidth=1.5;mapCtx.stroke();
    mapCtx.fillStyle='#fff';mapCtx.font='10px sans-serif';mapCtx.textAlign='center';
    mapCtx.fillText('ТЫ',cp.x,cp.y-20);
  }

  // tooltip
  if(mapHoverZone){
    const m=MAP[mapHoverZone];
    const p=MAP_POS[mapHoverZone];
    const destroyed = (m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true);
    mapTooltip.style.left=(p.x+18)+'px';
    mapTooltip.style.top=(p.y-10)+'px';
    mapTooltip.style.display='block';
    mapTooltip.innerHTML='<span class="name">'+m.name+'</span>'+(destroyed?'<span style="color:var(--accent2)"> — сервер уничтожен</span>':'')+'<span style="font-size:0.75rem;color:var(--muted);display:block;margin-top:2px">'+m.desc+'</span>';
  }else{
    mapTooltip.style.display='none';
  }
}

function varSafe(name){
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()||'#ffd36b';
}

function zoneEmoji(id){
  const em={slums:'🏚️',scrap_yard:'🗑️',factory:'🏭',downtown:'🏙️',power_plant:'⚡',server_alpha:'🖥️',server_beta:'🖥️',server_gamma:'🖥️',old_city:'🏚️',server_delta:'🖥️',core_access:'🚪',server_omega:'🔥'};
  return em[id]||'📍';
}

function renderMap(){
  resizeMap();
  drawMap();
}

/* ---- Map interaction ---- */
mapCanvas.addEventListener('mousemove',(e)=>{
  const rect=mapCanvas.getBoundingClientRect();
  const x=e.clientX-rect.left;
  const y=e.clientY-rect.top;
  let hover=null;
  Object.keys(MAP_POS).forEach(id=>{
    const p=MAP_POS[id];
    const dx=x-p.x,dy=y-p.y;
    if(dx*dx+dy*dy<400) hover=id;
  });
  mapHoverZone=hover;
  drawMap();
});

mapCanvas.addEventListener('mouseleave',()=>{mapHoverZone=null;drawMap();});

mapCanvas.addEventListener('click',(e)=>{
  const rect=mapCanvas.getBoundingClientRect();
  const x=e.clientX-rect.left;
  const y=e.clientY-rect.top;
  let target=null;
  Object.keys(MAP_POS).forEach(id=>{
    const p=MAP_POS[id];
    const dx=x-p.x,dy=y-p.y;
    if(dx*dx+dy*dy<400) target=id;
  });
  if(!target) return;
  const cur=STATE.currentLocation;
  const conn=MAP[cur]?MAP[cur].connections:[];
  if(target===cur){return;}
  if(conn.includes(target)){
    goToLocation(target);
  }else{
    log('Зона '+MAP[target].name+' недоступна для перехода.');
  }
});

function goToLocation(id){
  STATE.currentLocation=id;
  STATE.visitedLocations[id]=true;
  $('map').classList.remove('active');
  $('location').classList.add('active');
  $('locTitle').textContent=MAP[id].name;
  $('locDesc').textContent=MAP[id].desc;
  const info=$('locInfo');
  info.innerHTML='<span class="loc-info-row">Регион: '+m.visualStyle+'. Опасность: уровень '+m.tier+'. Экономика: '+m.economicValue+'. '+(m.city?'Поселение сопротивления. ':'')+'Ресурсы: '+(m.resources&&m.resources.length?m.resources.join(', '):'—')+'. '+(m.pointsOfInterest&&m.pointsOfInterest.length?'Точки интереса: '+m.pointsOfInterest.join(', ')+'.':'')+'</span>';
  const box=$('locEnemies'); box.innerHTML='';
  const b=document.createElement('div');
  b.className='loc-row';
  const m=MAP[id];
  const e=ENEMIES[m.enemy||Math.floor(Math.random()*ENEMIES.length)];
  b.innerHTML='<span class="name">'+e.icon+' '+e.name+'</span><span class="todo" style="cursor:pointer">бой</span>';
  b.addEventListener('click',()=>startBattle(e,m.serverIdx));
  box.appendChild(b);
}

/* ---- Location & Battle ---- */
function startBattle(enemy,serverIdx){
  STATE.enemy={...enemy, hp:enemy.hp, maxHp:enemy.hp, _srv:serverIdx};
  STATE.defend=false;STATE.evadeNext=false;
  $('location').classList.remove('active');
  $('battle').classList.add('active');
  renderBattle();
  battleLog('Встречен: '+enemy.name+'.');
}

function renderBattle(){
  const e=STATE.enemy;
  $('battleEnemyName').textContent=(e.icon||'👾')+' '+e.name;
  $('battleEnemyHpVal').textContent=e.hp;
  $('battleEnemyMaxHp').textContent=e.maxHp;
  $('battleEnemyHpFill').className='hpfill enemy';
  $('battleEnemyHpFill').style.width=(e.hp/e.maxHp*100)+'%';
  $('battlePlayerHpVal').textContent=STATE.hp;
  $('battlePlayerMaxHp').textContent=STATE.maxHp;
  $('battlePlayerHpFill').className='hpfill player';
  $('battlePlayerHpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  $('battleTurn').textContent='Ваш ход';
  // уменьшаем перезарядку скилов в начале хода игрока
  Object.keys(STATE.skillCooldowns).forEach(k=>{
    if(STATE.skillCooldowns[k]>0) STATE.skillCooldowns[k]--;
  });
  renderBattleSkills();
}

function renderBattleSkills(){
  const cont=$('battleSkills'); if(!cont) return;
  cont.innerHTML='';
  SKILLS.forEach((skl,idx)=>{
    const lvl=STATE.skills[skl.name]||0;
    const cd=STATE.skillCooldowns[skl.name]||0;
    const ready=lvl>0 && cd<=0;
    const btn=document.createElement('button');
    btn.className='btn '+(!ready?'disabled':'')+(idx===1?' danger':'');
    btn.disabled=!ready;
    btn.title=skl.name+' (ур. '+lvl+') — '+skl.desc;
    let label=skl.name;
    if(cd>0) label+=' ('+cd+')';
    btn.textContent=label;
    btn.addEventListener('click',()=>useSkill(skl.name));
    cont.appendChild(btn);
  });
}

function playerAct(action){
  const e=STATE.enemy;
  let dmg=0,text='';
  if(action==='attack'){
    dmg=Math.max(1,STATE.atk+STATE.weaponAtk-Math.floor(e.def/2));
    const critChance=Math.min(50,STATE.agi*2);
    if(Math.random()*100<critChance){dmg=Math.floor(dmg*1.5);text+=' КРИТ! ';}
    e.hp-=dmg;
    text='Вы наносите '+dmg+' урона '+e.name+'.';
    battleLog(text);beep('hit');
  }else if(action==='defend'){
    STATE.defend=true;
    text='Вы в stance блокирования.';
    battleLog(text);beep('ui');
  }else if(action==='rage'){
    dmg=Math.max(1,(STATE.atk+STATE.weaponAtk)*2-Math.floor(e.def/2));
    e.hp-=dmg;
    STATE.hp=Math.max(1,STATE.hp-10);
    text='Приступ ненависти! '+dmg+' урона. Вы теряете 10 HP.';
    battleLog(text,'dmg');beep('hit');
  }
  renderBattle();
  $('hpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  if(e.hp<=0){endBattle(true);return;}
  setTimeout(enemyTurn,800);
}

function enemyTurn(){
  const e=STATE.enemy;
  let dmg=Math.max(1,e.atk-Math.floor((STATE.def+STATE.armorDef)/2));
  if(STATE.evadeNext){STATE.evadeNext=false;battleLog('Вы увернулись от атаки!');renderBattle();$('battleTurn').textContent='Ваш ход';return;}
  const dodgeChance=Math.min(40,STATE.agi*1.5);
  if(Math.random()*100<dodgeChance){battleLog('Вы увернулись от атаки врага!');renderBattle();$('battleTurn').textContent='Ваш ход';return;}
  if(STATE.defend){dmg=Math.floor(dmg/2);STATE.defend=false;battleLog('Блок поглотил часть урона.');}
  STATE.hp-=dmg;
  battleLog(e.name+' наносит '+dmg+' урона.','dmg');beep('dmg');
  $('hpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  renderBattle();
  $('battleTurn').textContent='Ход врага…';
  if(STATE.hp<=0){endBattle(false);}
}

function flee(){
  if(Math.random()<0.5){battleLog('Сбежали.');endBattle(false);}
  else{battleLog('Не удалось сбежать!');enemyTurn();}
}

function endBattle(win){
  const e=STATE.enemy;
  $('battle').classList.remove('active');
  $('hub').classList.add('active');
  if(win){
    STATE.kills=(STATE.kills||0)+1;
    addXp(e.xp);
    log('Победа над '+e.name+'.');
    STATE.gold+=15; log('+15 капсул.','loot');
    if(Math.random()<e.dropChance) giveLoot(e.loot[0],e.loot[1],0,0);
    if(e._srv!==null && e._srv!==undefined){
      STATE.servers[e._srv]=true;
      log('Сервер '+SERVERS[e._srv]+' уничтожен!');
    }else{
      const remain=STATE.servers.map((v,i)=>v?null:i).filter(v=>v!==null);
      if(remain.length && Math.random()<0.4){
        const target=remain[Math.floor(Math.random()*remain.length)];
        STATE.servers[target]=true;
        log('Сервер '+SERVERS[target]+' уничтожен!');
      }
    }
    if(STATE.servers.every(Boolean)){endGame(true);}
  }else{
    STATE.hp=Math.floor(STATE.maxHp*0.3);
    log('Поражение... Вы сбежали, тяжело ранен.');
  }
  renderHub();
}

function endGame(win){
  $('hub').classList.remove('active');
  $('end').classList.add('active');
  $('endServers').textContent=STATE.servers.filter(Boolean).length;
  $('endLvl').textContent=STATE.lvl;
  $('endText').textContent=win?
    'Все центральные серверы уничтожены. Машины потеряли контроль. Люди снова могут дышать. Мир еще не исправлен, но начало положено.':
    'Ты пал в бою. Машины продолжают править.';
}

/* ---- Character & Shop ---- */
function renderChar(){
  const s=$('charStats'); if(!s) return;
  s.innerHTML='';
  [['Сила','str'],['Ловкость','agi'],['Интеллект','int'],['Живучесть','vit']].forEach(([name,key])=>{
    const d=document.createElement('div');
    d.className='stat';
    d.innerHTML='<span class="label">'+name+'</span><b>'+STATE[key]+'</b> <button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="improveStat(\''+key+'\')">+</button>';
    s.appendChild(d);
  });
  const sk=$('charSkills'); if(!sk) return;
  sk.innerHTML='';
  const critChance=Math.min(50,STATE.agi*2);
  const dodgeChance=Math.min(40,STATE.agi*1.5);
  const d1=document.createElement('div');
  d1.className='stat';
  d1.innerHTML='<span class="label">Крит. шанс</span><b>'+critChance.toFixed(0)+'%</b>';
  s.appendChild(d1);
  const d2=document.createElement('div');
  d2.className='stat';
  d2.innerHTML='<span class="label">Шанс уворота</span><b>'+dodgeChance.toFixed(0)+'%</b>';
  s.appendChild(d2);
  SKILLS.forEach(skl=>{
    const lvl=STATE.skills[skl.name]||0;
    const maxed=lvl>=skl.maxLvl;
    const d=document.createElement('div');
    d.className='inv-item';
    let txt=skl.name+' (ур. '+lvl+') — '+skl.desc;
    if(maxed) txt+=' [макс]';
    else if(STATE.skillPoints<skl.cost) txt+=' [нужно '+skl.cost+' очка навыка]';
    d.innerHTML='<span>'+txt+'</span> '+(maxed?'': '<button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="learnSkill(\''+skl.name+'\')">изучить</button>');
    sk.appendChild(d);
  });
}

function improveStat(key){
  if(STATE.statPoints<=0) return;
  STATE[key]+=1; STATE.statPoints-=1;
  renderHub(); renderChar();
}

function learnSkill(name){
  const skl=SKILLS.find(s=>s.name===name);
  if(!skl) return;
  const lvl=STATE.skills[name]||0;
  if(lvl>=skl.maxLvl) return;
  if(STATE.skillPoints<skl.cost) return;
  STATE.skillPoints-=skl.cost; STATE.skills[name]=lvl+1;
  if(skl.type==='vit'){STATE.maxHp+=skl.effect; STATE.hp=STATE.maxHp;}
  else if(skl.type==='str') STATE.atk+=skl.effect;
  else if(skl.type==='agi') STATE.def+=skl.effect;
  renderHub(); renderChar();
}

function renderShop(){
  const s=$('shopList'); if(!s) return;
  const gold=$('shopGoldVal'); if(gold) gold.textContent=STATE.gold;
  s.innerHTML='';
  ITEMS.forEach(it=>{
    const d=document.createElement('div');
    d.className='inv-item';
    const owned=(it.type==='weapon'&&STATE.weapon===it.name)||(it.type==='armor'&&STATE.armor===it.name);
    let txt=it.name+' — '+it.desc+' (цена '+it.price+' caps)';
    if(it.type==='consumable') txt=''+it.name+' — '+it.desc+' (цена '+it.price+' caps)';
    d.innerHTML='<span>'+txt+'</span> '+(owned?'<span style="color:var(--ok)">куплено</span>':'<button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="buyItem(\''+it.id+'\')">купить</button>');
    s.appendChild(d);
  });
}

function buyItem(id){
  const it=ITEMS.find(i=>i.id===id);
  if(!it) return;
  if(STATE.gold<it.price){log('Не хватает капсул.');return;}
  const owned=(it.type==='weapon'&&STATE.weapon===it.name)||(it.type==='armor'&&STATE.armor===it.name);
  if(owned){log('Уже куплено.');return;}
  STATE.gold-=it.price;
  if(it.type==='weapon'){STATE.weapon=it.name; STATE.weaponAtk=it.atk; log('Куплено оружие: '+it.name+' (+'+it.atk+' урона)','loot');}
  else if(it.type==='armor'){STATE.armor=it.name; STATE.armorDef=it.def; log('Куплена броня: '+it.name+' (+'+it.def+' броня)','loot');}
  else if(it.type==='consumable'){STATE.hp=Math.min(STATE.maxHp,STATE.hp+it.heal); log('Использован '+it.name+'. +'+it.heal+' HP.','heal');}
  renderHub(); renderShop();
}

/* ===== Albion UI: sidebar, mini-map, action bar, quest log ===== */

const miniMap=$('miniMapCanvas');
const miniMapCtx=miniMap.getContext('2d');
miniMap.width=miniMap.parentElement.clientWidth||240;
miniMap.height=miniMap.parentElement.clientHeight||150;
window.addEventListener('resize',()=>{
  miniMap.width=miniMap.parentElement.clientWidth||240;
  miniMap.height=miniMap.parentElement.clientHeight||150;
  drawMiniMap();
});

function renderSidebar(){
  $('sidebarAtk').textContent=STATE.atk+STATE.weaponAtk;
  $('sidebarDef').textContent=STATE.def+STATE.armorDef;
  $('sidebarLvl').textContent=STATE.lvl;
  $('sidebarXp').textContent=STATE.xp;
  $('sidebarNeedXp').textContent=STATE.needXp;
  $('sidebarHpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  $('sidebarWeapon').textContent=STATE.weapon+(STATE.weaponAtk?' (+'+STATE.weaponAtk+' урона)':'');
  $('sidebarArmor').textContent=STATE.armor+(STATE.armorDef?' (+'+STATE.armorDef+' броня)':'');
  $('sidebarItem').textContent=STATE.item+(STATE.itemBonus?' (+'+STATE.itemBonus+')':'');
  const s=$('sidebarServers'); s.innerHTML='';
  SERVERS.forEach((n,i)=>{
    const d=document.createElement('div');
    d.className='server-row';
    const status = STATE.servers[i] ? 'УНИЧТОЖЕН' : 'АКТИВЕН';
    const cls = STATE.servers[i] ? 'done' : 'todo';
    d.innerHTML='<span class="name">'+n+'</span><span class="'+cls+'">'+status+'</span>';
    s.appendChild(d);
  });
}

function renderMiniMap(){ drawMiniMap(); }

function drawMiniMap(){
  const w=miniMap.width,h=miniMap.height;
  miniMapCtx.clearRect(0,0,w,h);

  // bounds of all zones
  const xs=Object.values(MAP_POS).map(p=>p.x);
  const ys=Object.values(MAP_POS).map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs);
  const minY=Math.min(...ys),maxY=Math.max(...ys);
  const pad=14;
  const sx=(w-pad*2)/(maxX-minX);
  const sy=(h-pad*2)/(maxY-minY);
  const scale=Math.min(sx,sy);
  const ox=(w-(maxX-minX)*scale)/2;
  const oy=(h-(maxY-minY)*scale)/2;
  const tr=(id)=>{const p=MAP_POS[id];return {x:ox+(p.x-minX)*scale,y:oy+(p.y-minY)*scale};};

  const cur=STATE.currentLocation;
  const locData=MAP[cur];
  const conn=new Set(locData?locData.connections:[]);

  // lines
  miniMapCtx.lineWidth=1.5;
  Object.keys(MAP).forEach(id=>{
    (MAP[id].connections||[]).forEach(to=>{
      if(id>to) return;
      const active=conn.has(to) || (MAP[to]&&MAP[to].connections&&MAP[to].connections.includes(id));
      const a=tr(id),b=tr(to);
      miniMapCtx.beginPath();
      miniMapCtx.moveTo(a.x,a.y);
      miniMapCtx.lineTo(b.x,b.y);
      miniMapCtx.strokeStyle=active?'#ffd36b':'#3a2a16';
      miniMapCtx.globalAlpha=active?0.8:0.25;
      miniMapCtx.stroke();
      miniMapCtx.globalAlpha=1;
    });
  });

  // nodes
  Object.keys(MAP).forEach(id=>{
    const p=tr(id);
    const m=MAP[id];
    const isCur=(id===cur);
    const isConn=conn.has(id);
    const destroyed=(m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true);

    if(isCur){miniMapCtx.fillStyle='rgba(255,211,107,0.2)';miniMapCtx.beginPath();miniMapCtx.arc(p.x,p.y,9,0,Math.PI*2);miniMapCtx.fill();}
    else if(isConn){miniMapCtx.fillStyle='rgba(255,211,107,0.1)';miniMapCtx.beginPath();miniMapCtx.arc(p.x,p.y,7,0,Math.PI*2);miniMapCtx.fill();}

    miniMapCtx.beginPath();
    miniMapCtx.arc(p.x,p.y,4.5,0,Math.PI*2);
    if(isCur){miniMapCtx.fillStyle='#ffd36b';miniMapCtx.strokeStyle='#fff';miniMapCtx.lineWidth=2;}
    else if(isConn){miniMapCtx.fillStyle='#5a4026';miniMapCtx.strokeStyle='#ffd36b';miniMapCtx.lineWidth=1.5;}
    else{miniMapCtx.fillStyle='#2a1d10';miniMapCtx.strokeStyle='#8a7048';miniMapCtx.lineWidth=1;}
    miniMapCtx.fill();
    miniMapCtx.stroke();

    if(destroyed){
      miniMapCtx.fillStyle=varSafe('--accent2');
      miniMapCtx.font='bold 10px sans-serif';
      miniMapCtx.textAlign='center';
      miniMapCtx.fillText('✖',p.x,p.y+3);
    }
  });

  // player dot
  const cp=tr(cur);
  miniMapCtx.fillStyle='#0aff88';
  miniMapCtx.beginPath();
  miniMapCtx.arc(cp.x,cp.y-10,4,0,Math.PI*2);
  miniMapCtx.fill();

  $('minimapHint').textContent=cur?'Ты в '+MAP[cur].name+': '+MAP[cur].desc:'';
}

function renderActionBar(){
  const cont=$('skillSlots'); cont.innerHTML='';
  SKILLS.forEach((skl,idx)=>{
    const lvl=STATE.skills[skl.name]||0;
    const cd=STATE.skillCooldowns[skl.name]||0;
    const btn=document.createElement('button');
    btn.className='skill-slot'+(lvl>0 && cd<=0?' active':(cd>0?' cooldown':''));
    btn.id='skillSlot'+(idx+1);
    btn.title=skl.name+' (ур. '+lvl+') — '+skl.desc;
    btn.innerHTML='<span class="skill-icon">'+(idx===0?'🛡️':idx===1?'⚔️':idx===2?'🦵':idx===3?'🧠':'✨')+'</span>'+(lvl>0?'<span class="skill-lvl">+'+lvl+'</span>':'')+(cd>0?'<span class="skill-cd">'+cd+'</span>':'');
    btn.addEventListener('click',()=>{
      if(lvl<=0){log('Навык ещё не изучен.');return;}
      if(cd>0){log(skl.name+' на перезарядке ('+cd+' хода).');return;}
      useSkill(skl.name);
    });
    cont.appendChild(btn);
  });
}

function useSkill(name){
  const skl=SKILLS.find(s=>s.name===name);
  if(!skl) return;
  const lvl=STATE.skills[name]||0;
  if(lvl<=0){log('Навык не изучен.');return;}
  const cd=STATE.skillCooldowns[name]||0;
  if(cd>0){log(name+' на перезарядке.');return;}
  const e=STATE.enemy;
  let dmg=0,text='';
  if(name==='Крепость'){
    dmg=20+lvl*10;
    STATE.hp=Math.min(STATE.maxHp,STATE.hp+dmg);
    text='Крепость: восстановлено '+dmg+' HP.';
    battleLog(text,'heal');beep('heal');
    STATE.skillCooldowns[name]=2;
  }else if(name==='Силовой удар'){
    dmg=Math.max(1,(STATE.atk+STATE.weaponAtk)*1.5-Math.floor(e.def/2));
    e.hp-=dmg;
    text='Силовой удар! '+Math.floor(dmg)+' урона '+e.name+'.';
    battleLog(text,'dmg');beep('hit');
    STATE.skillCooldowns[name]=2;
  }else if(name==='Ловкость'){
    STATE.evadeNext=true;
    text='Ловкость: следующий удар будет увернут.';
    battleLog(text);beep('ui');
    STATE.skillCooldowns[name]=3;
  }else if(name==='Кибер-интуиция'){
    dmg=Math.max(1,10+lvl*5);
    e.hp-=dmg;
    text='Кибер-интуиция: '+Math.floor(dmg)+' урона по ядру '+e.name+'.';
    battleLog(text,'dmg');beep('hit');
    STATE.skillCooldowns[name]=2;
  }
  $('hpFill').style.width=(STATE.hp/STATE.maxHp*100)+'%';
  renderBattle();
  if(e.hp<=0){endBattle(true);return;}
  setTimeout(enemyTurn,800);
}

function questProgress(q){
  if(q.id==='servers') return STATE.servers.filter(Boolean).length;
  if(q.id==='kills') return STATE.kills||0;
  if(q.id==='explore') return Object.keys(STATE.visitedLocations||{}).length;
  if(q.id==='lvl') return STATE.lvl;
  return 0;
}

function renderQuestLog(){
  const cont=$('questLog'); if(!cont) return;
  const completed=(STATE.questsCompleted||[]);
  cont.innerHTML='';
  QUESTS.forEach(q=>{
    const cur=questProgress(q);
    const done=completed.includes(q.id);
    const finished=cur>=q.total;
    const d=document.createElement('div');
    d.className='quest-entry';
    const head=document.createElement('div');
    head.style.display='flex';head.style.justifyContent='space-between';head.style.gap='6px';head.style.marginBottom='2px';
    const t=document.createElement('div'); t.className='quest-title'; t.textContent=q.name+(done?' ✅':'');
    head.appendChild(t);
    if(finished&&!done){
      const btn=document.createElement('button');
      btn.className='btn secondary'; btn.style.cssText='font-size:0.7rem;padding:3px 8px'; btn.textContent='Забрать';
      btn.onclick=()=>claimQuest(q.id);
      head.appendChild(btn);
    }
    const desc=document.createElement('div'); desc.textContent=q.desc;
    desc.style.fontSize='0.7rem'; desc.style.color='#8a8f9e'; desc.style.margin='2px 0';
    const prog=document.createElement('div'); prog.style.display='flex';prog.style.alignItems='center';prog.style.gap='6px';prog.style.marginTop='4px';prog.style.fontSize='0.75rem';prog.style.color='#8a8f9e';
    const num=document.createElement('span'); num.textContent=cur+'/'+q.total;
    const bar=document.createElement('div'); bar.className='quest-bar';
    const fill=document.createElement('div'); fill.className='quest-fill'; fill.style.width=Math.min(cur/q.total*100,100)+'%';
    bar.appendChild(fill); prog.appendChild(num); prog.appendChild(bar);
    d.appendChild(head); d.appendChild(desc); d.appendChild(prog);
    cont.appendChild(d);
  });
}

function claimQuest(id){
  if((STATE.questsCompleted||[]).includes(id)) return;
  const q=QUESTS.find(x=>x.id===id); if(!q) return;
  if(questProgress(q)<q.total){ log('Квест ещё не завершён.'); return; }
  STATE.questsCompleted.push(id);
  STATE.gold+=(q.reward.gold||0);
  let msg='Награда квеста "'+q.name+'": +'+(q.reward.gold||0)+' капсул';
  if(q.reward.xp){ msg+=' и +'+q.reward.xp+' опыта'; addXp(q.reward.xp); }
  log(msg+'.','loot');
  renderHub();
}

/* ---- Boot ---- */
document.addEventListener('DOMContentLoaded',()=>{
  const btn=$('btnStart');
  if(btn) btn.addEventListener('click',startGame);
  const btnRest=$('btnRest');
  if(btnRest) btnRest.addEventListener('click',rest);
  const btnSave=$('btnSave');
  if(btnSave) btnSave.addEventListener('click',saveGame);
  const btnLoad=$('btnLoad');
  if(btnLoad) btnLoad.addEventListener('click',loadGame);
  const btnToHub=$('btnToHub');
  if(btnToHub) btnToHub.addEventListener('click',toHub);
  const btnMission=$('btnMission');
  if(btnMission) btnMission.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('map').classList.add('active');
    renderMap();
  });
  const btnMap=$('btnMap');
  if(btnMap) btnMap.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('map').classList.add('active');
    renderMap();
  });
  const btnMapToHub=$('btnMapToHub');
  if(btnMapToHub) btnMapToHub.addEventListener('click',toHub);
  const btnChar=$('btnChar');
  if(btnChar) btnChar.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('char').classList.add('active');
    renderChar();
  });
  const btnCharToHub=$('btnCharToHub');
  if(btnCharToHub) btnCharToHub.addEventListener('click',toHub);
  const btnShop=$('btnShop');
  if(btnShop) btnShop.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('shop').classList.add('active');
    renderShop();
  });
  const btnShopToHub=$('btnShopToHub');
  if(btnShopToHub) btnShopToHub.addEventListener('click',toHub);
  const btnAttack=$('btnAttack');
  if(btnAttack) btnAttack.addEventListener('click',()=>playerAct('attack'));
  const btnDefend=$('btnDefend');
  if(btnDefend) btnDefend.addEventListener('click',()=>playerAct('defend'));
  const btnRage=$('btnRage');
  if(btnRage) btnRage.addEventListener('click',()=>playerAct('rage'));
  const btnFlee=$('btnFlee');
  if(btnFlee) btnFlee.addEventListener('click',flee);
  const btnAgain=$('btnAgain');
  if(btnAgain) btnAgain.addEventListener('click',newGame);
  const quickRest=$('quickRest');
  if(quickRest) quickRest.addEventListener('click',rest);
  const quickSave=$('quickSave');
  if(quickSave) quickSave.addEventListener('click',saveGame);
  const quickMap=$('quickMap');
  if(quickMap) quickMap.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('map').classList.add('active');
    renderMap();
  });
  renderHUD();
});
