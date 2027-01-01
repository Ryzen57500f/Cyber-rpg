/* ===== Cyber-RPG: WebSocket connection test =====
 * Проверяет подключение к WebSocket серверу.
 * Запуск: node test/ws.test.js
 * Требует запущенный сервер (npm start в другом терминале)
 */

const WebSocket = require('ws');

const WS_URL = process.env.WS_URL || 'ws://localhost:3000/ws';

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error('Connection timeout'));
    }, 5000);

    ws.on('open', () => {
      clearTimeout(timeout);
      resolve(ws);
    });
    ws.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

function send(ws, msg) {
  return new Promise((resolve, reject) => {
    const handler = (data) => {
      try {
        const msg = JSON.parse(data);
        ws.off('message', handler);
        resolve(msg);
      } catch (e) {
        ws.off('message', handler);
        reject(e);
      }
    };
    ws.on('message', handler);
    ws.send(JSON.stringify(msg));
  });
}

async function run() {
  let passed = 0;
  function ok(name, fn) {
    try { fn(); passed++; console.log('PASS:', name); }
    catch (e) { console.error('FAIL:', name, '-', e.message); process.exitCode = 1; }
  }

  // 1. Подключение к WebSocket
  ok('Подключение к WebSocket серверу', async () => {
    const ws = await connect();
    ws.close();
  });

  // 2. Auth без токена (анонимный) — должен получить auth_ok с auth=false
  ok('Анонимная авторизация (без токена)', async () => {
    const ws = await connect();
    const resp = await send(ws, { type: 'auth', playerId: 'test_anon', username: 'TestAnon', token: '' });
    assert.strictEqual(resp.type, 'auth_ok');
    assert.strictEqual(resp.auth, false);
    assert.strictEqual(resp.playerId, 'test_anon');
    assert.strictEqual(resp.username, 'TestAnon');
    ws.close();
  });

  // 3. Auth с невалидным токеном — должен получить auth_ok с auth=false
  ok('Авторизация с невалидным токеном', async () => {
    const ws = await connect();
    const resp = await send(ws, { type: 'auth', playerId: 'test_invalid', username: 'TestInvalid', token: 'invalid.token.here' });
    assert.strictEqual(resp.type, 'auth_ok');
    assert.strictEqual(resp.auth, false);
    ws.close();
  });

  console.log(`\n${passed} тестов пройдено.`);
}

const assert = require('assert');
run().catch(e => { console.error('Test error:', e); process.exit(1); });