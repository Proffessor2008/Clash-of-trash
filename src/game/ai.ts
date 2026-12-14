import {
  ARENA_W,
  BRIDGE_LEFT_X,
  BRIDGE_RIGHT_X,
  CARDS,
  RIVER_BOTTOM,
  RIVER_TOP,
  RIVER_Y,
  getEnemyTeam,
} from './constants';
import type { CardId, Difficulty, PlayerState, Team, Tower, Unit } from './types';

export interface AiDecision {
  slot: number;
  x: number;
  y: number;
}

interface LaneReport {
  lane: 'left' | 'right';
  bridgeX: number;
  enemies: Unit[];
  allies: Unit[];
  threatScore: number;
  allyScore: number;
  hasHeavyTank: Unit | null;
  hasAir: Unit | null;
  hasDreadnought: Unit | null;
  hasSwarmCount: number;
  groundCount: number;
  frontEnemy: Unit | null;
  frontAlly: Unit | null;
  enemyTower: Tower | null;
  myTower: Tower | null;
  enemyTowerHp: number;
  myTowerHp: number;
}

function findCardSlot(player: PlayerState, cardId: CardId): number {
  const idx = player.hand.indexOf(cardId);
  if (idx === -1) return -1;
  return player.energy >= CARDS[cardId].cost ? idx : -1;
}

function jitter(amount: number): number {
  return (Math.random() * 2 - 1) * amount;
}

function isOnMyHalf(team: Team, y: number, margin = 0): boolean {
  return team === 'red' ? y < RIVER_Y + margin : y > RIVER_Y - margin;
}

function distToMyBase(team: Team, y: number): number {
  return team === 'red' ? y : 820 - y;
}

function clampDefenseY(team: Team, y: number): number {
  if (team === 'red') {
    return Math.max(108, Math.min(RIVER_TOP - 22, y));
  }
  return Math.max(RIVER_BOTTOM + 22, Math.min(712, y));
}

function unitWeight(cardId: CardId): number {
  switch (cardId) {
    case 'dreadnought':
      return 6.0;
    case 'golem':
      return 5.2;
    case 'icebreaker':
      return 2.8;
    case 'sniper':
      return 4.6;
    case 'necromancer':
      return 4.6;
    case 'drake':
      return 3.2;
    case 'valkyrie':
      return 4.1;
    case 'cryomage':
      return 3.9;
    case 'interceptor':
      return 3.8;
    case 'reactor':
      return 3.4;
    case 'fighter':
      return 3.0;
    case 'pylon':
      return 2.9;
    case 'crossbow':
      return 4.6;
    case 'log':
      return 2.4;
    case 'drill':
      return 3.9;
    case 'archer':
      return 2.7;
    case 'leviathan':
      return 5.0;
    case 'mortar':
      return 4.2;
    case 'stalker':
      return 4.0;
    case 'bulwark':
      return 3.6;
    case 'medic':
      return 3.1;
    case 'imp':
      return 2.2;
    case 'raider':
      return 4.9;
    case 'colossus':
      return 5.1;
    case 'duelist':
      return 4.4;
    case 'pyromancer':
      return 4.3;
    case 'wasps':
      return 3.2;
    case 'shards':
      return 2.0;
    case 'stormtroopers':
      return 4.2;
    case 'ram':
      return 4.4;
    case 'fang':
      return 3.8;
    case 'crater':
      return 4.0;
    case 'desant':
      return 3.0;
    case 'rocket':
      return 3.4;
    case 'inferno':
      return 4.2;
    default:
      return 0.9;
  }
}

function analyzeLane(
  team: Team,
  lane: 'left' | 'right',
  units: Unit[],
  towers: Tower[]
): LaneReport {
  const enemy = getEnemyTeam(team);
  const bridgeX = lane === 'left' ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
  const inLane = (x: number) => (lane === 'left' ? x < ARENA_W / 2 : x >= ARENA_W / 2);

  const enemies: Unit[] = [];
  const allies: Unit[] = [];
  let threatScore = 0;
  let allyScore = 0;
  let hasHeavyTank: Unit | null = null;
  let hasAir: Unit | null = null;
  let hasDreadnought: Unit | null = null;
  let hasSwarmCount = 0;
  let groundCount = 0;
  let frontEnemy: Unit | null = null;
  let frontAlly: Unit | null = null;

  for (const u of units) {
    if (u.hp <= 0 || !inLane(u.x)) continue;
    const baseDist = distToMyBase(team, u.y);
    if (u.team === enemy && !u.isBuilding) {
      enemies.push(u);
      const proximity = Math.max(0.25, 1.48 - baseDist / 560);
      threatScore += unitWeight(u.cardId) * (0.4 + 0.6 * (u.hp / u.maxHp)) * proximity;
      if (u.cardId === 'golem' || u.cardId === 'dreadnought' || u.cardId === 'colossus') {
        if (!hasHeavyTank || baseDist < distToMyBase(team, hasHeavyTank.y)) {
          hasHeavyTank = u;
        }
      }
      if (u.cardId === 'dreadnought') hasDreadnought = u;
      if (u.moveLayer === 'air' && (!hasAir || baseDist < distToMyBase(team, hasAir.y))) {
        hasAir = u;
      }
      if (u.moveLayer === 'ground') groundCount++;
      if (u.cardId === 'swarm' || u.cardId === 'shards') hasSwarmCount++;
      if (!frontEnemy || baseDist < distToMyBase(team, frontEnemy.y)) {
        frontEnemy = u;
      }
    } else if (u.team === team) {
      allies.push(u);
      allyScore += unitWeight(u.cardId) * (0.4 + 0.6 * (u.hp / u.maxHp));
      if (!u.isBuilding) {
        if (!frontAlly || baseDist > distToMyBase(team, frontAlly.y)) {
          frontAlly = u;
        }
      }
    }
  }

  const enemyTower = towers.find((t) => t.team === enemy && t.slot === lane && !t.destroyed) ?? null;
  const myTower = towers.find((t) => t.team === team && t.slot === lane && !t.destroyed) ?? null;

  return {
    lane,
    bridgeX,
    enemies,
    allies,
    threatScore,
    allyScore,
    hasHeavyTank,
    hasAir,
    hasDreadnought,
    hasSwarmCount,
    groundCount,
    frontEnemy,
    frontAlly,
    enemyTower,
    myTower,
    enemyTowerHp: enemyTower ? enemyTower.hp : 0,
    myTowerHp: myTower ? myTower.hp : 0,
  };
}

function findBestOrbTarget(
  team: Team,
  units: Unit[],
  towers: Tower[],
  difficulty: Difficulty
): { x: number; y: number; value: number } | null {
  const enemy = getEnemyTeam(team);
  const orbDef = CARDS.orb;
  const radius = orbDef.spellRadius ?? 78;
  const dmg = orbDef.damage ?? 325;
  const towerDmg = dmg * (orbDef.towerDamageMultiplier ?? 0.4);
  const lead = difficulty === 'tactician' ? 0.5 : 0.25;

  for (const t of towers) {
    if (t.team === enemy && !t.destroyed && t.hp <= towerDmg) {
      return { x: t.x, y: t.y, value: t.slot === 'citadel' ? 100 : 18 };
    }
  }

  const targets = units.filter((u) => u.team === enemy && u.hp > 0);
  if (targets.length === 0) return null;

  let best: { x: number; y: number; value: number } | null = null;
  for (const anchor of targets) {
    const cx = anchor.x + anchor.vx * lead;
    const cy = anchor.y + anchor.vy * lead;
    let value = 0;

    for (const u of targets) {
      const px = u.x + u.vx * lead;
      const py = u.y + u.vy * lead;
      const d = Math.hypot(px - cx, py - cy);
      if (d <= radius + u.radius * 0.45) {
        const killBonus = u.hp <= dmg ? 1.42 : 0.72;
        const cardVal = CARDS[u.cardId].cost / (CARDS[u.cardId].count ?? 1);
        value += cardVal * killBonus;
      }
    }

    for (const t of towers) {
      if (t.team === enemy && !t.destroyed) {
        const d = Math.hypot(t.x - cx, t.y - cy);
        if (d <= radius + t.radius * 0.7) {
          value += t.active || t.slot !== 'citadel' ? 1.65 : 0.2;
        }
      }
    }

    if (!best || value > best.value) {
      best = { x: cx, y: cy, value };
    }
  }

  const threshold = difficulty === 'tactician' ? 4.0 : 5.1;
  return best && best.value >= threshold ? best : null;
}

function findBestFrostTarget(
  team: Team,
  lanes: LaneReport[],
  units: Unit[],
  towers: Tower[]
): { x: number; y: number } | null {
  const enemy = getEnemyTeam(team);
  const r = CARDS.frost.spellRadius ?? 92;

  // 1. Offensive freeze on an enemy tower currently being battered by our troops
  for (const lane of lanes) {
    const t =
      lane.enemyTower ??
      towers.find((tw) => tw.team === enemy && tw.slot === 'citadel' && !tw.destroyed) ??
      null;
    if (!t || t.freezeTimer > 0.4) continue;
    const attackingAllies = lane.allies.filter(
      (a) => !a.isBuilding && Math.hypot(a.x - t.x, a.y - t.y) <= 155
    );
    const heavyAllies = attackingAllies.some(
      (a) => a.cardId === 'golem' || a.cardId === 'dreadnought' || a.cardId === 'valkyrie'
    );
    if (attackingAllies.length >= 2 || (heavyAllies && attackingAllies.length >= 1)) {
      const defenders = units.filter(
        (u) => u.team === enemy && !u.isBuilding && Math.hypot(u.x - t.x, u.y - t.y) <= r + 40
      );
      if (defenders.length >= 1 || t.hp < 520) {
        const fx = defenders.length > 0 ? (t.x + defenders[0].x) * 0.5 : t.x;
        const fy = defenders.length > 0 ? (t.y + defenders[0].y) * 0.5 : t.y;
        return { x: fx, y: fy };
      }
    }
  }

  // 2. Emergency defensive freeze near our tower
  for (const lane of lanes) {
    if (!lane.frontEnemy || lane.myTower === null) continue;
    const closeEnemies = lane.enemies.filter(
      (e) => e.freezeTimer <= 0.25 && Math.hypot(e.x - lane.myTower!.x, e.y - lane.myTower!.y) <= 135
    );
    const towerCritical = lane.myTower.hp < lane.myTower.maxHp * 0.42;
    if (
      closeEnemies.length >= 3 ||
      (towerCritical && closeEnemies.length >= 2) ||
      (lane.hasDreadnought && Math.hypot(lane.hasDreadnought.x - lane.myTower.x, lane.hasDreadnought.y - lane.myTower.y) <= 95) ||
      lane.threatScore >= 8.2
    ) {
      return { x: lane.frontEnemy.x, y: lane.frontEnemy.y };
    }
  }

  return null;
}

function findBestFlakTarget(
  team: Team,
  units: Unit[],
  towers: Tower[],
  difficulty: Difficulty
): { x: number; y: number; value: number } | null {
  const enemy = getEnemyTeam(team);
  const def = CARDS.flak;
  const radius = def.spellRadius ?? 100;
  const dmg = def.damage ?? 130;
  const towerDmg = dmg * (def.towerDamageMultiplier ?? 0.5);
  const lead = difficulty === 'tactician' ? 0.5 : 0.28;

  // Chip a tower that the burst can finish on its own
  for (const t of towers) {
    if (t.team === enemy && !t.destroyed && t.hp <= towerDmg) {
      return { x: t.x, y: t.y, value: t.slot === 'citadel' ? 100 : 24 };
    }
  }

  const targets = units.filter((u) => u.team === enemy && u.hp > 0);
  if (targets.length === 0) return null;

  let best: { x: number; y: number; value: number } | null = null;
  for (const anchor of targets) {
    const cx = anchor.x + anchor.vx * lead;
    const cy = anchor.y + anchor.vy * lead;
    let value = 0;
    let kills = 0;

    for (const u of targets) {
      const px = u.x + u.vx * lead;
      const py = u.y + u.vy * lead;
      if (Math.hypot(px - cx, py - cy) <= radius + u.radius * 0.45) {
        const perUnit = CARDS[u.cardId].cost / (CARDS[u.cardId].count ?? 1);
        if (u.hp <= dmg) {
          kills += 1;
          value += perUnit * 1.6;
        } else {
          // Flak is an anti-swarm spell: chipping a healthy tank is a waste of 3 elixir
          value += perUnit * 0.3;
        }
      }
    }
    // Only clusters of kills are worth a cast; singleton chip never pays for itself.
    const score = kills >= 2 ? value + kills * 0.9 : value * 0.55;
    if (!best || score > best.value) {
      best = { x: cx, y: cy, value: score };
    }
  }

  const threshold = difficulty === 'tactician' ? 3.4 : 4.2;
  return best && best.value >= threshold ? best : null;
}

function findBestRocketTarget(
  team: Team,
  units: Unit[],
  towers: Tower[],
  difficulty: Difficulty
): { x: number; y: number; value: number } | null {
  const enemy = getEnemyTeam(team);
  const def = CARDS.rocket;
  const radius = def.spellRadius ?? 110;
  const dmg = def.damage ?? 780;
  const towerDmg = dmg * (def.towerDamageMultiplier ?? 0.3);
  const lead = difficulty === 'tactician' ? 0.8 : 0.4;

  for (const t of towers) {
    if (t.team === enemy && !t.destroyed && t.hp <= towerDmg) {
      return { x: t.x, y: t.y, value: t.slot === 'citadel' ? 100 : 30 };
    }
  }

  const targets = units.filter((u) => u.team === enemy && u.hp > 0);
  if (targets.length === 0) return null;

  let best: { x: number; y: number; value: number } | null = null;
  for (const anchor of targets) {
    const cx = anchor.x + anchor.vx * lead;
    const cy = anchor.y + anchor.vy * lead;
    let value = 0;
    let kills = 0;
    for (const u of targets) {
      const px = u.x + u.vx * lead;
      const py = u.y + u.vy * lead;
      if (Math.hypot(px - cx, py - cy) <= radius + u.radius * 0.45) {
        const perUnit = CARDS[u.cardId].cost / (CARDS[u.cardId].count ?? 1);
        if (u.hp <= dmg) {
          kills += 1;
          value += perUnit * 1.6;
        } else {
          value += perUnit * 0.35;
        }
      }
    }
    const score = kills >= 2 ? value + kills * 0.7 : value * 0.55;
    if (!best || score > best.value) best = { x: cx, y: cy, value: score };
  }

  const threshold = difficulty === 'tactician' ? 8.2 : 10.4;
  return best && best.value >= threshold ? best : null;
}

function findBestDesantTarget(
  team: Team,
  units: Unit[],
  towers: Tower[]
): { x: number; y: number; value: number } | null {
  const enemy = getEnemyTeam(team);

  // A 3-drone pod is a finisher first: only spend it on a tower it can actually finish.
  for (const t of towers) {
    if (t.team === enemy && !t.destroyed && t.hp <= 300) {
      return { x: t.x, y: t.y, value: 100 };
    }
  }

  const targets = units.filter((u) => u.team === enemy && u.hp > 0);
  if (targets.length === 0) return null;

  let best: { x: number; y: number; value: number } | null = null;
  for (const anchor of targets) {
    const cx = anchor.x + anchor.vx * 0.3;
    const cy = anchor.y + anchor.vy * 0.3;
    let value = 0;
    for (const u of targets) {
      if (Math.hypot(u.x - cx, u.y - cy) <= 64 + u.radius * 0.4) {
        const perUnit = CARDS[u.cardId].cost / (CARDS[u.cardId].count ?? 1);
        value += perUnit * (u.hp <= 220 ? 1.4 : 0.55);
      }
    }
    if (!best || value > best.value) best = { x: cx, y: cy, value };
  }

  return best && best.value >= 5.8 ? best : null;
}

export function decideAiMove(
  team: Team,
  player: PlayerState,
  enemyEnergyEstimate: number,
  units: Unit[],
  towers: Tower[],
  difficulty: Difficulty,
  doubleEnergy: boolean,
  isValidDrop: (team: Team, cardId: CardId, x: number, y: number) => boolean
): AiDecision | null {
  const dir = team === 'red' ? 1 : -1;

  const enemyTeam = getEnemyTeam(team);

  // 1. High-value Energy Orb
  const orbSlot = findCardSlot(player, 'orb');
  if (orbSlot !== -1) {
    // Never let a dying tower fall while the meteor sits in hand
    const endangered = towers.find((t) => t.team === team && !t.destroyed && t.hp < t.maxHp * 0.45);
    if (endangered) {
      const cluster = units.filter(
        (u) => u.team === enemyTeam && u.hp > 0 && Math.hypot(u.x - endangered.x, u.y - endangered.y) <= 120
      );
      if (cluster.length >= 2) {
        const cx = cluster.reduce((sum, u) => sum + u.x + u.vx * 0.35, 0) / cluster.length;
        const cy = cluster.reduce((sum, u) => sum + u.y + u.vy * 0.35, 0) / cluster.length;
        return {
          slot: orbSlot,
          x: Math.max(46, Math.min(ARENA_W - 46, cx)),
          y: Math.max(46, Math.min(774, cy)),
        };
      }
    }
    const orbPick = findBestOrbTarget(team, units, towers, difficulty);
    // Hold the meteor for real value instead of dumping it at the first opportunity
    if (orbPick && (orbPick.value >= 9 || (orbPick.value >= 6 && player.energy >= 7))) {
      return {
        slot: orbSlot,
        x: Math.max(46, Math.min(ARENA_W - 46, orbPick.x + jitter(difficulty === 'tactician' ? 6 : 16))),
        y: Math.max(46, Math.min(774, orbPick.y + jitter(difficulty === 'tactician' ? 6 : 16))),
      };
    }
  }

  // 1b. Flak cluster: the cheap answer to a ground + air swarm
  const flakSlot = findCardSlot(player, 'flak');
  if (flakSlot !== -1) {
    const flakPick = findBestFlakTarget(team, units, towers, difficulty);
    if (flakPick && (flakPick.value >= 6.4 || (flakPick.value >= 3.4 && player.energy >= 7.4))) {
      return {
        slot: flakSlot,
        x: Math.max(46, Math.min(ARENA_W - 46, flakPick.x + jitter(difficulty === 'tactician' ? 8 : 20))),
        y: Math.max(46, Math.min(774, flakPick.y + jitter(difficulty === 'tactician' ? 8 : 20))),
      };
    }
  }

  // 1c. Hyperion-V: only on a genuinely clustered target; the 1.8s fall is a real risk.
  const rocketSlot = findCardSlot(player, 'rocket');
  if (rocketSlot !== -1 && player.energy >= 7) {
    const rocketPick = findBestRocketTarget(team, units, towers, difficulty);
    if (rocketPick && (rocketPick.value >= 8.2 || (rocketPick.value >= 6 && player.energy >= 8.5))) {
      return {
        slot: rocketSlot,
        x: Math.max(46, Math.min(ARENA_W - 46, rocketPick.x + jitter(difficulty === 'tactician' ? 8 : 20))),
        y: Math.max(46, Math.min(774, rocketPick.y + jitter(difficulty === 'tactician' ? 8 : 20))),
      };
    }
  }

  // 1d. Desant: cheap finishing pod; never open with it on a healthy tower.
  const desantSlot = findCardSlot(player, 'desant');
  if (desantSlot !== -1 && player.energy >= 4) {
    const desantPick = findBestDesantTarget(team, units, towers);
    if (desantPick) {
      const dx = Math.max(46, Math.min(ARENA_W - 46, desantPick.x));
      const dy = Math.max(46, Math.min(774, desantPick.y));
      if (isValidDrop(team, 'desant', dx, dy)) return { slot: desantSlot, x: dx, y: dy };
    }
  }

  const left = analyzeLane(team, 'left', units, towers);
  const right = analyzeLane(team, 'right', units, towers);
  const myActivePylon = units.find((u) => u.team === team && u.cardId === 'pylon' && u.hp > 0);
  const myActiveReactor = units.find((u) => u.team === team && u.cardId === 'reactor' && u.hp > 0);

  // 2. High-impact Cryo-Nova Freeze
  const frostSlot = findCardSlot(player, 'frost');
  if (frostSlot !== -1 && player.energy >= 4.5 && (difficulty === 'tactician' || player.energy >= 5.6)) {
    const frostPick = findBestFrostTarget(team, [left, right], units, towers);
    if (frostPick) {
      return {
        slot: frostSlot,
        x: Math.max(48, Math.min(ARENA_W - 48, frostPick.x)),
        y: Math.max(48, Math.min(772, frostPick.y)),
      };
    }
  }

  // 2b. Glitch: break the lock of a tower we are pushing, or stun a cluster on our half
  const glitchSlot = findCardSlot(player, 'glitch');
  if (glitchSlot !== -1) {
    for (const lane of [left, right]) {
      const tw = lane.enemyTower;
      if (!tw) continue;
      const attackers = units.filter(
        (u) => u.team === team && !u.isBuilding && Math.hypot(u.x - tw.x, u.y - tw.y) <= 130
      ).length;
      if (attackers >= 2 && player.energy >= 4 && isValidDrop(team, 'glitch', tw.x, tw.y)) {
        return { slot: glitchSlot, x: tw.x, y: tw.y };
      }
    }

    const enemyUnits = units.filter((u) => u.team === enemyTeam && u.hp > 0);
    let best: { x: number; y: number; value: number } | null = null;
    for (const anchor of enemyUnits) {
      let value = 0;
      for (const u of enemyUnits) {
        if (Math.hypot(u.x - anchor.x, u.y - anchor.y) <= (CARDS.glitch.spellRadius ?? 80) + u.radius * 0.4) {
          value += CARDS[u.cardId].cost / (CARDS[u.cardId].count ?? 1);
        }
      }
      if (!best || value > best.value) best = { x: anchor.x, y: anchor.y, value };
    }
    if (best) {
      const defensive = isOnMyHalf(team, best.y, 90);
      const threshold = defensive ? 2.6 : 4.2;
      if (best.value >= threshold && player.energy >= 3.6 && isValidDrop(team, 'glitch', best.x, best.y)) {
        return {
          slot: glitchSlot,
          x: Math.max(46, Math.min(ARENA_W - 46, best.x)),
          y: Math.max(46, Math.min(774, best.y)),
        };
      }
    }
  }

  const urgencyLeft =
    left.frontEnemy && isOnMyHalf(team, left.frontEnemy.y, 130)
      ? left.threatScore - left.allyScore * 0.62
      : 0;
  const urgencyRight =
    right.frontEnemy && isOnMyHalf(team, right.frontEnemy.y, 130)
      ? right.threatScore - right.allyScore * 0.62
      : 0;

  const urgentLane =
    urgencyLeft > urgencyRight
      ? urgencyLeft > 0.9
        ? left
        : null
      : urgencyRight > 0.9
        ? right
        : null;

  const pickByRole = (
    want: 'defense' | 'offense',
    lane: LaneReport,
    threat: Unit | null,
    yOverride?: number
  ): AiDecision | null => {
    let best: { slot: number; score: number } | null = null;
    for (let slot = 0; slot < 4; slot++) {
      const cardId = player.hand[slot];
      const def = CARDS[cardId];
      if (def.role === 'spell') continue;
      if (player.energy < def.cost) continue;
      const canHitAir = def.targets === 'both' || def.moveLayer === 'air';
      if (threat && threat.moveLayer === 'air' && !canHitAir) continue;

      let score = (def.range ?? 0) >= 120 ? 1.6 : 0.6;
      if (def.splashRadius || def.whirlwindRadius) score += 1.2;
      if (def.armor) score += 0.5;
      if (def.healAmount) score += want === 'defense' ? 1.1 : 0.3;
      if (def.deathBlast) score += want === 'defense' ? 0.4 : 0.9;
      if (want === 'offense') {
        score += (def.damage ?? 0) / 140;
        score += def.targets === 'buildings' ? 0.9 : 0;
      } else {
        score += (def.hp ?? 0) / 1100;
      }
      score -= def.cost * 0.12;

      if (score > (best?.score ?? -Infinity)) best = { slot, score };
    }
    if (!best) return null;

    const cardId = player.hand[best.slot];
    const def = CARDS[cardId];
    const isRanged = (def.range ?? 0) >= 100;
    const backOff = isRanged ? 92 + (def.range ?? 0) * 0.35 : 36;
    const x = Math.max(46, Math.min(ARENA_W - 46, lane.bridgeX + jitter(18)));
    const y =
      yOverride ??
      clampDefenseY(team, (threat?.y ?? RIVER_Y) - dir * backOff);
    if (isValidDrop(team, cardId, x, y)) return { slot: best.slot, x, y };
    return null;
  };

  const tryPlace = (cardId: CardId, rawX: number, rawY: number): AiDecision | null => {
    const slot = findCardSlot(player, cardId);
    if (slot === -1) return null;
    const x = Math.max(42, Math.min(ARENA_W - 42, rawX));
    const y = Math.max(48, Math.min(772, rawY));
    if (isValidDrop(team, cardId, x, y)) {
      return { slot, x, y };
    }
    return null;
  };

  // 3. Smart lane counter-defense
  if (urgentLane && urgentLane.frontEnemy) {
    const threat = urgentLane.frontEnemy;
    const towardCenter = urgentLane.lane === 'left' ? 1 : -1;
    const closeDanger = isOnMyHalf(team, threat.y, 24);

    if (!closeDanger && player.energy < 3.5) return null;

    // Air threat (Dreadnought or Interceptor)
    if (urgentLane.hasAir) {
      const air = urgentLane.hasDreadnought ?? urgentLane.hasAir;
      const farY = clampDefenseY(team, air.y - dir * 185);
      const midY = clampDefenseY(team, air.y - dir * 136);
      const safeX = urgentLane.bridgeX - towardCenter * 30 + jitter(12);

      const pick =
        (urgentLane.hasDreadnought ? tryPlace('sniper', safeX, farY) : null) ??
        tryPlace('wasps', air.x + towardCenter * 16, clampDefenseY(team, air.y - dir * 46)) ??
        tryPlace('pyromancer', safeX, clampDefenseY(team, air.y - dir * 104)) ??
        tryPlace('cryomage', safeX, midY) ??
        tryPlace('archer', safeX, midY) ??
        (!myActivePylon
          ? tryPlace('pylon', ARENA_W / 2 - towardCenter * 22, team === 'red' ? 288 : 532)
          : null) ??
        tryPlace('interceptor', air.x + towardCenter * 22, clampDefenseY(team, air.y - dir * 60)) ??
        tryPlace('sniper', safeX, farY);
      if (pick) return pick;

      if (urgentLane.enemies.every((e) => e.moveLayer === 'air') && player.energy < 8.6) {
        return null;
      }
    }

    // Swarm or dense ground cluster -> Valkyrie spin clears cleanly!
    if (urgentLane.hasSwarmCount >= 3 || urgentLane.groundCount >= 3) {
      const groundTarget = urgentLane.enemies.find((e) => e.moveLayer === 'ground') ?? threat;
      const pick =
        (urgentLane.hasSwarmCount >= 3
          ? tryPlace('imp', groundTarget.x, clampDefenseY(team, groundTarget.y - dir * 18))
          : null) ??
        tryPlace('shards', groundTarget.x + jitter(8), clampDefenseY(team, groundTarget.y - dir * 14)) ??
        tryPlace('pyromancer', urgentLane.bridgeX - towardCenter * 28, clampDefenseY(team, groundTarget.y - dir * 118)) ??
        tryPlace('valkyrie', groundTarget.x + towardCenter * 10, clampDefenseY(team, groundTarget.y - dir * 24)) ??
        tryPlace('cryomage', urgentLane.bridgeX - towardCenter * 28, clampDefenseY(team, groundTarget.y - dir * 130)) ??
        tryPlace('fighter', groundTarget.x + towardCenter * 22, clampDefenseY(team, groundTarget.y - dir * 48)) ??
        tryPlace('archer', urgentLane.bridgeX - towardCenter * 26, clampDefenseY(team, groundTarget.y - dir * 126));
      if (pick) return pick;
    }

    // Heavy Tank (Golem) -> Sniper / Swarm / Cryomage / Pylon / Interceptor
    if (urgentLane.hasHeavyTank && urgentLane.hasHeavyTank.cardId === 'golem' && isOnMyHalf(team, urgentLane.hasHeavyTank.y, 85)) {
      const g = urgentLane.hasHeavyTank;
      const pick =
        tryPlace('swarm', g.x + towardCenter * 18, clampDefenseY(team, g.y - dir * 24)) ??
        tryPlace('duelist', g.x + towardCenter * 12, clampDefenseY(team, g.y - dir * 30)) ??
        tryPlace('wasps', g.x + towardCenter * 16, clampDefenseY(team, g.y - dir * 52)) ??
        tryPlace('sniper', urgentLane.bridgeX - towardCenter * 34, clampDefenseY(team, g.y - dir * 190)) ??
        tryPlace('cryomage', urgentLane.bridgeX - towardCenter * 36, clampDefenseY(team, g.y - dir * 132)) ??
        (!myActivePylon
          ? tryPlace('pylon', ARENA_W / 2 - towardCenter * 22, team === 'red' ? 298 : 522)
          : null) ??
        tryPlace('interceptor', g.x, clampDefenseY(team, g.y - dir * 32)) ??
        tryPlace('valkyrie', g.x + towardCenter * 16, clampDefenseY(team, g.y - dir * 30)) ??
        tryPlace('archer', g.x - towardCenter * 46, clampDefenseY(team, g.y - dir * 128)) ??
        tryPlace('fighter', g.x + jitter(14), clampDefenseY(team, g.y - dir * 34));
      if (pick) return pick;
    }

    // Armored anchor soaks arrows/drones while the backline works
    if ((urgentLane.hasSwarmCount >= 2 || urgentLane.groundCount >= 2) && player.energy >= 5.4) {
      const anchor = tryPlace(
        'bulwark',
        urgentLane.bridgeX + jitter(10),
        clampDefenseY(team, threat.y - dir * 30)
      );
      if (anchor) return anchor;
    }

    // Repair drone keeps the defensive line alive — but only when there is a line
    const hasAlliesToHeal = units.some((u) => u.team === team && !u.isBuilding && u.hp > 0);
    if (hasAlliesToHeal && player.energy >= 5.6 && !units.some((u) => u.team === team && u.cardId === 'medic' && u.hp > 0)) {
      const medicPick = tryPlace(
        'medic',
        urgentLane.bridgeX - towardCenter * 34,
        clampDefenseY(team, threat.y - dir * 120)
      );
      if (medicPick) return medicPick;
    }

    // Moving spawner anchors the defensive line and keeps raising blockers
    if (
      player.energy >= 5.6 &&
      !units.some((u) => u.team === team && u.cardId === 'necromancer' && u.hp > 0)
    ) {
      const necroPick = tryPlace(
        'necromancer',
        urgentLane.bridgeX + towardCenter * 22 + jitter(12),
        clampDefenseY(team, threat.y - dir * 112)
      );
      if (necroPick) return necroPick;
    }

    // Cheap flying splash answers ground swarms without committing a tank
    if (
      player.energy >= 3.8 &&
      !units.some((u) => u.team === team && u.cardId === 'drake' && u.hp > 0)
    ) {
      const drakePick = tryPlace(
        'drake',
        threat.x + towardCenter * 18 + jitter(12),
        clampDefenseY(team, threat.y - dir * 104)
      );
      if (drakePick) return drakePick;
    }

    // General ground push counter
    if (difficulty === 'tactician' || closeDanger) {
      if (player.energy < 3) return null;
      const interceptX = urgentLane.bridgeX + towardCenter * 30 + jitter(14);
      const interceptY = clampDefenseY(team, threat.y - dir * 48);

      const generalPick =
        tryPlace('fighter', interceptX, interceptY) ??
        tryPlace('duelist', threat.x + towardCenter * 10, clampDefenseY(team, threat.y - dir * 26)) ??
        tryPlace('valkyrie', threat.x + towardCenter * 12, clampDefenseY(team, threat.y - dir * 30)) ??
        tryPlace('swarm', threat.x + jitter(14), clampDefenseY(team, threat.y - dir * 30)) ??
        tryPlace('cryomage', urgentLane.bridgeX - towardCenter * 28, clampDefenseY(team, threat.y - dir * 134)) ??
        (!myActivePylon
          ? tryPlace('pylon', ARENA_W / 2 - towardCenter * 24, team === 'red' ? 294 : 526)
          : null) ??
        tryPlace('archer', urgentLane.bridgeX - towardCenter * 30, clampDefenseY(team, threat.y - dir * 130)) ??
        tryPlace('sniper', urgentLane.bridgeX - towardCenter * 22, clampDefenseY(team, threat.y - dir * 188)) ??
        tryPlace('interceptor', threat.x, interceptY);
      if (generalPick) return generalPick;

      const rolePick = pickByRole('defense', urgentLane, threat);
      if (rolePick) return rolePick;
    }
  }

  // 4. Reinforce an active offensive push
  for (const laneRep of [left, right]) {
    if (laneRep.frontAlly && !isOnMyHalf(team, laneRep.frontAlly.y, 120)) {
      const attackingAllies = laneRep.allies.filter(
        (a) => !a.isBuilding && !isOnMyHalf(team, a.y, 48)
      );
      const hasSiege = attackingAllies.some(
        (a) => a.cardId === 'golem' || a.cardId === 'dreadnought'
      );

      if ((attackingAllies.length >= 2 || hasSiege) && findCardSlot(player, 'haste') !== -1) {
        const alreadyHasted = attackingAllies.some((a) => a.hasteTimer > 1.2);
        if (!alreadyHasted && (player.energy >= 4.2 || hasSiege)) {
          const hx = laneRep.frontAlly.x + jitter(10);
          const hy = Math.max(70, Math.min(750, laneRep.frontAlly.y + dir * 26));
          const hastePick = tryPlace('haste', hx, hy);
          if (hastePick) return hastePick;
        }
      }

      if (
        attackingAllies.length >= 2 &&
        player.energy >= 5.4 &&
        !units.some((u) => u.team === team && u.cardId === 'medic' && u.hp > 0)
      ) {
        const medicPick = tryPlace(
          'medic',
          laneRep.bridgeX + jitter(14),
          clampDefenseY(team, laneRep.frontAlly.y - dir * 90)
        );
        if (medicPick) return medicPick;
      }

      const hasTankFront = attackingAllies.some(
        (a) =>
          (a.cardId === 'golem' ||
            a.cardId === 'dreadnought' ||
            a.cardId === 'valkyrie' ||
            a.cardId === 'fighter' ||
            a.cardId === 'bulwark' ||
            a.cardId === 'colossus' ||
            a.cardId === 'leviathan') &&
          a.hp > a.maxHp * 0.38
      );
      const hasEnergyLead = player.energy - enemyEnergyEstimate >= 1.2 || player.energy >= 5.4;
      if (hasTankFront && attackingAllies.length <= 2 && hasEnergyLead) {
        const supX = laneRep.bridgeX + jitter(18);
        const supY = clampDefenseY(team, team === 'red' ? RIVER_TOP - 32 : RIVER_BOTTOM + 32);
        const sup =
          tryPlace('cryomage', supX, supY) ??
          tryPlace('necromancer', supX, supY) ??
          tryPlace('drake', supX, supY) ??
          tryPlace('archer', supX, supY) ??
          tryPlace('sniper', supX, clampDefenseY(team, supY - dir * 56)) ??
          tryPlace('interceptor', supX + jitter(16), supY) ??
          tryPlace('swarm', supX, supY);
        if (sup) return sup;
      }
    }
  }

  // 5. Back a slow siege unit marching from own base
  const slowSiege = units.find(
    (u) =>
      u.team === team &&
      (u.cardId === 'golem' || u.cardId === 'dreadnought' || u.cardId === 'colossus') &&
      isOnMyHalf(team, u.y) &&
      distToMyBase(team, u.y) > 180
  );
  if (slowSiege && player.energy >= 5.2) {
    const lane = slowSiege.x < ARENA_W / 2 ? left : right;
    if (lane.allies.length === 1) {
      const back =
        tryPlace('cryomage', slowSiege.x + jitter(18), clampDefenseY(team, slowSiege.y - dir * 48)) ??
        tryPlace('archer', slowSiege.x + jitter(18), clampDefenseY(team, slowSiege.y - dir * 48)) ??
        tryPlace('sniper', slowSiege.x + jitter(14), clampDefenseY(team, slowSiege.y - dir * 64)) ??
        tryPlace('interceptor', slowSiege.x + jitter(24), clampDefenseY(team, slowSiege.y - dir * 32)) ??
        tryPlace('valkyrie', slowSiege.x + jitter(16), clampDefenseY(team, slowSiege.y - dir * 34));
      if (back) return back;
    }
  }

  // 6. Proactive push, factory investment, or opposite-lane pressure
  const openLane =
    left.enemyTowerHp === 0 && right.enemyTowerHp > 0
      ? left
      : right.enemyTowerHp === 0 && left.enemyTowerHp > 0
        ? right
        : null;
  const pushThreshold = openLane ? 6.0 : doubleEnergy ? 7.0 : difficulty === 'tactician' ? 8.0 : 8.6;
  const counterAdvantage = player.energy >= 6.4 && player.energy - enemyEnergyEstimate >= 2.7;

  if (player.energy >= pushThreshold || counterAdvantage) {
    let targetLane: LaneReport;
    if (openLane) {
      targetLane = openLane;
    } else if (left.hasHeavyTank && !right.hasHeavyTank && player.energy >= 6.5 && !isOnMyHalf(team, left.hasHeavyTank.y, 175)) {
      targetLane = right;
    } else if (right.hasHeavyTank && !left.hasHeavyTank && player.energy >= 6.5 && !isOnMyHalf(team, right.hasHeavyTank.y, 175)) {
      targetLane = left;
    } else if (left.enemyTowerHp > 0 && right.enemyTowerHp > 0) {
      if (Math.abs(left.enemyTowerHp - right.enemyTowerHp) > 220) {
        targetLane = left.enemyTowerHp < right.enemyTowerHp ? left : right;
      } else {
        targetLane = left.allyScore > right.allyScore ? left : Math.random() < 0.5 ? left : right;
      }
    } else if (left.enemyTowerHp > 0 || right.enemyTowerHp > 0) {
      targetLane =
        Math.random() < 0.62
          ? left.enemyTowerHp === 0
            ? left
            : right
          : left.enemyTowerHp > 0
            ? left
            : right;
    } else {
      targetLane = Math.random() < 0.5 ? left : right;
    }

    const bx = targetLane.bridgeX + jitter(16);
    const backY = team === 'red' ? 114 : 706;
    const bridgeY = team === 'red' ? RIVER_TOP - 28 : RIVER_BOTTOM + 28;
    const factoryX = targetLane.lane === 'left' ? BRIDGE_LEFT_X - 18 : BRIDGE_RIGHT_X + 18;
    const factoryY = team === 'red' ? 120 : 700;

    // Invest in Drone Factory in backline safely when no active factory exists
    if (!myActiveReactor && player.energy >= 7.2) {
      const fac = tryPlace('reactor', factoryX, factoryY);
      if (fac) return fac;
    }

    const pushChoice =
      tryPlace('dreadnought', bx, backY) ??
      tryPlace('golem', bx, backY) ??
      // The Raider ignores troops, so it is only worth a slot when the lane is clear;
      // otherwise the Duelist leads, because it can actually fight what meets it.
      (targetLane.enemies.some((e) => !e.isBuilding && e.moveLayer === 'ground' && e.hp > 0)
        ? (tryPlace('duelist', bx, bridgeY) ??
          tryPlace('raider', bx, backY + dir * 18) ??
          tryPlace('wasps', bx + jitter(10), bridgeY))
        : (tryPlace('raider', bx, bridgeY) ??
          tryPlace('duelist', bx, bridgeY) ??
          tryPlace('wasps', bx + jitter(10), bridgeY))) ??
      tryPlace('icebreaker', bx, backY + dir * 18) ??
      tryPlace('colossus', bx, backY + dir * 26) ??
      tryPlace('pyromancer', bx, backY + dir * 30) ??
      tryPlace('shards', bx - jitter(8), bridgeY) ??
      tryPlace('leviathan', bx, bridgeY) ??
      tryPlace('valkyrie', bx, bridgeY) ??
      tryPlace('bulwark', bx, bridgeY) ??
      tryPlace('fighter', bx, bridgeY) ??
      tryPlace('mortar', bx, backY + dir * 34) ??
      tryPlace('stalker', bx + jitter(14), bridgeY) ??
      tryPlace('interceptor', bx + (targetLane.lane === 'left' ? -24 : 24), bridgeY) ??
      tryPlace('sniper', bx, backY + dir * 24) ??
      tryPlace('cryomage', bx, backY + dir * 28) ??
      tryPlace('archer', bx, backY + dir * 28) ??
      ((targetLane.groundCount >= 3 || targetLane.enemies.some((e) => e.isBuilding))
        ? tryPlace('imp', bx, bridgeY)
        : null) ??
      tryPlace('swarm', bx, bridgeY) ??
      (!myActivePylon ? tryPlace('pylon', ARENA_W / 2, team === 'red' ? 290 : 530) : null);

    if (pushChoice) return pushChoice;

    const rolePush = pickByRole(
      'offense',
      targetLane,
      targetLane.frontEnemy,
      clampDefenseY(team, team === 'red' ? RIVER_TOP - 42 : RIVER_BOTTOM + 42)
    );
    if (rolePush) return rolePush;
  }

  // 7. Safety valve: play whatever is affordable in a sensible spot so decks outside the
  //    preferred archetypes (e.g. all-new-character decks) never idle with full energy.
  const lane = urgentLane ?? (left.threatScore >= right.threatScore ? left : right);
  const threat = lane.frontEnemy;
  const defending = Boolean(threat && isOnMyHalf(team, threat.y, 120));
  const fallbackX = lane.bridgeX + jitter(26);
  const fallbackY = defending
    ? clampDefenseY(team, (threat?.y ?? RIVER_Y) - dir * 74)
    : clampDefenseY(team, team === 'red' ? RIVER_TOP - 46 : RIVER_BOTTOM + 46);

  const candidates = [0, 1, 2, 3]
    .map((slot) => ({ slot, def: CARDS[player.hand[slot]] }))
    .filter(({ def }) => def.role !== 'spell' && player.energy >= def.cost)
    .filter(({ slot }) => {
      const cardId = player.hand[slot];
      // Imp and medic are specialists: never dump them into a random spot
      if (cardId === 'imp' || cardId === 'medic') return false;
      return true;
    })
    .sort((a, b) => b.def.cost - a.def.cost);

  // Never sit on a full energy bar when the hand is all specialists
  if (candidates.length === 0 && player.energy >= 9.2) {
    const impSlot = findCardSlot(player, 'imp');
    const cycleY = team === 'red' ? 150 : 670;
    if (impSlot !== -1 && isValidDrop(team, 'imp', ARENA_W / 2, cycleY)) {
      return { slot: impSlot, x: ARENA_W / 2, y: cycleY };
    }
    const medicSlot = findCardSlot(player, 'medic');
    const ally = units.find((u) => u.team === team && !u.isBuilding && u.hp > 0);
    if (medicSlot !== -1 && ally) {
      const my = clampDefenseY(team, ally.y - dir * 44);
      if (isValidDrop(team, 'medic', ally.x, my)) return { slot: medicSlot, x: ally.x, y: my };
    }
  }

  if (!defending && player.energy < 3.5) return null;

  for (const { slot } of candidates) {
    const cardId = player.hand[slot];
    if (isValidDrop(team, cardId, fallbackX, fallbackY)) {
      return { slot, x: fallbackX, y: fallbackY };
    }
    const retreatY = clampDefenseY(team, team === 'red' ? 128 : 692);
    if (isValidDrop(team, cardId, fallbackX, retreatY)) {
      return { slot, x: fallbackX, y: retreatY };
    }
  }

  return null;
}
