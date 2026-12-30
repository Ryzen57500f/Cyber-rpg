/* ===== Cyber-RPG: save/load system (from js/game.js monolith) ===== */

async function saveToSupabase(){
  const sb = getSupabase();
  if(!sb){ log('Supabase не инициализирован.'); return false; }
  const { data: { user }, error: authErr } = await sb.auth.getUser();
  if(authErr || !user){ log('Войдите в аккаунт для облачного сохранения.'); return false; }
  const saveData = { player_id: user.id, state: STATE, updated_at: new Date().toISOString() };
  const { error } = await sb.from('player_state').upsert(saveData);
  if(error){ log('Ошибка облачного сохранения: '+error.message); return false; }
  log('Игра сохранена в облаке.','loot');
  return true;
}

async function loadFromSupabase(){
  const sb = getSupabase();
  if(!sb){ log('Supabase не инициализирован.'); return false; }
  const { data: { user }, error: authErr } = await sb.auth.getUser();
  if(authErr || !user){ return false; }
  const { data, error } = await sb.from('player_state').select('state').eq('player_id', user.id).single();
  if(error || !data){ return false; }
  Object.assign(STATE, data.state);
  return true;
}

// Синхронизация общего состояния мира (уничтоженные серверы-боссы) между всеми игроками
async function saveWorldState(world){
  const sb = getSupabase();
  if(!sb){ log('Supabase не инициализирован.'); return false; }
  const { error } = await sb.from('world_state').upsert(
    { key: 'servers', value: world, updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if(error){ log('Ошибка синхронизации мира: '+error.message); return false; }
  return true;
}

async function loadWorldState(){
  const sb = getSupabase();
  if(!sb){ return null; }
  const { data, error } = await sb.from('world_state').select('value').eq('key', 'servers').single();
  if(error || !data){ return null; }
  return data.value;
}

async function saveGame(){
  const saved = await saveToSupabase();
  if(!saved){
    localStorage.setItem('cyberrpg_save',JSON.stringify(STATE));
    log('Игра сохранена локально.');
  }
}

async function loadGame(){
  const loaded = await loadFromSupabase();
  if(!loaded){
    const raw=localStorage.getItem('cyberrpg_save');
    if(!raw){log('Сохранение не найдено.');return;}
    Object.assign(STATE,JSON.parse(raw));
  }
  // Синхронизируем общее состояние мира: серверы-боссы, уничтоженные другими игроками, остаются уничтоженными
  const world = await loadWorldState();
  if(world && Array.isArray(world.servers)){
    world.servers.forEach((v,i)=>{ if(v) STATE.servers[i]=true; });
  }
  log('Игра загружена.');
  renderHub();
  $('actionBar').style.display='flex';
}
function newGame(){
  Object.assign(STATE,{
    name:$('#heroName')?$('#heroName').value||'Разрушитель':'Разрушитель',
    hp:100,maxHp:100,atk:10,def:0,lvl:1,xp:0,needXp:30,
    weapon:'Кулаки',weaponAtk:0,armor:'Лохмотья',armorDef:0,item:'—',itemBonus:0,
    head:'—',headDef:0,body:'—',bodyDef:0,hands:'—',handsAtk:0,feet:'—',feetDef:0,
    mainItem:'—',mainBonus:0,extraItem:'—',extraBonus:0,
    implant1:'—',implant1Bonus:0,implant1Type:'passive',
    implant2:'—',implant2Bonus:0,implant2Type:'passive',
    implant3:'—',implant3Bonus:0,implant3Type:'passive',
    servers:[false,false,false,false,false],day:1,log:[],enemy:null,defend:false,
    skillCooldowns:{},evadeNext:false,kills:0,visitedLocations:{slums:true},questsCompleted:[],
    resources:{}, resourcesGathered:0, dungeonVisits:0, droneKills:0
  });
  localStorage.removeItem('cyberrpg_save');
  $('prolog').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
  $('actionBar').style.display='flex';
}
function startGame(){
  const n=$('heroName').value.trim()||'Разрушитель';
  STATE.name=n;
  $('prolog').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
  beep('ui');
  $('actionBar').style.display='flex';
}
function toHub(){
  $('location').classList.remove('active');
  $('hub').classList.add('active');
  renderHub();
}
