/* ===== Cyber-RPG: game logic (data in js/data.js) ===== */

/* ---- WebSocket клиент (Этап 6, подэтап 2) ---- */
// URL сервера — замените на адрес вашего Render/Railway/Koyeb после деплоя
const WS_URL = 'wss://cyber-rpg-server.onrender.com/ws';
let gameSocket = null;
let wsPlayerId = null;
let wsUsername = null;
let wsAuthOk = false;

function connectWebSocket(){
  if(!window.WebSocket){ console.warn('WebSocket не поддерживается браузером.'); return; }
  try{
    gameSocket = new WebSocket(WS_URL);
    gameSocket.onopen = ()=>{
      console.log('WebSocket соединение открыто.');
      const sb = getSupabase ? getSupabase() : null;
      if(sb){
        sb.auth.getUser().then(({data:{user},error})=>{
          if(user && !error){
            wsPlayerId = user.id;
            wsUsername = user.user_metadata && user.user_metadata.full_name ? user.user_metadata.full_name : (user.email || 'Игрок');
            wsAuthOk = true;
            gameSocket.send(JSON.stringify({type:'auth', playerId: wsPlayerId, username: wsUsername, token: sb.session?.access_token || ''}));
          }else{
            wsPlayerId = 'anon_' + Math.random().toString(36).slice(2,8);
            wsUsername = 'Игрок';
            wsAuthOk = false;
            gameSocket.send(JSON.stringify({type:'auth', playerId: wsPlayerId, username: wsUsername, token: ''}));
          }
        }).catch(()=>{
          wsPlayerId = 'anon_' + Math.random().toString(36).slice(2,8);
          wsUsername = 'Игрок';
          wsAuthOk = false;
          gameSocket.send(JSON.stringify({type:'auth', playerId: wsPlayerId, username: wsUsername, token: ''}));
        });
      }else{
        wsPlayerId = 'anon_' + Math.random().toString(36).slice(2,8);
        wsUsername = 'Игрок';
        wsAuthOk = false;
        gameSocket.send(JSON.stringify({type:'auth', playerId: wsPlayerId, username: wsUsername, token: ''}));
      }
    };
    gameSocket.onmessage = (event)=>{
      let msg;
      try{ msg = JSON.parse(event.data); }catch(e){ return; }
      handleServerMessage(msg);
    };
    gameSocket.onclose = ()=>{
      console.log('WebSocket соединение закрыто. Бой работает в локальном режиме.');
      gameSocket = null;
    };
    gameSocket.onerror = (e)=>{
      console.warn('WebSocket ошибка:', e);
    };
  }catch(e){
    console.warn('Не удалось открыть WebSocket:', e.message);
  }
}

function sendGameAction(msg){
  if(gameSocket && gameSocket.readyState === WebSocket.OPEN){
    gameSocket.send(JSON.stringify(msg));
    return true;
  }
  return false;
}

function handleServerMessage(msg){
  switch(msg.type){
    case 'auth_ok':
      wsPlayerId = msg.playerId;
      wsUsername = msg.username;
      wsAuthOk = msg.auth !== false;
      console.log('WS авторизация:', msg.username);
      break;
    case 'battle_started':
      startBattleFromServer(msg);
      break;
    case 'battle_state':
      renderBattleFromServer(msg);
      break;
    case 'error':
      log('Ошибка сервера: ' + msg.message);
      break;
    default:
  }
}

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

/* ---- DOM helpers ---- */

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

/* ---- Boot ---- */
document.addEventListener('DOMContentLoaded',()=>{
  const btn=$('btnStart');
  if(btn) btn.addEventListener('click',startGame);
  const btnRest=$('btnRest');
  if(btnRest) btnRest.addEventListener('click',rest);
  const btnArena=$('btnArena');
  if(btnArena) btnArena.addEventListener('click',startPvPBattle);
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
    currentTraderCity=null;
    renderTrade();
  });
  const btnInventory=$('btnInventory');
  if(btnInventory) btnInventory.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('inventory').classList.add('active');
    renderInventory();
  });
  const btnInvToHub=$('btnInvToHub');
  if(btnInvToHub) btnInvToHub.addEventListener('click',toHub);
  const btnCraft=$('btnCraft');
  if(btnCraft) btnCraft.addEventListener('click',()=>{
    $('hub').classList.remove('active');
    $('craft').classList.add('active');
    renderCraft();
  });
  const btnCraftToHub=$('btnCraftToHub');
  if(btnCraftToHub) btnCraftToHub.addEventListener('click',toHub);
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
  $('actionBar').style.display='none';
  connectWebSocket();
});
