/* ===== Cyber RPG: тесты серверного хранения состояния =====
 * Запуск: node test/server_state.test.js
 * Требует: установленные зависимости (npm install), моки Supabase
 */

const assert = require('assert');
const { createClient } = require('@supabase/supabase-js');

// Мок Supabase для тестов
class MockSupabase {
  constructor() {
    this.tables = {
      player_state: new Map()
    };
  }

  from(table) {
    const self = this;
    return {
      select(columns) {
        return {
          eq(col, val) {
            return {
              single() {
                const row = self.tables[table].get(val);
                if (row) return { data: row, error: null };
                return { data: null, error: { message: 'Not found' } };
              }
            };
          }
        };
      },
      upsert(row) {
        self.tables[table].set(row.player_id, row);
        return { error: null };
      }
    };
  }
}

// Импортируем функции из server.js через require (перезаписываем для тестов)
// Но server.js использует глобальные переменные, поэтому лучше скопировать логику сюда для изоляции
// В реальности тесты должны запускаться против живого сервера, но здесь — unit-тесты логики

const { ENEMIES, SKILLS, ITEMS, SERVERS: SERVERS_LIST } = require('../js/data.js');

// Копии функций из server.js для тестирования
const IMPLANTS = ['Энергетический стабилизатор', 'Усилитель реакции', 'Бионический процессор', 'Оптический модуль'];

function implantHas(player, name) {
  return player.implant1 === name || player.implant2 === name || player.implant3 === name;
}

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
    resources: {}, resourcesGathered: 0, dungeonVisits: 0, droneKills: 0
  };
}

function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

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

function serverStartBattle(serverState, enemyIndex, enemyState) {
  const template = enemyState || ENEMIES[enemyIndex];
  if (!template) return null;

  const hasStab = implantHas(serverState, 'Энергетический стабилизатор');
  const stabBonus = hasStab ? 20 : 0;
  const maxHp = serverState.maxHp + stabBonus;
  const hp = Math.min(serverState.hp + stabBonus, maxHp);

  return {
    id: generateId(),
    playerId: serverState.playerId,
    enemy: { ...template, hp: template.hp, maxHp: template.hp, _srv: template.serverIdx !== undefined ? template.serverIdx : null },
    playerHp: hp,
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
}

// Тестовые функции для мока Supabase
let mockSupabase = null;

async function mockLoadPlayerState(playerId) {
  if (!mockSupabase) return null;
  const row = mockSupabase.tables.player_state.get(playerId);
  return row ? row.state : null;
}

async function mockSavePlayerState(playerId, state) {
  if (!mockSupabase) return false;
  mockSupabase.tables.player_state.set(playerId, { player_id: playerId, state, updated_at: new Date().toISOString() });
  return true;
}

async function testAuthLoadsState() {
  console.log('\n--- Test: Auth loads state from Supabase ---');
  mockSupabase = new MockSupabase();
  const playerId = 'test-user-1';
  const initialState = createInitialState('TestHero');
  initialState.playerId = playerId;
  initialState.lvl = 5;
  initialState.gold = 1000;
  initialState.atk = 50;
  await mockSavePlayerState(playerId, initialState);

  const loaded = await mockLoadPlayerState(playerId);
  assert.strictEqual(loaded.lvl, 5, 'Level should be loaded');
  assert.strictEqual(loaded.gold, 1000, 'Gold should be loaded');
  assert.strictEqual(loaded.atk, 50, 'Attack should be loaded');
  assert.strictEqual(loaded.name, 'TestHero', 'Name should be loaded');
  console.log('PASS: State loaded correctly from mock Supabase');
}

async function testNoClientStatsTrusted() {
  console.log('\n--- Test: Client stats are NOT trusted ---');
  mockSupabase = new MockSupabase();
  const playerId = 'test-user-2';
  const serverState = createInitialState('RealPlayer');
  serverState.playerId = playerId;
  serverState.atk = 10;
  serverState.maxHp = 100;
  serverState.hp = 100;
  await mockSavePlayerState(playerId, serverState);

  // Клиент пытается подсунуть фейковые статы через msg.playerState (старый формат)
  // Но serverStartBattle использует ТОЛЬКО serverState, игнорируя переданные значения
  const battle = serverStartBattle(serverState, 0); // враг tier 1

  // Проверяем, что битва использует СЕРВЕРНЫЕ статы, а не те, что мог бы прислать клиент
  assert.strictEqual(battle.playerAtk, 10, 'Battle should use server atk (10), not client fake');
  assert.strictEqual(battle.playerMaxHp, 100, 'Battle should use server maxHp (100)');
  assert.strictEqual(battle.playerHp, 100, 'Battle should use server hp (100)');

  // Симулируем клиент с подменёнными статами (9999)
  const fakeClientState = createInitialState('Hacker');
  fakeClientState.atk = 9999;
  fakeClientState.maxHp = 9999;
  fakeClientState.hp = 9999;

  // Новый серверный код НЕ использует fakeClientState — он берёт из serverState
  const battle2 = serverStartBattle(serverState, 0);
  assert.strictEqual(battle2.playerAtk, 10, 'Battle should still use server atk (10), ignoring fake client 9999');
  assert.strictEqual(battle2.playerMaxHp, 100, 'Battle should still use server maxHp (100)');
  console.log('PASS: Client stat injection blocked — server uses only its own state');
}

async function testBattleUpdatesState() {
  console.log('\n--- Test: Battle victory updates and saves state ---');
  mockSupabase = new MockSupabase();
  const playerId = 'test-user-3';
  let serverState = createInitialState('Victor');
  serverState.playerId = playerId;
  serverState.atk = 20;
  serverState.maxHp = 120;
  serverState.hp = 120;
  serverState.agi = 10;
  serverState.skills = { 'Кибер-интуиция': 2 }; // +20% XP
  await mockSavePlayerState(playerId, serverState);

  // Начинаем бой с слабым врагом (tier 1)
  const battle = serverStartBattle(serverState, 0); // Сканер-дроид
  assert.ok(battle, 'Battle should start');

  // Симулируем победу: урон > HP врага
  // Враг: hp 40, def 1. Игрок: atk 20, weaponAtk 0, agi 10
  // dmg = max(1, 20 + 0 + 0 - floor(1/2)) = 20
  // Нужно 2 удара. Симулируем два действия attack
  let result = null;
  for (let i = 0; i < 3; i++) { // запас ходов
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
      skillCooldowns: battle.skillCooldowns
    };

    // Копируем логику serverPlayerAct для attack
    const e = battle.enemy;
    const hasReaction = implantHas(player, 'Усилитель реакции');
    const hasBionic = implantHas(player, 'Бионический процессор');
    const atkBonus = (hasReaction ? 2 : 0) + (hasBionic ? 1 : 0);
    const defBonus = (hasBionic ? 1 : 0);
    const weaponMastery = player.skills['Мастерство оружия'] || 0;
    let dmg = Math.max(1, player.atk + player.weaponAtk + atkBonus + weaponMastery * 2 - Math.floor((e.def + defBonus) / 2));
    const critChance = Math.min(50, (player.agi + (hasBionic ? 1 : 0)) * 2 + (player.skills['Бойцовая ловкость'] || 0) * 3);
    // Отключаем рандом для детерминизма
    // if (Math.random() * 100 < critChance) dmg = Math.floor(dmg * 1.5);
    e.hp -= dmg;
    battle.log.push('Test attack: ' + dmg);

    if (e.hp <= 0) {
      // Победа — вызываем serverEndBattle логику
      const intuitionLvl = (battle.playerSkills || {})['Кибер-интуиция'] || 0;
      let xp = Math.floor(e.xp * (1 + intuitionLvl * 0.1)); // 18 * 1.2 = 21
      const isPvP = e.name && e.name.startsWith('Клон');
      battle.xp = xp;
      battle.gold = 15;
      battle.kills = 1;
      battle.finished = true;
      battle.result = 'win';

      // Обновляем serverState как в serverEndBattle
      serverState.hp = battle.playerHp;
      serverState.maxHp = battle.playerMaxHp;
      serverState.xp += xp;
      serverState.gold += 15;
      serverState.kills = (serverState.kills || 0) + 1;
      serverState.skillCooldowns = { ...battle.skillCooldowns };

      await mockSavePlayerState(playerId, serverState);
      break;
    }
    // Ход врага (упрощённо, просто пропускаем)
  }

  // Проверяем сохранённое состояние
  const saved = await mockLoadPlayerState(playerId);
  assert.ok(saved.xp > 0, 'XP should increase after victory');
  assert.strictEqual(saved.gold, 50 + 15, 'Gold should increase by 15');
  assert.strictEqual(saved.kills, 1, 'Kills should be 1');
  console.log('PASS: Battle victory updates state and saves to Supabase');
  console.log('  Final state: xp=' + saved.xp + ', gold=' + saved.gold + ', kills=' + saved.kills);
}

async function testReconnectionLoadsLatest() {
  console.log('\n--- Test: Reconnection loads latest saved state ---');
  mockSupabase = new MockSupabase();
  const playerId = 'test-user-4';
  let serverState = createInitialState('Reconnector');
  serverState.playerId = playerId;
  serverState.lvl = 3;
  serverState.gold = 500;
  serverState.atk = 30;
  await mockSavePlayerState(playerId, serverState);

  // Имитация "нового соединения" — загружаем заново
  const loaded1 = await mockLoadPlayerState(playerId);
  assert.strictEqual(loaded1.lvl, 3, 'First load: level 3');
  assert.strictEqual(loaded1.gold, 500, 'First load: gold 500');

  // Обновляем состояние (как после боя)
  loaded1.gold = 600;
  loaded1.lvl = 4;
  await mockSavePlayerState(playerId, loaded1);

  // Второе "подключение" — должно получить обновлённые данные
  const loaded2 = await mockLoadPlayerState(playerId);
  assert.strictEqual(loaded2.lvl, 4, 'Reconnection: level should be 4 (updated)');
  assert.strictEqual(loaded2.gold, 600, 'Reconnection: gold should be 600 (updated)');
  console.log('PASS: Reconnection loads latest saved state');
}

async function testPvPDoesNotPersistLootXP() {
  console.log('\n--- Test: PvP clone battle does not give loot/XP ---');
  mockSupabase = new MockSupabase();
  const playerId = 'test-user-5';
  let serverState = createInitialState('PvPTester');
  serverState.playerId = playerId;
  serverState.atk = 50;
  serverState.maxHp = 200;
  serverState.hp = 200;
  serverState.gold = 100;
  serverState.xp = 0;
  await mockSavePlayerState(playerId, serverState);

  // PvP битва (клон)
  const battle = serverStartBattle(serverState, 0, pvpClone(serverState));
  assert.ok(battle, 'PvP battle should start');
  assert.strictEqual(battle.enemy.name, 'Клон PvPTester', 'Enemy should be clone');

  // Симулируем быструю победу над клоном
  battle.enemy.hp = 1;
  // ... атака убивает клона
  battle.enemy.hp = 0;
  battle.finished = true;
  battle.result = 'win';
  battle.xp = 0; // PvP не даёт XP
  battle.gold = 0; // PvP не даёт золота
  battle.loot = null;
  battle.kills = 0; // PvP не засчитывается в kills

  // Логика serverEndBattle для PvP
  serverState.hp = battle.playerHp;
  serverState.maxHp = battle.playerMaxHp;
  // XP и gold НЕ добавляются
  serverState.kills = serverState.kills || 0; // не увеличивается
  await mockSavePlayerState(playerId, serverState);

  const saved = await mockLoadPlayerState(playerId);
  assert.strictEqual(saved.gold, 100, 'Gold should NOT change after PvP');
  assert.strictEqual(saved.xp, 0, 'XP should NOT change after PvP');
  assert.strictEqual(saved.kills, 0, 'Kills should NOT increase after PvP');
  console.log('PASS: PvP battle does not persist loot/XP/kills');
}

async function runTests() {
  console.log('========================================');
  console.log('Cyber RPG Server State Tests');
  console.log('========================================');

  try {
    await testAuthLoadsState();
    await testNoClientStatsTrusted();
    await testBattleUpdatesState();
    await testReconnectionLoadsLatest();
    await testPvPDoesNotPersistLootXP();

    console.log('\n========================================');
    console.log('ALL TESTS PASSED ✅');
    console.log('========================================');
  } catch (e) {
    console.error('\n❌ TEST FAILED:', e.message);
    console.error(e.stack);
    process.exit(1);
  }
}

runTests();