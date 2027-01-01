/* ===== Cyber-RPG: map system (from js/game.js monolith) ===== */

const mapCanvas=$('mapCanvas');
const mapCtx=mapCanvas.getContext('2d');
const mapTooltip=$('mapTooltip');

let mapHoverZone=null;
let mapSelectedZone=null;

/* ---- Масштабирование и перетаскивание карты (Этап 1.4, закрывает K5) ---- */
let mapScale=1;
let mapOffsetX=0;
let mapOffsetY=0;
let isDragging=false;
let dragStartX=0;
let dragStartY=0;
const MIN_SCALE=0.5;
const MAX_SCALE=3;

function screenToWorld(sx,sy){
  return {x:(sx-mapOffsetX)/mapScale,y:(sy-mapOffsetY)/mapScale};
}

function worldToScreen(wx,wy){
  return {x:wx*mapScale+mapOffsetX,y:wy*mapScale+mapOffsetY};
}

function clampScale(s){
  return Math.min(Math.max(s,MIN_SCALE),MAX_SCALE);
}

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
    const pos1=MAP_POS[id];
    if(!pos1) return;
    const p1=worldToScreen(pos1.x,pos1.y);
    (MAP[id].connections||[]).forEach(to=>{
      const pos2=MAP_POS[to];
      if(!pos2) return;
      const p2=worldToScreen(pos2.x,pos2.y);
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
    const pos=MAP_POS[id];
    if(!pos) return;
    const p=worldToScreen(pos.x,pos.y);
    const m=MAP[id];
    const isCur=(id===cur);
    const isConn=conn.has(id);
    const isDestroyed = (m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true) || false;

    // node glow
    if(isCur){mapCtx.fillStyle='rgba(255,211,107,0.25)';mapCtx.beginPath();mapCtx.arc(p.x,p.y,24,0,Math.PI*2);mapCtx.fill();}
    else if(isConn){mapCtx.fillStyle='rgba(255,211,107,0.12)';mapCtx.beginPath();mapCtx.arc(p.x,p.y,20,0,Math.PI*2);mapCtx.fill();}

    // node circle (города выделяютсяlarger и другим цветом)
    const isCity = m.city && (typeof m.city === 'object' || m.city === true);
    const nodeRadius = isCity ? 16 : 13;
    mapCtx.beginPath();
    mapCtx.arc(p.x,p.y,nodeRadius,0,Math.PI*2);
    // обводка по уровню опасности для не-текущих и не-соединённых узлов
    if(isCur){mapCtx.fillStyle=varSafe('--accent');mapCtx.strokeStyle='#fff';mapCtx.lineWidth=3;}
    else if(isConn && isCity){mapCtx.fillStyle='#6a4a2e';mapCtx.strokeStyle='#ffd36b';mapCtx.lineWidth=2.5;}
    else if(isConn){mapCtx.fillStyle='#5a4026';mapCtx.strokeStyle=tierColor(m.tier);mapCtx.lineWidth=2;}
    else if(isCity){mapCtx.fillStyle='#3a2a2a';mapCtx.strokeStyle=tierColor(m.tier);mapCtx.lineWidth=2;}
    else{mapCtx.fillStyle='#2a1d10';mapCtx.strokeStyle=tierColor(m.tier);mapCtx.lineWidth=1.5;}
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

    // tier badge (уровень опасности)
    mapCtx.fillStyle='#fff';
    mapCtx.font='bold 9px sans-serif';
    mapCtx.fillText(m.tier,p.x,p.y-14);

    // label under node
    mapCtx.fillStyle=isCur?'#ffd36b':(isConn?'#fff1c8':'#d6c49a');
    mapCtx.font='bold 11px sans-serif';
    mapCtx.fillText(m.name,p.x,p.y+24);

    // resource icons above name
    if(m.resources&&m.resources.length){
      mapCtx.font='10px sans-serif';
      mapCtx.fillText(m.resources.map(resourceIcon).join(' '),p.x,p.y+38);
    }
  });

  // player position dot at current location
  const rawCp=MAP_POS[cur];
  if(rawCp){
    const cp=worldToScreen(rawCp.x,rawCp.y);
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
    const hpos=MAP_POS[mapHoverZone];
    const p=worldToScreen(hpos.x,hpos.y);
    const destroyed = (m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true);
    const isCur = mapHoverZone===STATE.currentLocation;
    const isConn = conn.has(mapHoverZone);
    const cityHtml = m.city ? (typeof m.city==='object' ? '<b>Город:</b> '+m.city.name+' ('+m.city.type+')<br>' : '<b>Поселение</b><br>') : '';
    const resHtml = m.resources&&m.resources.length ? '<b>Ресурсы:</b> '+m.resources.map(resourceIcon).join(' ')+'<br>' : '';
    const poiHtml = m.pointsOfInterest&&m.pointsOfInterest.length ? '<b>Точки интереса:</b> '+m.pointsOfInterest.join(', ')+'<br>' : '';
    const accessHtml = isCur ? '<span style="color:#0aff88">Текущее положение</span>' : (isConn ? '<span style="color:#ffd36b">Доступен для перехода</span>' : '<span style="color:#8a7048">Недоступен</span>');
    mapTooltip.style.left=(p.x+18)+'px';
    mapTooltip.style.top=(p.y-10)+'px';
    mapTooltip.style.display='block';
    mapTooltip.style.minWidth='180px';
    mapTooltip.innerHTML=
      '<div style="font-weight:bold">'+m.name+'</div>'+
      (destroyed?'<span style="color:var(--accent2)">● Сервер уничтожен</span><br>':'')+
      '<span style="font-size:0.75rem;color:var(--muted);display:block">Уровень опасности: <span style="color:'+tierColor(m.tier)+'">'+m.tier+'</span>. Экономика: '+m.economicValue+'. '+m.desc+'</span>'+
      cityHtml+resHtml+poiHtml+
      '<span style="font-size:0.7rem;display:block;margin-top:4px">'+accessHtml+'</span>';
  }else{
    mapTooltip.style.display='none';
  }
}

/* ---- Цвета уровня опасности (Этап 1.5) ---- */
function tierColor(tier){
  const colors={1:'#0aff88',2:'#ffd36b',3:'#ffa726',4:'#ef5350',5:'#b71c1c'};
  return colors[tier]||'#d6c49a';
}

function resourceIcon(resource){
  return RESOURCE_ICONS[resource]||'•';
}

function varSafe(name){
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()||'#ffd36b';
}

function zoneEmoji(id){
  const em={slums:'🏚️',scrap_yard:'🗑️',factory:'🏭',downtown:'🏙️',power_plant:'⚡',server_alpha:'🖥️',server_beta:'🖥️',server_gamma:'🖥️',old_city:'🏚️',server_delta:'🖥️',core_access:'🚪',server_omega:'🔥',bunker:'🏰',corporate_spire:'🏢'};
  return em[id]||'📍';
}

function renderMap(){
  resizeMap();
  drawMap();
}

/* ---- Map interaction ---- */
mapCanvas.addEventListener('mousedown',(e)=>{
  if(e.button!==0) return;
  isDragging=true;
  dragStartX=e.clientX;
  dragStartY=e.clientY;
});

mapCanvas.addEventListener('mousemove',(e)=>{
  if(isDragging) return;
  const rect=mapCanvas.getBoundingClientRect();
  const world=screenToWorld(e.clientX-rect.left,e.clientY-rect.top);
  let hover=null;
  Object.keys(MAP_POS).forEach(id=>{
    const pos=MAP_POS[id];
    const dx=world.x-pos.x,dy=world.y-pos.y;
    if(dx*dx+dy*dy<400) hover=id;
  });
  mapHoverZone=hover;
  drawMap();
});

mapCanvas.addEventListener('mouseleave',()=>{mapHoverZone=null;drawMap();});

mapCanvas.addEventListener('click',(e)=>{
  if(isDragging) return;
  const rect=mapCanvas.getBoundingClientRect();
  const world=screenToWorld(e.clientX-rect.left,e.clientY-rect.top);
  let target=null;
  Object.keys(MAP_POS).forEach(id=>{
    const pos=MAP_POS[id];
    const dx=world.x-pos.x,dy=world.y-pos.y;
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

mapCanvas.addEventListener('wheel',(e)=>{
  e.preventDefault();
  const rect=mapCanvas.getBoundingClientRect();
  const mx=e.clientX-rect.left;
  const my=e.clientY-rect.top;
  const worldBefore=screenToWorld(mx,my);
  const delta=-e.deltaY*0.001;
  mapScale=clampScale(mapScale+delta);
  const worldAfter=screenToWorld(mx,my);
  mapOffsetX+=(worldAfter.x-worldBefore.x)*mapScale;
  mapOffsetY+=(worldAfter.y-worldBefore.y)*mapScale;
  drawMap();
});

window.addEventListener('mousemove',(e)=>{
  if(!isDragging) return;
  const dx=e.clientX-dragStartX;
  const dy=e.clientY-dragStartY;
  dragStartX=e.clientX;
  dragStartY=e.clientY;
  mapOffsetX+=dx;
  mapOffsetY+=dy;
  drawMap();
});

window.addEventListener('mouseup',()=>{isDragging=false;});

function goToLocation(id, skipEvent=false){
  STATE.currentLocation=id;
  if(!skipEvent) triggerEvent();
  STATE.visitedLocations[id]=true;
  if(id==='bunker'||id==='corporate_spire') STATE.dungeonVisits=(STATE.dungeonVisits||0)+1;
  $('map').classList.remove('active');
  $('location').classList.add('active');
  const m=MAP[id];
  $('locTitle').textContent=m.name;
  $('locDesc').textContent=m.desc;
  const info=$('locInfo');
  let cityHtml='';
  if(m.city){
    if(typeof m.city==='object'){
      cityHtml='<b>Город:</b> '+m.city.name+' ('+m.city.type+'). '+m.city.desc+'. ';
    }else{
      cityHtml='Поселение сопротивления. ';
    }
  }
  info.innerHTML='<span class="loc-info-row">Регион: '+m.visualStyle+'. Опасность: уровень '+m.tier+'. Экономика: '+m.economicValue+'. '+cityHtml+'Ресурсы: '+(m.resources&&m.resources.length?m.resources.join(', '):'—')+'. '+(m.pointsOfInterest&&m.pointsOfInterest.length?'Точки интереса: '+m.pointsOfInterest.join(', ')+'.':'')+'</span>';

  // Враг
  const box=$('locEnemies'); box.innerHTML='';
  const b=document.createElement('div');
  b.className='loc-row';
  const online=typeof wsAuthOk!=='undefined'&&wsAuthOk, rareIdx=online?STATE.rare:null;
  const regionEnemyIndex = Number.isInteger(m.serverIdx)
    ? ENEMIES.findIndex(enemy=>enemy.serverIdx===m.serverIdx)
    : m.enemy;
  let e=ENEMIES[rareIdx??regionEnemyIndex];
  // Редкий босс подземелья (Этап 5) — шанс 20% при входе в подземелье
  if(online ? rareIdx!=null : (id==='bunker'||id==='corporate_spire') && Math.random()<0.20){
    e={...e, name:'Редкий '+e.name, hp:Math.floor(e.hp*1.5), atk:Math.floor(e.atk*1.3), xp:Math.floor(e.xp*1.5), loot:[e.loot[0], Math.floor(e.loot[1]*1.5)], dropChance:Math.min(1,(e.dropChance||0)+0.3)};
    b.innerHTML='<span class="name">👑 '+e.icon+' '+e.name+' (РЕДКИЙ БОСС)</span><span class="todo" style="cursor:pointer">бой</span>';
  }else{
    b.innerHTML='<span class="name">'+e.icon+' '+e.name+'</span><span class="todo" style="cursor:pointer">бой</span>';
  }
  b.addEventListener('click',()=>startBattle(e,m.serverIdx));
  box.appendChild(b);

  // Сбор ресурсов (Этап 2)
  const resBox=$('locResources'); resBox.innerHTML='';
  if(m.resources&&m.resources.length){
    const btn=document.createElement('button');
    btn.className='btn secondary';
    btn.textContent='Собрать ресурсы: '+m.resources.map(resourceIcon).join(' ');
    btn.onclick=()=>gatherResources(id);
    resBox.appendChild(btn);
  }else{
    resBox.textContent='Ресурсы в этом регионе исчерпаны.';
  }

  // Точки интереса (Этап 2)
  const poiBox=$('locPointsOfInterest'); poiBox.innerHTML='';
  if(m.pointsOfInterest&&m.pointsOfInterest.length){
    m.pointsOfInterest.forEach(poi=>{
      const btn=document.createElement('button');
      btn.className='btn secondary';
      btn.style.cssText='font-size:0.7rem;padding:4px 8px;margin:2px';
      btn.textContent='📍 '+poi;
      btn.onclick=()=>explorePOI(id,poi);
      poiBox.appendChild(btn);
    });
  }

  // NPC (Этап 2)
  const npcBox=$('locNPCs'); npcBox.innerHTML='';
  const npcs = (m.city && typeof m.city==='object' && m.city.npc) || [];
  npcs.forEach(npc=>{
    const btn=document.createElement('button');
    btn.className='btn secondary';
    btn.style.cssText='font-size:0.7rem;padding:4px 8px;margin:2px';
    btn.textContent='💬 '+npc.name;
    btn.onclick=()=>talkToNPC(npc);
    npcBox.appendChild(btn);
  });
}

function gatherResources(locationId){
  const m=MAP[locationId];
  if(!m.resources||!m.resources.length){log('Здесь уже ничего нет.');return;}
  const collected=[...m.resources];
  m.resources=[];
  collected.forEach(r=>{
    STATE.resources[r]=(STATE.resources[r]||0)+1;
    log('Собрано: '+resourceIcon(r)+' '+r,'loot');
  });
  STATE.resourcesGathered=(STATE.resourcesGathered||0)+collected.length;
  addXp(collected.length*5);
  renderHub();
  goToLocation(locationId, true);
}

/* ===== Случайные события при переходах (Этап 5) ===== */
function triggerEvent(){
  const roll=Math.random();
  let cumulative=0;
  let selected=EVENTS[EVENTS.length-1];
  for(const ev of EVENTS){
    cumulative+=ev.chance;
    if(roll<cumulative){selected=ev;break;}
  }
  if(selected.type==='loot'){
    const allRes=Object.keys(RESOURCE_TYPES);
    const res=allRes[Math.floor(Math.random()*allRes.length)];
    STATE.resources[res]=(STATE.resources[res]||0)+1;
    log('Событие: '+selected.desc+'. Нашли '+resourceIcon(res)+' '+res+'.','loot');
    addXp(5);
  }else if(selected.type==='dmg'){
    const dmg=Math.floor(STATE.maxHp*0.15);
    STATE.hp=Math.max(1,STATE.hp-dmg);
    log('Событие: '+selected.desc+'. Потеряно '+dmg+' HP.','dmg');
  }else if(selected.type==='buff'){
    STATE.hp=Math.min(STATE.maxHp,STATE.hp+10);
    log('Событие: '+selected.desc+'. Восстановлено 10 HP.','heal');
  }else{
    log('Событие: '+selected.desc+'.');
  }
  renderHub();
}

function explorePOI(locationId,poi){
  const m=MAP[locationId];
  const roll=Math.random();
  if(roll<0.4){
    // Находка ресурса
    const allRes=Object.keys(RESOURCE_TYPES);
    const res=allRes[Math.floor(Math.random()*allRes.length)];
    STATE.resources[res]=(STATE.resources[res]||0)+1;
    log('Точка интереса "'+poi+'": нашли '+resourceIcon(res)+' '+res+'.','loot');
    addXp(10);
  }else if(roll<0.7){
    // Лор
    const lore=[
      'Здесь когда-то жил человек.',
      'Остатки старой технологии.',
      'Предупреждение о danger впереди.',
      'Следы recientes боя.'
    ];
    log('Точка интереса "'+poi+'": '+lore[Math.floor(Math.random()*lore.length)]);
  }else if(roll<0.9){
    // Пусто
    log('Точка интереса "'+poi+'": здесь ничего интересного.');
  }else{
    // Маленький бой
    const poiEnemyIndex=Number.isInteger(m.serverIdx)
      ? ENEMIES.findIndex(enemy=>enemy.serverIdx===m.serverIdx)
      : (Number.isInteger(m.enemy)?m.enemy:0);
    const e=ENEMIES[poiEnemyIndex];
    log('Точка интереса "'+poi+'": встретили '+e.name+'!');
    startBattle(e);
  }
  renderHub();
  goToLocation(locationId);
}

function talkToNPC(npc){
  // Если NPC — торговец, открываем торг с его городом
  const trader=TRADERS.find(t=>t.name===npc.name);
  if(trader){
    currentTraderCity=trader.cityId;
    $('location').classList.remove('active');
    $('shop').classList.add('active');
    renderTrade();
    return;
  }
  log(npc.name+': "'+npc.dialogue+'"','npc');
  renderHub();
}

/* ===== Albion UI: sidebar, mini-map, action bar ===== */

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
    const isCity=!!m.city;
    const isCur=(id===cur);
    const isConn=conn.has(id);
    const destroyed=(m.serverIdx!==undefined && STATE.servers[m.serverIdx]===true);

    if(isCur){miniMapCtx.fillStyle='rgba(255,211,107,0.2)';miniMapCtx.beginPath();miniMapCtx.arc(p.x,p.y,9,0,Math.PI*2);miniMapCtx.fill();}
    else if(isConn){miniMapCtx.fillStyle='rgba(255,211,107,0.1)';miniMapCtx.beginPath();miniMapCtx.arc(p.x,p.y,7,0,Math.PI*2);miniMapCtx.fill();}

    miniMapCtx.beginPath();
    miniMapCtx.arc(p.x,p.y,4.5,0,Math.PI*2);
    if(isCur){miniMapCtx.fillStyle='#ffd36b';miniMapCtx.strokeStyle='#fff';miniMapCtx.lineWidth=2;}
    else if(isConn){miniMapCtx.fillStyle=tierColor(m.tier);miniMapCtx.strokeStyle='#ffd36b';miniMapCtx.lineWidth=1.5;}
    else{miniMapCtx.fillStyle=tierColor(m.tier);miniMapCtx.strokeStyle='#8a7048';miniMapCtx.lineWidth=1;}
    miniMapCtx.fill();
    miniMapCtx.stroke();

    // город на мини-карте — точка в центре узла
    if(isCity){
      miniMapCtx.fillStyle='#fff';
      miniMapCtx.beginPath();
      miniMapCtx.arc(p.x,p.y,1.5,0,Math.PI*2);
      miniMapCtx.fill();
    }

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

/* ===== Инвентарь и крафт (Этап 3) ===== */

function renderInventory(){
  const resCont=$('invResources'); if(!resCont) return;
  resCont.innerHTML='';
  const res=document.createElement('div');
  res.style.marginBottom='12px';
  const resKeys=Object.keys(STATE.resources||{});
  if(resKeys.length===0){
    res.textContent='Ресурсы пусты.';
  }else{
    res.innerHTML='<b>Ресурсы:</b><br>'+resKeys.map(r=>{
      const t=RESOURCE_TYPES[r];
      return resourceIcon(r)+' '+r+': '+(STATE.resources[r]||0)+(t?' ('+t.rarity+')':'');
    }).join(' | ');
  }
  resCont.appendChild(res);

  const itemCont=$('invItems'); if(!itemCont) return;
  itemCont.innerHTML='';
  const items=[];
  if(STATE.weapon&&STATE.weapon!=='Кулаки') items.push({name:STATE.weapon,type:'оружие',bonus:STATE.weaponAtk?' +'+STATE.weaponAtk+' урона':''});
  if(STATE.armor&&STATE.armor!=='Лохмотья') items.push({name:STATE.armor,type:'броня',bonus:STATE.armorDef?' +'+STATE.armorDef+' броня':''});
  if(STATE.item&&STATE.item!=='—') items.push({name:STATE.item,type:'предмет',bonus:STATE.itemBonus?' +'+STATE.itemBonus:''});
  if(items.length===0){
    itemCont.innerHTML='<b>Экипировка:</b><br>Надето по умолчанию.';
  }else{
    itemCont.innerHTML='<b>Экипировка:</b><br>'+items.map(i=>i.type+': '+i.name+(i.bonus?' ('+i.bonus+')':'')).join('<br>');
  }
}

function renderCraft(){
  const cont=$('craftList'); if(!cont) return;
  cont.innerHTML='';
  CRAFTING_RECIPES.forEach(recipe=>{
    const canAfford=Object.entries(recipe.cost).every(([r,amount])=>(STATE.resources[r]||0)>=amount);
    const d=document.createElement('div');
    d.className='inv-item';
    d.style.marginBottom='8px';
    d.style.padding='8px';
    d.style.border='1px solid '+ (canAfford?'#0aff88':'#555');
    d.style.borderRadius='4px';
    const costHtml=Object.entries(recipe.cost).map(([r,amount])=>{
      const have=STATE.resources[r]||0;
      return resourceIcon(r)+' '+r+': '+have+'/'+amount+(have<amount?' <span style="color:#ff5555">(не хватает)</span>':'');
    }).join(' | ');
    d.innerHTML='<b>'+recipe.name+'</b> — '+recipe.desc+'<br>'+costHtml+'<br>'+
      (canAfford?
        '<button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-top:4px" onclick="craftItem(\''+recipe.id+'\')">Создать</button>':
        '<span style="color:#ff5555;font-size:0.7rem">Недостаточно ресурсов</span>');
    cont.appendChild(d);
  });
}

function craftItem(recipeId){
  const recipe=CRAFTING_RECIPES.find(r=>r.id===recipeId);
  if(!recipe){log('Рецепт не найден.');return;}
  const canAfford=Object.entries(recipe.cost).every(([r,amount])=>(STATE.resources[r]||0)>=amount);
  if(!canAfford){log('Недостаточно ресурсов для крафта.');return;}
  Object.entries(recipe.cost).forEach(([r,amount])=>{
    STATE.resources[r]-=amount;
    if(STATE.resources[r]<=0) delete STATE.resources[r];
  });
  if(recipe.type==='weapon'){
    const it=ITEMS.find(i=>i.id===recipe.result);
    if(it){STATE.weapon=it.name; STATE.weaponAtk=it.atk; log('Создано оружие: '+it.name+' (+'+it.atk+' урона)','loot');}
  }else if(recipe.type==='armor'){
    const it=ITEMS.find(i=>i.id===recipe.result);
    if(it){STATE.armor=it.name; STATE.armorDef=it.def; log('Создана броня: '+it.name+' (+'+it.def+' броня)','loot');}
  }else if(recipe.type==='consumable'){
    const it=ITEMS.find(i=>i.id===recipe.result);
    if(it){STATE.hp=Math.min(STATE.maxHp,STATE.hp+it.heal); log('Создан и использован '+it.name+'. +'+it.heal+' HP.','heal');}
  }
  renderHub();
  renderInventory();
  renderCraft();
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
