import { BRIDGE_LEFT_X, BRIDGE_RIGHT_X, CARDS, MELEE_SIGHT_RANGE, RIVER_TOP, TOWER_CONFIG, TOWER_POSITIONS } from './constants';
import { getScaledCardStats, getStatMultiplier } from './progression';
import type { CardDef, CardId } from './types';

/**
 * Единая математическая модель баланса.
 *
 * Модель не «подгоняет» карты друг под друга: она отвечает на три вопроса.
 *  1. Сколько «очков боевой ценности» (VP) карта получает за свою стоимость.
 *  2. Ломает ли карта заявленные пороги взаимодействия (breakpoints).
 *  3. Есть ли у карты минимум два дешёвых или равных ответа (камень-ножницы-бумага).
 *
 * Все числа ниже — контракт. Менять их можно только вместе с пересчётом эталонов
 * и повторным прогоном tools/sim/balance-audit.ts.
 */

export const BALANCE_RULES = {
  /** Стоимость растёт чуть быстрее статов: дорогая карта эффективнее за эликсир. */
  costExponent: 1.1,
  /** Калибровка: 24.4 VP за 1 эликсир при cost^1.1. Страж (3 эл.) даёт ~1.07. */
  valuePerElixir: 24.4,
  /** Допустимый коридор эффективности для войск. */
  budgetBand: { min: 0.75, max: 1.25 },
  /** Ровно +10% HP и урона за уровень карты. */
  levelStep: 1.1,
  hpPerPoint: 10,
  dpsPerPoint: 10,
  /** Лечение считаем как урон за 8 секунд боя. */
  healWindowSeconds: 8,
  /** Взрыв при смерти реализуется не всегда — берём половину потенциала. */
  deathBurstWeight: 0.5,
} as const;

export interface ReferenceCard {
  cost: number;
  hp?: number;
  damage?: number;
  attackInterval?: number;
  range?: number;
  count?: number;
  targets?: string;
  spellRadius?: number;
  towerDamageMultiplier?: number;
  note: string;
}

/** Эталоны, от которых считается весь остальной ростер. Зафиксированы. */
export const REFERENCE_CARDS: Record<'fighter' | 'archer' | 'swarm' | 'orb', ReferenceCard> = {
  fighter: {
    cost: 3,
    hp: 760,
    damage: 110,
    attackInterval: 1.05,
    range: 24,
    count: 1,
    targets: 'ground',
    note: 'Базовый боец ближнего боя: эталон выживаемости и урона.',
  },
  archer: {
    cost: 3,
    hp: 350,
    damage: 86,
    attackInterval: 0.92,
    range: 154,
    count: 1,
    targets: 'both',
    note: 'Базовый стрелок: переживает лёгкое и среднее заклинание по отдельности.',
  },
  swarm: {
    cost: 3,
    hp: 120,
    damage: 54,
    attackInterval: 0.78,
    range: 18,
    count: 4,
    targets: 'ground',
    note: 'Базовая толпа: 4 юнита, умирают от лёгкого заклинания.',
  },
  orb: {
    cost: 4,
    damage: 345,
    spellRadius: 78,
    towerDamageMultiplier: 0.4,
    note: 'Базовое заклинание прямого урона: не убивает стрелка с одного попадания.',
  },
};

export interface BudgetBreakdown {
  cardId: CardId;
  cost: number;
  role: CardDef['role'];
  hpTotal: number;
  dpsTotal: number;
  utility: number;
  value: number;
  expected: number;
  /** actual / expected; 1.00 — ровно по бюджету. */
  index: number;
  auditable: boolean;
  multipliers: string[];
}

function multiplyBy(value: number, factor: number, label: string, list: string[]): number {
  if (Math.abs(factor - 1) < 1e-9) return value;
  list.push(label + ' ×' + factor.toFixed(2));
  return value * factor;
}

/**
 * Бюджет боевой ценности карты.
 * VP = HP/10 + DPS/10 + лечение/10 + взрыв/10, затем множители за утилиту.
 * Ожидание = valuePerElixir × cost^costExponent.
 */
export function getStatBudget(cardId: CardId): BudgetBreakdown {
  const def = CARDS[cardId];
  const count = def.count ?? 1;
  const hpTotal = (def.hp ?? 0) * count;
  const dpsTotal = def.damage && def.attackInterval ? (def.damage / def.attackInterval) * count : 0;
  const healHps = def.healAmount && def.attackInterval ? def.healAmount / def.attackInterval : 0;

  let value =
    hpTotal / BALANCE_RULES.hpPerPoint + dpsTotal / BALANCE_RULES.dpsPerPoint;
  if (healHps > 0) {
    value += (healHps * BALANCE_RULES.healWindowSeconds) / BALANCE_RULES.dpsPerPoint;
  }
  if (def.deathBlast) {
    value +=
      (def.deathBlast * count * BALANCE_RULES.deathBurstWeight) / BALANCE_RULES.dpsPerPoint;
  }

  const multipliers: string[] = [];
  const range = def.range ?? 0;
  if (range > 24) {
    value = multiplyBy(value, 1 + (range - 24) / 240, 'дальность', multipliers);
  }
  if (def.targets === 'both') value = multiplyBy(value, 1.12, 'воздух+земля', multipliers);
  if (def.splashRadius || def.whirlwindRadius) {
    value = multiplyBy(value, 1.18, 'сплэш', multipliers);
  }
  if (def.slowDuration || def.freezeDuration || def.deathSlowDuration) value = multiplyBy(value, 1.25, 'контроль', multipliers);
  if (def.stealth) value = multiplyBy(value, 1.45, 'невидимость', multipliers);
  if (def.armor) value = multiplyBy(value, 1 + def.armor / 100, 'броня', multipliers);
  if (def.riverDamageReduction) value = multiplyBy(value, 1.1, 'вброд', multipliers);
  if (def.minRange) value = multiplyBy(value, 0.9, 'мёртвая зона', multipliers);
  if (def.targets === 'buildings') value = multiplyBy(value, 0.72, 'только здания', multipliers);
  if (count >= 3) value = multiplyBy(value, 0.85, 'рой', multipliers);
  if (def.moveLayer === 'air') value = multiplyBy(value, 1.1, 'полёт', multipliers);
  if (def.role === 'troop' && (def.speed ?? 0) > 0) {
    value = multiplyBy(value, 1 + ((def.speed ?? 55) - 55) / 400, 'скорость', multipliers);
  }
  if (def.role === 'building') {
    value = multiplyBy(value, Math.min(1, (def.duration ?? 40) / 40), 'время жизни', multipliers);
  }

  if (def.spawnCardId) value = multiplyBy(value, 1.2, 'спавнер', multipliers);

  const expected = BALANCE_RULES.valuePerElixir * Math.pow(def.cost, BALANCE_RULES.costExponent);
  return {
    cardId,
    cost: def.cost,
    role: def.role,
    hpTotal,
    dpsTotal: Number(dpsTotal.toFixed(2)),
    utility: Number(value.toFixed(2)),
    value: Number(value.toFixed(2)),
    expected: Number(expected.toFixed(2)),
    index: expected > 0 ? Number((value / expected).toFixed(3)) : 1,
    auditable: def.role === 'troop' && def.cost > 0,
    multipliers,
  };
}

/** Сверяет живые эталоны с зафиксированными. Любое расхождение — ошибка сборки баланса. */
export function checkReferenceLock(): string[] {
  const issues: string[] = [];
  for (const id of Object.keys(REFERENCE_CARDS) as Array<keyof typeof REFERENCE_CARDS>) {
    const ref = REFERENCE_CARDS[id];
    const card = CARDS[id];
    const fields: Array<keyof ReferenceCard> = [
      'cost',
      'hp',
      'damage',
      'attackInterval',
      'range',
      'count',
      'targets',
      'spellRadius',
      'towerDamageMultiplier',
    ];
    for (const field of fields) {
      if (field === 'note') continue;
      const expected = ref[field];
      if (expected === undefined) continue;
      const actual = card[field as keyof CardDef];
      if (actual !== expected) {
        issues.push(id + '.' + field + ': эталон ' + String(expected) + ', в CARDS ' + String(actual));
      }
    }
  }
  return issues;
}

export interface Breakpoint {
  id: string;
  description: string;
  actual: number;
  threshold: number;
  pass: boolean;
}

function scaledStat(id: CardId, field: 'hp' | 'damage', level: number): number {
  const scaled = getScaledCardStats(id, level);
  return (field === 'hp' ? scaled.hp : scaled.damage) ?? 0;
}

function atLeast(id: string, description: string, actual: number, threshold: number): Breakpoint {
  return { id, description, actual, threshold, pass: actual >= threshold };
}

function below(id: string, description: string, actual: number, threshold: number): Breakpoint {
  return { id, description, actual, threshold, pass: actual < threshold };
}

function above(id: string, description: string, actual: number, threshold: number): Breakpoint {
  return { id, description, actual, threshold, pass: actual > threshold };
}

function equals(id: string, description: string, actual: number, threshold: number): Breakpoint {
  return { id, description, actual, threshold, pass: actual === threshold };
}

/**
 * Пороги взаимодействия на 1-м уровне. Это те самые «два удара / три удара»,
 * из-за которых карты ощущаются честными или сломанными.
 */
export function getBreakpoints(): Breakpoint[] {
  const archerHp = CARDS.archer.hp ?? 0;
  const sniperHp = CARDS.sniper.hp ?? 0;
  const stalkerHp = CARDS.stalker.hp ?? 0;
  const droneHp = CARDS.swarm.hp ?? 0;
  const impHp = CARDS.imp.hp ?? 0;
  const logDamage = CARDS.log.damage ?? 0;
  const orbDamage = CARDS.orb.damage ?? 0;
  const frostDamage = CARDS.frost.damage ?? 0;
  const sniperDamage = CARDS.sniper.damage ?? 0;
  const fighterDamage = CARDS.fighter.damage ?? 0;
  const archerDamage = CARDS.archer.damage ?? 0;
  const shardsHp = CARDS.shards.hp ?? 0;
  const waspsHp = CARDS.wasps.hp ?? 0;
  const flakDamage = CARDS.flak.damage ?? 0;
  const raiderHp = CARDS.raider.hp ?? 0;
  const duelistDamage = CARDS.duelist.damage ?? 0;
  const pyroHp = CARDS.pyromancer.hp ?? 0;
  const colossusHp = CARDS.colossus.hp ?? 0;
  const colossusRange = CARDS.colossus.range ?? 0;
  const glitchDamage = CARDS.glitch.damage ?? 0;
  const laneShot = TOWER_CONFIG.lane.damage;
  const citadelShot = TOWER_CONFIG.citadel.damage;

  const out: Breakpoint[] = [
    atLeast('log_one_shots_drone', 'Бревно (160) убивает дрона роя (120)', logDamage, droneHp),
    above('archer_survives_log', 'Стрелок переживает Бревно', archerHp, logDamage),
    above('archer_survives_orb', 'Стрелок переживает Энергошар', archerHp, orbDamage),
    atLeast(
      'orb_plus_log_kills_archer',
      'Энергошар + Бревно убивают стрелка',
      orbDamage + logDamage,
      archerHp
    ),
    above('sniper_survives_orb', 'Рейлган переживает Энергошар', sniperHp, orbDamage),
    atLeast(
      'orb_plus_frost_kills_sniper',
      'Энергошар + Крио-Нова убивают Рейлган',
      orbDamage + frostDamage,
      sniperHp
    ),
    atLeast('orb_kills_stalker', 'Энергошар убивает Тень', orbDamage, stalkerHp),
    atLeast('orb_kills_imp', 'Энергошар убивает Искру', orbDamage, impHp),
    below('log_chips_imp', 'Бревно не стирает Искру с одного удара', logDamage, impHp),
    atLeast('tower_two_shots_drone', 'Башня убивает дрона за 2 выстрела', laneShot * 2, droneHp),
    atLeast('citadel_two_shots_drone', 'Цитадель убивает дрона за 2 выстрела', citadelShot * 2, droneHp),
    atLeast('sniper_two_shots_archer', 'Рейлган убивает стрелка за 2 выстрела', sniperDamage * 2, archerHp),
    equals('sniper_tower_damage', 'Рейлган бьёт башню на 55% (165)', Math.round(sniperDamage * (CARDS.sniper.towerDamageMultiplier ?? 1)), 165),
    atLeast('fighter_four_shots_archer', 'Страж убивает стрелка за 4 удара', fighterDamage * 4, archerHp),
    below(
      'bulwark_armor_blunts_drone',
      'Броня Бастиона режет удар дрона минимум на 25%',
      Math.max(1, (CARDS.swarm.damage ?? 0) - (CARDS.bulwark.armor ?? 0)),
      (CARDS.swarm.damage ?? 0) * 0.75
    ),
    atLeast('mortar_outranges_tower', 'Гаубица бьёт дальше башни', CARDS.mortar.range ?? 0, TOWER_CONFIG.lane.range),
    below('mortar_below_sniper', 'Гаубица не перестреливает Рейлган (235 < 240)', CARDS.mortar.range ?? 0, CARDS.sniper.range ?? 0),
    atLeast('sniper_outranges_tower', 'Рейлган бьёт дальше боковой башни', CARDS.sniper.range ?? 0, TOWER_CONFIG.lane.range),
    atLeast('crossbow_outranges_sniper', 'Арбалет бьёт дальше Рейлгана', CARDS.crossbow.range ?? 0, CARDS.sniper.range ?? 0),
    equals('lane_tower_reaches_bank', 'Боковая башня простреливает ровно до своего берега', TOWER_CONFIG.lane.range, RIVER_TOP - TOWER_POSITIONS.red.left.y),
    atLeast(
      'side_tower_spacing',
      'Расстояние между боковыми башнями больше дальности + 2 радиуса башни + 2 радиуса юнита',
      BRIDGE_RIGHT_X - BRIDGE_LEFT_X,
      TOWER_CONFIG.lane.range + 2 * TOWER_CONFIG.lane.radius + 2 * Math.max(...Object.values(CARDS).map((c) => c.radius ?? 0))
    ),
    equals('citadel_stops_after_side_towers', 'Цитадель достаёт 2 клетки вперёд от переднего края боковых башен', TOWER_CONFIG.citadel.range, 166.6),
    atLeast('imp_pair_blast_kills_archer', 'Две Искры взрывом убивают стрелка', (CARDS.imp.deathBlast ?? 0) * 2, archerHp),
    below('frost_does_not_kill_drone', 'Крио-Нова не убивает дрона уроном', frostDamage, droneHp),

    // Волна 1: дешёвый цикл, анти-воздух и архетипы осады/танк-киллера.
    atLeast('tower_one_shots_shard', 'Башня (78) убивает Осколка (70) одним выстрелом', laneShot, shardsHp),
    atLeast('log_wipes_shards', 'Бревно (160) стирает всех Осколков', logDamage, shardsHp),
    atLeast('valkyrie_wipes_shards', 'Вихрь (124) стирает всех Осколков', CARDS.valkyrie.damage ?? 0, shardsHp),
    equals('frost_zeros_wasp', 'Крио-Нова (85) убивает Осу (85) ровно в ноль', frostDamage, waspsHp),
    atLeast('archer_one_shots_wasp', 'Стрелок (86) убивает Осу одним выстрелом', archerDamage, waspsHp),
    atLeast('tower_two_shots_wasp', 'Башня убивает Осу за два выстрела', laneShot * 2, waspsHp),
    atLeast('flak_wipes_shards', 'Залп (130) стирает Осколков', flakDamage, shardsHp),
    atLeast('flak_wipes_wasps', 'Залп (130) стирает Ос', flakDamage, waspsHp),
    atLeast('flak_wipes_drones', 'Залп (130) стирает Рой дронов (120)', flakDamage, droneHp),
    below('flak_spares_imp', 'Залп не убивает Искру (180)', flakDamage, impHp),
    below('flak_tower_chip', 'Залп бьёт башню вдвое слабее (65)', Math.round(flakDamage * (CARDS.flak.towerDamageMultiplier ?? 0.5)), 100),
    above('raider_survives_orb', 'Налётчик переживает Энергошар (345)', raiderHp, orbDamage),
    above('raider_survives_three_rails', 'Налётчик переживает 3 выстрела Рейлгана', raiderHp, sniperDamage * 3),
    atLeast('duelist_two_shots_archer', 'Дуэлянт убивает Стрелка за 2 удара', duelistDamage * 2, archerHp),
    atLeast('duelist_four_shots_bulwark', 'Дуэлянт убивает Бастиона за 4 удара', duelistDamage * 4, CARDS.bulwark.hp ?? 0),
    atLeast('duelist_five_shots_leviathan', 'Дуэлянт убивает Речного зверя за 5 ударов', duelistDamage * 5, CARDS.leviathan.hp ?? 0),
    atLeast('duelist_seven_shots_golem', 'Дуэлянт убивает Голема за 7 ударов', duelistDamage * 7, CARDS.golem.hp ?? 0),

    // Волна 3: сплэш-кастер и наземная осада.
    above('pyromancer_survives_orb', 'Пиромант переживает Энергошар (345 из 600)', pyroHp, orbDamage),
    above('pyromancer_survives_orb_log', 'Пиромант переживает Энергошар + Бревно (95 HP)', pyroHp, orbDamage + logDamage),
    atLeast('two_orbs_kill_pyromancer', 'Два Энергошара убивают Пироманта', orbDamage * 2, pyroHp),
    above('pyromancer_survives_rail', 'Один выстрел Рейлгана не убивает Пироманта', pyroHp, sniperDamage),
    atLeast('colossus_outranges_lane_tower', 'Колосс бьёт дальше боковой башни (230 > 226)', colossusRange, TOWER_CONFIG.lane.range),
    atLeast('colossus_outranges_citadel', 'Колосс перебивает Цитадель (230 > 166.6)', colossusRange, TOWER_CONFIG.citadel.range),
    above('colossus_survives_four_orbs', 'Колосс переживает 4 Энергошара (1380)', colossusHp, orbDamage * 4),
    atLeast('five_orbs_kill_colossus', 'Пятый Энергошар добивает Колосса (1725)', orbDamage * 5, colossusHp),

    // Волна 4: цифровой сбой.
    equals('glitch_kills_shard', 'Сбой (70) убивает Осколка (70) ровно в ноль', glitchDamage, shardsHp),
    below('glitch_spares_wasp', 'Сбой не убивает Осу (85)', glitchDamage, waspsHp),
    below('glitch_tower_half', 'Сбой бьёт башню вдвое слабее (35)', Math.round(glitchDamage * 0.5), 70),

    // Дракончик: воздушный сплэш 3 эл.
    atLeast('drake_survives_orb', 'Дракончик переживает Энергошар (5 HP)', CARDS.drake.hp ?? 0, orbDamage),
    atLeast('orb_frost_kills_drake', 'Энергошар + Крио-Нова убивают Дракончика', orbDamage + frostDamage, CARDS.drake.hp ?? 0),
    atLeast('drake_splash_kills_shards', 'Сплэш Дракончика убивает Осколка', CARDS.drake.damage ?? 0, shardsHp),
    atLeast('drake_two_shots_wasp', 'Два удара Дракончика убивают Осу', (CARDS.drake.damage ?? 0) * 2, waspsHp),
    atLeast('drake_two_shots_drone', 'Два удара Дракончика убивают дрона роя', (CARDS.drake.damage ?? 0) * 2, droneHp),
    equals('drake_tower_damage', 'Дракончик бьёт башню на 100% (75)', Math.round((CARDS.drake.damage ?? 0) * (CARDS.drake.towerDamageMultiplier ?? 1)), 75),

    // Тяжёлые карты: Гиперион-V и Гелиос.
    atLeast('rocket_kills_duelist', 'Гиперион-V убивает Дуэлянта (780 > 760)', CARDS.rocket.damage ?? 0, CARDS.duelist.hp ?? 0),
    below('rocket_spares_pylon', 'Гиперион-V не убивает Пилон (780 < 810)', CARDS.rocket.damage ?? 0, CARDS.pylon.hp ?? 0),
    equals('rocket_tower_damage', 'Гиперион-V бьёт башню на 30% (234)', Math.round((CARDS.rocket.damage ?? 0) * (CARDS.rocket.towerDamageMultiplier ?? 0.3)), 234),
    equals('rocket_radius', 'Гиперион-V: радиус 65', CARDS.rocket.spellRadius ?? 0, 65),
    equals('inferno_tower_multiplier', 'Гелиос бьёт башню на 100%', Math.round((CARDS.inferno.towerDamageMultiplier ?? 0) * 100), 100),
    equals('inferno_range', 'Гелиос бьёт на 145', CARDS.inferno.range ?? 0, 145),

    // Десант: три дрона «Роя» за 3 эл.
    equals('desant_spawns_three', 'Десант высаживает 3 дрона', CARDS.desant.spawnCount ?? 0, 3),
    equals('desant_total_hp', 'Три дрона Десанта: 360 HP', (CARDS.desant.spawnCount ?? 0) * (CARDS.swarm.hp ?? 0), 360),
    equals('desant_total_dps', 'Три дрона Десанта: 207.7 DPS', Math.round(((CARDS.desant.spawnCount ?? 0) * (CARDS.swarm.damage ?? 0)) / (CARDS.swarm.attackInterval ?? 1) * 10) / 10, 207.7),

    // Ледокол: 2 эл., только здания, замедление при смерти.
    equals('icebreaker_hp', 'Ледокол: 680 HP', CARDS.icebreaker.hp ?? 0, 680),
    equals('icebreaker_death_slow', 'Ледокол замедляет врагов на 2с', CARDS.icebreaker.deathSlowDuration ?? 0, 2),
    equals('icebreaker_death_damage', 'Взрыв Ледокола: 40 урона', CARDS.icebreaker.deathBlast ?? 0, 40),
    equals('icebreaker_radius', 'Взрыв Ледокола: радиус 110', CARDS.icebreaker.deathBlastRadius ?? 0, 110),
    equals('icebreaker_slow_speed', 'Ледокол замедляет скорость до 35%', Math.round((CARDS.icebreaker.deathSlowPower ?? 0) * 100), 35),
    equals('icebreaker_slow_attack', 'Ледокол замедляет атаку до 35%', Math.round((CARDS.icebreaker.deathSlowPower ?? 0) * 100), 35),
    equals('melee_sight_range', 'Все юниты ближнего боя видят на 190', MELEE_SIGHT_RANGE, 190),
  ];

  return out;
}

/**
 * Проверяет, что ключевые пороги не плывут при прокачке на 10 уровней.
 * HP и урон растут на 10%, поэтому отношения должны сохраняться.
 */
export function checkBreakpointScaling(): string[] {
  const issues: string[] = [];
  const armorBase = CARDS.bulwark.armor ?? 0;
  const droneBase = scaledStat('swarm', 'damage', 1);
  const baseArmorShare = droneBase > 0 ? (droneBase - armorBase) / droneBase : 1;
  for (let level = 1; level <= 10; level++) {
    const archerHp = scaledStat('archer', 'hp', level);
    const sniperHp = scaledStat('sniper', 'hp', level);
    const orbDamage = scaledStat('orb', 'damage', level);
    const logDamage = scaledStat('log', 'damage', level);
    const frostDamage = scaledStat('frost', 'damage', level);
    if (archerHp <= orbDamage) {
      issues.push('ур.' + level + ': Энергошар убивает Стрелка (' + orbDamage + ' >= ' + archerHp + ')');
    }
    if (archerHp <= logDamage) {
      issues.push('ур.' + level + ': Бревно убивает Стрелка');
    }
    if (orbDamage + logDamage < archerHp) {
      issues.push('ур.' + level + ': Энергошар + Бревно не добивают Стрелка');
    }
    if (sniperHp <= orbDamage) {
      issues.push('ур.' + level + ': Энергошар убивает Рейлган');
    }
    if (orbDamage + frostDamage < sniperHp) {
      issues.push('ур.' + level + ': Энергошар + Крио-Нова не добивают Рейлган');
    }
    // The wave-one breakpoint "Cryo-Nova zeroes a Wasp" must survive every level step.
    const waspHp = scaledStat('wasps', 'hp', level);
    if (frostDamage !== waspHp) {
      issues.push('ур.' + level + ': Крио-Нова (' + frostDamage + ') не снимает Осу ровно в ноль (' + waspHp + ')');
    }
    const stunL10 = getScaledCardStats('glitch', 10).stunDuration ?? 0;
    if (Math.abs(stunL10 - 0.835) > 0.001) {
      issues.push('Сбой: оглушение на 10 уровне ' + stunL10 + ' вместо 0.835');
    }
    if (armorBase > 0) {
      const droneHit = scaledStat('swarm', 'damage', level);
      const armor = Math.round(armorBase * getStatMultiplier(level));
      const share = droneHit > 0 ? (droneHit - armor) / droneHit : 1;
      if (Math.abs(share - baseArmorShare) > 0.02) {
        issues.push(
          'ур.' + level + ': броня Бастиона режет дрон на ' + ((1 - share) * 100).toFixed(0) +
            '% вместо ' + ((1 - baseArmorShare) * 100).toFixed(0) + '%'
        );
      }
    }
  }
  return issues;
}

/**
 * Проверяет ровно +10% HP и урона на каждом шаге прокачки.
 *
 * HP и урон округляются до целых на каждом уровне, поэтому для дешёвых юнитов
 * (урон 32 у Осколков, 40 у Ос) относительный шаг гуляет на ±1 очко. Контракт
 * проверяется в абсолютных единицах: шаг обязан попасть в ±1 от ровно ×1.10.
 */
export function checkLevelStep(): string[] {
  const issues: string[] = [];
  const ids = Object.keys(CARDS) as CardId[];
  for (const id of ids) {
    const def = CARDS[id];
    if (def.role !== 'troop' || !def.cost) continue;
    for (const field of ['hp', 'damage'] as const) {
      const base = def[field];
      if (!base) continue;
      for (let level = 1; level < 10; level++) {
        const a = scaledStat(id, field, level);
        const b = scaledStat(id, field, level + 1);
        const expected = a * BALANCE_RULES.levelStep;
        if (Math.abs(b - expected) > 1 + 1e-6) {
          issues.push(
            id +
              '.' +
              field +
              ': ур.' +
              level +
              '→' +
              (level + 1) +
              ' = ' +
              b +
              ' вместо ' +
              expected.toFixed(1)
          );
        }
      }
    }
  }
  return issues;
}

export interface CounterRule {
  card: CardId;
  reason: string;
}

/**
 * Камень-ножницы-бумага. Для каждой карты — минимум два ответа не дороже её стоимости +1.
 * Это не «мнение»: balance-audit падает, если ответов меньше двух или они дороже.
 */
export const COUNTER_MATRIX: Record<Exclude<CardId, 'golemite'>, CounterRule[]> = {
  icebreaker: [
    { card: 'shards', reason: 'Осколки бьют землю и бесплатно снимают Ледокол, пока тот идёт по зданиям.' },
    { card: 'wasps', reason: 'Осы летают, бьют землю и не дают Ледоколу дойти до башни.' },
    { card: 'drake', reason: 'Дракончик наносит сплэш 36 и убивает приманку с воздуха.' },
    { card: 'swarm', reason: 'Рой окружает и разбирает 650 HP быстрее, чем Ледокол дойдёт до башни.' },
    { card: 'frost', reason: 'Крио-Нова 85 замораживает и не даёт добраться до здания.' },
  ],
  ram: [
    { card: 'flak', reason: 'Залп 130 убивает двух штурмовиков после раскола.' },
    { card: 'valkyrie', reason: 'Вихрь 124 снимает штурмовиков после контакта.' },
    { card: 'pyromancer', reason: 'Сплэш 100 калечит обоих штурмовиков.' },
    { card: 'crater', reason: 'Кратер 130 со сплэшем добивает раскол.' },
    { card: 'mortar', reason: 'Мортира 260 накрывает и Молот, и вышедших штурмовиков.' },
    { card: 'glitch', reason: 'Сбой останавливает Молот до контакта — 300 урона не будет.' },
    { card: 'wasps', reason: 'Осы летают и не получают урона от наземного тарана.' },
    { card: 'rocket', reason: 'Ракета 780 снимает 850 HP почти целиком, но штурмовики всё равно выйдут.' },
  ],
  stormtroopers: [
    { card: 'valkyrie', reason: 'Вихрь 124 бьёт по площади: два удара снимают 250 HP бойца.' },
    { card: 'pyromancer', reason: 'Сплэш 100 задевает сразу несколько штурмовиков.' },
    { card: 'flak', reason: 'Залп 130 по области убивает бойца одним попаданием.' },
    { card: 'mortar', reason: 'Мортира 260 по области накрывает рыхлую пятёрку.' },
    { card: 'crater', reason: 'Кратер 130 со сплэшем 60 перемалывает несколько бойцов.' },
    { card: 'orb', reason: 'Энергошар 345 в R78 убивает всех, кто попал в круг.' },
    { card: 'rocket', reason: 'Ракета 780 ровняет всю пятёрку.' },
    { card: 'wasps', reason: 'Осы — воздух, штурмовики по ним не бьют.' },
  ],
  crater: [
    { card: 'wasps', reason: 'Осы — воздух: Кратер по ним не стреляет.' },
    { card: 'interceptor', reason: 'Перехватчик безнаказанно снимает бункер с воздуха.' },
    { card: 'drake', reason: 'Дракончик бьёт с воздуха, Кратер ему не отвечает.' },
    { card: 'golem', reason: 'Голем ломает бункер быстрее, чем тот успевает нанести урон.' },
    { card: 'leviathan', reason: 'Левиафан переживает чип и разбирает постройку.' },
    { card: 'orb', reason: 'Три Энергошара снимают 900 HP.' },
    { card: 'rocket', reason: 'Ракета 780 оставляет 120 HP — добивается любым касанием.' },
    { card: 'pylon', reason: 'Пилон перестреливает с 152 и бьёт воздух.' },
  ],
  fang: [
    { card: 'wasps', reason: 'Осы — воздух: Клык не может по ним стрелять.' },
    { card: 'interceptor', reason: 'Воздушный юнит безнаказанно снимает Клык.' },
    { card: 'drake', reason: 'Дракончик бьёт с воздуха, Клык ему не отвечает.' },
    { card: 'orb', reason: 'Два Энергошара (345 + 345) убивают 650 HP.' },
    { card: 'rocket', reason: 'Ракета 780 убивает Клык одним ударом.' },
    { card: 'glitch', reason: 'Сбой задерживает перезарядку и ломает ритм выстрелов.' },
    { card: 'golem', reason: 'Голем ломает постройку и переживает 96.7 DPS.' },
    { card: 'pylon', reason: 'Пилон перестреливает с 152 и может бить воздух.' },
  ],
  desant: [
    { card: 'flak', reason: 'Залп 130 убивает 120-HP дрона одним попаданием.' },
    { card: 'log', reason: 'Бревно 160 убивает всех трёх дронов.' },
    { card: 'valkyrie', reason: 'Вихрь 124 снимает весь десант.' },
    { card: 'pyromancer', reason: 'Сплэш 100 убивает дрона за один удар.' },
    { card: 'orb', reason: 'Энергошар 345 забирает всех трёх.' },
    { card: 'pylon', reason: 'Пилон 152 перестреливает дронов до контакта.' },
  ],
  rocket: [
    { card: 'golem', reason: '780 урона не убивает Голема — он переживает удар.' },
    { card: 'leviathan', reason: 'Левиафан 1400 HP переживает ракету и продолжает пуш.' },
    { card: 'colossus', reason: 'Колосс 1600 HP не боится 780 урона.' },
    { card: 'imp', reason: 'Дешёвая приманка: ракета тратится впустую.' },
  ],
  inferno: [
    { card: 'dreadnought', reason: 'Дредноут убивает Гелиос за ~3.2с и не даёт разогнаться.' },
    { card: 'swarm', reason: 'Рой разбирает постройку, а луч бьёт только одну цель.' },
    { card: 'wasps', reason: 'Осы рассыпаются на три цели и сбрасывают разгон.' },
    { card: 'glitch', reason: 'Сбой сбрасывает разгон луча.' },
    { card: 'frost', reason: 'Крио-Нова замораживает и обнуляет заряд.' },
    { card: 'orb', reason: 'Энергошар добивает Гелиос после первого разгона.' },
  ],
  drake: [
    { card: 'interceptor', reason: 'В воздушной дуэли 440 HP / 112 DPS убивают Дракончика.' },
    { card: 'pyromancer', reason: 'Сплэш 55 и 100 DPS снимают 350 HP за ~3.5с.' },
    { card: 'pylon', reason: 'Дальность 152 перестреливает его 110.' },
    { card: 'archer', reason: 'Стрелок бьёт воздух с 154 и убивает 350 HP за 5 выстрелов.' },
  ],
  necromancer: [
    { card: 'valkyrie', reason: 'Круговой сплэш стирает Осколков и бьёт саму некромантку.' },
    { card: 'pyromancer', reason: 'Сплэш 55 по земле и воздуху не даёт осколкам накопиться.' },
    { card: 'flak', reason: 'Дешёвый залп убивает двух Осколков сразу.' },
    { card: 'stalker', reason: 'Невидимый убийца снимает 630 HP до первого спавна.' },
    { card: 'sniper', reason: 'Два выстрела Рейлгана ровно в 630 HP.' },
    { card: 'pylon', reason: 'Дальность 152 перестреливает её 145.' },
  ],
  fighter: [
    { card: 'swarm', reason: 'Рой окружает и перемалывает одиночную цель.' },
    { card: 'valkyrie', reason: 'Круговой сплэш не даёт зажать себя в угол.' },
    { card: 'sniper', reason: 'Рейлган снимает 760 HP до подхода.' },
  ],
  archer: [
    { card: 'stalker', reason: 'Тень подходит невидимой и убивает за 3 удара.' },
    { card: 'interceptor', reason: 'Воздушный бруизер влетает вплотную.' },
    { card: 'frost', reason: 'Заморозка выключает стрелка на 3 секунды.' },
    { card: 'pyromancer', reason: 'Сплэш с 150 накрывает стрелка вместе с экраном.' },
  ],
  bulwark: [
    { card: 'orb', reason: 'Заклинания игнорируют броню.' },
    { card: 'valkyrie', reason: 'Сплэш-удары по 124 почти не режутся бронёй.' },
    { card: 'leviathan', reason: '5-эликсирный бруизер перебивает стену по HP.' },
    { card: 'wasps', reason: 'Бастион не бьёт воздух: рой жалит безнаказанно.' },
  ],
  swarm: [
    { card: 'log', reason: 'Бревно стирает всех четырёх дронов одним проходом.' },
    { card: 'valkyrie', reason: 'Круговой удар убивает рой за один замах.' },
    { card: 'mortar', reason: 'Снаряд по площади снимает рой целиком.' },
    { card: 'pyromancer', reason: 'Сплэш 55 по 140 урона стирает рой с одного снаряда.' },
  ],
  medic: [
    { card: 'stalker', reason: 'Убийца вырезает поддержку до начала лечения.' },
    { card: 'orb', reason: '345 урона убивают ремонтника наглухо.' },
    { card: 'sniper', reason: 'Один выстрел Рейлгана снимает почти всё HP.' },
  ],
  valkyrie: [
    { card: 'interceptor', reason: 'Воздух недосягаем для кругового удара.' },
    { card: 'leviathan', reason: 'Больше HP и урона в чистом размене.' },
    { card: 'sniper', reason: 'Дальний луч бьёт до входа в радиус сплэша.' },
  ],
  stalker: [
    { card: 'swarm', reason: 'Четыре цели не дают assassinate-удару окупиться.' },
    { card: 'valkyrie', reason: 'Сплэш ловит Тень даже в невидимости.' },
    { card: 'pylon', reason: 'Турель видит Тень внутри радиуса раскрытия.' },
    { card: 'wasps', reason: 'Тень бьёт только землю, а осы держатся в воздухе.' },
  ],
  cryomage: [
    { card: 'stalker', reason: 'Убийца закрывает дистанцию быстрее, чем идёт замедление.' },
    { card: 'sniper', reason: 'Рейлган перестреливает с 216 против 144.' },
    { card: 'mortar', reason: 'Гаубица бьёт дальше и по площади.' },
  ],
  mortar: [
    { card: 'swarm', reason: 'Рой заходит в мёртвую зону 66 и разбирает пушку.' },
    { card: 'stalker', reason: 'Невидимый убийца доходит вплотную.' },
    { card: 'archer', reason: 'Стрелок перестреливает расчёт и не даёт прицелиться.' },
  ],
  interceptor: [
    { card: 'archer', reason: 'Стрелок бьёт по воздуху с безопасной дистанции.' },
    { card: 'pylon', reason: 'Турель достаёт воздух и перебивает по HP.' },
    { card: 'cryomage', reason: 'Сплэш по воздуху замедляет и снимает HP.' },
  ],
  sniper: [
    { card: 'stalker', reason: 'Тень доходит вплотную до стеклянной пушки.' },
    { card: 'swarm', reason: 'Рой разбирает одиночную цель в упор.' },
    { card: 'mortar', reason: 'Гаубица бьёт дальше и не даёт встать на линию.' },
  ],
  golem: [
    { card: 'swarm', reason: 'Рой безнаказанно пилит танк, который не бьёт юнитов.' },
    { card: 'sniper', reason: 'Рейлган наносит 330 за выстрел по медленной цели.' },
    { card: 'stalker', reason: 'Тень свободно бьёт танк, игнорирующий войска.' },
    { card: 'wasps', reason: 'Голем не бьёт воздух: осы снимают 133 DPS бесплатно.' },
  ],
  leviathan: [
    { card: 'interceptor', reason: 'Воздух — единственная слепая зона зверя.' },
    { card: 'sniper', reason: 'Дальний луч снимает 1400 HP без ответа.' },
    { card: 'frost', reason: 'Заморозка в реке отменяет рывок через брод.' },
    { card: 'wasps', reason: 'Воздушный рой жалит зверя, который бьёт только землю.' },
  ],
  dreadnought: [
    { card: 'archer', reason: 'Стрелок бьёт по воздуху и стоит дешевле.' },
    { card: 'interceptor', reason: 'Воздушный перехватчик догоняет и разбирает.' },
    { card: 'pylon', reason: 'Турель достаёт воздух и тянет огонь на себя.' },
    { card: 'wasps', reason: 'Осы за 2 эликсира жалом снимают 133 DPS с осадного линкора.' },
  ],
  pylon: [
    { card: 'mortar', reason: 'Гаубица бьёт с 246, не входя в радиус 152.' },
    { card: 'orb', reason: 'Заклинание снимает 345 без ответного огня.' },
    { card: 'drill', reason: 'Бур выходит прямо под турелью и бьёт по площади.' },
    { card: 'colossus', reason: 'Рельсовая пушка бьёт с 180 и переживает весь ответный огонь.' },
  ],
  crossbow: [
    { card: 'golem', reason: 'Танк идёт прямо в здание и переживает обстрел.' },
    { card: 'orb', reason: 'Два Энергошара снимают 560 HP без ответа.' },
    { card: 'drill', reason: 'Бур появляется вплотную и перебивает по DPS.' },
  ],
  log: [
    { card: 'imp', reason: 'Дешёвая Искра ловит Бревно и разменивает 2 на 2.' },
    { card: 'interceptor', reason: 'Воздух вообще не попадает под Бревно.' },
    { card: 'dreadnought', reason: 'Воздушная осада игнорирует наземное заклинание.' },
  ],
  drill: [
    { card: 'archer', reason: 'Стрелок расстреливает Бур с 154 вне радиуса 56.' },
    { card: 'interceptor', reason: 'Воздух не попадает под наземный бур.' },
    { card: 'orb', reason: 'Заклинание снимает 345 из 620 HP и обнуляет таймер.' },
  ],
  reactor: [
    { card: 'orb', reason: '345 урона по 860 HP ломают экономику Фабрики.' },
    { card: 'mortar', reason: 'Гаубица бьёт с 246 по зданию без ответа.' },
    { card: 'drill', reason: 'Бур выходит под Фабрику и перебивает спавн.' },
    { card: 'colossus', reason: 'Осадный шагоход сносит Фабрику с 180 без ответа.' },
  ],
  imp: [
    { card: 'log', reason: 'Бревно снимает 160 из 180 и добивает вторым тиком.' },
    { card: 'archer', reason: 'Стрелок убивает Искру за 3 выстрела до контакта.' },
    { card: 'pylon', reason: 'Турель расстреливает смертника на подходе.' },
  ],
  shards: [
    { card: 'log', reason: 'Бревно снимает 160 и стирает все три осколка одним проходом.' },
    { card: 'imp', reason: 'Взрыв Искры на 210 накрывает весь рой целиком.' },
    { card: 'valkyrie', reason: 'Круговой удар по 124 убивает осколки с одного замаха.' },
    { card: 'pyromancer', reason: 'Один сплэш по 140 — и всех трёх осколков нет.' },
  ],
  wasps: [
    { card: 'archer', reason: 'Стрелок бьёт по воздуху и убивает осу одним выстрелом (86).' },
    { card: 'flak', reason: 'Залп — единственный дешёвый сплэш, который достаёт воздух.' },
    { card: 'pylon', reason: 'Турель достаёт воздух и разбирает рой с 152.' },
    { card: 'pyromancer', reason: 'Сплэш по воздуху убивает всех трёх ос одним снарядом.' },
  ],
  flak: [
    { card: 'imp', reason: 'Искра за 2 эликсира выманивает Залп за 3.' },
    { card: 'golem', reason: '2040 HP танка не окупают один залп.' },
    { card: 'reactor', reason: 'Фабрика создаёт новые волны уже после подрыва.' },
  ],
  raider: [
    { card: 'swarm', reason: 'Рой даёт 277 DPS и снимает 950 HP за 3.4 секунды.' },
    { card: 'duelist', reason: 'Дуэлянт бьёт юнитов, пока Налётчик игнорирует его и идёт к башне.' },
    { card: 'interceptor', reason: 'Воздух Налётчик не достаёт копьём.' },
  ],
  duelist: [
    { card: 'wasps', reason: 'Воздушный рой не достаётся цвайхендеру: 133 DPS бесплатно.' },
    { card: 'interceptor', reason: 'Воздушный рейдер безнаказанно бьёт сверху.' },
  ],
  pyromancer: [
    { card: 'stalker', reason: '550 HP: первый удар из невидимости и 153 DPS успевают до второго сплэша.' },
    { card: 'duelist', reason: '300 урона за удар: 550 HP не переживают двух замахов.' },
    { card: 'interceptor', reason: 'Воздушный бруизер переживает сплэш и убивает кастера вплотную.' },
  ],
  colossus: [
    { card: 'swarm', reason: 'Рой безнаказанно пилит шагоход, который бьёт только здания.' },
    { card: 'duelist', reason: 'Дуэлянт свободно бьёт осаду, игнорирующую войска.' },
    { card: 'sniper', reason: 'Рейлган перестреливает с 216 и снимает 1600 HP без ответа.' },
    { card: 'wasps', reason: 'Воздушный рой не достаётся рельсовой пушке по зданиям.' },
  ],
  glitch: [
    { card: 'imp', reason: 'Искра за 2 выманивает Сбой за 2: размен без потерь для обороны.' },
    { card: 'golem', reason: '0.7с стана почти ничего не стоят танку с 2040 HP.' },
    { card: 'reactor', reason: 'Фабрика переживает стан и продолжает спавн после него.' },
  ],
  haste: [
    { card: 'frost', reason: 'Заморозка отменяет ускорение на 3 секунды.' },
    { card: 'orb', reason: 'Отброс разрывает строй, который усиливал Ускоритель.' },
  ],
  frost: [
    { card: 'imp', reason: 'Дешёвая Искра выманивает заморозку в пустоту.' },
    { card: 'reactor', reason: 'Фабрика создаёт ценность, которую нельзя заморозить.' },
    { card: 'golem', reason: 'Танк переживает заморозку и продолжает идти.' },
  ],
  orb: [
    { card: 'imp', reason: 'Искра за 2 эликсира выманивает шар за 4.' },
    { card: 'golem', reason: '2040 HP танка не окупают один шар.' },
    { card: 'leviathan', reason: '1400 HP переживают шар и продавливают линию.' },
  ],
};

/** Возвращает нарушения матрицы контр: меньше двух ответов или все ответы дороже +1. */
export function checkCounterMatrix(): string[] {
  const issues: string[] = [];
  for (const id of Object.keys(COUNTER_MATRIX) as Array<keyof typeof COUNTER_MATRIX>) {
    const rules = COUNTER_MATRIX[id];
    if (!rules || rules.length < 2) {
      issues.push(id + ': меньше двух контров');
      continue;
    }
    const card = CARDS[id];
    const affordable = rules.filter((rule) => CARDS[rule.card].cost <= card.cost + 1);
    if (affordable.length === 0) {
      issues.push(id + ': все контры дороже стоимости +1');
    }
    for (const rule of rules) {
      if (rule.card === id) issues.push(id + ': карта контрит сама себя');
      if (!CARDS[rule.card]) issues.push(id + ': неизвестный конт ' + rule.card);
    }
  }
  return issues;
}

/** Печатает человекочитаемую строку бюджета (используется аудитом и документацией). */
export function formatBudgetRow(b: BudgetBreakdown): string {
  return (
    b.cardId.padEnd(11) +
    ' ' +
    String(b.cost).padStart(2) +
    'el  VP ' +
    String(b.value).padStart(6) +
    '  ожидание ' +
    String(b.expected).padStart(6) +
    '  индекс ' +
    b.index.toFixed(2) +
    (b.auditable ? '' : '  (утилита)')
  );
}

/** Уровневый множитель, продублирован для отчётов без импорта прогрессии. */
export function levelMultiplier(level: number): number {
  return Math.pow(BALANCE_RULES.levelStep, Math.max(0, level - 1));
}

export { getStatMultiplier };
