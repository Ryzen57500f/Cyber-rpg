/* ===== Cyber-RPG: combat system (from js/game.js monolith) ===== */

/* ===== PvP Арена — бой с клоном игрока (Этап 5) ===== */
function startPvPBattle(){
  // Если подключён серверный WebSocket — ведём бой с клоном на сервере
  if(typeof sendGameAction!=='undefined' && gameSocket && gameSocket.readyState===WebSocket.OPEN && wsAuthOk){
    const clone={
      name:'Клон '+STATE.name, icon:'👥',
      hp:STATE.maxHp, maxHp:STATE.maxHp,
      atk:STATE.atk, def:STATE.def, agi:STATE.agi,
      weaponAtk:STATE.weaponAtk, armorDef:STATE.armorDef,
      implant1:STATE.implant1, implant2:STATE.implant2, implant3:STATE.implant3,
      skills:{...STATE.skills}, skillCooldowns:{...STATE.skillCooldowns},
      xp:0, dropChance:0, tier:1
    };
    sendGameAction({
      type:'start_battle',
      enemyState: clone,
      playerState:{
        name:STATE.name,hp:STATE.hp,maxHp:STATE.maxHp,atk:STATE.atk,def:STATE.def,agi:STATE.agi,
        weaponAtk:STATE.weaponAtk,armorDef:STATE.armorDef,
        implant1:STATE.implant1,implant2:STATE.implant2,implant3:STATE.implant3,
        skills:STATE.skills,skillCooldowns:STATE.skillCooldowns
      }
    });
    $('location').classList.remove('active');
    $('battle').classList.add('active');
    battleLog('Арена PvP: встречен клон '+clone.name+'. (серверный бой)');
    return;
  }
  // Локальный бой с клоном (без сервера)
  const clone={...STATE, name:'Клон '+STATE.name, hp:STATE.maxHp, maxHp:STATE.maxHp, enemy:null};
  STATE.enemy=clone;
  STATE.defend=false;STATE.evadeNext=false;
  $('hub').classList.remove('active');
  $('battle').classList.add('active');
  renderBattle();
  battleLog('Арена PvP: встречен клон '+clone.name+'.');
}

/* ===== Начало боя PvE ===== */
function startBattle(enemy,serverIdx){
  // Если подключён серверный WebSocket — начинаем бой на сервере
  if(typeof sendGameAction!=='undefined' && gameSocket && gameSocket.readyState===WebSocket.OPEN && wsAuthOk){
    const enemyIdx = ENEMIES.findIndex(e=>e.name===enemy.name);
    sendGameAction({
      type:'start_battle',
      enemyIndex: enemyIdx>=0?enemyIdx:0,
      playerState:{
        name:STATE.name,hp:STATE.hp,maxHp:STATE.maxHp,atk:STATE.atk,def:STATE.def,agi:STATE.agi,
        weaponAtk:STATE.weaponAtk,armorDef:STATE.armorDef,
        implant1:STATE.implant1,implant2:STATE.implant2,implant3:STATE.implant3,
        skills:STATE.skills,skillCooldowns:STATE.skillCooldowns
      }
    });
    $('location').classList.remove('active');
    $('battle').classList.add('active');
    battleLog('Встречен: '+enemy.name+'. (серверный бой)');
    return;
  }
  // Локальный бой (без сервера)
  const hasStab = STATE.implant1==='Энергетический стабилизатор' || STATE.implant2==='Энергетический стабилизатор' || STATE.implant3==='Энергетический стабилизатор';
  const stabBonus = hasStab ? 20 : 0;
  STATE.maxHp += stabBonus;
  STATE.hp = Math.min(STATE.hp + stabBonus, STATE.maxHp);
  STATE.enemy={...enemy, hp:enemy.hp, maxHp:enemy.hp, _srv:serverIdx};
  STATE.defend=false;STATE.evadeNext=false;
  $('location').classList.remove('active');
  $('battle').classList.add('active');
  renderBattle();
  battleLog('Встречен: '+enemy.name+'.');
}

/* ===== Бой от сервера: начало ===== */
function startBattleFromServer(msg){
  $('location').classList.remove('active');
  $('battle').classList.add('active');
  STATE.enemy={name:msg.enemy.name,icon:msg.enemy.icon,hp:msg.enemy.hp,maxHp:msg.enemy.maxHp,_srv:null};
  STATE.hp=msg.playerHp;
  STATE.maxHp=msg.playerMaxHp;
  STATE.defend=false;STATE.evadeNext=false;
  renderBattle();
  const el=$('battleLog'); if(el) el.innerHTML=msg.log.map(m=>'<div class="entry">'+m+'</div>').join('');
  battleLog('Встречен: '+msg.enemy.name+'. (серверный бой)');
}

/* ===== Бой от сервера: обновление состояния ===== */
function renderBattleFromServer(msg){
  STATE.enemy={name:msg.enemy.name,icon:msg.enemy.icon,hp:msg.enemy.hp,maxHp:msg.enemy.maxHp,_srv:null};
  STATE.hp=msg.playerHp;
  STATE.maxHp=msg.playerMaxHp;
  STATE.defend=msg.playerDefend||false;
  STATE.evadeNext=msg.playerEvadeNext||false;
  if(msg.skillCooldowns) STATE.skillCooldowns=msg.skillCooldowns;
  renderBattle();
  const el=$('battleLog'); if(el) el.innerHTML=msg.log.map(m=>'<div class="entry">'+m+'</div>').join('');
  if(msg.finished){
    if(msg.result==='win'){
      endBattleFromServer(true,msg);
    }else{
      endBattleFromServer(false,msg);
    }
  }
}

/* ===== Бой от сервера: конец ===== */
function endBattleFromServer(win,msg){
  $('battle').classList.remove('active');
  $('hub').classList.add('active');
  const isPvP = msg.enemy && msg.enemy.name && msg.enemy.name.startsWith('Клон');
  if(win){
    STATE.kills=(STATE.kills||0)+(msg.kills||1);
    addXp(msg.xp||0);
    STATE.gold+=(msg.gold||0);
    log('Победа. +'+msg.xp+' опыта, +'+msg.gold+' капсул.','xp');
    if(msg.loot){
      giveLoot(msg.loot.name, msg.loot.atk, 0, 0);
    }
    if(msg.serverIdx !== null && msg.serverIdx !== undefined){
      STATE.servers[msg.serverIdx] = true;
      log('Сервер '+SERVERS[msg.serverIdx]+' уничтожен!');
    }
    if(STATE.servers.every(Boolean)){ endGame(true); }
  }else{
    STATE.hp=Math.floor(STATE.maxHp*0.3);
    log('Поражение... Вы сбежали, тяжело ранен.');
  }
  renderHub();
  // Сохраняем результат боя в облаке (XP, золото, убийства, состояние серверов)
  if (wsAuthOk){
    saveToSupabase().catch(() => {});
    if (!isPvP) saveWorldState({ servers: STATE.servers }).catch(() => {});
  }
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
  // Если подключён серверный WebSocket — отправляем действие на сервер
  if(typeof sendGameAction!=='undefined' && gameSocket && gameSocket.readyState===WebSocket.OPEN && wsAuthOk){
    sendGameAction({type:'combat_action', action: action});
    return;
  }
  // Локальный бой (без сервера)
  const e=STATE.enemy;
  let dmg=0,text='';
  // Пассивные бонусы имплантов
  const hasReaction = STATE.implant1==='Усилитель реакции' || STATE.implant2==='Усилитель реакции' || STATE.implant3==='Усилитель реакции';
  const hasBionic = STATE.implant1==='Бионический процессор' || STATE.implant2==='Бионический процессор' || STATE.implant3==='Бионический процессор';
  const atkBonus = (hasReaction?2:0) + (hasBionic?1:0);
  const defBonus = (hasBionic?1:0);
  // Бонусы навыков
  const weaponMastery=STATE.skills['Мастерство оружия']||0;
  const combatAgility=STATE.skills['Бойцовая ловкость']||0;
  const critBonus=combatAgility*3;
  if(action==='attack'){
    dmg=Math.max(1,STATE.atk+STATE.weaponAtk+atkBonus+weaponMastery*2-Math.floor((e.def+defBonus)/2));
    const critChance=Math.min(50,(STATE.agi+(hasBionic?1:0))*2+critBonus);
    if(Math.random()*100<critChance){dmg=Math.floor(dmg*1.5);text+=' КРИТ! ';}
    e.hp-=dmg;
    text='Вы наносите '+dmg+' урона '+e.name+'.';
    battleLog(text);beep('hit');
  }else if(action==='defend'){
    STATE.defend=true;
    text='Вы в stance блокирования.';
    battleLog(text);beep('ui');
  }else if(action==='rage'){
    dmg=Math.max(1,(STATE.atk+STATE.weaponAtk+atkBonus+weaponMastery*2)*2-Math.floor((e.def+defBonus)/2));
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
  // Пассивные бонусы имплантов
  const hasOptical = STATE.implant1==='Оптический модуль' || STATE.implant2==='Оптический модуль' || STATE.implant3==='Оптический модуль';
  const hasBionic = STATE.implant1==='Бионический процессор' || STATE.implant2==='Бионический процессор' || STATE.implant3==='Бионический процессор';
  const defBonus = (hasBionic?1:0);
  const dodgeBonus = (hasOptical?5:0);
  // Бонусы навыков
  const combatAgility=STATE.skills['Бойцовая ловкость']||0;
  const agilityDodgeBonus=combatAgility*1;
  if(STATE.evadeNext){STATE.evadeNext=false;battleLog('Вы увернулись от атаки!');renderBattle();$('battleTurn').textContent='Ваш ход';return;}
  const dodgeChance=Math.min(40,(STATE.agi+(hasBionic?1:0))*1.5+dodgeBonus+agilityDodgeBonus);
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
  // Если подключён серверный WebSocket — отправляем действие на сервер
  if(typeof sendGameAction!=='undefined' && gameSocket && gameSocket.readyState===WebSocket.OPEN && wsAuthOk){
    sendGameAction({type:'combat_action', action:'flee'});
    return;
  }
  // Локальный бой (без сервера)
  if(Math.random()<0.5){battleLog('Сбежали.');endBattle(false);}
  else{battleLog('Не удалось сбежать!');enemyTurn();}
}

function endBattle(win){
  const e=STATE.enemy;
  const isPvP=e.name&&e.name.startsWith('Клон');
  $('battle').classList.remove('active');
  $('hub').classList.add('active');
  if(win){
    STATE.kills=(STATE.kills||0)+1;
    if(e.tier<=2) STATE.droneKills=(STATE.droneKills||0)+1;
    addXp(e.xp);
    log('Победа над '+e.name+'.');
    STATE.gold+=15; log('+15 капсул.','loot');
    if(!isPvP && Math.random()<e.dropChance) giveLoot(e.loot[0],e.loot[1],0,0);
    if(!isPvP && e._srv!==null && e._srv!==undefined){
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
  // Сохраняем результат боя в облаке (XP, золото, убийства, состояние серверов)
  if (wsAuthOk){
    saveToSupabase().catch(() => {});
    if (!isPvP) saveWorldState({ servers: STATE.servers }).catch(() => {});
  }
}

function endGame(win){
  $('hub').classList.remove('active');
  $('end').classList.add('active');
  $('actionBar').style.display='none';
  $('endServers').textContent=STATE.servers.filter(Boolean).length;
  $('endLvl').textContent=STATE.lvl;
  $('endText').textContent=win?
    'Все центральные серверы уничтожены. Машины потеряли контроль. Люди снова могут дышать. Мир еще не исправлен, но начало положено.':
    'Ты пал в бою. Машины продолжают править.';
}

function useSkill(name){
  // Если подключён серверный WebSocket — отправляем действие на сервер
  if(typeof sendGameAction!=='undefined' && gameSocket && gameSocket.readyState===WebSocket.OPEN && wsAuthOk){
    sendGameAction({type:'combat_action', action:'skill', skillName: name});
    return;
  }
  // Локальный бой (без сервера)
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
