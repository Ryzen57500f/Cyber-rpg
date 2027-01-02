// Игровые операции выполняются на сервере теми же функциями, что и в браузере
const fs = require('fs'), vm = require('vm');
const script = new vm.Script(['data', 'ui', 'map'].map(n => fs.readFileSync(`${__dirname}/js/${n}.js`, 'utf8')).join('\n;\n')
  + '\n;globalThis.G={STATE,ENEMIES,MAP,ITEMS,SKILLS,QUESTS,TRADERS,CRAFTING_RECIPES}');
const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'firstChild' || k === 'lastChild' ? null : stub, set: () => true, apply: () => stub, construct: () => stub });
const here = (loc, s) => loc === s.currentLocation;
const ALLOWED = {
  rest: () => true,
  improveStat: ([k]) => ['str', 'agi', 'int', 'vit'].includes(k),
  learnSkill: ([n], s, G) => G.SKILLS.some(x => x.name === n),
  buyItem: ([id, city], s, G) => G.ITEMS.some(i => i.id === id) && G.TRADERS.some(t => t.cityId === city && t.cityId === s.currentLocation),
  sellItem: ([id, city], s, G) => typeof id === 'string' && G.TRADERS.some(t => t.cityId === city && t.cityId === s.currentLocation),
  claimQuest: ([id], s, G) => G.QUESTS.some(q => q.id === id),
  craftItem: ([id], s, G) => G.CRAFTING_RECIPES.some(r => r.id === id),
  goToLocation: ([id], s, G) => !!G.MAP[s.currentLocation] && G.MAP[s.currentLocation].connections.includes(id),
  gatherResources: ([loc], s) => here(loc, s) && (!s.resourceNodes || (Number(s.resourceNodes[loc]) || 0) <= Date.now()),
  explorePOI: ([loc, poi], s, G) => here(loc, s) && G.MAP[loc].pointsOfInterest.includes(poi),
};
module.exports = function applyOp(state, name, args) {
  const logs = [];
  let ambush = null;
  const ctx = { window: stub, document: stub, localStorage: stub, getComputedStyle: () => ({ getPropertyValue: () => '' }), log: m => logs.push(String(m)), beep() {}, battleLog() {}, startBattle: x => { ambush = ctx.G.ENEMIES.findIndex(v => v.name === x.name); }, saveGame() {}, setTimeout() {}, getSupabase: () => null };
  vm.createContext(ctx);
  script.runInContext(ctx, { timeout: 1000 });
  const G = ctx.G;
  Object.assign(G.STATE, JSON.parse(JSON.stringify(state)), { log: [], enemy: null, resourceNodes: { ...(state.resourceNodes || {}) } });
  if (!Object.hasOwn(ALLOWED, name) || !Array.isArray(args) || !ALLOWED[name](args, G.STATE, G)) return { error: 'Действие запрещено' };
  ctx.args = args;
  if (name === 'sellItem') vm.runInContext('currentTraderCity=args[1]', ctx);
  vm.runInContext(`${name}(...args)`, ctx, { timeout: 500 });
  if (name === 'gatherResources') G.STATE.resourceNodes[args[0]] = Date.now() + 30 * 60 * 1000;
  G.STATE.ambush = ambush;
  if (name === 'goToLocation') {
    const dungeon = args[0] === 'bunker' || args[0] === 'corporate_spire';
    G.STATE.rare = dungeon && Math.random() < 0.2 ? (G.MAP[args[0]].enemy || Math.floor(Math.random() * G.ENEMIES.length)) : null;
  }
  return { state: JSON.parse(JSON.stringify({ ...G.STATE, log: [] })), logs };
};
