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
const { createClient } = require('@supabase/supabase-js');

// ---- Конфигурация ----
const PORT = process.env.PORT || 3000;
const WS_PATH = '/ws';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vluaywujmmgusirlptoa.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // Только на сервере!

// Supabase клиент с service_role для проверки токенов (никогда не в браузере!)
const supabaseAdmin = SUPABASE_SERVICE_ROLE_KEY ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } }) : null;

// Загружаем игровые данные из общего модуля
const { ENEMIES, SKILLS, SERVERS: DATA_SERVERS, MAP, MAP_POS, STATE, ITEMS, QUESTS, RESOURCE_ICONS, RESOURCE_TYPES, CRAFTING_RECIPES, TRADERS, ECONOMY_BUY_MOD, TRADE_SELL_BACK, EVENTS } = require('./js/data.js');

const SERVERS = DATA_SERVERS;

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
    enemy: { ...template, hp: template.hp, maxHp: template.maxHp, _srv: template.serverIdx !== undefined ? template.serverIdx : null },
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

  // Проверяем победу после действия игрока
  if (e.hp <= 0) {
    return serverEndBattle(battle, true);
  }

  // Ход врага через сервер (не через setTimeout — клиент ждёт ответа)
  return serverEnemyTurn(battle);
}

function serverEnemyTurn(battle) {
  const e = battle.enemy;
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
const wss = new WebSocketServer({ server: httpServer, path: WS_PATH });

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

    switch (msg.type) {
      case 'auth': {
        playerId = msg.playerId || 'anon_' + generateId().slice(0, 6);
        username = msg.username || 'Игрок';
        let playerState = null;
        let authOk = false;

        // Верификация access_token через Supabase Auth (только если есть service_role key)
        if (msg.token && supabaseAdmin) {
          try {
            const { data: { user }, error } = await supabaseAdmin.auth.getUser(msg.token);
            if (!error && user) {
              // Токен валиден — загружаем авторитетное состояние игрока
              const { data: playerData } = await supabaseAdmin
                .from('player_state')
                .select('state')
                .eq('player_id', user.id)
                .single();
              if (playerData?.state) {
                playerState = playerData.state;
                // Обновляем playerId на настоящий из Supabase
                playerId = user.id;
                username = user.user_metadata?.full_name || user.email || username;
              }
              authOk = true;
            }
          } catch (e) {
            console.warn('Supabase auth verification failed:', e.message);
          }
        }

        // Если нет валидного токена — анонимный игрок с дефолтным состоянием
        if (!authOk) {
          playerState = { ...STATE, name: username, playerId };
        }

        connections.set(ws, { playerId, username, auth: authOk, playerState });
        ws.send(JSON.stringify({ type: 'auth_ok', playerId, username, auth: authOk }));
        break;
      }

      case 'start_battle': {
        if (!authOk) { ws.send(JSON.stringify({ type: 'error', message: 'Необходима авторизация' })); return; }
        if (currentBattleId) { ws.send(JSON.stringify({ type: 'error', message: 'Уже в бою' })); return; }

        // Используем авторитетное состояние игрока из соединения, игнорируем client-sent playerState
        const conn = connections.get(ws);
        const playerState = conn?.playerState || {};
        const battle = serverStartBattle({ playerId, ...playerState }, msg.enemyIndex, msg.enemyState);
        if (!battle) { ws.send(JSON.stringify({ type: 'error', message: 'Враг не найден' })); return; }

        currentBattleId = battle.id;
        // Сохраняем статы игрока в битве для расчёта (из авторитетного состояния)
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
      }

      case 'combat_action':
        if (!currentBattleId) { ws.send(JSON.stringify({ type: 'error', message: 'Нет активного боя' })); return; }
        const battle2 = battles.get(currentBattleId);
        if (!battle2 || battle2.finished) { ws.send(JSON.stringify({ type: 'error', message: 'Бой завершён' })); return; }
        if (battle2.turn !== 'player') { ws.send(JSON.stringify({ type: 'error', message: 'Сейчас не ваш ход' })); return; }

        const result = serverPlayerAct(battle2, msg.action, msg.skillName);
        if (result.error) {
          ws.send(JSON.stringify({ type: 'error', message: result.error }));
          return;
        }
        broadcastBattleUpdate(currentBattleId, ws);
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
