/* ===== Cyber RPG Game Server (Этап 6, подэтап 3: серверное хранение состояния) =====
 * Авторитетный сервер боя по WebSocket + серверное хранение персонажа в Supabase.
 * Клиент НЕ отправляет характеристики — сервер загружает/сохраняет state сам.
 * Запуск: node server.js (требует SUPABASE_SERVICE_ROLE_KEY в env)
 */

const express = require('express');
const path = require('path');
const { WebSocketServer } = require('ws');
const http = require('http');
const { createClient } = require('@supabase/supabase-js');

// Общие с браузером данные
const { ENEMIES, SKILLS, ITEMS, RESOURCE_TYPES, SERVERS: SERVERS_LIST, MAP } = require('./js/data.js');
console.log('Загружено врагов: ' + ENEMIES.length + ', навыков: ' + SKILLS.length);

// ---- Конфигурация ----
const PORT = process.env.PORT || 3000;
const applyOp = require('./ops.js');
const WS_PATH = '/ws';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vluaywujmmgusirlptoa.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_kZBLfEtrZsxElefXSadZCA_xxZAGMNm';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Supabase admin client (обходит RLS, используется только на сервере)
let supabaseAdmin = null;
if (SUPABASE_SERVICE_KEY) {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  console.log('Supabase admin client инициализирован (service_role).');
} else {
  console.warn('ВНИМАНИЕ: SUPABASE_SERVICE_ROLE_KEY не задан. Облачные сохранения не будут работать.');
}

// ---- Вспомогательные функции ----

const num = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));

const IMPLANTS = ['Энергетический стабилизатор', 'Усилитель реакции', 'Бионический процессор', 'Оптический модуль'];

function implantHas(player, name) {
  return player.implant1 === name || player.implant2 === name || player.implant3 === name;
}

function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Начальное состояние персонажа (соответствует STATE из js/data.js)
function createInitialState(name) {
  return {
    name: String(name || 'Игрок').replace(/[<>&]/g, '').slice(0, 24),
    hp: 100, maxHp: 100, atk: 10, def: 0, lvl: 1, xp: 0, needXp: 30,
    weapon: 'Кулаки', weaponAtk: 0,
    armor: 'Лохмотья', armorDef: 0,
    item: '—', itemBonus: 0,
    head: '—', headDef: 0,
    body: '—', bodyDef: 0,
    hands: '—', handsAtk: 0,
    feet: '—', feetDef: 0,
    mainItem: '—', mainBonus: 0,
    extraItem: '—', extraBonus: 0,
    implant1: '—', implant1Bonus: 0, implant1Type: 'passive',
    implant2: '—', implant2Bonus: 0, implant2Type: 'passive',
    implant3: '—', implant3Bonus: 0, implant3Type: 'passive',
    servers: [false, false, false, false, false],
    day: 1, log: [], enemy: null, defend: false, currentLocation: 'slums',
    str: 5, agi: 5, int: 5, vit: 5, statPoints: 0, skillPoints: 0, skills: {},
    gold: 50, skillCooldowns: {}, evadeNext: false,
    kills: 0, visitedLocations: { slums: true }, questsCompleted: [],
    resources: {}, resourceNodes: {}, resourcesGathered: 0, dungeonVisits: 0, droneKills: 0
  };
}

// Загрузка состояния из Supabase (server-side, использует service_role)
async function loadPlayerState(playerId) {
  if (!supabaseAdmin) throw new Error('На сервере не задан SUPABASE_SERVICE_ROLE_KEY');
  const { data, error } = await supabaseAdmin.from('player_state').select('state,version').eq('player_id', playerId).maybeSingle();
  if (error) throw new Error('База недоступна');
  if (!data) return null;
  const world = await supabaseAdmin.from('world_state').select('value').eq('key', 'servers').maybeSingle();
  if (world.error) throw new Error('База недоступна');
  // Старые записи дополняются значениями по умолчанию
  const state = { ...createInitialState(data.state.name), ...data.state, _v: data.version };
  const dead = (world.data && world.data.value.servers) || [];
  state.servers = state.servers.map((v, i) => v || !!dead[i]);
  return state;
}

// Запись только поверх той версии, что читали: устаревшая копия не затрёт новую
async function savePlayerState(playerId, state) {
  if (!supabaseAdmin) return false;
  const { _v, ...body } = state;
  const row = { state: body, updated_at: new Date().toISOString() };
  const table = supabaseAdmin.from('player_state');
  const { data, error } = _v === undefined
    ? await table.insert({ ...row, player_id: playerId, version: 0 }).select('version')
    : await table.update({ ...row, version: _v + 1 }).eq('player_id', playerId).eq('version', _v).select('version');
  if (error || !data || data.length !== 1) return false;
  state._v = data[0].version;
  return true;
}

const locks = new Map();
function lock(key, fn) {
  const next = (locks.get(key) || Promise.resolve()).then(fn);
  locks.set(key, next.catch(() => {}));
  return next;
}

async function destroyServer(idx) {
  const { error } = await supabaseAdmin.rpc('destroy_server', { idx });
  return !error;
}

// Атомарно сохраняет награду игрока и захватывает глобального босса в одной DB-транзакции.
async function saveBossVictory(playerId, state, serverIdx) {
  if (!supabaseAdmin || !Number.isInteger(state._v)) return false;
  const { _v, ...body } = state;
  const { data, error } = await supabaseAdmin.rpc('finish_boss_battle', {
    p_player_id: playerId,
    p_expected_version: _v,
    p_state: body,
    p_server_idx: serverIdx
  });
  if (error || data !== true) return false;
  state._v = _v + 1;
  return true;
}

// Срок берём из уже проверенного токена
function tokenExpiry(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).exp * 1000 || Date.now() + 3600e3; } catch { return Date.now() + 3600e3; }
}
const rareBoss = e => ({ ...e, name: 'Редкий ' + e.name, hp: Math.floor(e.hp * 1.5), atk: Math.floor(e.atk * 1.3), xp: Math.floor(e.xp * 1.5), loot: [e.loot[0], Math.floor(e.loot[1] * 1.5)], dropChance: Math.min(1, (e.dropChance || 0) + 0.3) });

// Верификация JWT токена через Supabase Auth API
async function verifyToken(token) {
  if (typeof token !== 'string' || !token) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(8000)
    });
    const u = r.ok ? await r.json() : null;
    return u && u.id ? u : null;
  } catch { return null; }
}

// Клон для PvP (основан на серверном состоянии)
function pvpClone(serverState) {
  return {
    name: 'Клон ' + serverState.name,
    icon: '👥',
    hp: serverState.maxHp,
    maxHp: serverState.maxHp,
    atk: serverState.atk + serverState.weaponAtk,
    def: serverState.def + serverState.armorDef,
    xp: 0,
    tier: 1,
    dropChance: 0
  };
}

// ---- Боевая логика (серверная, работает ТОЛЬКО с serverState) ----

function requestedEnemyIndexMismatch(region, enemyIndex) {
  if (Number.isInteger(region.serverIdx)) {
    const bossIndex = ENEMIES.findIndex(enemy => enemy.serverIdx === region.serverIdx);
    return bossIndex < 0 || bossIndex !== enemyIndex;
  }
  return !Number.isInteger(region.enemy) || region.enemy !== enemyIndex;
}

function serverStartBattle(serverState, enemyIndex, enemyState) {
  const template = enemyState || ENEMIES[enemyIndex];
  if (!template) return null;

  // Пассивный имплант: Энергетический стабилизатор +20 макс. HP
  const hasStab = implantHas(serverState, 'Энергетический стабилизатор');
  const stabBonus = hasStab ? 20 : 0;
  const maxHp = serverState.maxHp + stabBonus;
  const hp = Math.min(serverState.hp + stabBonus, maxHp);

  const battle = {
    id: generateId(),
    playerId: serverState.playerId,
    enemy: { ...template, hp: template.hp, maxHp: template.hp, _srv: template.serverIdx !== undefined ? template.serverIdx : null },
    playerHp: hp,
    playerStartHp: hp,
    playerMaxHp: maxHp,
    turn: 'player',
    playerDefend: false,
    playerEvadeNext: false,
    skillCooldowns: { ...(serverState.skillCooldowns || {}) },
    serverIdx: template.serverIdx !== undefined ? template.serverIdx : null,
    finished: false,
    result: null,
    log: [],
    xp: 0,
    gold: 0,
    loot: null,
    kills: 0,
    droneKills: 0,
    // Снимок статов для расчётов (не доверяем клиенту)
    playerAtk: serverState.atk || 0,
    playerWeaponAtk: serverState.weaponAtk || 0,
    playerAgi: serverState.agi || 0,
    playerDef: serverState.def || 0,
    playerArmorDef: serverState.armorDef || 0,
    playerImplant1: serverState.implant1,
    playerImplant2: serverState.implant2,
    playerImplant3: serverState.implant3,
    playerSkills: { ...(serverState.skills || {}) },
    playerStr: serverState.str || 0,
    playerInt: serverState.int || 0,
    playerVit: serverState.vit || 0
  };
  battles.set(battle.id, battle);
  return battle;
}

function serverPlayerAct(battle, action, skillName) {
  const e = battle.enemy;
  const player = {
    atk: battle.playerAtk,
    weaponAtk: battle.playerWeaponAtk,
    agi: battle.playerAgi,
    def: battle.playerDef,
    armorDef: battle.playerArmorDef,
    implant1: battle.playerImplant1,
    implant2: battle.playerImplant2,
    implant3: battle.playerImplant3,
    skills: battle.playerSkills,
    skillCooldowns: battle.skillCooldowns,
    str: battle.playerStr,
    int: battle.playerInt,
    vit: battle.playerVit
  };

  let dmg = 0, text = '';

  const hasReaction = implantHas(player, 'Усилитель реакции');
  const hasBionic = implantHas(player, 'Бионический процессор');
  const atkBonus = (hasReaction ? 2 : 0) + (hasBionic ? 1 : 0);
  const defBonus = (hasBionic ? 1 : 0);
  const weaponMastery = player.skills['Мастерство оружия'] || 0;
  const combatAgility = player.skills['Бойцовая ловкость'] || 0;
  const critBonus = combatAgility * 3;

  if (action === 'attack') {
    dmg = Math.max(1, player.atk + player.weaponAtk + atkBonus + weaponMastery * 2 - Math.floor((e.def + defBonus) / 2));
    const critChance = Math.min(50, (player.agi + (hasBionic ? 1 : 0)) * 2 + critBonus);
    if (Math.random() * 100 < critChance) {
      dmg = Math.floor(dmg * 1.5);
      text += ' КРИТ! ';
    }
    e.hp -= dmg;
    text = 'Вы наносите ' + dmg + ' урона ' + e.name + '.';
    battle.log.push(text);
  } else if (action === 'defend') {
    battle.playerDefend = true;
    text = 'Вы в stance блокирования.';
    battle.log.push(text);
  } else if (action === 'rage') {
    dmg = Math.max(1, (player.atk + player.weaponAtk + atkBonus + weaponMastery * 2) * 2 - Math.floor((e.def + defBonus) / 2));
    e.hp -= dmg;
    battle.playerHp = Math.max(1, battle.playerHp - 10);
    text = 'Приступ ненависти! ' + dmg + ' урона. Вы теряете 10 HP.';
    battle.log.push(text);
  } else if (action === 'skill' && skillName) {
    const skl = SKILLS.find(s => s.name === skillName);
    if (!skl) return { error: 'Навык не найден.' };
    const lvl = player.skills[skillName] || 0;
    if (lvl <= 0) return { error: 'Навык не изучен.' };
    const cd = battle.skillCooldowns[skillName] || 0;
    if (cd > 0) return { error: skillName + ' на перезарядке.' };

    if (skillName === 'Крепость') {
      dmg = 20 + lvl * 10;
      battle.playerHp = Math.min(battle.playerMaxHp, battle.playerHp + dmg);
      text = 'Крепость: восстановлено ' + dmg + ' HP.';
      battle.log.push(text);
      battle.skillCooldowns[skillName] = 2;
    } else if (skillName === 'Силовой удар') {
      dmg = Math.max(1, (player.atk + player.weaponAtk) * 1.5 - Math.floor(e.def / 2));
      e.hp -= dmg;
      text = 'Силовой удар! ' + Math.floor(dmg) + ' урона ' + e.name + '.';
      battle.log.push(text);
      battle.skillCooldowns[skillName] = 2;
    } else if (skillName === 'Ловкость') {
      battle.playerEvadeNext = true;
      text = 'Ловкость: следующий удар будет увернут.';
      battle.log.push(text);
      battle.skillCooldowns[skillName] = 3;
    } else if (skillName === 'Кибер-интуиция') {
      dmg = Math.max(1, 10 + lvl * 5);
      e.hp -= dmg;
      text = 'Кибер-интуиция: ' + Math.floor(dmg) + ' урона по ядру ' + e.name + '.';
      battle.log.push(text);
      battle.skillCooldowns[skillName] = 2;
    }
  }

  if (action === 'flee') {
    if (Math.random() < 0.5) return finishBattle(battle, false);
    battle.log.push('Не удалось сбежать!');
  }

  // Проверяем победу после действия игрока
  if (e.hp <= 0) {
    return finishBattle(battle, true);
  }

  // Ход врага
  return serverEnemyTurn(battle);
}

// Только отмечает исход: награду один раз начисляет обработчик через serverEndBattle
function finishBattle(battle, win) {
  Object.assign(battle, { finished: true, result: win ? 'win' : 'lose', turn: null });
  return { battle };
}

function serverEnemyTurn(battle) {
  const e = battle.enemy;
  for (const k in battle.skillCooldowns) if (battle.skillCooldowns[k] > 0) battle.skillCooldowns[k]--;

  const player = {
    agi: battle.playerAgi,
    implant1: battle.playerImplant1,
    implant2: battle.playerImplant2,
    implant3: battle.playerImplant3,
    skills: battle.playerSkills,
    def: battle.playerDef,
    armorDef: battle.playerArmorDef
  };

  let dmg = Math.max(1, e.atk - Math.floor((player.def + player.armorDef) / 2));

  const hasOptical = implantHas(player, 'Оптический модуль');
  const hasBionic = implantHas(player, 'Бионический процессор');
  const defBonus = (hasBionic ? 1 : 0);
  const dodgeBonus = (hasOptical ? 5 : 0);
  const combatAgility = player.skills['Бойцовая ловкость'] || 0;
  const agilityDodgeBonus = combatAgility * 1;

  let text = '';

  if (battle.playerEvadeNext) {
    battle.playerEvadeNext = false;
    text = 'Вы увернулись от атаки!';
    battle.log.push(text);
    battle.turn = 'player';
    return { battle, text, turn: 'player' };
  }

  const dodgeChance = Math.min(40, (player.agi + (hasBionic ? 1 : 0)) * 1.5 + dodgeBonus + agilityDodgeBonus);
  if (Math.random() * 100 < dodgeChance) {
    text = 'Вы увернулись от атаки врага!';
    battle.log.push(text);
    battle.turn = 'player';
    return { battle, text, turn: 'player' };
  }

  if (battle.playerDefend) {
    dmg = Math.floor(dmg / 2);
    battle.playerDefend = false;
    text = 'Блок поглотил часть урона.';
  }

  battle.playerHp -= dmg;
  text = e.name + ' наносит ' + dmg + ' урона.';
  battle.log.push(text);
  battle.turn = 'player';

  if (battle.playerHp <= 0) {
    return finishBattle(battle, false);
  }

  return { battle, text, turn: 'player' };
}

// Завершение боя: расчёт наград И обновление serverState
async function serverEndBattle(battle, win) {
  battle.finished = true;
  battle.result = win ? 'win' : 'lose';
  battle.turn = null;

  // Загружаем актуальное состояние (на случай параллельных изменений)
  let serverState = await loadPlayerState(battle.playerId);
  if (!serverState) serverState = createInitialState('Игрок');
  serverState.playerId = battle.playerId;

  if (win) {
    battle.kills = 1;
    const e = battle.enemy;
    if (e.tier <= 2) battle.droneKills = 1;

    // XP с бонусом от Кибер-интуиции
    const intuitionLvl = (battle.playerSkills || {})['Кибер-интуиция'] || 0;
    const isPvP = e.name && e.name.startsWith('Клон');
    // PvP-клон не является NPC: за него не начисляем PvE-награды.
    let xp = isPvP ? 0 : Math.floor(e.xp * (1 + intuitionLvl * 0.1));
    battle.xp = xp;
    battle.gold = isPvP ? 0 : 15;
    battle.loot = null;
    if (!isPvP && Math.random() < e.dropChance) {
      battle.loot = { name: e.loot[0], atk: e.loot[1] || 0 };
    }
    battle.log.push('Победа над ' + e.name + '.');
    battle.log.push('+15 капсул. +' + xp + ' опыта.');

    // === ОБНОВЛЕНИЕ СОСТОЯНИЯ ПЕРСОНАЖА ===
    // Сохраняем изменения HP боя как дельту поверх последнего состояния из БД.
    // Покупки/крафт и изменения maxHp из параллельной операции не затираются.
    serverState.hp = Math.max(0, Math.min(serverState.maxHp, serverState.hp + (battle.playerHp - battle.playerStartHp)));
    if (!isPvP) {
      serverState.xp += xp;
      serverState.gold += 15;
      serverState.kills = (serverState.kills || 0) + 1;
      if (e.tier <= 2) serverState.droneKills = (serverState.droneKills || 0) + 1;
    }
    serverState.skillCooldowns = { ...battle.skillCooldowns };

    // Лут: выдача предмета
    if (battle.loot && !isPvP) {
      const lootItem = ITEMS.find(i => i.name === battle.loot.name);
      if (lootItem) {
        if (lootItem.type === 'weapon') {
          serverState.weapon = lootItem.name;
          serverState.weaponAtk = lootItem.atk;
        } else if (lootItem.type === 'armor') {
          serverState.armor = lootItem.name;
          serverState.armorDef = lootItem.def;
        }
      }
    }

    // Уничтожение сервера-босса
    if (!isPvP && e._srv !== null && e._srv !== undefined) {
      serverState.servers[e._srv] = true;
      battle.log.push('Сервер ' + SERVERS_LIST[e._srv] + ' уничтожен!');
    }

    // Проверка победы в игре
    if (serverState.servers.every(Boolean)) {
      battle.log.push('ВСЕ СЕРВЕРЫ УНИЧТОЖЕНЫ! ПОБЕДА!');
    }

    // Level up check
    while (serverState.xp >= serverState.needXp) {
      serverState.xp -= serverState.needXp;
      serverState.lvl++;
      serverState.needXp = Math.floor(serverState.needXp * 1.4);
      serverState.maxHp += 25;
      serverState.hp = serverState.maxHp;
      serverState.atk += 4;
      serverState.def += 2;
      serverState.statPoints = (serverState.statPoints || 0) + 2;
      serverState.skillPoints = (serverState.skillPoints || 0) + 1;
      battle.log.push('Повышение уровня! Теперь ' + serverState.lvl + '. +2 очка характеристик, +1 очко навыка.');
    }

  } else {
    // Поражение: HP = 30% от макс
    serverState.hp = Math.floor(serverState.maxHp * 0.3);
    battle.log.push('Поражение... Вы сбежали, тяжело ранен.');
  }

  // Для глобального босса запись награды и захват сервера атомарны.
  if (win && Number.isInteger(battle.serverIdx)) {
    battle.saved = await saveBossVictory(battle.playerId, serverState, battle.serverIdx);
    if (!battle.saved) {
      battle.result = 'already_claimed';
      battle.xp = 0; battle.gold = 0; battle.loot = null; battle.kills = 0;
      return { battle, result: battle.result, serverState };
    }
  } else {
    battle.saved = await savePlayerState(battle.playerId, serverState);
  }

  return { battle, result: battle.result, serverState };
}

function broadcastBattleUpdate(battleId, ws) {
  const battle = battles.get(battleId);
  if (!battle) return;
  const state = {
    type: 'battle_state',
    battleId: battle.id,
    enemy: { name: battle.enemy.name, icon: battle.enemy.icon, hp: battle.enemy.hp, maxHp: battle.enemy.maxHp },
    playerHp: battle.playerHp,
    playerMaxHp: battle.playerMaxHp,
    turn: battle.turn,
    playerDefend: battle.playerDefend,
    playerEvadeNext: battle.playerEvadeNext,
    skillCooldowns: battle.skillCooldowns,
    finished: battle.finished,
    result: battle.result,
    log: battle.log.slice(-10),
    xp: battle.xp,
    gold: battle.gold,
    loot: battle.loot,
    kills: battle.kills,
    serverIdx: battle.serverIdx
  };
  if (ws) {
    ws.send(JSON.stringify(state));
  }
}

// ---- HTTP сервер ----
const app = express();
// Render serves the browser client and its assets from this same web service.
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.use('/js', express.static(path.join(__dirname, 'js'), { dotfiles: 'deny' }));
app.use('/css', express.static(path.join(__dirname, 'css'), { dotfiles: 'deny' }));
app.get('/ping', (req, res) => res.send('OK'));
app.get('/health', (req, res) => res.send('OK'));
const httpServer = http.createServer(app);

// ---- WebSocket сервер ----
const wss = new WebSocketServer({ server: httpServer, path: WS_PATH, maxPayload: 16 * 1024 });

// Хранилище активных битв
const battles = new Map();
const activeBattleByPlayer = new Map();

wss.on('connection', (ws) => {
  let playerId = null;
  let username = null;
  let authOk = false;
  let currentBattleId = null;
  let serverState = null; // Кэш состояния игрока в памяти

  connections.set(ws, { playerId, username, auth: false });

  let expiresAt = 0;
  const handle = async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { ws.send(JSON.stringify({ type: 'error', message: 'Неверный формат сообщения' })); return; }

    if (!msg || typeof msg !== 'object') return;

    if (authOk && Date.now() >= expiresAt && msg.type !== 'auth' && msg.type !== 'logout') { ws.send(JSON.stringify({ type: 'auth_expired' })); return; }

    switch (msg.type) {
      case 'auth': {
        const user = await verifyToken(msg.token);
        const id = user ? user.id : null;
        if (id !== playerId) { if (currentBattleId) { battles.delete(currentBattleId); if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId); } currentBattleId = null; serverState = null; authOk = false; }
        playerId = id;
        username = user ? ((user.user_metadata && user.user_metadata.full_name) || user.email || 'Игрок') : null;
        if (user) await lock(id, async () => {
          let st = await loadPlayerState(id);
          if (!st) { st = createInitialState(username); if (!await savePlayerState(id, st)) throw new Error('Не удалось создать персонажа'); st = await loadPlayerState(id); }
          serverState = { ...st, playerId: id };
        });
        authOk = !!user;
        expiresAt = user ? tokenExpiry(msg.token) : 0;
        connections.set(ws, { playerId, username, auth: authOk });
        ws.send(JSON.stringify(user ? { type: 'auth_ok', auth: true, playerId, username, state: serverState } : { type: 'auth_failed', auth: false }));
        break;
      }

      case 'logout': {
        if (currentBattleId) { battles.delete(currentBattleId); if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId); }
        currentBattleId = null; serverState = null; playerId = null; authOk = false;
        ws.send(JSON.stringify({ type: 'logged_out' }));
        break;
      }

      case 'get_state': {
        // Запрос текущего состояния (для переподключения/синхронизации)
        if (!authOk || !playerId) {
          ws.send(JSON.stringify({ type: 'error', message: 'Необходима авторизация' }));
          return;
        }
        // Перезагружаем из БД на случай изменений
        serverState = await loadPlayerState(playerId) || serverState;
        if (!serverState) serverState = createInitialState(username);
        serverState.playerId = playerId;
        ws.send(JSON.stringify({ type: 'state', state: serverState }));
        break;
      }

      case 'op': {
        if (!authOk || currentBattleId || !/^[\w-]{8,64}$/.test(msg.opId)) { ws.send(JSON.stringify({ type: 'error', message: 'Операция отклонена' })); return; }
        const out = await lock(playerId, async () => {
          const st = await loadPlayerState(playerId);
          if (!st) return { error: 'Персонаж не найден' };
          if ((st.opIds || []).includes(msg.opId)) return { state: st, logs: [] };
          const r = applyOp(st, msg.name, msg.args);
          if (r.error) return r;
          Object.assign(r.state, { _v: st._v, opIds: [...(st.opIds || []), msg.opId].slice(-50) });
          return await savePlayerState(playerId, r.state) ? r : { error: 'Не сохранено, повторите действие' };
        });
        if (out.error) { ws.send(JSON.stringify({ type: 'error', message: out.error })); return; }
        serverState = out.state;
        ws.send(JSON.stringify({ type: 'state', state: serverState, logs: out.logs, opId: msg.opId, name: msg.name, args: msg.args }));
        break;
      }

      case 'start_battle': {
        if (!authOk) { ws.send(JSON.stringify({ type: 'error', message: 'Необходима авторизация' })); return; }
        if (currentBattleId || activeBattleByPlayer.has(playerId)) { ws.send(JSON.stringify({ type: 'error', message: 'Уже в бою в другом соединении' })); return; }
        if (!serverState) { ws.send(JSON.stringify({ type: 'error', message: 'Состояние не загружено' })); return; }

        // Клиент присылает ТОЛЬКО enemyIndex и pvp: true/false
        // НЕ ДОВЕРЯЕМ msg.playerState — используем serverState
        const enemyIndex = Number.isInteger(msg.enemyIndex) ? msg.enemyIndex : -1;
        const isPvP = msg.pvp === true;
        serverState = await lock(playerId, async () => {
          if (activeBattleByPlayer.has(playerId)) return null;
          const latest = await loadPlayerState(playerId);
          if (!latest) return null;
          return { ...latest, playerId };
        });
        if (!serverState) { ws.send(JSON.stringify({ type: 'error', message: 'Уже в бою или состояние недоступно' })); return; }
        const region = MAP[serverState.currentLocation];
        if (!region) { ws.send(JSON.stringify({ type: 'error', message: 'Неизвестный регион' })); return; }
        const requestedEnemy = ENEMIES[enemyIndex];
        const boss = !isPvP && requestedEnemy ? requestedEnemy.serverIdx : undefined;
        if (!isPvP && boss !== undefined) {
          if (region.serverIdx !== boss) { ws.send(JSON.stringify({ type: 'error', message: 'Этот босс не здесь' })); return; }
          if (serverState.servers && serverState.servers[boss]) { ws.send(JSON.stringify({ type: 'error', message: 'Этот сервер уже уничтожен' })); return; }
        }

        let custom = isPvP ? pvpClone(serverState) : undefined;
        if (msg.rare === true && !isPvP) {
          const rareIndex = serverState.rare;
          if (!Number.isInteger(rareIndex) || !ENEMIES[rareIndex] || (serverState.currentLocation !== 'bunker' && serverState.currentLocation !== 'corporate_spire')) { ws.send(JSON.stringify({ type: 'error', message: 'Редкого босса здесь нет' })); return; }
          custom = rareBoss(ENEMIES[rareIndex]);
          serverState.rare = null;
          if (!await lock(playerId, () => savePlayerState(playerId, serverState))) { ws.send(JSON.stringify({ type: 'error', message: 'Не сохранено, повторите' })); return; }
        } else if (!isPvP && boss === undefined && requestedEnemyIndexMismatch(region, enemyIndex)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Этот противник недоступен в текущем регионе' })); return;
        }
        const battle = serverStartBattle(serverState, enemyIndex, custom);
        if (!battle) { ws.send(JSON.stringify({ type: 'error', message: 'Враг не найден' })); return; }

        const registered = await lock(playerId, async () => {
          if (activeBattleByPlayer.has(playerId)) return false;
          activeBattleByPlayer.set(playerId, battle.id);
          return true;
        });
        if (!registered) { battles.delete(battle.id); ws.send(JSON.stringify({ type: 'error', message: 'Уже в бою в другом соединении' })); return; }
        currentBattleId = battle.id;

        ws.send(JSON.stringify({
          type: 'battle_started',
          battleId: battle.id,
          enemy: { name: battle.enemy.name, icon: battle.enemy.icon, hp: battle.enemy.hp, maxHp: battle.enemy.maxHp },
          playerHp: battle.playerHp,
          playerMaxHp: battle.playerMaxHp,
          turn: battle.turn,
          skillCooldowns: battle.skillCooldowns,
          log: battle.log,
          serverIdx: battle.serverIdx,
          // Отправляем полное состояние для синхронизации клиента
          playerState: {
            name: serverState.name, hp: battle.playerHp, maxHp: battle.playerMaxHp,
            atk: serverState.atk, def: serverState.def, agi: serverState.agi,
            weaponAtk: serverState.weaponAtk, armorDef: serverState.armorDef,
            implant1: serverState.implant1, implant2: serverState.implant2, implant3: serverState.implant3,
            skills: serverState.skills, skillCooldowns: serverState.skillCooldowns,
            str: serverState.str, vit: serverState.vit, int: serverState.int,
            gold: serverState.gold, lvl: serverState.lvl, xp: serverState.xp, needXp: serverState.needXp
          }
        }));
        break;
      }

      case 'combat_action': {
        if (!currentBattleId) { ws.send(JSON.stringify({ type: 'error', message: 'Нет активного боя' })); return; }
        const battle = battles.get(currentBattleId);
        if (!battle || battle.finished) { ws.send(JSON.stringify({ type: 'error', message: 'Бой завершён' })); return; }
        if (battle.turn !== 'player') { ws.send(JSON.stringify({ type: 'error', message: 'Сейчас не ваш ход' })); return; }

        if (!['attack', 'defend', 'rage', 'skill', 'flee'].includes(msg.action)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Неизвестное действие' })); return;
        }

        const result = serverPlayerAct(battle, msg.action, msg.skillName);
        if (result.error) {
          ws.send(JSON.stringify({ type: 'error', message: result.error }));
          return;
        }
        broadcastBattleUpdate(currentBattleId, ws);
        if (battle.finished) {
          // Бой завершился — сохраняем состояние и отправляем итог
          const endResult = await lock(playerId, () => serverEndBattle(battle, battle.result === 'win'));
          if (!battle.saved) { Object.assign(battle, { xp: 0, gold: 0, loot: null, kills: 0, serverIdx: null }); ws.send(JSON.stringify({ type: 'error', message: 'Награда не сохранена или босс уже побеждён другим игроком' })); battles.delete(currentBattleId); if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId); currentBattleId = null; break; }
          // Обновляем кэш
          serverState = endResult.serverState;
          // Шлём итоговое состояние клиенту
          ws.send(JSON.stringify({
            type: 'battle_end',
            result: endResult.battle.result,
            log: endResult.battle.log.slice(-10),
            xp: endResult.battle.xp,
            gold: endResult.battle.gold,
            loot: endResult.battle.loot,
            kills: endResult.battle.kills,
            serverIdx: endResult.battle.serverIdx,
            playerState: {
              hp: serverState.hp, maxHp: serverState.maxHp,
              xp: serverState.xp, gold: serverState.gold,
              lvl: serverState.lvl, needXp: serverState.needXp,
              statPoints: serverState.statPoints, skillPoints: serverState.skillPoints,
              kills: serverState.kills, droneKills: serverState.droneKills,
              servers: serverState.servers,
              weapon: serverState.weapon, weaponAtk: serverState.weaponAtk,
              armor: serverState.armor, armorDef: serverState.armorDef,
              skillCooldowns: serverState.skillCooldowns
            }
          }));
          battles.delete(currentBattleId);
          if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId);
          currentBattleId = null;
        }
        break;
      }

      case 'leave_battle': {
        if (currentBattleId) {
          battles.delete(currentBattleId);
          if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId);
          currentBattleId = null;
          ws.send(JSON.stringify({ type: 'battle_left' }));
        }
        break;
      }

      default:
        ws.send(JSON.stringify({ type: 'error', message: 'Неизвестный тип сообщения: ' + msg.type }));
    }
  };
  // Сообщения одного соединения строго по очереди
  let queue = Promise.resolve();
  ws.on('message', raw => { queue = queue.then(() => handle(raw)).catch(err => ws.send(JSON.stringify({ type: 'error', message: err.message }))); });

  ws.on('close', () => {
    if (currentBattleId) {
      battles.delete(currentBattleId);
      if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId);
    }
    connections.delete(ws);
  });

  ws.on('error', () => {
    if (currentBattleId) {
      battles.delete(currentBattleId);
      if (activeBattleByPlayer.get(playerId) === currentBattleId) activeBattleByPlayer.delete(playerId);
    }
    connections.delete(ws);
  });
});

// Мапа соединений для broadcast'ов (если понадобится)
const connections = new Map();

httpServer.listen(PORT, () => {
  console.log('Cyber RPG сервер запущен на порту ' + PORT);
  console.log('WebSocket: ws://localhost:' + PORT + WS_PATH);
  console.log('Health: http://localhost:' + PORT + '/ping');
});