/* ===== Cyber-RPG: game data (was part of js/game.js monolith) ===== */
function $(id){return document.getElementById(id);}

const STATE={
  name:'Разрушитель', hp:100, maxHp:100, atk:10, def:0, lvl:1, xp:0, needXp:30,
  weapon:'Кулаки', weaponAtk:0,
  armor:'Лохмотья', armorDef:0,
  item:'—', itemBonus:0,
  /* Расширенная экипировка (Этап 4.1) */
  head:'—', headDef:0,
  body:'—', bodyDef:0,
  hands:'—', handsAtk:0,
  feet:'—', feetDef:0,
  mainItem:'—', mainBonus:0,
  extraItem:'—', extraBonus:0,
  /* Кибернетические импланты (Этап 4.2) */
  implant1:'—', implant1Bonus:0, implant1Type:'passive',
  implant2:'—', implant2Bonus:0, implant2Type:'passive',
  implant3:'—', implant3Bonus:0, implant3Type:'passive',
  servers:[false,false,false,false,false],
  day:1, log:[], enemy:null, defend:false, currentLocation:'slums',
  str:5, agi:5, int:5, vit:5, statPoints:0, skillPoints:0, skills:[],
  gold:50, skillCooldowns:{}, evadeNext:false,
  kills:0, visitedLocations:{slums:true}, questsCompleted:[],
  resources:{}, resourcesGathered:0, dungeonVisits:0, droneKills:0
};

/* Типы ресурсов — описание и редкость для системы сбора (Этап 2) */
const RESOURCE_TYPES={
  'металлолом':{name:'Металлолом',desc:'Базовый материал для крафта',rarity:'common'},
  'электроника':{name:'Электроника',desc:'Компоненты для имплантов и гаджетов',rarity:'common'},
  'компоненты':{name:'Компоненты',desc:'Запчасти для техники',rarity:'uncommon'},
  'металл':{name:'Чистый металл',desc:'Высококачественный металл',rarity:'uncommon'},
  'топливо':{name:'Топливо',desc:'Энергетический элемент',rarity:'common'},
  'данные':{name:'Данные',desc:'Зашифрованные данные машин',rarity:'rare'},
  'чипы':{name:'Чипы',desc:'Процессорные чипы',rarity:'rare'},
  'шифры':{name:'Шифры',desc:'Криптографические ключи',rarity:'epic'},
  'оружие':{name:'Запасное оружие',desc:'Оружие для обмена или продажи',rarity:'common'},
  'броня':{name:'Запасная броня',desc:'Броня для обмена или продажи',rarity:'common'},
  'биоматериал':{name:'Биоматериал',desc:'Генетический материал',rarity:'rare'},
  'артефакты':{name:'Артефакт',desc:'Редкая технология старого мира',rarity:'legendary'}
};

const SERVERS=[
  'Север-1 (Западный сектор)',
  'Север-2 (Центральный узел)',
  'Север-3 (Восточный блок)',
  'Север-4 (Южный периметр)',
  'Север-5 (Ядро)'
];

const ENEMIES=[
  {name:'Сканер-дроид', icon:'🤖', tier:1, hp:40, atk:5, def:1, xp:18, loot:['Острый кабель', 2], dropChance:0.5},
  {name:'Чумной бот', icon:'🦠', tier:1, hp:35, atk:6, def:0, xp:20, loot:['Острый кабель', 1], dropChance:0.4},
  {name:'Киборг-охранник', icon:'🦾', tier:2, hp:65, atk:8, def:3, xp:30, loot:['Холодный клинок', 6], dropChance:0.4},
  {name:'Бронедрон', icon:'🛩️', tier:2, hp:50, atk:7, def:4, xp:28, loot:['Холодный клинок', 3], dropChance:0.35},
  {name:'Техник машин', icon:'🔧', tier:2, hp:55, atk:7, def:2, xp:24, loot:['Усиленные перчатки', 4], dropChance:0.45},
  {name:'Охранник сервера', icon:'🛡️', tier:3, hp:90, atk:11, def:5, xp:50, loot:['Кибер-нейросеть', 8], dropChance:0.35},
  {name:'Снайпер-дроид', icon:'🎯', tier:3, hp:70, atk:12, def:2, xp:45, loot:['Кибер-нейросеть', 4], dropChance:0.3},
  {name:'Прототип охотника', icon:'🐺', tier:4, hp:125, atk:15, def:8, xp:80, loot:['Плазменный резак', 12], dropChance:0.25},
  {name:'Киберзомби', icon:'🧟', tier:4, hp:150, atk:10, def:6, xp:70, loot:['Плазменный резак', 6], dropChance:0.2},
  /* Враги подземелий (Этап 5) */
  {name:'Корпоративный охранник', icon:'👮', tier:3, hp:100, atk:12, def:6, xp:55, loot:['Кибер-нейросеть', 6], dropChance:0.35},
  {name:'Бронебойный дрон', icon:'🛩️', tier:4, hp:140, atk:16, def:9, xp:90, loot:['Плазменный резак', 8], dropChance:0.25},
  /* Боссы серверов — tier 5 */
  {name:'Страж Север-1', icon:'👹', tier:5, hp:300, atk:18, def:10, xp:200, loot:['Плазменный резак', 20], dropChance:1.0, boss:true, serverIdx:0},
  {name:'Страж Север-2', icon:'👹', tier:5, hp:350, atk:20, def:12, xp:250, loot:['Кибер-нейросеть', 25], dropChance:1.0, boss:true, serverIdx:1},
  {name:'Страж Север-3', icon:'👹', tier:5, hp:400, atk:22, def:14, xp:300, loot:['Холодный клинок', 30], dropChance:1.0, boss:true, serverIdx:2},
  {name:'Страж Север-4', icon:'👹', tier:5, hp:450, atk:25, def:16, xp:350, loot:['Усиленные перчатки', 35], dropChance:1.0, boss:true, serverIdx:3},
  {name:'Страж Ядра', icon:'😈', tier:5, hp:600, atk:30, def:20, xp:500, loot:['Ядерный кристалл', 50], dropChance:1.0, boss:true, serverIdx:4}
];

/* Albion-style map: fixed positions for zones + connections + tier difficulty */
const MAP_POS={
  slums:{x:100,y:450}, scrap_yard:{x:220,y:370}, factory:{x:340,y:430},
  downtown:{x:470,y:280}, power_plant:{x:180,y:180}, server_alpha:{x:320,y:100},
  server_beta:{x:570,y:180}, server_gamma:{x:650,y:340}, old_city:{x:580,y:470},
  server_delta:{x:430,y:520}, core_access:{x:300,y:490}, server_omega:{x:490,y:510},
  sewers:{x:160,y:540}, outpost:{x:260,y:310}, data_hub:{x:390,y:190},
  server_farm:{x:610,y:250}, research_lab:{x:510,y:420}, black_zone:{x:390,y:580},
  /* Подземелья (Этап 5) */
  bunker:{x:140,y:420}, corporate_spire:{x:700,y:400}
};

const MAP={
  slums:{name:'Бассы',tier:1,desc:'Тщетные улочки под завалами.',connections:['scrap_yard','factory','sewers'],enemy:0,resources:['металлолом'],city:{name:'Прибежище в бассах',type:'поселение',desc:'Скрытое убежище выживших в руинах.',npc:[{name:'Выживший',dialogue:'Здесь безопаснее, чем на улицах. Береги себя.'}]},economicValue:'низкая',visualStyle:'руины',pointsOfInterest:['скрытое убежище']},
  scrap_yard:{name:'Свалка',tier:1,desc:'Горы металла и старых дроидов.',connections:['slums','downtown','sewers'],enemy:1,resources:['металлолом','электроника'],city:false,economicValue:'низкая',visualStyle:'индустриальный мусор',pointsOfInterest:['куча хлама']},
  factory:{name:'Завод',tier:2,desc:'Сборочные линии машин.',connections:['slums','server_alpha','outpost','bunker'],enemy:2,resources:['компоненты','металл'],city:false,economicValue:'средняя',visualStyle:'заводской цех',pointsOfInterest:['сборочный цех']},
  downtown:{name:'Центр города',tier:2,desc:'Руины бывшего центра.',connections:['scrap_yard','power_plant','server_beta','outpost'],enemy:3,resources:['компоненты'],city:{name:'Неон-Сити',type:'торговый',desc:'Главный торговый мегаполис региона.',npc:[{name:'Торговец',dialogue:'Купи что-нибудь, пока есть что продавать.'}]},economicValue:'средняя',visualStyle:'городские руины',pointsOfInterest:['рынок']},
  power_plant:{name:'Электростанция',tier:2,desc:'Энергоузел города.',connections:['downtown','server_gamma','data_hub'],enemy:2,resources:['электроника','топливо'],city:{name:'Железный Район',type:'промышленный',desc:'Промышленный центр с заводами и мастерскими.',npc:[{name:'Инженер',dialogue:'Электростанция работает на износ. Нужны детали.'}]},economicValue:'высокая',visualStyle:'энергетический узел',pointsOfInterest:['реактор']},
  server_alpha:{name:'Сервер-Альфа',tier:3,desc:'Первый центральный сервер.',connections:['factory','data_hub'],serverIdx:0,resources:['данные','чипы'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  server_beta:{name:'Сервер-Бета',tier:3,desc:'Второй сервер узла.',connections:['downtown','server_farm','corporate_spire'],serverIdx:1,resources:['данные','чипы'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  server_gamma:{name:'Сервер-Гамма',tier:4,desc:'Третий сервер.',connections:['power_plant','old_city','server_farm','corporate_spire'],serverIdx:2,resources:['данные','чипы','шифры'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  data_hub:{name:'Центр данных',tier:3,desc:'Архивы машин.',connections:['power_plant','server_alpha','server_farm'],enemy:5,resources:['данные','шифры'],city:{name:'Нексус-Станция',type:'научный',desc:'Научный центр и архив машин.',npc:[{name:'Учёный',dialogue:'Мы изучаем технологии машин. Осторожно, они за нами следят.'}]},economicValue:'высокая',visualStyle:'архив',pointsOfInterest:['хранилище архивов']},
  server_farm:{name:'Ферма серверов',tier:3,desc:'Ряды серверных стоек.',connections:['server_beta','server_gamma','data_hub'],enemy:5,resources:['чипы','данные'],city:false,economicValue:'высокая',visualStyle:'серверная',pointsOfInterest:[]},
  old_city:{name:'Старый город',tier:4,desc:'Заброшенные кварталы.',connections:['server_gamma','server_delta','research_lab'],enemy:7,resources:['металлолом','компоненты'],city:{name:'Старый город',type:'поселение',desc:'Заброшенные кварталы, теперь пристанище сопротивления.',npc:[{name:'Лидер сопротивления',dialogue:'Мы 싸жемся за свободу. Присоединяйся.'}]},economicValue:'средняя',visualStyle:'городские руины',pointsOfInterest:['пристанище сопротивления']},
  server_delta:{name:'Сервер-Дельта',tier:4,desc:'Четвёртый сервер.',connections:['old_city','core_access','research_lab','server_omega'],serverIdx:3,resources:['данные','чипы','шифры'],city:false,economicValue:'очень высокая',visualStyle:'серверная',pointsOfInterest:['узел доступа']},
  core_access:{name:'Проход в ядро',tier:5,desc:'Последняя преграда перед ядром.',connections:['server_delta','server_omega','black_zone'],enemy:8,resources:['топливо','чипы'],city:false,economicValue:'критическая',visualStyle:'корidor сервера',pointsOfInterest:['шлюз ядра']},
  server_omega:{name:'Сервер-Омега (Ядро)',tier:5,desc:'Главный сервер машин.',connections:['core_access','black_zone','server_delta'],serverIdx:4,resources:['данные','чипы','шифры'],city:false,economicValue:'критическая',visualStyle:'серверная ядра',pointsOfInterest:['ядро сети']},
  sewers:{name:'Канализация',tier:1,desc:'Тёмные тоннели под городом.',connections:['slums','scrap_yard','bunker'],enemy:1,resources:['металлолом'],city:false,economicValue:'низкая',visualStyle:'тоннели',pointsOfInterest:['заброшенный тоннель']},
  outpost:{name:'Застава сопротивления',tier:2,desc:'Убежище бойцов.',connections:['factory','downtown'],enemy:2,resources:['оружие','броня'],city:{name:'Застава сопротивления',type:'поселение',desc:'Убежище бойцов и штаб сопротивления.',npc:[{name:'Командир заставы',dialogue:'Добро пожаловать, боец. Нужен соратник?'}]},economicValue:'средняя',visualStyle:'лагерь бойцов',pointsOfInterest:['штаб сопротивления']},
  research_lab:{name:'Секретная лаборатория',tier:4,desc:'Эксперименты над киборгами.',connections:['old_city','server_delta'],enemy:7,resources:['чипы','биоматериал'],city:false,economicValue:'высокая',visualStyle:'лаборатория',pointsOfInterest:['лаборатория экспериментов']},
  black_zone:{name:'Чёрная зона',tier:5,desc:'Зона с аномалиями у ядра.',connections:['core_access','server_omega'],enemy:8,resources:['шифры','артефакты'],city:{name:'Чёрный Рынок',type:'подпольный',desc:'Подпольный рынок в аномальной зоне.',npc:[{name:'Дилер',dialogue:'У меня есть редкие вещи. Для особых клиентов.'}]},economicValue:'критическая',visualStyle:'аномальная зона',pointsOfInterest:['точка аномалии']},
  /* Подземелья (Этап 5) */
  bunker:{name:'Секретный бункер',tier:3,desc:'Подземное убежище сопротивления. Тихо, но опасно.',connections:['factory','sewers'],enemy:9,resources:['компоненты','биоматериал'],city:false,economicValue:'средняя',visualStyle:'подземелье',pointsOfInterest:['склад сопротивления','старая аптечка']},
  corporate_spire:{name:'Корпоративный шпиль',tier:4,desc:'Высотка корпорации машин. Охраняется дроидами.',connections:['server_beta','server_gamma'],enemy:10,resources:['чипы','данные'],city:false,economicValue:'очень высокая',visualStyle:'корпоративный комплекс',pointsOfInterest:['конференц-зал','серверная комната']}
};

const SKILLS=[
  {name:'Крепость',desc:'+25 макс.ХП за уровень',cost:1,maxLvl:10,type:'vit',effect:25},
  {name:'Силовой удар',desc:'+4 урона за уровень',cost:1,maxLvl:10,type:'str',effect:4},
  {name:'Ловкость',desc:'+2 брони за уровень',cost:1,maxLvl:10,type:'agi',effect:2},
  {name:'Кибер-интуиция',desc:'+10% опыта за уровень',cost:1,maxLvl:10,type:'int',effect:10},
  {name:'Мастерство оружия',desc:'+2 урона оружием за уровень',cost:2,maxLvl:5,type:'str',effect:2},
  {name:'Кибернетика',desc:'+1 эффект импланта за уровень',cost:2,maxLvl:5,type:'int',effect:1},
  {name:'Выживаемость',desc:'+10 макс.ХП и +1 броня за уровень',cost:2,maxLvl:5,type:'vit',effect:10},
  {name:'Бойцовая ловкость',desc:'+3 шанс крита и +1 шанс уворота за уровень',cost:2,maxLvl:5,type:'agi',effect:3}
];

const ITEMS=[
  {id:'cable',name:'Острый кабель',type:'weapon',atk:4,price:30,desc:'Урон +4'},
  {id:'blade',name:'Холодный клинок',type:'weapon',atk:8,price:60,desc:'Урон +8'},
  {id:'gloves',name:'Усиленные перчатки',type:'weapon',atk:12,price:100,desc:'Урон +12'},
  {id:'rags',name:'Лохмотья',type:'armor',def:0,price:0,desc:'Броня 0'},
  {id:'jacket',name:'Кожаная куртка',type:'armor',def:3,price:40,desc:'Броня +3'},
  {id:'vest',name:'Кибержилет',type:'armor',def:7,price:80,desc:'Броня +7'},
  {id:'injector',name:'Инъектор HP',type:'consumable',heal:40,price:25,desc:'Восстановить 40 HP'},
  /* Голова (Этап 4.1) */
  {id:'cyber_helm',name:'Кибершлем',type:'head',def:2,price:50,desc:'Броня +2'},
  {id:'neuro_helm',name:'Нейрошлем',type:'head',def:4,price:120,desc:'Броня +4'},
  /* Корпус (Этап 4.1) */
  {id:'heavy_armor',name:'Тяжелая броня',type:'body',def:10,price:150,desc:'Броня +10'},
  {id:'shadow_cloak',name:'Плащ теней',type:'body',def:5,price:100,desc:'Броня +5'},
  /* Руки (Этап 4.1) */
  {id:'cyber_hands',name:'Бионические руки',type:'hands',atk:6,price:90,desc:'Урон +6'},
  {id:'hacker_hands',name:'Взломщики',type:'hands',atk:4,price:70,desc:'Урон +4'},
  /* Ноги (Этап 4.1) */
  {id:'cyber_legs',name:'Киберноги',type:'feet',def:3,price:80,desc:'Броня +3'},
  {id:'runner_boots',name:'Ботинки бегуна',type:'feet',def:1,price:60,desc:'Броня +1'},
  /* Основной предмет (Этап 4.1) */
  {id:'neuro_chip',name:'Нейрочип',type:'mainItem',bonus:5,price:100,desc:'Бонус +5'},
  {id:'data_port',name:'Дата-порт',type:'mainItem',bonus:3,price:70,desc:'Бонус +3'},
  /* Дополнительный предмет (Этап 4.1) */
  {id:'energy_cell',name:'Энергетический элемент',type:'extraItem',bonus:4,price:60,desc:'Бонус +4'},
  {id:'radio',name:'Рация',type:'extraItem',bonus:2,price:40,desc:'Бонус +2'},
  /* Кибернетические импланты (Этап 4.2) */
  {id:'neuro_accelerator',name:'Нейроускоритель',type:'implant',bonus:2,price:200,desc:'Активный: +2 урона крита'},
  {id:'optical_module',name:'Оптический модуль',type:'implant',bonus:5,price:180,desc:'Пассивный: +5 шанс уворота'},
  {id:'energy_stabilizer',name:'Энергетический стабилизатор',type:'implant',bonus:20,price:220,desc:'Пассивный: +20 макс. HP'},
  {id:'bionic_processor',name:'Бионический процессор',type:'implant',bonus:1,price:250,desc:'Пассивный: +1 ко всем характеристикам'},
  {id:'cloak_system',name:'Система маскировки',type:'implant',bonus:3,price:300,desc:'Активный: +3 шанс увернуться от следующего удара'},
  {id:'reaction_booster',name:'Усилитель реакции',type:'implant',bonus:2,price:280,desc:'Пассивный: +2 урона'}
];

const QUESTS=[
  {id:'servers',name:'Разрушитель серверов',desc:'Уничтожь все центральные серверы машин.',total:5,reward:{gold:100,xp:300}},
  {id:'kills',name:'Очистка районов',desc:'Победите 20 врагов.',total:20,reward:{gold:60,xp:150}},
  {id:'explore',name:'Исследователь',desc:'Посетите 10 зон карты.',total:10,reward:{gold:80,xp:200}},
  {id:'lvl',name:'Ветеран',desc:'Достигните 5 уровня.',total:5,reward:{gold:50,xp:100}},
  /* Новые квесты (Этап 5) */
  {id:'gather',name:'Собиратель ресурсов',desc:'Соберите 10 ресурсов в регионах.',total:10,reward:{gold:70,xp:180}},
  {id:'drones',name:'Охотник за дроидами',desc:'Победите 15 дроидов (уровень 1-2).',total:15,reward:{gold:90,xp:220}},
  {id:'dungeon',name:'Исследователь подземелий',desc:'Посетите подземелье (бункер или корпоративный шпиль).',total:1,reward:{gold:120,xp:300}}
];

/* Иконки ресурсов — отдельная конфигурация для быстрой замены (например другой нейросетью) */
const RESOURCE_ICONS={
  'металлолом':'🔩','металл':'🔩','электроника':'🔧','компоненты':'⚙️',
  'топливо':'⛽','данные':'💾','чипы':'🟦','шифры':'🔐','оружие':'🔪','броня':'🛡️',
  'биоматериал':'🧬','артефакты':'💎'
};

/* Рецепты крафта — создание предметов из собранных ресурсов (Этап 3) */
const CRAFTING_RECIPES=[
  {id:'craft_blade',name:'Холодный клинок',type:'weapon',atk:8,result:'blade',cost:{'металлолом':5,'компоненты':2},desc:'Урон +8'},
  {id:'craft_vest',name:'Кибержилет',type:'armor',def:7,result:'vest',cost:{'металлолом':4,'электроника':3},desc:'Броня +7'},
  {id:'craft_injector',name:'Инъектор HP',type:'consumable',heal:40,result:'injector',cost:{'биоматериал':2,'данные':1},desc:'Восстановить 40 HP'},
  {id:'craft_gloves',name:'Усиленные перчатки',type:'weapon',atk:12,result:'gloves',cost:{'металл':3,'чипы':2},desc:'Урон +12'}
];

/* Случайные события при переходах между регионами (Этап 5) */
const EVENTS=[
  {id:'supply_drop',name:'Запасные припасы',chance:0.30,desc:'Нашли заброшенный ящик с припасами.',type:'loot'},
  {id:'drone_raid',name:'Налет дроидов',chance:0.20,desc:'Дроиды атаковали на пути.',type:'dmg'},
  {id:'anomaly',name:'Аномалия',chance:0.15,desc:'Прошли через аномальную зону.',type:'buff'},
  {id:'nothing',name:'Тихий переход',chance:0.35,desc:'Перешли без происшествий.',type:'none'}
];

/* Торговцы по городам (Этап 3.1) — фиксированный ассортимент и модификатор цены */
const TRADERS=[
  {cityId:'downtown', name:'Торговец', items:['cable','blade','jacket','injector'], priceMod:1.0},
  {cityId:'black_zone', name:'Дилер', items:['blade','gloves','vest','injector'], priceMod:1.4},
  {cityId:'power_plant', name:'Инженер', items:['cable','jacket','injector'], priceMod:0.9},
  {cityId:'data_hub', name:'Учёный', items:['injector','cable'], priceMod:1.1}
];

/* Модификатор цены покупки у торговца по экономике города */
const ECONOMY_BUY_MOD={
  'низкая':1.3,
  'средняя':1.0,
  'высокая':0.9,
  'очень высокая':0.8,
  'критическая':1.5
};

/* Доля от цены, которую торговец платит при выкупе у игрока */
const TRADE_SELL_BACK=0.5;

/* Универсальный экспорт для Node.js и браузера */
const GAME_DATA = { STATE, SERVERS, ENEMIES, MAP_POS, MAP, SKILLS, ITEMS, QUESTS, RESOURCE_ICONS, RESOURCE_TYPES, CRAFTING_RECIPES, TRADERS, ECONOMY_BUY_MOD, TRADE_SELL_BACK, EVENTS };

if (typeof module !== 'undefined' && module.exports) {
  module.exports = GAME_DATA;
}
if (typeof window !== 'undefined') {
  window.GAME_DATA = GAME_DATA;
}
