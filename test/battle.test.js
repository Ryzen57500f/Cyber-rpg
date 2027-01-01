/* ===== Cyber-RPG: Battle tests =====
 * Проверяет корректное начало и завершение боя.
 * Запуск: node test/battle.test.js
 * Требует запущенный сервер (npm start в другом терминале)
 */

const WebSocket = require('ws');

const WS_URL = process.env.WS_URL || 'ws://localhost:3000/ws';

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timeout = setTimeout(() => { ws.close(); reject(new Error('Connection timeout')); }, 5000);
    ws.on('open', () => { clearTimeout(timeout); resolve(ws); });
    ws.on('error', (err) => { clearTimeout(timeout); reject(err); });
  });
}

function send(ws, msg) {
  return new Promise((resolve, reject) => {
    const handler = (data) => {
      try { const m = JSON.parse(data); ws.off('message', handler); resolve(m); }
      catch (e) { ws.off('message', handler); reject(e); }
    };
    ws.on('message', handler);
    ws.send(JSON.stringify(msg));
  });
}

function waitForMessage(ws, type, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${type}`)), timeoutMs);
    const handler = (data) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === type) {
          clearTimeout(timer);
          ws.off('message', handler);
          resolve(msg);
        }
      } catch (e) {}
    };
    ws.on('message', handler);
  });
}

async function run() {
  let passed = 0;
  function ok(name, fn) {
    try { fn(); passed++; console.log('PASS:', name); }
    catch (e) { console.error('FAIL:', name, '-', e.message); process.exitCode = 1; }
  }

  // 1. Корректное начало боя (анонимный игрок)
  ok('Начало боя анонимным игроком', async () => {
    const ws = await connect();
    await send(ws, { type: 'auth', playerId: 'test_battle', username: 'TestBattle', token: '' });
    const battleResp = await send(ws, { type: 'start_battle', enemyIndex: 0, playerState: {
      name: 'TestBattle', hp: 100, maxHp: 100, atk: 10, def: 0, agi: 5,
      weaponAtk: 0, armorDef: 0, implant1: '—', implant2: '—', implant3: '—',
      skills: {}, skillCooldowns: {}
    }});
    assert.strictEqual(battleResp.type, 'battle_started');
    assert.ok('battleId' in battleResp);
    assert.ok('enemy' in battleResp);
    assert.ok('playerHp' in battleResp);
    assert.ok('playerMaxHp' in battleResp);
    // Противник должен быть Сканер-дроид (index 0)
    assert.strictEqual(battleResp.enemy.name, 'Сканер-дроид');
    ws.close();
  });

  // 2. Корректное завершение боя (победа над слабым врагом)
  ok('Завершение боя (победа над Сканер-дроидом)', async () => {
    const ws = await connect();
    await send(ws, { type: 'auth', playerId: 'test_battle2', username: 'TestBattle2', token: '' });
    await send(ws, { type: 'start_battle', enemyIndex: 0, playerState: {
      name: 'TestBattle2', hp: 100, maxHp: 100, atk: 50, def: 0, agi: 5, // высокий урон для быстрой победы
      weaponAtk: 0, armorDef: 0, implant1: '—', implant2: '—', implant3: '—',
      skills: {}, skillCooldowns: {}
    }});

    // Атакуем до победы (Сканер-дроид имеет 40 HP, у нас 50 урона)
    let finished = false;
    for (let i = 0; i < 5 && !finished; i++) {
      const actionResp = await send(ws, { type: 'combat_action', action: 'attack' });
      if (actionResp.type === 'battle_state' && actionResp.finished) {
        finished = true;
        assert.strictEqual(actionResp.result, 'win');
        assert.ok('xp' in actionResp);
        assert.ok('gold' in actionResp);
        assert.strictEqual(actionResp.gold, 15);
      }
    }
    assert.ok(finished, 'Бой должен завершиться победой');
    ws.close();
  });

  // 3. Отказ в действии не в свой ход
  ok('Отказ в combat_action не в свой ход', async () => {
    const ws = await connect();
    await send(ws, { type: 'auth', playerId: 'test_battle3', username: 'TestBattle3', token: '' });
    await send(ws, { type: 'start_battle', enemyIndex: 0, playerState: {
      name: 'TestBattle3', hp: 100, maxHp: 100, atk: 10, def: 0, agi: 5,
      weaponAtk: 0, armorDef: 0, implant1: '—', implant2: '—', implant3: '—',
      skills: {}, skillCooldowns: {}
    }});
    // Первая атака — OK
    await send(ws, { type: 'combat_action', action: 'attack' });
    // Вторая атака сразу — должна быть ошибка "не ваш ход"
    const resp = await send(ws, { type: 'combat_action', action: 'attack' });
    assert.strictEqual(resp.type, 'error');
    assert.ok(resp.message.includes('ход') || resp.message.includes('turn'));
    ws.close();
  });

  console.log(`\n${passed} тестов пройдено.`);
}

const assert = require('assert');
run().catch(e => { console.error('Test error:', e); process.exit(1); });