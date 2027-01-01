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
  mock = http.createServer((q, r) => { const ok = q.headers.authorization === 'Bearer good'; r.writeHead(ok ? 200 : 401); r.end(ok ? '{"id":"u1","email":"a@b.c"}' : '{}'); });
  await new Promise(r => mock.listen(0, r));
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT, SUPABASE_URL: `http://localhost:${mock.address().port}` } });
  await new Promise((res, rej) => { server.stdout.on('data', d => { out += d; if (out.includes('запущен')) res(); }); server.on('exit', rej); });
});
test.after(() => { server.kill(); mock.close(); });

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
  const end = await ask(ws, { type: 'combat_action', action: 'attack' });
  assert.deepStrictEqual([end.finished, end.result, end.xp], [true, 'win', ENEMIES[0].xp]);
  assert.strictEqual((await ask(ws, start)).type, 'battle_started');
  ws.close();
});
