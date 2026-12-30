/* ===== Cyber-RPG: UI rendering (from js/game.js monolith) ===== */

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
