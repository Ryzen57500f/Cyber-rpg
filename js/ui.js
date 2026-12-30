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
  $('invHead').textContent=STATE.head+(STATE.headDef?' (+'+STATE.headDef+' броня)':'');
  $('invBody').textContent=STATE.body+(STATE.bodyDef?' (+'+STATE.bodyDef+' броня)':'');
  $('invHands').textContent=STATE.hands+(STATE.handsAtk?' (+'+STATE.handsAtk+' урона)':'');
  $('invFeet').textContent=STATE.feet+(STATE.feetDef?' (+'+STATE.feetDef+' броня)':'');
  $('invMainItem').textContent=STATE.mainItem+(STATE.mainBonus?' (+'+STATE.mainBonus+')':'');
  $('invExtraItem').textContent=STATE.extraItem+(STATE.extraBonus?' (+'+STATE.extraBonus+')':'');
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
  // Кибер-интуиция: +10% опыта за уровень
  const intuitionLvl=STATE.skills['Кибер-интуиция']||0;
  amount=Math.floor(amount*(1+intuitionLvl*0.1));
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
  const statDescr={
    str:'Сила — урон оружием, крит-урон',
    agi:'Ловкость — шанс уворота, шанс крита',
    int:'Интеллект — опыт, эффект имплантов',
    vit:'Живучесть — макс.ХП, броня'
  };
  [['Сила','str'],['Ловкость','agi'],['Интеллект','int'],['Живучесть','vit']].forEach(([name,key])=>{
    const d=document.createElement('div');
    d.className='stat';
    d.innerHTML='<span class="label">'+name+'</span><b>'+STATE[key]+'</b> <span style="font-size:0.7rem;color:var(--muted);">'+statDescr[key]+'</span> <button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="improveStat(\''+key+'\')">+</button>';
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

  // Экипировка на экране персонажа
  const eq=document.createElement('div');
  eq.className='stat';
  eq.innerHTML='<span class="label">Экипировка</span>';
  s.appendChild(eq);
  [['Оружие','weapon',STATE.weaponAtk,' урона'],['Броня','armor',STATE.armorDef,' броня'],['Голова','head',STATE.headDef,' броня'],['Корпус','body',STATE.bodyDef,' броня'],['Руки','hands',STATE.handsAtk,' урона'],['Ноги','feet',STATE.feetDef,' броня'],['Основной','mainItem',STATE.mainBonus,''],['Доп. предмет','extraItem',STATE.extraBonus,'']].forEach(([label,key,bonus,suffix])=>{
    const ed=document.createElement('div');
    ed.className='inv-item';
    ed.style.fontSize='0.75rem';
    ed.style.marginTop='4px';
    ed.innerHTML='<span>'+label+':</span> <b>'+STATE[key]+'</b>'+(bonus?' ('+bonus+suffix+')':'');
    s.appendChild(ed);
  });

  // Импланты на экране персонажа
  const imp=document.createElement('div');
  imp.className='stat';
  imp.innerHTML='<span class="label">Импланты</span>';
  s.appendChild(imp);
  [['Слот 1','implant1','implant1Bonus'],['Слот 2','implant2','implant2Bonus'],['Слот 3','implant3','implant3Bonus']].forEach(([label,key,bonusKey])=>{
    const ed=document.createElement('div');
    ed.className='inv-item';
    ed.style.fontSize='0.75rem';
    ed.style.marginTop='4px';
    ed.innerHTML='<span>'+label+':</span> <b>'+STATE[key]+'</b>'+(STATE[bonusKey]?' ('+STATE[bonusKey]+')':'');
    s.appendChild(ed);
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
  if(skl.type==='vit'){
    if(name==='Крепость'){STATE.maxHp+=skl.effect; STATE.hp=STATE.maxHp;}
    else if(name==='Выживаемость'){STATE.maxHp+=skl.effect; STATE.def+=1; STATE.hp=STATE.maxHp;}
  }
  else if(skl.type==='str'){
    if(name==='Силовой удар'){STATE.atk+=skl.effect;}
    else if(name==='Мастерство оружия'){STATE.weaponAtk+=skl.effect;}
  }
  else if(skl.type==='agi'){
    if(name==='Ловкость'){STATE.def+=skl.effect;}
    else if(name==='Бойцовая ловкость'){} // бонусы считаются динамически в бою
  }
  else if(skl.type==='int'){
    if(name==='Кибер-интуиция'){} // бонус к опыту считается в addXp
    else if(name==='Кибернетика'){} // бонус к имплантам считается динамически
  }
  renderHub(); renderChar();
}

let currentTraderCity=null;

function renderTrade(){
  const gold=$('shopGoldVal'); if(gold) gold.textContent=STATE.gold;
  const tradersCont=$('shopTraders'); if(!tradersCont) return;
  tradersCont.innerHTML='';
  TRADERS.forEach(t=>{
    const city=MAP[t.cityId];
    const btn=document.createElement('button');
    btn.className='btn secondary'+(currentTraderCity===t.cityId?' active':'');
    btn.style.cssText='font-size:0.7rem;padding:4px 10px;margin:2px';
    btn.textContent=t.name+' — '+city.name;
    btn.onclick=()=>{currentTraderCity=t.cityId; renderTrade();};
    tradersCont.appendChild(btn);
  });

  const buyList=$('shopBuyList'); if(!buyList) return;
  buyList.innerHTML='';
  const sellList=$('shopSellList'); if(!sellList) return;
  sellList.innerHTML='';
  const cityVal=$('shopCityVal'); if(cityVal) cityVal.textContent=currentTraderCity?MAP[currentTraderCity].name:'—';

  if(!currentTraderCity){
    buyList.textContent='Выберите торговца выше.';
    sellList.textContent='Выберите торговца выше.';
    return;
  }

  const t=TRADERS.find(tr=>tr.cityId===currentTraderCity);
  const city=MAP[t.cityId];
  const buyMod=ECONOMY_BUY_MOD[city.economicValue]||1.0;

  // Список покупки у торговца
  t.items.forEach(itemId=>{
    const it=ITEMS.find(i=>i.id===itemId);
    if(!it) return;
    const price=Math.floor(it.price*t.priceMod*buyMod);
    const owned=(it.type==='weapon'&&STATE.weapon===it.name)||(it.type==='armor'&&STATE.armor===it.name)||(it.type==='head'&&STATE.head===it.name)||(it.type==='body'&&STATE.body===it.name)||(it.type==='hands'&&STATE.hands===it.name)||(it.type==='feet'&&STATE.feet===it.name)||(it.type==='mainItem'&&STATE.mainItem===it.name)||(it.type==='extraItem'&&STATE.extraItem===it.name)||(it.type==='implant'&&(STATE.implant1===it.name||STATE.implant2===it.name||STATE.implant3===it.name));
    const canAfford=STATE.gold>=price;
    const d=document.createElement('div');
    d.className='inv-item';
    d.style.marginBottom='6px';
    d.innerHTML='<span>'+it.name+' — '+it.desc+' (<b>'+price+' caps</b>)</span> '+
      (owned?'<span style="color:var(--ok)">уже есть</span>':
       canAfford?'<button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="buyItem(\''+itemId+'\',\''+currentTraderCity+'\')">купить</button>':
       '<span style="color:#ff5555;font-size:0.7rem">не хватает капсул</span>');
    buyList.appendChild(d);
  });

  // Список продажи торговцу
  const sellMod=TRADE_SELL_BACK;
  const sellable=[];
  if(STATE.weapon&&STATE.weapon!=='Кулаки'){
    const base=ITEMS.find(i=>i.name===STATE.weapon);
    sellable.push({id:'sell_weapon',name:STATE.weapon,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.armor&&STATE.armor!=='Лохмотья'){
    const base=ITEMS.find(i=>i.name===STATE.armor);
    sellable.push({id:'sell_armor',name:STATE.armor,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.item&&STATE.item!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.item);
    sellable.push({id:'sell_item',name:STATE.item,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.head&&STATE.head!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.head);
    sellable.push({id:'sell_head',name:STATE.head,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.body&&STATE.body!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.body);
    sellable.push({id:'sell_body',name:STATE.body,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.hands&&STATE.hands!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.hands);
    sellable.push({id:'sell_hands',name:STATE.hands,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.feet&&STATE.feet!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.feet);
    sellable.push({id:'sell_feet',name:STATE.feet,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.mainItem&&STATE.mainItem!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.mainItem);
    sellable.push({id:'sell_mainItem',name:STATE.mainItem,price:base?Math.floor(base.price*sellMod):10});
  }
  if(STATE.extraItem&&STATE.extraItem!=='—'){
    const base=ITEMS.find(i=>i.name===STATE.extraItem);
    sellable.push({id:'sell_extraItem',name:STATE.extraItem,price:base?Math.floor(base.price*sellMod):10});
  }
  for(let s=1;s<=3;s++){
    const key='implant'+s;
    if(STATE[key]&&STATE[key]!=='—'){
      const base=ITEMS.find(i=>i.name===STATE[key]);
      sellable.push({id:'sell_implant'+s,name:STATE[key],price:base?Math.floor(base.price*sellMod):10});
    }
  }
  Object.keys(STATE.resources||{}).forEach(r=>{
    sellable.push({id:'sell_res_'+r,name:r+' x'+(STATE.resources[r]||0),price:Math.floor(5*sellMod)*(STATE.resources[r]||0)});
  });

  if(sellable.length===0){
    sellList.textContent='Нет чего продать.';
  }else{
    sellable.forEach(it=>{
      const d=document.createElement('div');
      d.className='inv-item';
      d.style.marginBottom='6px';
      d.innerHTML='<span>'+it.name+' (<b>'+it.price+' caps</b>)</span> '+
        '<button class="btn secondary" style="font-size:0.7rem;padding:4px 8px;margin-left:10px" onclick="sellItem(\''+it.id+'\')">продать</button>';
      sellList.appendChild(d);
    });
  }
}

function buyItem(itemId, cityId){
  const it=ITEMS.find(i=>i.id===itemId);
  if(!it) return;
  const t=TRADERS.find(tr=>tr.cityId===cityId);
  if(!t) return;
  const city=MAP[cityId];
  const buyMod=ECONOMY_BUY_MOD[city.economicValue]||1.0;
  const price=Math.floor(it.price*t.priceMod*buyMod);

  if(STATE.gold<price){log('Не хватает капсул.');return;}
  const owned=(it.type==='weapon'&&STATE.weapon===it.name)||(it.type==='armor'&&STATE.armor===it.name);
  if(owned){log('Уже куплено.');return;}
  STATE.gold-=price;
  if(it.type==='weapon'){STATE.weapon=it.name; STATE.weaponAtk=it.atk; log('Куплено у '+t.name+': '+it.name+' (+'+it.atk+' урона) за '+price+' caps','loot');}
  else if(it.type==='armor'){STATE.armor=it.name; STATE.armorDef=it.def; log('Куплена у '+t.name+': '+it.name+' (+'+it.def+' броня) за '+price+' caps','loot');}
  else if(it.type==='head'){STATE.head=it.name; STATE.headDef=it.def; log('Надето на голову у '+t.name+': '+it.name+' (+'+it.def+' броня) за '+price+' caps','loot');}
  else if(it.type==='body'){STATE.body=it.name; STATE.bodyDef=it.def; log('Надето на корпус у '+t.name+': '+it.name+' (+'+it.def+' броня) за '+price+' caps','loot');}
  else if(it.type==='hands'){STATE.hands=it.name; STATE.handsAtk=it.atk; log('Надето на руки у '+t.name+': '+it.name+' (+'+it.atk+' урона) за '+price+' caps','loot');}
  else if(it.type==='feet'){STATE.feet=it.name; STATE.feetDef=it.def; log('Надето на ноги у '+t.name+': '+it.name+' (+'+it.def+' броня) за '+price+' caps','loot');}
  else if(it.type==='mainItem'){STATE.mainItem=it.name; STATE.mainBonus=it.bonus; log('Основной предмет у '+t.name+': '+it.name+' (+'+it.bonus+') за '+price+' caps','loot');}
  else if(it.type==='extraItem'){STATE.extraItem=it.name; STATE.extraBonus=it.bonus; log('Доп. предмет у '+t.name+': '+it.name+' (+'+it.bonus+') за '+price+' caps','loot');}
  else if(it.type==='implant'){
    // Установить implant в первый свободный слот
    if(STATE.implant1==='—'){STATE.implant1=it.name; STATE.implant1Bonus=it.bonus; STATE.implant1Type='passive';}
    else if(STATE.implant2==='—'){STATE.implant2=it.name; STATE.implant2Bonus=it.bonus; STATE.implant2Type='passive';}
    else if(STATE.implant3==='—'){STATE.implant3=it.name; STATE.implant3Bonus=it.bonus; STATE.implant3Type='passive';}
    else {log('Все слоты имплантов заняты.');return;}
    log('Имплант установлен у '+t.name+': '+it.name+' ('+it.bonus+') за '+price+' caps','loot');
  }
  else if(it.type==='consumable'){STATE.hp=Math.min(STATE.maxHp,STATE.hp+it.heal); log('Куплен и использован '+it.name+' за '+price+' caps. +'+it.heal+' HP.','heal');}
  renderHub(); renderTrade();
}

function sellItem(itemId){
  if(!currentTraderCity){log('Торговец не выбран.');return;}
  const t=TRADERS.find(tr=>tr.cityId===currentTraderCity);
  const sellMod=TRADE_SELL_BACK;

  if(itemId==='sell_weapon'){
    if(!STATE.weapon||STATE.weapon==='Кулаки'){log('Нет оружия для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.weapon);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.weapon+' за '+price+' caps','loot');
    STATE.weapon='Кулаки'; STATE.weaponAtk=0;
  }else if(itemId==='sell_armor'){
    if(!STATE.armor||STATE.armor==='Лохмотья'){log('Нет брони для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.armor);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.armor+' за '+price+' caps','loot');
    STATE.armor='Лохмотья'; STATE.armorDef=0;
  }else if(itemId==='sell_item'){
    if(!STATE.item||STATE.item==='—'){log('Нет предмета для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.item);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.item+' за '+price+' caps','loot');
    STATE.item='—'; STATE.itemBonus=0;
  }else if(itemId==='sell_head'){
    if(!STATE.head||STATE.head==='—'){log('Нет предмета на голове для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.head);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.head+' за '+price+' caps','loot');
    STATE.head='—'; STATE.headDef=0;
  }else if(itemId==='sell_body'){
    if(!STATE.body||STATE.body==='—'){log('Нет предмета на корпусе для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.body);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.body+' за '+price+' caps','loot');
    STATE.body='—'; STATE.bodyDef=0;
  }else if(itemId==='sell_hands'){
    if(!STATE.hands||STATE.hands==='—'){log('Нет предмета на руках для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.hands);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.hands+' за '+price+' caps','loot');
    STATE.hands='—'; STATE.handsAtk=0;
  }else if(itemId==='sell_feet'){
    if(!STATE.feet||STATE.feet==='—'){log('Нет предмета на ногах для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.feet);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.feet+' за '+price+' caps','loot');
    STATE.feet='—'; STATE.feetDef=0;
  }else if(itemId==='sell_mainItem'){
    if(!STATE.mainItem||STATE.mainItem==='—'){log('Нет основного предмета для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.mainItem);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.mainItem+' за '+price+' caps','loot');
    STATE.mainItem='—'; STATE.mainBonus=0;
  }else if(itemId==='sell_extraItem'){
    if(!STATE.extraItem||STATE.extraItem==='—'){log('Нет доп. предмета для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE.extraItem);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE.extraItem+' за '+price+' caps','loot');
    STATE.extraItem='—'; STATE.extraBonus=0;
  }else if(itemId.startsWith('sell_implant')){
    const slot=itemId.replace('sell_implant','');
    const nameKey='implant'+slot;
    const bonusKey='implant'+slot+'Bonus';
    if(!STATE[nameKey]||STATE[nameKey]==='—'){log('Нет импланта в слоте '+slot+' для продажи.');return;}
    const base=ITEMS.find(i=>i.name===STATE[nameKey]);
    const price=Math.floor((base?base.price:10)*sellMod);
    STATE.gold+=price;
    log('Продано '+t.name+': '+STATE[nameKey]+' за '+price+' caps','loot');
    STATE[nameKey]='—'; STATE[bonusKey]=0;
  }else if(itemId.startsWith('sell_res_')){
    const res=itemId.replace('sell_res_','');
    if(!STATE.resources[res]||STATE.resources[res]<=0){log('Нет ресурса для продажи.');return;}
    const price=Math.floor(5*sellMod)*(STATE.resources[res]||0);
    STATE.gold+=price;
    log('Продано '+t.name+': '+res+' x'+(STATE.resources[res]||0)+' за '+price+' caps','loot');
    delete STATE.resources[res];
  }
  renderHub(); renderTrade();
}

function questProgress(q){
  if(q.id==='servers') return STATE.servers.filter(Boolean).length;
  if(q.id==='kills') return STATE.kills||0;
  if(q.id==='explore') return Object.keys(STATE.visitedLocations||{}).length;
  if(q.id==='lvl') return STATE.lvl;
  if(q.id==='gather') return STATE.resourcesGathered||0;
  if(q.id==='drones') return STATE.droneKills||0;
  if(q.id==='dungeon') return STATE.dungeonVisits||0;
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
