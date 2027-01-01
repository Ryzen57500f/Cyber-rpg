const test = require('node:test'), assert = require('node:assert'), start = require('./helper');
let s; test.before(async () => s = await start(3941)); test.after(() => s.stop());
test('без входа и с поддельным JWT действий нет', async () => {
  const c = await s.connect('fake.jwt.token');
  assert.strictEqual(c.auth.type, 'auth_failed');
  for (const m of [{ type: 'get_state' }, { type: 'start_battle', enemyIndex: 0 }]) assert.strictEqual((await c.ask(m)).type, 'error');
  assert.strictEqual((await c.op('rest')).type, 'error'); c.close();
});
test('чужой player_id игнорируется, чужие данные не отдаются', async () => {
  const a = await s.connect(s.token('a')); s.db.rows.a.state.gold = 777;
  const b = await s.connect(); const r = await b.ask({ type: 'auth', token: s.token('b'), playerId: 'a' });
  assert.deepStrictEqual([r.playerId, r.state.gold === 777], ['b', false]); a.close(); b.close();
});
test('выход отбирает права, истёкший JWT отклоняется, новый восстанавливает', async () => {
  const c = await s.connect(s.token('c'));
  await c.ask({ type: 'logout' }); assert.strictEqual((await c.op('rest')).type, 'error');
  await c.ask({ type: 'auth', token: s.token('c', -10) }); assert.strictEqual((await c.op('rest')).type, 'auth_expired');
  await c.ask({ type: 'auth', token: s.token('c') }); assert.strictEqual((await c.op('rest')).type, 'state'); c.close();
});
