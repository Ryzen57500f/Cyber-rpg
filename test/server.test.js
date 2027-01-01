// Supabase здесь подменён локальной заглушкой: действителен только токен "good"
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');
const { ENEMIES, SKILLS } = require('../js/data.js');

const PORT = 3917;
let mock, server, out = '';
const open = () => new Promise((res, rej) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`); ws.once('open', () => res(ws)); ws.once('error', rej); });
const ask = (ws, m) => new Promise(res => { ws.once('message', d => res(JSON.parse(d))); ws.send(JSON.stringify(m)); });

test.before(async () => {
  let row = null;
  mock = http.createServer((q, r) => { let body = ''; q.on('data', d => body += d); q.on('end', () => {
    const send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.startsWith('/auth')) return send(q.headers.authorization === 'Bearer good' ? 200 : 401, { id: 'u1', email: 'a@b.c' });
    if (!q.url.includes('player_state')) return send(200, []);
    if (q.method === 'GET') return send(200, row ? [row] : []);
    row = JSON.parse(body); send(200, [{ version: row.version }]);
  }); });
  await new Promise(r => mock.listen(0, r));
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT, SUPABASE_SERVICE_ROLE_KEY: 'test', SUPABASE_URL: `http://localhost:${mock.address().port}` } });
  await new Promise((res, rej) => { server.stdout.on('data', d => { out += d; if (out.includes('запущен')) res(); }); server.on('exit', rej); });
});
test.after(() => { server.kill(); mock.closeAllConnections(); mock.close(); });

test('сервер загружает всех врагов и навыки', () => {
  assert.ok(ENEMIES.length > 2);
  assert.ok(out.includes(`врагов: ${ENEMIES.length}, навыков: ${SKILLS.length}`));
});

test('неверный токен отклоняется, бой без авторизации не начинается', async () => {
  const ws = await open();
  assert.strictEqual((await ask(ws, { type: 'auth', token: 'fake' })).type, 'auth_failed');
  assert.strictEqual((await ask(ws, { type: 'start_battle', enemyIndex: 0 })).type, 'error');
  ws.close();
});

test('действительная сессия: бой начинается, завершается и начинается снова', async () => {
  const ws = await open();
  const auth = await ask(ws, { type: 'auth', token: 'good', playerId: 'чужой' });
  assert.deepStrictEqual([auth.type, auth.playerId], ['auth_ok', 'u1']);
  const start = { type: 'start_battle', enemyIndex: 0, enemyState: { name: 'Подделка', hp: 1, xp: 999999, serverIdx: 4 }, playerState: { atk: 1e9, maxHp: 100, hp: 100 } };
  const b = await ask(ws, start);
  assert.deepStrictEqual([b.type, b.enemy.name, b.enemy.maxHp, b.serverIdx], ['battle_started', ENEMIES[0].name, ENEMIES[0].hp, null]);
  const got = []; ws.on('message', d => got.push(JSON.parse(d)));
  for (let n = 0; n < 30 && !got.some(m => m.type === 'battle_end'); n++) { ws.send(JSON.stringify({ type: 'combat_action', action: 'attack' })); await new Promise(r => setTimeout(r, 60)); }
  const end = got.find(m => m.type === 'battle_end');
  assert.deepStrictEqual([end.result, end.xp], ['win', ENEMIES[0].xp]);
  assert.strictEqual((await ask(ws, start)).type, 'battle_started');
  ws.close();
});
