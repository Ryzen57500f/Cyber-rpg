/* Подэтап 6.4: вход, ручное облачное сохранение, экспорт и импорт */

// Проверяет чужие данные (файл, облако): без HTML, без log/enemy, типы как в текущем STATE
function cleanSave(data, cur, strict){
  if(!data || !Number.isFinite(data.hp) || !Number.isFinite(data.lvl) || !Array.isArray(data.servers)) return null;
  const LIMITS={hp:5000,maxHp:5000,atk:1000,def:500,lvl:100,xp:1e7,needXp:1e9,gold:1e6,str:200,agi:200,int:200,vit:200,statPoints:500,skillPoints:500,weaponAtk:500,armorDef:500,day:1e5};
  for(const k in LIMITS) if(k in data && !(Number.isFinite(data[k]) && data[k]>=0 && data[k]<=LIMITS[k])) return null;
  if(strict && typeof ITEMS!=='undefined'){
    const known=new Set(['Кулаки','Лохмотья','—',...ITEMS.map(i=>i.name),...ENEMIES.map(x=>x.loot&&x.loot[0]),...CRAFTING_RECIPES.flatMap(r=>[r.name,r.result&&(r.result.name||r.result)])]);
    if(['weapon','armor'].some(k=>k in data && !known.has(data[k]))) return null;
    if(Object.entries(data.skills||{}).some(([n,v])=>{ const s=SKILLS.find(x=>x.name===n); return !s||!Number.isInteger(v)||v<0||v>s.maxLvl; })) return null;
    if(Object.entries(data.resources||{}).some(([k,v])=>!(k in RESOURCE_ICONS)||!(v>=0&&v<=9999))) return null;
  }
  const strip = v => typeof v==='string' ? v.replace(/[<>]/g,'') : Array.isArray(v) ? v.map(strip)
    : v && typeof v==='object' ? Object.fromEntries(Object.entries(v).map(([k,x])=>[k,strip(x)])) : v;
  const out = {enemy:null};
  for(const [k,v] of Object.entries(data)){
    if(k==='log' || k==='enemy' || k==='__proto__') continue;
    const a = cur[k];
    if(a!==undefined && a!==null && (typeof a!==typeof v || Array.isArray(a)!==Array.isArray(v))) continue;
    out[k] = strip(v);
  }
  return out;
}
function backupLocal(){ localStorage.setItem('cyberrpg_backup', JSON.stringify(STATE)); }

function authStatus(text){ const el=$('authStatus'); if(el) el.textContent=text; }
function inBattle(){ return $('battle').classList.contains('active'); }
function reconnectServer(){
  if(gameSocket){ gameSocket.onclose=null; gameSocket.close(); gameSocket=null; }
  wsAuthOk=false;
  connectWebSocket();
}
// Все сетевые действия: понятная ошибка, прогресс не трогаем
async function guard(fn){
  if(inBattle()) return authStatus('Сначала закончите бой.');
  if(!getSupabase()) return authStatus('Supabase недоступен. Локальная игра работает.');
  try{ await fn(getSupabase()); }catch(e){ authStatus('Ошибка сети: '+e.message); }
}
const signIn = (email,password) => guard(async sb=>{
  const {error} = await sb.auth.signInWithPassword({email,password});
  if(error) return authStatus('Вход не удался: '+error.message);
  authStatus('Вход выполнен. Локальный прогресс сохранён.'); reconnectServer();
});
const signUp = (email,password) => guard(async sb=>{
  const {data,error} = await sb.auth.signUp({email,password});
  if(error) return authStatus('Регистрация не удалась: '+error.message);
  if(!data.session) return authStatus('Подтвердите почту по ссылке из письма, затем войдите.');
  authStatus('Аккаунт создан.'); reconnectServer();
});
const signOut = () => guard(async sb=>{
  sendGameAction({type:'logout'});
  const {error} = await sb.auth.signOut({scope:'local'});
  if(error) return authStatus('Выход не удался: '+error.message);
  leaveOnline(); authStatus('Вы вышли. Возвращён ваш локальный прогресс.'); reconnectServer();
});
function importSave(text){
  if(inBattle()) return false;
  if(isOnline()){ authStatus('Вы вошли: прогресс берётся только с сервера.'); return false; }
  let data=null;
  try{ const raw=JSON.parse(text); if(!(raw.version>2)) data=cleanSave(raw.state||raw, STATE, true); }catch(e){}
  if(!data){ authStatus('Файл не подходит. Прогресс не изменён.'); return false; }
  backupLocal(); Object.assign(STATE,data); localStorage.setItem('cyberrpg_save', JSON.stringify(STATE));
  renderHub(); authStatus('Сохранение импортировано.'); return true;
}
function exportSave(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({game:'cyber-rpg',version:2,state:{...STATE,log:[],enemy:null}},null,1)],{type:'application/json'}));
  a.download='cyberrpg-save.json'; a.click(); URL.revokeObjectURL(a.href);
}

if(typeof document!=='undefined' && document.body){
  document.body.insertAdjacentHTML('beforeend',`
  <button class="btn" id="accBtn" style="position:fixed;right:10px;bottom:90px;z-index:200">Аккаунт</button>
  <div class="panel" id="accPanel" hidden style="position:fixed;right:10px;bottom:140px;z-index:200;width:300px;max-height:70vh;overflow:auto">
    <h2>Вход и сохранения</h2>
    <input id="accEmail" type="email" placeholder="Почта" style="width:100%">
    <input id="accPass" type="password" placeholder="Пароль (от 6 знаков)" style="width:100%;margin:6px 0">
    <button class="btn" data-a="in">Войти</button><button class="btn" data-a="up">Регистрация</button><button class="btn secondary" data-a="out">Выйти</button>
    <button class="btn" data-a="sync">Обновить с сервера</button>
    <button class="btn secondary" data-a="exp">Экспорт</button><button class="btn secondary" data-a="imp">Импорт</button>
    <input id="accFile" type="file" accept=".json" hidden><p id="authStatus"></p>
  </div>`);
  $('accBtn').onclick=()=>{ $('accPanel').hidden=!$('accPanel').hidden; };
  const creds=()=>[$('accEmail').value.trim(), $('accPass').value];
  const acts={in:()=>signIn(...creds()), up:()=>signUp(...creds()), out:signOut,
    sync:()=>sendGameAction({type:'get_state'}),
    exp:exportSave, imp:()=>$('accFile').click()};
  $('accPanel').onclick=e=>{ const f=acts[e.target.dataset.a]; if(f) f(); };
  $('accFile').onchange=async e=>{ const f=e.target.files[0]; if(f && f.size<1e6) importSave(await f.text()); e.target.value=''; };
}

// Режим аккаунта: персонаж живёт на сервере, локальный прогресс отложен до выхода
function isOnline(){ return !!localStorage.getItem('cyberrpg_online'); }
function enterOnline(){
  if(isOnline()) return;
  localStorage.setItem('cyberrpg_local',JSON.stringify(STATE));
  localStorage.setItem('cyberrpg_online','1');
}
function leaveOnline(){
  if(!isOnline()) return;
  localStorage.removeItem('cyberrpg_online');
  const own=localStorage.getItem('cyberrpg_local');
  if(own){ Object.assign(STATE,JSON.parse(own)); renderHub(); }
}
function backToHub(){ if(inBattle()){ $('battle').classList.remove('active'); $('hub').classList.add('active'); } }
function applyServerState(state){
  const keep=STATE.log; Object.assign(STATE,state,{log:keep,enemy:null});
  renderHUD();
  const screens={hub:'renderHub',char:'renderChar',shop:'renderTrade',inventory:'renderInventory',craft:'renderCraft'};
  for(const id in screens) if($(id).classList.contains('active')) globalThis[screens[id]]();
}
const localGo=globalThis.goToLocation;
for(const name of ['rest','improveStat','learnSkill','buyItem','sellItem','claimQuest','craftItem','gatherResources','explorePOI','goToLocation','startBattle','startPvPBattle','newGame']){
  const local=globalThis[name];
  if(typeof local!=='function') continue;
  globalThis[name]=(...a)=>{
    if(!isOnline()) return local(...a);
    if(name==='newGame') return log('В аккаунте новая игра недоступна.');
    if(!wsAuthOk) return log('Нет связи с сервером, действие не выполнено.');
    if(name==='startBattle' || name==='startPvPBattle') return local(...a);
    const args=name==='sellItem' ? [a[0],currentTraderCity] : a.filter(x=>x!==undefined);
    sendGameAction({type:'op',name,args,opId:crypto.randomUUID()});
  };
}
async function refreshAuth(){
  const {data,error}=await getSupabase().auth.refreshSession();
  if(data && data.session) return sendGameAction({type:'auth',token:data.session.access_token});
  authStatus('Не удалось обновить вход'+(error?': '+error.message:'')+'. Выйдите и войдите снова.');
}
if(typeof handleServerMessage==='function'){
  const onServer=handleServerMessage;
  handleServerMessage=m=>{
    if(m.type==='battle_state' && m.finished) return;
    if(m.type==='state'){
      (m.logs||[]).forEach(t=>log(t));
      if(m.name==='goToLocation'){ const prev=STATE.currentLocation; applyServerState(m.state); STATE.currentLocation=prev; localGo(m.args[0],true); }
      applyServerState(m.state);
      if(m.name==='goToLocation' && m.state.ambush!=null) startBattle(ENEMIES[m.state.ambush]);
      return;
    }
    if(m.type==='battle_end'){ endBattleFromServer(m.result==='win', {...m, enemy:STATE.enemy}); return sendGameAction({type:'get_state'}); }
    if(m.type==='auth_expired') return refreshAuth();
    onServer(m);
    if(m.type==='error' && /босс не здесь|Редкого босса/.test(m.message)) backToHub();
    if(m.type==='auth_ok'){ enterOnline(); if(!inBattle()) applyServerState(m.state); authStatus('Вход подтверждён. Локальный прогресс вернётся после выхода.'); }
    if(m.type==='auth_failed') authStatus('Сервер не принял вход. Войдите снова.');
  };
}
// Переподключение и обновление токена
let retry=1000;
if(typeof connectWebSocket==='function'){
  const connect=connectWebSocket;
  connectWebSocket=()=>{
    connect();
    const ws=gameSocket;
    if(!ws) return;
    ws.addEventListener('open',async()=>{ retry=1000; const sb=getSupabase(); if(sb && !(await sb.auth.getSession()).data.session) leaveOnline(); });
    ws.addEventListener('close',()=>{
      if(gameSocket && gameSocket!==ws) return;
      wsAuthOk=false;
      if(!isOnline()) return;
      backToHub(); authStatus('Связь потеряна, переподключаюсь…');
      setTimeout(()=>{ if(!gameSocket) connectWebSocket(); }, retry);
      retry=Math.min(retry*2,30000);
    });
  };
}
if(typeof getSupabase==='function' && getSupabase()?.auth?.onAuthStateChange)
  getSupabase().auth.onAuthStateChange((ev,session)=>{ if(ev==='TOKEN_REFRESHED' && session) sendGameAction({type:'auth',token:session.access_token}); });
