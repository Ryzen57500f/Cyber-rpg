/* ===== Cyber-RPG: автоматический тест игровых данных (закрывает K4) =====
 * Проверяет структуру и консистентность данных в js/data.js.
 * Запуск: node test/data.test.js
 */

const assert = require('assert');

// data.js экспортирует данные через module.exports (в браузере module не определен — код не выполнится)
const { STATE, SERVERS, ENEMIES, MAP_POS, MAP, SKILLS, ITEMS, QUESTS, RESOURCE_ICONS, RESOURCE_TYPES, CRAFTING_RECIPES, TRADERS, ECONOMY_BUY_MOD, TRADE_SELL_BACK } = require('../js/data.js');

let passed = 0;
function ok(name, fn) {
  try { fn(); passed++; console.log('PASS:', name); }
  catch (e) { console.error('FAIL:', name, '-', e.message); process.exitCode = 1; }
}

// 1. SERVERS — ровно 5 серверов
ok('SERVERS содержит 5 записей', () => {
  assert.strictEqual(SERVERS.length, 5);
});

// 2. MAP — все 18 зон имеют обязательные поля
const REQUIRED_ZONE_FIELDS = ['name', 'tier', 'desc', 'connections', 'enemy', 'resources', 'economicValue', 'visualStyle', 'pointsOfInterest'];
ok('Каждая зона MAP содержит все обязательные поля', () => {
  for (const [id, m] of Object.entries(MAP)) {
    // Серверные зоны имеют serverIdx вместо enemy — это нормально
    const fields = m.serverIdx !== undefined ? REQUIRED_ZONE_FIELDS.filter(f => f !== 'enemy') : REQUIRED_ZONE_FIELDS;
    for (const f of fields) {
      assert.ok(f in m, `зона ${id} не имеет поля ${f}`);
    }
    assert.ok(Array.isArray(m.connections), `зона ${id}: connections не массив`);
    assert.ok(Array.isArray(m.resources), `зона ${id}: resources не массив`);
    assert.ok(Array.isArray(m.pointsOfInterest), `зона ${id}: pointsOfInterest не массив`);
    assert.ok(typeof m.tier === 'number' && m.tier >= 1 && m.tier <= 5, `зона ${id}: tier вне диапазона 1-5`);
  }
});

// 3. POS — у каждой зоны из MAP есть координаты
ok('У каждой зоны MAP есть координаты в MAP_POS', () => {
  for (const id of Object.keys(MAP)) {
    assert.ok(id in MAP_POS, `зона ${id} не имеет координат`);
    const p = MAP_POS[id];
    assert.ok(typeof p.x === 'number' && typeof p.y === 'number', `зона ${id}: некорректные координаты`);
  }
});

// 4. Соединения симметричны
ok('Все соединения между регионами симметричны', () => {
  for (const [id, m] of Object.entries(MAP)) {
    for (const to of m.connections) {
      assert.ok(to in MAP, `зона ${id}: связь к несуществующей зоне ${to}`);
      assert.ok(MAP[to].connections.includes(id), `зона ${id} ↔ ${to}: связь несимметрична`);
    }
  }
});

// 5. Все зоны достижимы из стартовой (slums) — BFS
ok('Все зоны достижимы из slums', () => {
  const visited = new Set(['slums']);
  const queue = ['slums'];
  while (queue.length) {
    const cur = queue.shift();
    for (const to of MAP[cur].connections) {
      if (!visited.has(to)) {
        visited.add(to);
        queue.push(to);
      }
    }
  }
  for (const id of Object.keys(MAP)) {
    assert.ok(visited.has(id), `зона ${id} не достижима из slums`);
  }
  assert.strictEqual(visited.size, Object.keys(MAP).length);
});

// 6. ENEMIES — боссы имеют boss:true, serverIdx 0-4, tier:5, dropChance:1.0
ok('Боссы серверов имеют корректные поля', () => {
  const bosses = ENEMIES.filter(e => e.boss === true);
  assert.strictEqual(bosses.length, 5, 'ожидается 5 боссов');
  const seenIdx = new Set();
  for (const b of bosses) {
    assert.strictEqual(b.tier, 5, `${b.name}: tier должен быть 5`);
    assert.strictEqual(b.dropChance, 1.0, `${b.name}: dropChance должен быть 1.0`);
    assert.ok(b.serverIdx !== undefined, `${b.name}: отсутствует serverIdx`);
    assert.ok(b.serverIdx >= 0 && b.serverIdx <= 4, `${b.name}: serverIdx вне диапазона 0-4`);
    assert.ok(!seenIdx.has(b.serverIdx), `${b.name}: serverIdx ${b.serverIdx} дублируется`);
    seenIdx.add(b.serverIdx);
  }
});

// 7. STATE — обязательные ключи
const REQUIRED_STATE_KEYS = ['name', 'hp', 'maxHp', 'atk', 'def', 'lvl', 'xp', 'needXp', 'weapon', 'weaponAtk', 'armor', 'armorDef', 'item', 'itemBonus', 'servers', 'day', 'log', 'enemy', 'defend', 'currentLocation', 'str', 'agi', 'int', 'vit', 'statPoints', 'skillPoints', 'skills', 'gold', 'skillCooldowns', 'evadeNext', 'kills', 'visitedLocations', 'questsCompleted'];
ok('STATE содержит все обязательные ключи', () => {
  for (const k of REQUIRED_STATE_KEYS) {
    assert.ok(k in STATE, `STATE не имеет ключа ${k}`);
  }
  assert.strictEqual(STATE.servers.length, 5, 'STATE.servers должен содержать 5 элементов');
});

// 8. SKILLS — у каждого навыка есть обязательные поля
ok('Каждый навык SKILLS имеет корректные поля', () => {
  for (const s of SKILLS) {
    assert.ok(['name', 'desc', 'cost', 'maxLvl', 'type', 'effect'].every(f => f in s), `навык ${s.name || '?'} неполный`);
    assert.ok(['vit', 'str', 'agi', 'int'].includes(s.type), `навык ${s.name}: неизвестный тип ${s.type}`);
    assert.ok(s.cost >= 1 && s.cost <= 3, `навык ${s.name}: cost вне диапазона`);
    assert.ok(s.maxLvl >= 1 && s.maxLvl <= 10, `навык ${s.name}: maxLvl вне диапазона`);
  }
});

// 9. ITEMS — у каждого предмета есть обязательные поля
ok('Каждый предмет ITEMS имеет корректные поля', () => {
  for (const it of ITEMS) {
    assert.ok(['id', 'name', 'type', 'price', 'desc'].every(f => f in it), `предмет ${it.name || '?'} неполный`);
    assert.ok(['weapon', 'armor', 'consumable', 'head', 'body', 'hands', 'feet', 'mainItem', 'extraItem', 'implant'].includes(it.type), `предмет ${it.name}: неизвестный тип ${it.type}`);
    assert.ok(it.price >= 0, `предмет ${it.name}: цена не может быть отрицательной`);
  }
});

// 10. QUESTS — у каждого квеста есть обязательные поля
ok('Каждый квест QUESTS имеет корректные поля', () => {
  const seenIds = new Set();
  for (const q of QUESTS) {
    assert.ok(['id', 'name', 'desc', 'total', 'reward'].every(f => f in q), `квест ${q.id || '?'} неполный`);
    assert.ok(!seenIds.has(q.id), `дубликат id квеста: ${q.id}`);
    seenIds.add(q.id);
    assert.ok(q.total >= 1, `квест ${q.id}: total должен быть >= 1`);
    assert.ok(['gold', 'xp'].some(k => k in q.reward), `квест ${q.id}: награда должна содержать gold или xp`);
  }
});

// 11. RESOURCE_ICONS — все ресурсы из MAP имеют иконки
ok('Все ресурсы из зон MAP имеют иконки в RESOURCE_ICONS', () => {
  const allResources=new Set();
  for (const m of Object.values(MAP)) {
    for (const r of m.resources) allResources.add(r);
  }
  for (const r of allResources) {
    assert.ok(r in RESOURCE_ICONS, `ресурс "${r}" не имеет иконки в RESOURCE_ICONS`);
  }
});

// 12. CRAFTING_RECIPES — все рецепты корректны
ok('Все рецепты крафта имеют корректные поля и ресурсы', () => {
  for (const recipe of CRAFTING_RECIPES) {
    assert.ok(['id','name','type','result','cost','desc'].every(f => f in recipe), `рецепт ${recipe.id || '?'} неполный`);
    assert.ok(['weapon','armor','consumable'].includes(recipe.type), `рецепт ${recipe.id}: неизвестный тип ${recipe.type}`);
    for (const [r, amount] of Object.entries(recipe.cost)) {
      assert.ok(r in RESOURCE_TYPES, `рецепт ${recipe.id}: ресурс "${r}" не в RESOURCE_TYPES`);
      assert.ok(r in RESOURCE_ICONS, `рецепт ${recipe.id}: ресурс "${r}" не в RESOURCE_ICONS`);
      assert.ok(amount >= 1, `рецепт ${recipe.id}: количество ${r} должно быть >= 1`);
    }
  }
});

// 13. TRADERS — у каждого торговца корректные поля
ok('Торговцы имеют корректные поля и существующие города', () => {
  for (const t of TRADERS) {
    assert.ok(['cityId','name','items','priceMod'].every(f => f in t), `торговец ${t.name || '?'} неполный`);
    assert.ok(t.cityId in MAP, `торговец ${t.name}: город "${t.cityId}" не найден в MAP`);
    assert.ok(typeof t.priceMod === 'number' && t.priceMod > 0, `торговец ${t.name}: priceMod должен быть > 0`);
    for (const itemId of t.items) {
      assert.ok(ITEMS.some(i => i.id === itemId), `торговец ${t.name}: предмет "${itemId}" не найден в ITEMS`);
    }
  }
});

// 14. ECONOMY_BUY_MOD — покрывает все типы экономики из MAP
ok('ECONOMY_BUY_MOD покрывает все типы экономики из MAP', () => {
  const econValues = new Set();
  for (const m of Object.values(MAP)) {
    if (m.economicValue) econValues.add(m.economicValue);
  }
  for (const v of econValues) {
    assert.ok(v in ECONOMY_BUY_MOD, `экономика "${v}" не имеет модификатора в ECONOMY_BUY_MOD`);
    assert.ok(ECONOMY_BUY_MOD[v] > 0, `экономика "${v}": модификатор должен быть > 0`);
  }
});

// 15. TRADE_SELL_BACK — доля от цены при выкупе
ok('TRADE_SELL_BACK в диапазоне 0-1', () => {
  assert.ok(TRADE_SELL_BACK >= 0 && TRADE_SELL_BACK <= 1, 'TRADE_SELL_BACK должен быть между 0 и 1');
});

// 16. ENEMIES — полный набор врагов загружен (не fallback)
ok('ENEMIES содержит полный набор (16 врагов)', () => {
  assert.strictEqual(ENEMIES.length, 16, `ожидается 16 врагов, получено ${ENEMIES.length}`);
  // Проверяем, что есть боссы всех 5 серверов
  const bossNames = ENEMIES.filter(e => e.boss).map(e => e.name);
  assert.ok(bossNames.includes('Страж Север-1'), 'нет Страж Север-1');
  assert.ok(bossNames.includes('Страж Север-2'), 'нет Страж Север-2');
  assert.ok(bossNames.includes('Страж Север-3'), 'нет Страж Север-3');
  assert.ok(bossNames.includes('Страж Север-4'), 'нет Страж Север-4');
  assert.ok(bossNames.includes('Страж Ядра'), 'нет Страж Ядра');
});

// 17. SKILLS — полный набор навыков загружен (8 навыков)
ok('SKILLS содержит полный набор (8 навыков)', () => {
  assert.strictEqual(SKILLS.length, 8, `ожидается 8 навыков, получено ${SKILLS.length}`);
  const skillNames = SKILLS.map(s => s.name);
  assert.ok(skillNames.includes('Крепость'), 'нет Крепость');
  assert.ok(skillNames.includes('Силовой удар'), 'нет Силовой удар');
  assert.ok(skillNames.includes('Ловкость'), 'нет Ловкость');
  assert.ok(skillNames.includes('Кибер-интуиция'), 'нет Кибер-интуиция');
  assert.ok(skillNames.includes('Мастерство оружия'), 'нет Мастерство оружия');
  assert.ok(skillNames.includes('Кибернетика'), 'нет Кибернетика');
  assert.ok(skillNames.includes('Выживаемость'), 'нет Выживаемость');
  assert.ok(skillNames.includes('Бойцовая ловкость'), 'нет Бойцовая ловкость');
});

console.log(`\n${passed} тестов пройдено.`);
