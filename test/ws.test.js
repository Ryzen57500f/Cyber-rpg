const test = require('node:test'), assert = require('node:assert'), start = require('./helper');
let s; test.before(async () => s = await start(3942)); test.after(() => s.stop());
test('повтор операции, параллельные соединения, переподключение, отказ базы', async () => {
  const t = s.token('u'), a = await s.connect(t), b = await s.connect(t);
  Object.assign(s.db.rows.u.state, { hp: 1 }); const day = s.db.rows.u.state.day;
  await a.op('rest', [], 'same-op-0001'); await a.op('rest', [], 'same-op-0001');
  assert.strictEqual(s.db.rows.u.state.day, day + 1);
  await Promise.all([a.op('rest'), b.op('rest')]);
  assert.strictEqual(s.db.rows.u.state.day, day + 3);
  a.close(); b.close();
  const c = await s.connect(t); assert.strictEqual(c.auth.state.day, day + 3);
  s.db.broken = true; assert.strictEqual((await c.op('rest')).type, 'error'); s.db.broken = false;
  assert.strictEqual(s.db.rows.u.state.day, day + 3); c.close();
});
