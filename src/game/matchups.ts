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
    role: 'Танк-приманка: идёт по зданиям и замедляет при гибели',
    strong: ['pylon', 'crossbow', 'reactor', 'golem'],
    weak: ['swarm', 'wasps', 'drake', 'shards'],
  },
  ram: {
    role: 'Осадный таран: ломает здания и выпускает штурмовиков',
    strong: ['pylon', 'crossbow', 'reactor', 'drill', 'archer'],
    weak: ['flak', 'valkyrie', 'pyromancer', 'crater', 'mortar', 'glitch', 'wasps', 'rocket'],
  },
  stormtroopers: {
    role: 'Отряд независимых наземных бойцов ближнего боя',
    strong: ['golem', 'leviathan', 'bulwark', 'pylon', 'crossbow', 'reactor', 'drill', 'archer', 'duelist'],
    weak: ['valkyrie', 'pyromancer', 'flak', 'mortar', 'crater', 'orb', 'rocket', 'wasps', 'log'],
  },
  crater: {
    role: 'Наземная бомбардировка по площади',
    strong: ['swarm', 'shards', 'bulwark', 'archer', 'pyromancer'],
    weak: ['wasps', 'interceptor', 'drake', 'dreadnought', 'golem', 'leviathan', 'orb', 'rocket', 'pylon'],
  },
  fang: {
    role: 'Наземная рельсовая турель',
    strong: ['bulwark', 'golem', 'leviathan', 'raider', 'duelist', 'archer', 'pyromancer'],
    weak: ['wasps', 'interceptor', 'drake', 'dreadnought', 'orb', 'rocket', 'glitch', 'pylon'],
  },
  desant: {
    role: 'Десант наземных дронов в выбранную точку',
    strong: ['archer', 'pyromancer', 'crossbow', 'reactor', 'pylon'],
    weak: ['flak', 'log', 'valkyrie', 'pyromancer', 'orb', 'pylon', 'cryomage'],
  },
  rocket: {
    role: 'Тяжёлый удар по площади с задержкой',
    strong: ['swarm', 'wasps', 'shards', 'duelist', 'archer', 'pyromancer', 'necromancer', 'crossbow', 'drill'],
    weak: ['golem', 'leviathan', 'colossus', 'bulwark', 'pylon', 'reactor'],
  },
  inferno: {
    role: 'Лучевая постройка с разгоном урона',
    strong: ['golem', 'leviathan', 'colossus', 'bulwark', 'raider', 'duelist'],
    weak: ['dreadnought', 'swarm', 'wasps', 'glitch', 'frost', 'orb'],
  },
  drake: {
    role: 'Летающий дракон с уроном по площади',
    strong: ['shards', 'swarm', 'wasps', 'fighter', 'bulwark'],
    weak: ['interceptor', 'pyromancer', 'pylon', 'archer'],
  },
  necromancer: {
    role: 'Призывает Осколков и воюет с дистанции',
    strong: ['bulwark', 'golem', 'raider', 'duelist', 'fighter'],
    weak: ['valkyrie', 'pyromancer', 'flak', 'stalker'],
  },
  fighter: {
    role: 'Линейный боец ближнего боя',
    strong: ['archer', 'swarm', 'imp'],
    weak: ['valkyrie', 'sniper', 'mortar'],
  },
  archer: {
    role: 'Стрелок по наземным и воздушным целям',
    strong: ['dreadnought', 'imp', 'swarm'],
    weak: ['bulwark', 'stalker', 'mortar'],
  },
  bulwark: {
    role: 'Танк-щитоносец, смягчает входящий урон',
    strong: ['swarm', 'archer', 'fighter'],
    weak: ['valkyrie', 'orb', 'leviathan'],
  },
  swarm: {
    role: 'Рой быстрых наземных бойцов',
    strong: ['mortar', 'sniper', 'golem', 'pylon'],
    weak: ['valkyrie', 'cryomage', 'orb'],
  },
  medic: {
    role: 'Поддержка: лечит раненых союзников',
    strong: ['fighter', 'bulwark', 'golem'],
    weak: ['sniper', 'stalker', 'orb'],
  },
  valkyrie: {
    role: 'Ближний бой с круговым уроном',
    strong: ['swarm', 'stalker', 'bulwark'],
    weak: ['sniper', 'mortar', 'interceptor'],
  },
  stalker: {
    role: 'Скрытный боец, нападает из невидимости',
    strong: ['archer', 'cryomage', 'sniper', 'mortar', 'medic'],
    weak: ['swarm', 'valkyrie', 'pylon', 'orb'],
  },
  cryomage: {
    role: 'Дальний бой по площади с замедлением',
    strong: ['fighter', 'leviathan', 'valkyrie'],
    weak: ['stalker', 'sniper', 'mortar'],
  },
  mortar: {
    role: 'Осадная артиллерия по наземным целям',
    strong: ['pylon', 'reactor', 'cryomage'],
    weak: ['swarm', 'interceptor', 'stalker', 'dreadnought'],
  },
  interceptor: {
    role: 'Летающий штурмовик по наземным и воздушным целям',
    strong: ['leviathan', 'fighter', 'golem'],
    weak: ['archer', 'pylon', 'sniper'],
  },
  sniper: {
    role: 'Дальний точечный выстрел по земле',
    strong: ['golem', 'leviathan', 'reactor'],
    weak: ['stalker', 'swarm', 'dreadnought'],
  },
  pylon: {
    role: 'Защитная турель по земле и воздуху',
    strong: ['interceptor', 'stalker', 'swarm'],
    weak: ['mortar', 'orb'],
  },
  golemite: {
    role: 'Небольшой осадный голем',
    strong: ['archer', 'pylon'],
    weak: ['valkyrie', 'swarm'],
  },
  golem: {
    role: 'Осадный танк, атакует только здания',
    strong: ['pylon', 'reactor'],
    weak: ['swarm', 'sniper', 'stalker'],
  },
  leviathan: {
    role: 'Амфибийный тяжёлый боец ближнего боя',
    strong: ['fighter', 'bulwark', 'valkyrie', 'golem'],
    weak: ['interceptor', 'sniper', 'mortar', 'frost'],
  },
  dreadnought: {
    role: 'Воздушная осада по зданиям',
    strong: ['pylon', 'reactor'],
    weak: ['archer', 'interceptor', 'sniper'],
  },
  drill: {
    role: 'Подземный бур с уроном по площади',
    strong: ['golem', 'pylon', 'reactor'],
    weak: ['dreadnought', 'interceptor', 'sniper'],
  },
  log: {
    role: 'Катящееся заклинание по наземным целям',
    strong: ['swarm', 'imp', 'stalker'],
    weak: ['dreadnought', 'interceptor', 'orb'],
  },
  crossbow: {
    role: 'Дальнобойная осадная турель по земле',
    strong: ['golem', 'pylon', 'reactor'],
    weak: ['dreadnought', 'orb', 'mortar'],
  },
  reactor: {
    role: 'Фабрика, производящая дронов',
    strong: [],
    weak: ['orb', 'mortar'],
  },
  imp: {
    role: 'Подрывник, взрывающийся при гибели',
    strong: ['pylon', 'reactor', 'swarm', 'medic'],
    weak: ['frost', 'archer', 'mortar'],
  },
  haste: {
    role: 'Ускоряет союзников в зоне действия',
    strong: ['golem', 'dreadnought', 'leviathan'],
    weak: ['orb', 'frost'],
  },
  frost: {
    role: 'Замораживает врагов и башни в области',
    strong: ['golem', 'dreadnought', 'leviathan', 'valkyrie'],
    weak: ['swarm', 'imp'],
  },
  orb: {
    role: 'Удар по площади с отбрасыванием',
    strong: ['swarm', 'bulwark', 'medic', 'stalker'],
    weak: ['interceptor', 'dreadnought'],
  },
  shards: {
    role: 'Рой мелких бойцов ближнего боя',
    strong: ['medic'],
    weak: ['log', 'valkyrie', 'flak', 'frost', 'pyromancer'],
  },
  wasps: {
    role: 'Воздушный рой по наземным и воздушным целям',
    strong: ['golem', 'bulwark', 'duelist', 'raider', 'leviathan', 'dreadnought', 'stalker'],
    weak: ['flak', 'frost', 'archer', 'pylon', 'cryomage'],
  },
  flak: {
    role: 'Удар по площади по земле и воздуху',
    strong: ['shards', 'wasps', 'swarm'],
    weak: ['imp', 'golem', 'reactor'],
  },
  raider: {
    role: 'Быстрый осадный наездник по зданиям',
    strong: ['pylon', 'reactor', 'crossbow', 'drill'],
    weak: ['swarm', 'duelist', 'interceptor', 'sniper'],
  },
  duelist: {
    role: 'Тяжёлый боец с мощными одиночными ударами',
    strong: ['bulwark', 'golem', 'leviathan', 'raider'],
    weak: ['wasps', 'interceptor'],
  },
  pyromancer: {
    role: 'Дальний бой с уроном по площади',
    strong: ['shards', 'wasps', 'swarm', 'archer'],
    weak: ['stalker', 'duelist', 'interceptor'],
  },
  colossus: {
    role: 'Осадный шагоход с дальней пушкой',
    strong: ['pylon', 'reactor', 'crossbow', 'drill'],
    weak: ['swarm', 'duelist', 'sniper', 'wasps'],
  },
  glitch: {
    role: 'Цифровой сбой: оглушает врагов и сбрасывает их цели',
    strong: ['sniper', 'colossus', 'crossbow', 'dreadnought'],
    weak: ['imp', 'golem', 'reactor'],
  },
};
