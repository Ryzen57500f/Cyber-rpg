/* ===== Cyber RPG Game Server (Этап 6, подэтап 2) =====
 * Авторитетный сервер боя по WebSocket.
 * Клиент отправляет действия, сервер считает результат и рассылает состояние боя.
 * Запуск: node server.js
 */

const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// ---- Конфигурация ----
const PORT = process.env.PORT || 3000;
const WS_PATH = '/ws';

// Общие с браузером данные: data.js экспортирует их через module.exports
const { ENEMIES, SKILLS } = require('./js/data.js');
console.log('Загружено врагов: ' + ENEMIES.length + ', навыков: ' + SKILLS.length);

// Публичные значения, те же что в js/supabase.js
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vluaywujmmgusirlptoa.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_kZBLfEtrZsxElefXSadZCA_xxZAGMNm';

async function verifyToken(token) {
  if (typeof token !== 'string' || !token) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
    const u = r.ok ? await r.json() : null;
    return u && u.id ? u : null;
  } catch { return null; }
}

// shortcut: статы всё ещё приходят из браузера, здесь только белый список и потолки; нужно серверное хранение прогресса
const IMPLANTS = ['Энергетический стабилизатор', 'Усилитель реакции', 'Бионический процессор', 'Оптический модуль'];
const num = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
function sanitizePlayer(p) {
  p = p || {};
  const maxHp = num(p.maxHp, 2000) || 100;
  const implant = v => IMPLANTS.includes(v) ? v : '—';
  const skills = {};
  for (const s of SKILLS) skills[s.name] = num(p.skills && p.skills[s.name], s.maxLvl);
  return { name: String(p.name || 'Игрок').replace(/[<>&]/g, '').slice(0, 24), maxHp, hp: num(p.hp, maxHp) || 1,
    atk: num(p.atk, 500), def: num(p.def, 300), agi: num(p.agi, 100), weaponAtk: num(p.weaponAtk, 200), armorDef: num(p.armorDef, 200),
    implant1: implant(p.implant1), implant2: implant(p.implant2), implant3: implant(p.implant3), skills };
}
const pvpClone = p => ({ name: 'Клон ' + p.name, icon: '👥', hp: p.maxHp, atk: p.atk, def: p.def, xp: 0, tier: 1, dropChance: 0 });

const SERVERS = ['Север-1 (Западный сектор)', 'Север-2 (Центральный узел)', 'Север-3 (Восточный блок)', 'Север-4 (Южный периметр)', 'Север-5 (Ядро)'];

// ---- Состояние сервера ----
const connections = new Map(); // ws -> { playerId, username, auth: boolean }
const battles = new Map(); // battleId -> { id, playerId, enemy, playerHp, playerMaxHp, enemyHp, enemyMaxHp, turn, playerDefend, playerEvadeNext, skillCooldowns, serverIdx, finished, result, log }

function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getSkillCooldowns(player) {
  return { ...(player.skillCooldowns || {}) };
}

function clonePlayerState(player) {
  return {
    name: player.name,
    hp: player.hp,
    maxHp: player.maxHp,
    atk: player.atk,
    def: player.def,
    agi: player.agi,
    str: player.str,
    vit: player.vit,
    int: player.int,
    weapon: player.weapon,
    weaponAtk: player.weaponAtk,
    armor: player.armor,
    armorDef: player.armorDef,
    head: player.head,
    headDef: player.headDef,
    body: player.body,
    bodyDef: player.bodyDef,
    hands: player.hands,
    handsAtk: player.handsAtk,
    feet: player.feet,
    feetDef: player.feetDef,
    mainItem: player.mainItem,
    mainBonus: player.mainBonus,
    extraItem: player.extraItem,
    extraBonus: player.extraBonus,
    implant1: player.implant1,
    implant2: player.implant2,
    implant3: player.implant3,
    skills: { ...(player.skills || {}) },
    skillCooldowns: { ...(player.skillCooldowns || {}) },
    defend: false,
    evadeNext: false
  };
}

function implantHas(player, name) {
  return player.implant1 === name || player.implant2 === name || player.implant3 === name;
}

// ---- Боевая логика (серверная, идентичная клиентской) ----

function serverStartBattle(player, enemyIndex, enemyState) {
  const template = enemyState || ENEMIES[enemyIndex];
  if (!template) return null;

  // Пассивный имплант: Энергетический стабилизатор +20 макс. HP
  const hasStab = implantHas(player, 'Энергетический стабилизатор');
  const stabBonus = hasStab ? 20 : 0;
  const maxHp = player.maxHp + stabBonus;
  const hp = Math.min(player.hp + stabBonus, maxHp);

  const battle = {
    id: generateId(),
    playerId: player.playerId,
    enemy: { ...template, hp: template.hp, maxHp: template.hp, _srv: template.serverIdx !== undefined ? template.serverIdx : null },
    playerHp: hp,
    playerMaxHp: maxHp,
    turn: 'player',
    playerDefend: false,
    playerEvadeNext: false,
    skillCooldowns: { ...(player.skillCooldowns || {}) },
    serverIdx: template.serverIdx !== undefined ? template.serverIdx : null,
    finished: false,
    result: null,
    log: [],
    xp: 0,
    gold: 0,
    loot: null,
    kills: 0
  };
  battles.set(battle.id, battle);
  return battle;
}

function serverPlayerAct(battle, action, skillName) {
  const e = battle.enemy;
  const player = {
    atk: battle.playerAtk || 0,
    weaponAtk: battle.playerWeaponAtk || 0,
    agi: battle.playerAgi || 0,
    implant1: battle.playerImplant1,
    implant2: battle.playerImplant2,
    implant3: battle.playerImplant3,
    skills: battle.playerSkills || {},
    skillCooldowns: battle.skillCooldowns,
    def: battle.playerDef || 0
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
    if (Math.random() < 0.5) return serverEndBattle(battle, false);
    battle.log.push('Не удалось сбежать!');
  }

  // Проверяем победу после действия игрока
  if (e.hp <= 0) {
    return serverEndBattle(battle, true);
  }

  // Ход врага через сервер (не через setTimeout — клиент ждёт ответа)
  return serverEnemyTurn(battle);
}

function serverEnemyTurn(battle) {
  const e = battle.enemy;
  for (const k in battle.skillCooldowns) if (battle.skillCooldowns[k] > 0) battle.skillCooldowns[k]--;
  const player = {
    agi: battle.playerAgi || 0,
    implant1: battle.playerImplant1,
    implant2: battle.playerImplant2,
    implant3: battle.playerImplant3,
    skills: battle.playerSkills || {},
    def: battle.playerDef || 0,
    armorDef: battle.playerArmorDef || 0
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
    return serverEndBattle(battle, false);
  }

  return { battle, text, turn: 'player' };
}

function serverEndBattle(battle, win) {
  battle.finished = true;
  battle.result = win ? 'win' : 'lose';
  battle.turn = null;

  if (win) {
    battle.kills = 1;
    const e = battle.enemy;
    if (e.tier <= 2) battle.droneKills = 1;
    // XP
    const intuitionLvl = (battle.playerSkills || {})['Кибер-интуиция'] || 0;
    let xp = Math.floor(e.xp * (1 + intuitionLvl * 0.1));
    battle.xp = xp;
    battle.gold = 15;
    battle.loot = null;
    const isPvP = e.name && e.name.startsWith('Клон');
    if (!isPvP && Math.random() < e.dropChance) {
      battle.loot = { name: e.loot[0], atk: e.loot[1] || 0 };
    }
    battle.log.push('Победа над ' + e.name + '.');
    battle.log.push('+15 капсул. +' + xp + ' опыта.');
  } else {
    battle.playerHp = Math.floor(battle.playerMaxHp * 0.3);
    battle.log.push('Поражение... Вы сбежали, тяжело ранен.');
  }

  return { battle, result: battle.result };
}

// ---- HTTP сервер (health check для keep-alive) ----
const app = express();
app.get('/ping', (req, res) => res.send('OK'));
app.get('/health', (req, res) => res.send('OK'));
const httpServer = http.createServer(app);

// ---- WebSocket сервер ----
const wss = new WebSocketServer({ server: httpServer, path: WS_PATH, maxPayload: 16 * 1024 });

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

wss.on('connection', (ws) => {
  let playerId = null;
  let username = null;
  let authOk = false;
  let currentBattleId = null;

  connections.set(ws, { playerId, username, auth: false });

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { ws.send(JSON.stringify({ type: 'error', message: 'Неверный формат сообщения' })); return; }

    if (!msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'auth':
        const user = await verifyToken(msg.token);
        authOk = !!user;
        playerId = user ? user.id : null;
        username = user ? ((user.user_metadata && user.user_metadata.full_name) || user.email || 'Игрок') : null;
        connections.set(ws, { playerId, username, auth: authOk });
        ws.send(JSON.stringify(user ? { type: 'auth_ok', auth: true, playerId, username } : { type: 'auth_failed', auth: false }));
        break;

      case 'start_battle':
        if (!authOk) { ws.send(JSON.stringify({ type: 'error', message: 'Необходима авторизация' })); return; }
        if (currentBattleId) { ws.send(JSON.stringify({ type: 'error', message: 'Уже в бою' })); return; }

        const playerState = sanitizePlayer(msg.playerState);
        const battle = serverStartBattle({ playerId, ...playerState }, Number.isInteger(msg.enemyIndex) ? msg.enemyIndex : -1, msg.pvp === true ? pvpClone(playerState) : undefined);
        if (!battle) { ws.send(JSON.stringify({ type: 'error', message: 'Враг не найден' })); return; }

        currentBattleId = battle.id;
        // Сохраняем статы игрока в битве для расчёта
        battle.playerAtk = playerState.atk || 0;
        battle.playerWeaponAtk = playerState.weaponAtk || 0;
        battle.playerAgi = playerState.agi || 0;
        battle.playerDef = playerState.def || 0;
        battle.playerArmorDef = playerState.armorDef || 0;
        battle.playerImplant1 = playerState.implant1;
        battle.playerImplant2 = playerState.implant2;
        battle.playerImplant3 = playerState.implant3;
        battle.playerSkills = playerState.skills || {};

        ws.send(JSON.stringify({
          type: 'battle_started',
          battleId: battle.id,
          enemy: { name: battle.enemy.name, icon: battle.enemy.icon, hp: battle.enemy.hp, maxHp: battle.enemy.maxHp },
          playerHp: battle.playerHp,
          playerMaxHp: battle.playerMaxHp,
          turn: battle.turn,
          skillCooldowns: battle.skillCooldowns,
          log: battle.log,
          serverIdx: battle.serverIdx
        }));
        break;

      case 'combat_action':
        if (!currentBattleId) { ws.send(JSON.stringify({ type: 'error', message: 'Нет активного боя' })); return; }
        const battle2 = battles.get(currentBattleId);
        if (!battle2 || battle2.finished) { ws.send(JSON.stringify({ type: 'error', message: 'Бой завершён' })); return; }
        if (battle2.turn !== 'player') { ws.send(JSON.stringify({ type: 'error', message: 'Сейчас не ваш ход' })); return; }

        if (!['attack', 'defend', 'rage', 'skill', 'flee'].includes(msg.action)) { ws.send(JSON.stringify({ type: 'error', message: 'Неизвестное действие' })); return; }

        const result = serverPlayerAct(battle2, msg.action, msg.skillName);
        if (result.error) {
          ws.send(JSON.stringify({ type: 'error', message: result.error }));
          return;
        }
        broadcastBattleUpdate(currentBattleId, ws);
        if (battle2.finished) { battles.delete(currentBattleId); currentBattleId = null; }
        break;

      case 'leave_battle':
        if (currentBattleId) {
          battles.delete(currentBattleId);
          currentBattleId = null;
          ws.send(JSON.stringify({ type: 'battle_left' }));
        }
        break;

      default:
        ws.send(JSON.stringify({ type: 'error', message: 'Неизвестный тип сообщения: ' + msg.type }));
    }
  });

  ws.on('close', () => {
    if (currentBattleId) {
      battles.delete(currentBattleId);
    }
    connections.delete(ws);
  });

  ws.on('error', () => {
    if (currentBattleId) {
      battles.delete(currentBattleId);
    }
    connections.delete(ws);
  });
});

httpServer.listen(PORT, () => {
  console.log('Cyber RPG сервер запущен на порту ' + PORT);
  console.log('WebSocket: ws://localhost:' + PORT + WS_PATH);
  console.log('Health: http://localhost:' + PORT + '/ping');
});
