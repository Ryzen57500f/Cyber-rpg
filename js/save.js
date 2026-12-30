/* ===== Cyber-RPG: save/load system (from js/game.js monolith) ===== */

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
