import type { CardDef, CardId, CardRarity, DeckPreset, Team } from './types';

export const ARENA_W = 540;
export const ARENA_H = 820;

export const WALL_PAD_X = 24;
export const WALL_PAD_Y = 22;

export const PLAY_LEFT = WALL_PAD_X;
export const PLAY_RIGHT = ARENA_W - WALL_PAD_X;
export const PLAY_TOP = WALL_PAD_Y;
export const PLAY_BOTTOM = ARENA_H - WALL_PAD_Y;

export const RIVER_Y = ARENA_H / 2; // 410
export const RIVER_HALF_H = 34;
export const RIVER_TOP = RIVER_Y - RIVER_HALF_H; // 376
export const RIVER_BOTTOM = RIVER_Y + RIVER_HALF_H; // 444

export const BRIDGE_LEFT_X = 138;
export const BRIDGE_RIGHT_X = 402;
export const BRIDGE_HALF_W = 42;

export const DEPLOY_MARGIN_RIVER = 16;
export const POCKET_BLUE_MIN_Y = 266;
export const POCKET_RED_MAX_Y = ARENA_H - 266; // 554

export const MATCH_DURATION = 180;
/** Extra minute if the tower count is tied at the end of regular time. */
export const OVERTIME_DURATION = 60; // 3 minutes
export const DOUBLE_ENERGY_TIME = 60; // final minute x2

export const DECK_SIZE = 8;
export const MAX_ENERGY = 10;
export const START_ENERGY = 5;
export const BASE_ENERGY_RATE = 0.39;

export const HASTE_SPEED_MULT = 1.42;
export const HASTE_ATTACK_MULT = 1.42;
export const SLOW_SPEED_MULT = 0.64;
export const SLOW_ATTACK_MULT = 0.64;

export const AIR_ALTITUDE = 26;
export const DREADNOUGHT_ALTITUDE = 36;

export const TOWER_CONFIG = {
  lane: {
    maxHp: 1700,
    damage: 78,
    range: 176,
    attackInterval: 0.88,
    radius: 27,
  },
  citadel: {
    maxHp: 3000,
    damage: 108,
    range: 188,
    attackInterval: 0.94,
    radius: 36,
  },
} as const;

export const TOWER_POSITIONS = {
  red: {
    left: { x: BRIDGE_LEFT_X, y: 184 },
    right: { x: BRIDGE_RIGHT_X, y: 184 },
    citadel: { x: ARENA_W / 2, y: 84 },
  },
  blue: {
    left: { x: BRIDGE_LEFT_X, y: ARENA_H - 184 },
    right: { x: BRIDGE_RIGHT_X, y: ARENA_H - 184 },
    citadel: { x: ARENA_W / 2, y: ARENA_H - 84 },
  },
} as const;

export const RARITY_STYLE: Record<
  CardRarity,
  { label: string; badge: string; ring: string }
> = {
  core: {
    label: 'Базовая',
    badge: 'bg-slate-700/80 text-slate-200 border-slate-500/40',
    ring: 'rgba(148, 163, 184, 0.35)',
  },
  rare: {
    label: 'Редкая',
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    ring: 'rgba(56, 189, 248, 0.55)',
  },
  epic: {
    label: 'Эпическая',
    badge: 'bg-fuchsia-500/22 text-fuchsia-200 border-fuchsia-400/55',
    ring: 'rgba(232, 121, 249, 0.62)',
  },
};

export const TEAM_PALETTE: Record<
  Team,
  {
    primary: string;
    bright: string;
    core: string;
    deep: string;
    dark: string;
    rim: string;
    metalLight: string;
    metalMid: string;
    metalDark: string;
    glow: string;
    zoneFill: string;
    zoneStroke: string;
    hpFill: string;
    hpLight: string;
    name: string;
  }
> = {
  blue: {
    primary: '#0ea5e9',
    bright: '#38bdf8',
    core: '#e0f2fe',
    deep: '#0369a1',
    dark: '#07223a',
    rim: '#22d3ee',
    metalLight: '#64748b',
    metalMid: '#24344d',
    metalDark: '#0c1526',
    glow: 'rgba(34, 211, 238, 0.58)',
    zoneFill: 'rgba(34, 211, 238, 0.13)',
    zoneStroke: 'rgba(103, 232, 249, 0.78)',
    hpFill: '#06b6d4',
    hpLight: '#67e8f9',
    name: 'Синие',
  },
  red: {
    primary: '#ef4444',
    bright: '#fb7185',
    core: '#fff1f2',
    deep: '#b91c1c',
    dark: '#3b0912',
    rim: '#f97316',
    metalLight: '#78687a',
    metalMid: '#372434',
    metalDark: '#170c17',
    glow: 'rgba(251, 113, 133, 0.58)',
    zoneFill: 'rgba(251, 113, 133, 0.13)',
    zoneStroke: 'rgba(253, 164, 175, 0.78)',
    hpFill: '#f43f5e',
    hpLight: '#fda4af',
    name: 'Красные',
  },
};

export const SWARM_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: -17, dy: -11 },
  { dx: 17, dy: -11 },
  { dx: -17, dy: 12 },
  { dx: 17, dy: 12 },
];

export const CARD_ORDER: CardId[] = [
  'fighter',
  'archer',
  'bulwark',
  'swarm',
  'medic',
  'valkyrie',
  'stalker',
  'cryomage',
  'mortar',
  'interceptor',
  'sniper',
  'golem',
  'leviathan',
  'dreadnought',
  'pylon',
  'crossbow',
  'log',
  'drill',
  'reactor',
  'imp',
  'haste',
  'frost',
  'orb',
];

export const CARDS: Record<CardId, CardDef> = {
  fighter: {
    id: 'fighter',
    name: 'Страж',
    subtitle: 'Ближний бой',
    cost: 3,
    role: 'troop',
    rarity: 'core',
    count: 1,
    hp: 760,
    damage: 110,
    attackInterval: 1.05,
    range: 24,
    sightRange: 142,
    speed: 60,
    radius: 14.5,
    moveLayer: 'ground',
    targets: 'ground',
    deployTime: 0.55,
    accent: '#38bdf8',
    description: 'Бронированный кристальный паладин со щитом и плазменным клинком. Бьет наземные цели.',
  },
  archer: {
    id: 'archer',
    name: 'Стрелок',
    subtitle: 'Дальний бой',
    cost: 3,
    role: 'troop',
    rarity: 'core',
    count: 1,
    hp: 325,
    damage: 86,
    attackInterval: 0.92,
    range: 154,
    sightRange: 174,
    speed: 58,
    radius: 12.5,
    moveLayer: 'ground',
    targets: 'both',
    projectileSpeed: 490,
    deployTime: 0.5,
    accent: '#a78bfa',
    description: 'Призма-рейнджер с композитным энерголуком и быстрой стрельбой по земле и воздуху.',
  },
  swarm: {
    id: 'swarm',
    name: 'Рой дронов',
    subtitle: '4 быстрых юнита',
    cost: 3,
    role: 'troop',
    rarity: 'core',
    count: 4,
    hp: 120,
    damage: 54,
    attackInterval: 0.78,
    range: 18,
    sightRange: 146,
    speed: 88,
    radius: 8.5,
    moveLayer: 'ground',
    targets: 'ground',
    deployTime: 0.45,
    accent: '#34d399',
    description: 'Призывает 4 юрких кибер-дрона. Мгновенно разбирает големов и одиночных стрелков.',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Вихрь',
    subtitle: 'Круговой урон',
    cost: 4,
    role: 'troop',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 960,
    damage: 124,
    attackInterval: 1.3,
    range: 26,
    whirlwindRadius: 56,
    sightRange: 144,
    speed: 57,
    radius: 15.5,
    moveLayer: 'ground',
    targets: 'ground',
    deployTime: 0.6,
    accent: '#fb7185',
    description: 'Раскручивает двойную энергоглефу на 360°, поражая всех наземных врагов вокруг себя.',
  },
  cryomage: {
    id: 'cryomage',
    name: 'Криомант',
    subtitle: 'Замедление -36%',
    cost: 4,
    role: 'troop',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 460,
    damage: 68,
    splashRadius: 46,
    slowDuration: 2.6,
    attackInterval: 1.32,
    range: 144,
    sightRange: 168,
    speed: 53,
    radius: 13.5,
    moveLayer: 'ground',
    targets: 'both',
    projectileSpeed: 410,
    deployTime: 0.55,
    accent: '#67e8f9',
    description: 'Метает осколки льда со сплэшем по земле и воздуху, замедляя движение и атаки врагов.',
  },
  interceptor: {
    id: 'interceptor',
    name: 'Перехватчик',
    subtitle: 'Воздух · Быстрый',
    cost: 4,
    role: 'troop',
    rarity: 'core',
    count: 1,
    hp: 580,
    damage: 115,
    attackInterval: 0.98,
    range: 104,
    sightRange: 164,
    speed: 71,
    radius: 14.5,
    moveLayer: 'air',
    targets: 'both',
    projectileSpeed: 450,
    deployTime: 0.55,
    accent: '#2dd4bf',
    description: 'Штурмовой дрон, летящий над разломом. Бьет по земле и воздуху, недоступен ближнему бою.',
  },
  sniper: {
    id: 'sniper',
    name: 'Рейлган',
    subtitle: 'Снайпер · Луч',
    cost: 5,
    role: 'troop',
    rarity: 'epic',
    isNew: true,
    count: 1,
    hp: 355,
    damage: 295,
    attackInterval: 3.15,
    range: 216,
    sightRange: 230,
    speed: 49,
    radius: 14,
    moveLayer: 'ground',
    targets: 'ground',
    deployTime: 0.89,
    accent: '#c084fc',
    description: 'Наводится лазером со сверхдальней дистанции и пробивает цель мощным рельсовым лучом.',
  },
  golemite: {
    id: 'golemite',
    name: 'Големит',
    subtitle: 'Осколок голема',
    cost: 0,
    role: 'troop',
    rarity: 'rare',
    count: 1,
    hp: 680,
    damage: 58,
    attackInterval: 1.55,
    range: 24,
    sightRange: 180,
    speed: 40,
    radius: 14,
    moveLayer: 'ground',
    targets: 'buildings',
    deployTime: 0,
    accent: '#f59e0b',
    description: 'Треть голема: меньше, быстрее и заметно слабее. Появляется из обломков павшего голема.',
  },
  golem: {
    id: 'golem',
    name: 'Голем',
    subtitle: 'Танк-осадник',
    cost: 5,
    role: 'troop',
    rarity: 'rare',
    count: 1,
    hp: 2040,
    damage: 175,
    attackInterval: 1.55,
    range: 28,
    sightRange: 215,
    speed: 35,
    radius: 21.5,
    moveLayer: 'ground',
    targets: 'buildings',
    deployTime: 0.8,
    accent: '#fbbf24',
    description: 'Тяжелый титан с пылающим реактором. Игнорирует бойцов и крушит напрямую башни и здания.',
  },
  dreadnought: {
    id: 'dreadnought',
    name: 'Дредноут',
    subtitle: 'Воздух · Осада',
    cost: 6,
    role: 'troop',
    rarity: 'epic',
    isNew: true,
    count: 1,
    hp: 1400,
    damage: 270,
    splashRadius: 62,
    attackInterval: 2.4,
    range: 26,
    sightRange: 212,
    speed: 41,
    radius: 22.5,
    moveLayer: 'air',
    targets: 'buildings',
    deployTime: 0.85,
    accent: '#f59e0b',
    description: 'Тяжелый воздушный линкор: летит прямо к зданиям и сбрасывает мощные плазменные бомбы.',
  },
  pylon: {
    id: 'pylon',
    name: 'Пилон',
    subtitle: 'Защита · 28с',
    cost: 4,
    role: 'building',
    rarity: 'core',
    count: 1,
    hp: 810,
    damage: 82,
    attackInterval: 0.84,
    range: 152,
    sightRange: 152,
    speed: 0,
    radius: 18.5,
    moveLayer: 'ground',
    targets: 'both',
    duration: 28,
    deployTime: 0.65,
    accent: '#60a5fa',
    description: 'Стационарная тесла-турель: отвлекает врагов и бьет разрядами по земле и воздуху.',
  },
  drill: {
    id: 'drill',
    name: 'Бур',
    subtitle: 'Подкоп · АОЕ · 10с',
    cost: 4,
    role: 'building',
    rarity: 'epic',
    count: 1,
    hp: 620,
    damage: 130,
    attackInterval: 1.0,
    range: 56,
    sightRange: 56,
    speed: 0,
    radius: 16,
    moveLayer: 'ground',
    targets: 'ground',
    duration: 10,
    deployTime: 1.2,
    accent: '#a8a29e',
    description:
      'Прокладывает тоннель от вашей цитадели в любую точку арены и бурит по площади вокруг себя. Урон чуть ниже бревна, но бьёт повторно. Воздух не задевает.',
  },
  log: {
    id: 'log',
    name: 'Бревно',
    subtitle: 'Спелл · катится по линии',
    cost: 2,
    role: 'spell',
    rarity: 'rare',
    count: 1,
    damage: 160,
    towerDamageMultiplier: 0.5,
    spellRadius: 30,
    accent: '#b45309',
    description:
      'Катится от точки броска на вашей половине прямо вперёд на фиксированную дистанцию, сминает всех наземных на пути (рой дронов — с одного удара) и исчезает в конце. Воздух не задевает.',
  },
  crossbow: {
    id: 'crossbow',
    name: 'Арбалет',
    subtitle: 'Осадная турель · 40с',
    cost: 6,
    role: 'building',
    rarity: 'epic',
    count: 1,
    hp: 560,
    damage: 42,
    attackInterval: 0.34,
    range: 300,
    sightRange: 300,
    speed: 0,
    radius: 19,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'ranged',
    duration: 40,
    deployTime: 2.5,
    accent: '#f59e0b',
    description:
      'Дальнобойная осадная турель: бьёт по земле с дистанции 300 и очень быстро, но не видит воздух. Энергошар сносит её примерно за 1.7 попадания.',
  },
  reactor: {
    id: 'reactor',
    name: 'Фабрика',
    subtitle: 'Спавн ×2 · 34с',
    cost: 5,
    role: 'building',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 860,
    damage: 0,
    range: 0,
    sightRange: 0,
    speed: 0,
    radius: 21,
    moveLayer: 'ground',
    targets: 'ground',
    spawnInterval: 6.4,
    spawnCount: 2,
    deathSpawnCount: 1,
    duration: 32,
    deployTime: 0.7,
    accent: '#10b981',
    description: 'Автономный портал-инкубатор. Регулярно выпускает по 2 дрона и ещё 2 при разрушении.',
  },
  haste: {
    id: 'haste',
    name: 'Ускоритель',
    subtitle: 'Поле +42%',
    cost: 2,
    role: 'spell',
    rarity: 'core',
    spellRadius: 94,
    duration: 5.5,
    accent: '#e879f9',
    description: 'Хроно-круг на 5.5 сек., ускоряющий движение и атаки всех союзников внутри на 42%.',
  },
  frost: {
    id: 'frost',
    name: 'Крио-Нова',
    subtitle: 'Заморозка 3с',
    cost: 3,
    role: 'spell',
    rarity: 'rare',
    isNew: true,
    damage: 85,
    towerDamageMultiplier: 0.35,
    spellRadius: 92,
    freezeDuration: 3.0,
    towerFreezeDuration: 2.0,
    accent: '#7dd3fc',
    description: 'Заковывает врагов на 3 секунды и башни на 2 секунды в любой точке арены.',
  },
  orb: {
    id: 'orb',
    name: 'Энергошар',
    subtitle: 'Урон по области',
    cost: 4,
    role: 'spell',
    rarity: 'core',
    damage: 345,
    towerDamageMultiplier: 0.4,
    spellRadius: 78,
    knockback: 150,
    accent: '#f97316',
    description: 'Мощный метеор с Цитадели в любую точку: отбрасывает врагов и наносит 345 урона (138 башням).',
  },
  bulwark: {
    id: 'bulwark',
    name: 'Бастион',
    subtitle: 'Щитоносец · Броня 18',
    cost: 4,
    role: 'troop',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 1240,
    damage: 82,
    attackInterval: 1.45,
    range: 26,
    sightRange: 128,
    speed: 47,
    radius: 17,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'melee',
    riverCrossing: 'bridge',
    armor: 18,
    deployTime: 0.7,
    accent: '#94a3b8',
    description:
      'Живая стена в башенном щите: каждая атака гасится бронёй, поэтому рой и стрелки почти не пробивают его. Заклинания броню игнорируют.',
  },
  medic: {
    id: 'medic',
    name: 'Ремонтник',
    subtitle: 'Поддержка · Лечение',
    cost: 3,
    role: 'troop',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 320,
    damage: 0,
    attackInterval: 1.05,
    range: 0,
    sightRange: 128,
    speed: 60,
    radius: 12,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'heal',
    riverCrossing: 'bridge',
    healAmount: 48,
    healRadius: 100,
    deployTime: 0.5,
    accent: '#4ade80',
    description:
      'Летающий ремонтный дрон. Не атакует, а каждую секунду латает союзника с наибольшим недостающим HP в радиусе 100. Другого ремонтника не лечит.',
  },
  stalker: {
    id: 'stalker',
    name: 'Тень',
    subtitle: 'Невидимость · Убийца',
    cost: 3,
    role: 'troop',
    rarity: 'epic',
    isNew: true,
    count: 1,
    hp: 320,
    damage: 138,
    attackInterval: 0.9,
    range: 22,
    sightRange: 176,
    speed: 84,
    radius: 11.5,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'melee',
    riverCrossing: 'bridge',
    stealth: true,
    stealthReveal: 104,
    targetPriority: 'fragile',
    deployTime: 0.45,
    accent: '#8b5cf6',
    description:
      'Полностью невидим для всех, пока не нанесёт первый удар. После атаки остаётся видимым до конца боя; заклинания и сплэш всё равно задевают по площади.',
  },
  mortar: {
    id: 'mortar',
    name: 'Гаубица',
    subtitle: 'Осадная артиллерия',
    cost: 3,
    role: 'troop',
    rarity: 'rare',
    isNew: true,
    count: 1,
    hp: 340,
    damage: 215,
    attackInterval: 2.7,
    range: 246,
    minRange: 66,
    sightRange: 252,
    speed: 42,
    radius: 13.5,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'artillery',
    riverCrossing: 'bridge',
    splashRadius: 60,
    projectileSpeed: 300,
    deployTime: 0.7,
    accent: '#fb923c',
    description:
      'Стреляет навесом дальше башен (246), но не видит воздух и имеет мёртвую зону 66 — подошедшего врага она не достанет. Пушка разбирает паки и башни.',
  },
  leviathan: {
    id: 'leviathan',
    name: 'Речной зверь',
    subtitle: 'Амфибия · Переплывает разлом',
    cost: 5,
    role: 'troop',
    rarity: 'epic',
    isNew: true,
    count: 1,
    hp: 1520,
    damage: 155,
    attackInterval: 1.35,
    range: 30,
    sightRange: 150,
    speed: 52,
    radius: 20,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'melee',
    riverCrossing: 'ford',
    riverDamageReduction: 0.35,
    deployTime: 0.85,
    accent: '#14b8a6',
    description:
      'Единственный, кто идёт напрямик через плазменный разлом, не оглядываясь на мосты. В реке его створки твердеют: −35% получаемого урона. Воздух его контрит.',
  },
  imp: {
    id: 'imp',
    name: 'Искра',
    subtitle: 'Смертник · Взрыв на смерти',
    cost: 2,
    role: 'troop',
    rarity: 'core',
    isNew: true,
    count: 2,
    hp: 180,
    damage: 0,
    attackInterval: 1,
    range: 10,
    sightRange: 158,
    speed: 98,
    radius: 11,
    moveLayer: 'ground',
    targets: 'ground',
    attackType: 'none',
    riverCrossing: 'bridge',
    deathBlast: 210,
    deathBlastRadius: 74,
    deployTime: 0.35,
    accent: '#f59e0b',
    description:
      'Дешёвый бомбер-жук: не умеет драться, бежит к ближайшему врагу и взрывается при любой смерти на 210 урона по площади. Убить его далеко от своих — главная задача.',
  },
};

export const DEFAULT_BLUE_DECK: CardId[] = [
  'bulwark',
  'archer',
  'medic',
  'stalker',
  'mortar',
  'fighter',
  'frost',
  'orb',
];

export const DEFAULT_RED_DECK: CardId[] = [
  'swarm',
  'imp',
  'leviathan',
  'cryomage',
  'interceptor',
  'reactor',
  'haste',
  'orb',
];

export const DECK_PRESETS: DeckPreset[] = [
  {
    id: 'cyber-mix',
    name: 'Новинки',
    cards: ['bulwark', 'medic', 'stalker', 'mortar', 'archer', 'imp', 'leviathan', 'frost'],
  },
  {
    id: 'sky-siege',
    name: 'Небесный штурм',
    cards: ['valkyrie', 'swarm', 'cryomage', 'interceptor', 'dreadnought', 'reactor', 'haste', 'orb'],
  },
  {
    id: 'frost-rail',
    name: 'Мороз и луч',
    cards: ['fighter', 'cryomage', 'sniper', 'interceptor', 'pylon', 'reactor', 'frost', 'haste'],
  },
  {
    id: 'classic',
    name: 'Классика',
    cards: ['fighter', 'archer', 'golem', 'swarm', 'interceptor', 'pylon', 'haste', 'orb'],
  },
  {
    id: 'river-rush',
    name: 'Речной прорыв',
    cards: ['leviathan', 'bulwark', 'stalker', 'imp', 'cryomage', 'interceptor', 'haste', 'frost'],
  },
];

export const BOT_DECKS: CardId[][] = DECK_PRESETS.map((p) => p.cards);

export function getEnemyTeam(team: Team): Team {
  return team === 'blue' ? 'red' : 'blue';
}

export function getUnitAltitude(cardId: CardId): number {
  if (cardId === 'dreadnought') return DREADNOUGHT_ALTITUDE;
  if (CARDS[cardId].moveLayer === 'air') return AIR_ALTITUDE;
  return 0;
}

export function isValidDeck(list: unknown): list is CardId[] {
  if (!Array.isArray(list) || list.length !== DECK_SIZE) return false;
  const set = new Set<string>();
  for (const item of list) {
    if (typeof item !== 'string' || !(item in CARDS) || set.has(item)) return false;
    set.add(item);
  }
  return true;
}

export function getAverageCost(deck: CardId[]): string {
  if (deck.length === 0) return '0.0';
  const sum = deck.reduce((acc, id) => acc + CARDS[id].cost, 0);
  return (sum / deck.length).toFixed(1);
}
