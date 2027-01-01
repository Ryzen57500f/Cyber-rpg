const test = require('node:test'), assert = require('node:assert'), start = require('./helper');
const { CRAFTING_RECIPES, ITEMS, TRADERS } = require('../js/data.js');
let s; test.before(async () => s = await start(3943)); test.after(() => s.stop());
const hit = { type: 'combat_action', action: 'attack' };
async function finish(c) { let m; do { m = await c.ask(hit); if (m.type === 'battle_state' && m.finished) m = await c.next(); } while (m.type === 'battle_state'); return m; }
test('клиент не выдаёт себе золото, статы, предметы и победу', async () => {
  const c = await s.connect(s.token('x')), before = JSON.stringify(s.db.rows.x.state);
  for (const [n, a] of [['addXp', [999]], ['giveLoot', ['Меч', 999]], ['improveStat', ['gold']], ['goToLocation', ['server_omega']]]) assert.strictEqual((await c.op(n, a)).type, 'error', n);
  for (const type of ['battle_end', 'set_state']) c.ask({ type, result: 'win', xp: 9999, state: { gold: 1e9 } });
  assert.strictEqual(JSON.stringify(s.db.rows.x.state), before); c.close();
});
test('покупка и крафт во время боя не пропадают, награда только одна', async () => {
  const t = s.token('y'), a = await s.connect(t), b = await s.connect(t), recipe = CRAFTING_RECIPES[0];
  const item = TRADERS[0].items.find(id => ITEMS.find(i => i.id === id).type === 'consumable') || TRADERS[0].items[0];
  Object.assign(s.db.rows.y.state, { gold: 5000, atk: 400, resources: { ...recipe.cost } });
  await a.ask({ type: 'start_battle', enemyIndex: 0, enemyState: { hp: 1, xp: 99999 } });
  assert.strictEqual((await b.op('buyItem', [item, TRADERS[0].cityId])).type, 'state');
  assert.strictEqual((await b.op('craftItem', [recipe.id])).type, 'state');
  const { gold, resources } = s.db.rows.y.state;
  assert.ok(gold < 5000);
  const end = await finish(a);
  assert.strictEqual(end.result, 'win'); assert.ok(end.xp < 99999);
  assert.deepStrictEqual([s.db.rows.y.state.gold, s.db.rows.y.state.resources], [gold + end.gold, resources]);
  const after = s.db.rows.y.version;
  assert.strictEqual((await a.ask(hit)).type, 'error'); assert.strictEqual(s.db.rows.y.version, after);
  a.close(); b.close();
});
test('победа над боссом меняет мир для всех, редкий босс только по решению сервера', async () => {
  const c = await s.connect(s.token('z'));
  assert.strictEqual((await c.ask({ type: 'start_battle', rare: true })).type, 'error');
  const { ENEMIES, MAP } = require('../js/data.js'), boss = ENEMIES.findIndex(e => e.serverIdx === 0);
  Object.assign(s.db.rows.z.state, { atk: 100000, currentLocation: Object.keys(MAP).find(k => MAP[k].serverIdx === 0) });
  await c.ask({ type: 'start_battle', enemyIndex: boss }); await finish(c); c.close();
  const other = await s.connect(s.token('w'));
  assert.deepStrictEqual([s.db.dead[0], other.auth.state.servers[0]], [true, true]); other.close();
});

test('сервер запрещает врагов из других регионов и принимает врага региона', async () => {
  const c = await s.connect(s.token('region'));
  const allowed = await c.ask({ type: 'start_battle', enemyIndex: 0 });
  assert.strictEqual(allowed.type, 'battle_started');
  c.close();
  const other = await s.connect(s.token('region-other'));
  const r = await other.ask({ type: 'start_battle', enemyIndex: 8 });
  assert.strictEqual(r.type, 'error');
  assert.match(r.message, /текущем регионе/);
  other.close();
});

test('серверные регионы предлагают только своего босса', async () => {
  const c = await s.connect(s.token('server-region'));
  const { ENEMIES, MAP } = require('../js/data.js');
  const location = Object.keys(MAP).find(key => MAP[key].serverIdx === 0);
  const boss = ENEMIES.findIndex(enemy => enemy.serverIdx === 0);
  const other = await c.ask({ type: 'start_battle', enemyIndex: 0 });
  assert.strictEqual(other.type, 'error');
  const state = s.db.rows['server-region'].state;
  state.currentLocation = location;
  const allowed = await c.ask({ type: 'start_battle', enemyIndex: boss });
  assert.strictEqual(allowed.type, 'battle_started');
  c.close();
});

test('покупка и продажа доступны только в городе текущего торговца', async () => {
  const c = await s.connect(s.token('trade'));
  const state = s.db.rows.trade.state;
  state.currentLocation = 'slums';
  const wrongBuy = await c.op('buyItem', ['cable', 'downtown']);
  const wrongSell = await c.op('sellItem', ['cable', 'downtown']);
  assert.strictEqual(wrongBuy.type, 'error');
  assert.strictEqual(wrongSell.type, 'error');
  state.currentLocation = 'downtown';
  const allowed = await c.op('buyItem', ['cable', 'downtown']);
  assert.strictEqual(allowed.type, 'state');
  c.close();
});


test('собранный региональный узел сохраняет истощение между операциями', async () => {
  const c = await s.connect(s.token('gather'));
  const first = await c.op('gatherResources', ['slums']);
  assert.strictEqual(first.type, 'state');
  assert.ok(first.state.resourceNodes.slums > Date.now());
  const second = await c.op('gatherResources', ['slums']);
  assert.strictEqual(second.type, 'error');
  assert.deepStrictEqual(s.db.rows.gather.state.resources, first.state.resources);
  c.close();
});
