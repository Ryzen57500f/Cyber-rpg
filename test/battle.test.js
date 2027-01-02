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
  Object.assign(s.db.rows.y.state, { currentLocation: TRADERS[0].cityId, gold: 5000, atk: 400, resources: { ...recipe.cost } });
  await a.ask({ type: 'start_battle', enemyIndex: 3 });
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
  s.resetWorld();
  const { ENEMIES, MAP } = require('../js/data.js'), boss = ENEMIES.findIndex(e => e.serverIdx === 0);
  const location = Object.keys(MAP).find(k => MAP[k].serverIdx === 0);
  s.seed('z', { atk: 100000, currentLocation: location });
  const c = await s.connect(s.token('z'));
  assert.strictEqual((await c.ask({ type: 'start_battle', rare: true })).type, 'error');
  await c.ask({ type: 'start_battle', enemyIndex: boss }); await finish(c); c.close();
  const other = await s.connect(s.token('w'));
  assert.deepStrictEqual([s.db.dead[0], other.auth.state.servers[0]], [true, true]); other.close();
});

test('сервер запрещает врагов из других регионов и принимает врага региона', async () => {
  s.resetWorld();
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
  s.resetWorld();
  const { ENEMIES, MAP } = require('../js/data.js');
  const location = Object.keys(MAP).find(key => MAP[key].serverIdx === 0);
  const boss = ENEMIES.findIndex(enemy => enemy.serverIdx === 0);
  s.seed('server-region', { currentLocation: location });
  const c = await s.connect(s.token('server-region'));
  const other = await c.ask({ type: 'start_battle', enemyIndex: 0 });
  assert.strictEqual(other.type, 'error');
  const allowed = await c.ask({ type: 'start_battle', enemyIndex: boss });
  assert.strictEqual(allowed.type, 'battle_started');
  c.close();
});

test('покупка и продажа доступны только в городе текущего торговца', async () => {
  s.seed('trade', { currentLocation: 'slums', gold: 5000 });
  const c = await s.connect(s.token('trade'));
  const wrongBuy = await c.op('buyItem', ['cable', 'downtown']);
  const wrongSell = await c.op('sellItem', ['cable', 'downtown']);
  assert.strictEqual(wrongBuy.type, 'error');
  assert.strictEqual(wrongSell.type, 'error');
  const move1 = await c.op('goToLocation', ['scrap_yard']);
  assert.strictEqual(move1.type, 'state');
  const move2 = await c.op('goToLocation', ['downtown']);
  assert.strictEqual(move2.type, 'state');
  const allowed = await c.op('buyItem', ['cable', 'downtown']);
  assert.strictEqual(allowed.type, 'state');
  c.close();
});


test('собранный региональный узел сохраняет истощение между операциями', async () => {
  const c = await s.connect(s.token('gather'));
  const first = await c.op('gatherResources', ['slums']);
  assert.strictEqual(first.type, 'state', first.message || 'gatherResources rejected');
  assert.ok(first.state.resourceNodes.slums > Date.now());
  const second = await c.op('gatherResources', ['slums']);
  assert.strictEqual(second.type, 'error');
  assert.deepStrictEqual(s.db.rows.gather.state.resources, first.state.resources);
  c.close();
});


test('один игрок не может начать два боя через разные соединения', async () => {
  const token = s.token('parallel-player');
  const a = await s.connect(token), b = await s.connect(token);
  assert.strictEqual((await a.ask({ type: 'start_battle', enemyIndex: 0 })).type, 'battle_started');
  const denied = await b.ask({ type: 'start_battle', enemyIndex: 0 });
  assert.strictEqual(denied.type, 'error');
  a.close();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.strictEqual((await b.ask({ type: 'start_battle', enemyIndex: 0 })).type, 'battle_started');
  b.close();
});

test('отключение во время боя отменяет бой без награды и освобождает игрока', async () => {
  const token = s.token('disconnect-player');
  const a = await s.connect(token);
  const before = { xp: s.db.rows['disconnect-player'].state.xp, gold: s.db.rows['disconnect-player'].state.gold, kills: s.db.rows['disconnect-player'].state.kills };
  assert.strictEqual((await a.ask({ type: 'start_battle', enemyIndex: 0 })).type, 'battle_started');
  a.close();
  await new Promise(resolve => setTimeout(resolve, 30));
  const b = await s.connect(token);
  assert.strictEqual((await b.ask({ type: 'start_battle', enemyIndex: 0 })).type, 'battle_started');
  assert.deepStrictEqual({ xp: s.db.rows['disconnect-player'].state.xp, gold: s.db.rows['disconnect-player'].state.gold, kills: s.db.rows['disconnect-player'].state.kills }, before);
  b.close();
});

test('один глобальный босс выдаёт награду только одному из двух игроков', async () => {
  s.resetWorld();
  const { ENEMIES, MAP } = require('../js/data.js');
  const location = Object.keys(MAP).find(key => MAP[key].serverIdx === 0);
  const enemyIndex = ENEMIES.findIndex(enemy => enemy.serverIdx === 0);
  s.seed('boss-race-a', { currentLocation: location, atk: 100000 });
  s.seed('boss-race-b', { currentLocation: location, atk: 100000 });
  const a = await s.connect(s.token('boss-race-a')), b = await s.connect(s.token('boss-race-b'));
  const startA = await a.ask({ type: 'start_battle', enemyIndex });
  assert.strictEqual(startA.type, 'battle_started', startA.message || 'first boss battle rejected');
  const startB = await b.ask({ type: 'start_battle', enemyIndex });
  assert.strictEqual(startB.type, 'battle_started', startB.message || 'second boss battle rejected');
  const ra = await finish(a), rb = await finish(b);
  const outcomes = [ra.type === 'battle_end' && ra.result === 'win', rb.type === 'battle_end' && rb.result === 'win'];
  assert.strictEqual(outcomes.filter(Boolean).length, 1);
  assert.strictEqual(s.db.dead[0], true);
  assert.strictEqual((s.db.rows['boss-race-a'].state.kills || 0) + (s.db.rows['boss-race-b'].state.kills || 0), 1);
  a.close(); b.close();
});

test('победа над PvP-клоном не выдаёт PvE-награды', async () => {
  const id = 'pvp-no-rewards';
  const player = await s.connect(s.token(id));
  Object.assign(s.db.rows[id].state, { atk: 100000, gold: 321, xp: 7, kills: 4 });
  const before = { gold: 321, xp: 7, kills: 4 };
  assert.strictEqual((await player.ask({ type: 'start_battle', pvp: true })).type, 'battle_started');
  const end = await finish(player);
  assert.strictEqual(end.result, 'win');
  assert.deepStrictEqual({ gold: s.db.rows[id].state.gold, xp: s.db.rows[id].state.xp, kills: s.db.rows[id].state.kills }, before);
  player.close();
});
