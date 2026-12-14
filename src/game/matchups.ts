import type { CardId } from './types';

export interface CardMatchup {
  /** Краткая боевая роль в одну строку. */
  role: string;
  /** Против кого карта играет сильнее всего. */
  strong: CardId[];
  /** Кто её ломает. */
  weak: CardId[];
}

/**
 * Контры на уровне команды, а не только дуэли.
 * Сверено с docs/BALANCE.md и прогонами tools/sim/duel.ts.
 */
export const MATCHUPS: Record<CardId, CardMatchup> = {
  icebreaker: {
    role: 'Танк-приманка: идёт по зданиям, при смерти замедляет',
    strong: ['pylon', 'crossbow', 'reactor', 'golem'],
    weak: ['swarm', 'wasps', 'drake', 'shards'],
  },
  ram: {
    role: 'Осадный таран: 300 по зданию + 2 штурмовика',
    strong: ['pylon', 'crossbow', 'reactor', 'drill', 'archer'],
    weak: ['flak', 'valkyrie', 'pyromancer', 'crater', 'mortar', 'glitch', 'wasps', 'rocket'],
  },
  stormtroopers: {
    role: 'Пять независимых наземных бойцов: 5 × 250 HP / 65 DPS',
    strong: ['golem', 'leviathan', 'bulwark', 'pylon', 'crossbow', 'reactor', 'drill', 'archer', 'duelist'],
    weak: ['valkyrie', 'pyromancer', 'flak', 'mortar', 'crater', 'orb', 'rocket', 'wasps', 'log'],
  },
  crater: {
    role: 'Наземная бомбардировка: 130 / 1.4с, сплэш 60',
    strong: ['swarm', 'shards', 'bulwark', 'archer', 'pyromancer'],
    weak: ['wasps', 'interceptor', 'drake', 'dreadnought', 'golem', 'leviathan', 'orb', 'rocket', 'pylon'],
  },
  fang: {
    role: 'Наземная рельсовая турель, 58 / 0.6с',
    strong: ['bulwark', 'golem', 'leviathan', 'raider', 'duelist', 'archer', 'pyromancer'],
    weak: ['wasps', 'interceptor', 'drake', 'dreadnought', 'orb', 'rocket', 'glitch', 'pylon'],
  },
  desant: {
    role: 'Спелл-десант: 3 дрона в любой точке',
    strong: ['archer', 'pyromancer', 'crossbow', 'reactor', 'pylon'],
    weak: ['flak', 'log', 'valkyrie', 'pyromancer', 'orb', 'pylon', 'cryomage'],
  },
  rocket: {
    role: 'Сверхтяжёлый спелл с задержкой 1.8с',
    strong: ['swarm', 'wasps', 'shards', 'duelist', 'archer', 'pyromancer', 'necromancer', 'crossbow', 'drill'],
    weak: ['golem', 'leviathan', 'colossus', 'bulwark', 'pylon', 'reactor'],
  },
  inferno: {
    role: 'Лучевая постройка: разгон 30 → 420 DPS',
    strong: ['golem', 'leviathan', 'colossus', 'bulwark', 'raider', 'duelist'],
    weak: ['dreadnought', 'swarm', 'wasps', 'glitch', 'frost', 'orb'],
  },
  drake: {
    role: 'Летающий сплэшер: накрывает паки с воздуха',
    strong: ['shards', 'swarm', 'wasps', 'fighter', 'bulwark'],
    weak: ['interceptor', 'pyromancer', 'pylon', 'archer'],
  },
  necromancer: {
    role: 'Движущийся спавнер: давление Осколками',
    strong: ['bulwark', 'golem', 'raider', 'duelist', 'fighter'],
    weak: ['valkyrie', 'pyromancer', 'flak', 'stalker'],
  },
  fighter: {
    role: 'Линейный боец ближнего боя',
    strong: ['archer', 'swarm', 'imp'],
    weak: ['valkyrie', 'sniper', 'mortar'],
  },
  archer: {
    role: 'Стрелок, работает по земле и воздуху',
    strong: ['dreadnought', 'imp', 'swarm'],
    weak: ['bulwark', 'stalker', 'mortar'],
  },
  bulwark: {
    role: 'Танк-якорь, гасит мелкие удары бронёй',
    strong: ['swarm', 'archer', 'fighter'],
    weak: ['valkyrie', 'orb', 'leviathan'],
  },
  swarm: {
    role: 'Рой: дешёвый ДПС и размен',
    strong: ['mortar', 'sniper', 'golem', 'pylon'],
    weak: ['valkyrie', 'cryomage', 'orb'],
  },
  medic: {
    role: 'Поддержка: лечит линию',
    strong: ['fighter', 'bulwark', 'golem'],
    weak: ['sniper', 'stalker', 'orb'],
  },
  valkyrie: {
    role: 'Анти-рой с круговым уроном',
    strong: ['swarm', 'stalker', 'bulwark'],
    weak: ['sniper', 'mortar', 'interceptor'],
  },
  stalker: {
    role: 'Убийца: обходит танк и режет тыл',
    strong: ['archer', 'cryomage', 'sniper', 'mortar', 'medic'],
    weak: ['swarm', 'valkyrie', 'pylon', 'orb'],
  },
  cryomage: {
    role: 'Контроль: сплэш и замедление',
    strong: ['fighter', 'leviathan', 'valkyrie'],
    weak: ['stalker', 'sniper', 'mortar'],
  },
  mortar: {
    role: 'Осадная артиллерия с мёртвой зоной',
    strong: ['pylon', 'reactor', 'cryomage'],
    weak: ['swarm', 'interceptor', 'stalker', 'dreadnought'],
  },
  interceptor: {
    role: 'Воздушный рейдер',
    strong: ['leviathan', 'fighter', 'golem'],
    weak: ['archer', 'pylon', 'sniper'],
  },
  sniper: {
    role: 'Анти-танк: один точный выстрел',
    strong: ['golem', 'leviathan', 'reactor'],
    weak: ['stalker', 'swarm', 'dreadnought'],
  },
  pylon: {
    role: 'Оборонительная турель по земле и воздуху',
    strong: ['interceptor', 'stalker', 'swarm'],
    weak: ['mortar', 'orb'],
  },
  golemite: {
    role: 'Осколок голема: быстрый добивающий танк',
    strong: ['archer', 'pylon'],
    weak: ['valkyrie', 'swarm'],
  },
  golem: {
    role: 'Осадный танк: игнорирует бойцов',
    strong: ['pylon', 'reactor'],
    weak: ['swarm', 'sniper', 'stalker'],
  },
  leviathan: {
    role: 'Амфибийный бруизер, идёт вброд',
    strong: ['fighter', 'bulwark', 'valkyrie', 'golem'],
    weak: ['interceptor', 'sniper', 'mortar', 'frost'],
  },
  dreadnought: {
    role: 'Воздушная осада по зданиям',
    strong: ['pylon', 'reactor'],
    weak: ['archer', 'interceptor', 'sniper'],
  },
  drill: {
    role: 'Подземный бур: ставится где угодно, бурит АОЕ',
    strong: ['golem', 'pylon', 'reactor'],
    weak: ['dreadnought', 'interceptor', 'sniper'],
  },
  log: {
    role: 'Катящийся спелл по земле: чистит рой и мелких',
    strong: ['swarm', 'imp', 'stalker'],
    weak: ['dreadnought', 'interceptor', 'orb'],
  },
  crossbow: {
    role: 'Осадная турель: перестреливает башни, но слепа к воздуху',
    strong: ['golem', 'pylon', 'reactor'],
    weak: ['dreadnought', 'orb', 'mortar'],
  },
  reactor: {
    role: 'Экономика: фабрика дронов',
    strong: [],
    weak: ['orb', 'mortar'],
  },
  imp: {
    role: 'Смертник: взрыв по площади',
    strong: ['pylon', 'reactor', 'swarm', 'medic'],
    weak: ['frost', 'archer', 'mortar'],
  },
  haste: {
    role: 'Бафф темпа для танков',
    strong: ['golem', 'dreadnought', 'leviathan'],
    weak: ['orb', 'frost'],
  },
  frost: {
    role: 'Контроль: заморозка и срыв натиска',
    strong: ['golem', 'dreadnought', 'leviathan', 'valkyrie'],
    weak: ['swarm', 'imp'],
  },
  orb: {
    role: 'АОЕ-метеор: снимает кластеры',
    strong: ['swarm', 'bulwark', 'medic', 'stalker'],
    weak: ['interceptor', 'dreadnought'],
  },
  shards: {
    role: 'Дешёвый цикл и тело-блок: три осколка окружают одиночную цель',
    strong: ['medic'],
    weak: ['log', 'valkyrie', 'flak', 'frost', 'pyromancer'],
  },
  wasps: {
    role: 'Дешёвый воздушный рой и анти-воздух',
    strong: ['golem', 'bulwark', 'duelist', 'raider', 'leviathan', 'dreadnought', 'stalker'],
    weak: ['flak', 'frost', 'archer', 'pylon', 'cryomage'],
  },
  flak: {
    role: 'Дешёвый ответ на рой по земле и воздуху',
    strong: ['shards', 'wasps', 'swarm'],
    weak: ['imp', 'golem', 'reactor'],
  },
  raider: {
    role: 'Быстрый натиск по зданиям и башням',
    strong: ['pylon', 'reactor', 'crossbow', 'drill'],
    weak: ['swarm', 'duelist', 'interceptor', 'sniper'],
  },
  duelist: {
    role: 'Точечный танк-киллер: 300 урона за удар',
    strong: ['bulwark', 'golem', 'leviathan', 'raider'],
    weak: ['wasps', 'interceptor'],
  },
  pyromancer: {
    role: 'Сплэш-кастер: урон без контроля',
    strong: ['shards', 'wasps', 'swarm', 'archer'],
    weak: ['stalker', 'duelist', 'interceptor'],
  },
  colossus: {
    role: 'Наземная осада: рельсовая пушка с 180',
    strong: ['pylon', 'reactor', 'crossbow', 'drill'],
    weak: ['swarm', 'duelist', 'sniper', 'wasps'],
  },
  glitch: {
    role: 'Цифровой сбой: 0.7с оглушения и сброс захваченной цели',
    strong: ['sniper', 'colossus', 'crossbow', 'dreadnought'],
    weak: ['imp', 'golem', 'reactor'],
  },
};
