import {
  ARENA_H,
  ARENA_W,
  CARDS,
  OVERTIME_TRIPLE_ENERGY_TIME,
  TOWER_CONFIG,
  TOWER_POSITIONS,
} from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { MatchEndWire, MatchState, PlayerStateWire } from '../game/net-protocol';
import type {
  CardId,
  HudSnapshot,
  MatchResult,
  PlayerStats,
  Projectile,
  ProjectileKind,
  ScreenPhase,
  Team,
  Tower,
  TowerSlot,
  Unit,
} from '../game/types';

const EMPTY_STATS: PlayerStats = { cardsPlayed: 0, energySpent: 0, towerDamage: 0, unitsDestroyed: 0, byCard: {} };

// The profile object is stable for the duration of a battle. Caching the
// derived level map avoids cloning 33 card entries for every snapshot/player.
const PROFILE_LEVEL_CACHE = new WeakMap<object, Record<CardId, number>>();

function levelMapFor(profile: HudSnapshot['profile']): Record<CardId, number> {
  const cached = PROFILE_LEVEL_CACHE.get(profile);
  if (cached) return cached;
  const levels = {} as Record<CardId, number>;
  for (const [id, progress] of Object.entries(profile.cards)) levels[id as CardId] = progress.level;
  PROFILE_LEVEL_CACHE.set(profile, levels);
  return levels;
}

function toPlayerStats(wire: MatchEndWire['blueStats']): PlayerStats {
  return { ...EMPTY_STATS, ...(wire ?? {}), byCard: wire?.byCard ?? {} };
}

/** Snapshot units are far lighter than engine units; rebuild what the renderer needs. */
function toUnit(state: MatchState['units'][number], mirror: boolean): Unit {
  const def = CARDS[state.c];
  return {
    id: state.id,
    team: mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm,
    cardId: state.c,
    level: state.lv,
    isBuilding: state.b === 1,
    x: mirror ? ARENA_W - state.x : state.x,
    y: mirror ? ARENA_H - state.y : state.y,
    vx: 0,
    vy: 0,
    kbX: 0,
    kbY: 0,
    radius: def.radius ?? 14,
    moveLayer: def.moveLayer ?? 'ground',
    targets: def.targets ?? 'ground',
    hp: state.hp,
    displayHp: state.hp,
    maxHp: state.mx,
    damage: def.damage ?? 0,
    range: def.range ?? 24,
    sightRange: def.sightRange ?? 140,
    attackInterval: def.attackInterval ?? 1,
    attackCooldown: 0,
    speed: def.speed ?? 0,
    angle: mirror ? state.a + Math.PI : state.a,
    deployTimer: state.d,
    deployDuration: def.deployTime ?? 0.55,
    lifeTimer: state.lt ?? 0,
    maxLife: state.ml ?? def.duration ?? 0,
    hitFlash: state.hf ?? 0,
    attackAnim: state.aa,
    walkPhase: state.w,
    stepTimer: 0,
    hasteTimer: state.ht ?? 0,
    slowTimer: state.sw ?? 0,
    freezeTimer: state.f,
    stunTimer: state.st ?? 0,
    spawnTimer: state.stm ?? 0,
    spawnInterval: state.spi ?? def.spawnInterval ?? 0,
    spawnPulse: state.sp ?? 0,
    chargeRatio: state.cr ?? 0,
    aimX: mirror ? ARENA_W - state.x : state.x,
    aimY: mirror ? ARENA_H - state.y : state.y,
    hasAimLock: false,
    lockedTargetKey: null,
    lockedEngagedKey: null,
    preferredLane:
      mirror ? (state.x < ARENA_W / 2 ? 'right' : 'left') : state.x < ARENA_W / 2 ? 'left' : 'right',
    stealthed: state.s === 1,
    stealthCooldown: 0,
    stealthRevealed: false,
    healCooldown: 0,
    splitSpawned: false,
    beamRamp: 0,
    beamAccum: 0,
    beamTargetKey: null,
  };
}

function toTower(state: MatchState['towers'][number], mirror: boolean): Tower {
  const rawSlot = state.sl as TowerSlot;
  const team = mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm;
  const slot = mirror
    ? rawSlot === 'left'
      ? 'right'
      : rawSlot === 'right'
        ? 'left'
        : rawSlot
    : rawSlot;
  const base = TOWER_POSITIONS[state.tm][rawSlot] ?? TOWER_POSITIONS[state.tm].left;
  const config = slot === 'citadel' ? TOWER_CONFIG.citadel : TOWER_CONFIG.lane;
  return {
    id: state.id,
    team,
    slot,
    level: state.lv,
    x: mirror ? ARENA_W - base.x : base.x,
    y: mirror ? ARENA_H - base.y : base.y,
    radius: config.radius,
    hp: state.hp,
    displayHp: state.hp,
    maxHp: state.mx,
    damage: config.damage,
    range: config.range,
    attackInterval: config.attackInterval,
    attackCooldown: 0,
    active: state.ac === 1,
    stunTimer: state.st ?? 0,
    awakenProgress: state.aw ?? (state.ac === 1 ? 1 : 0),
    destroyed: state.ds === 1,
    aimAngle: mirror ? state.a + Math.PI : state.a,
    recoil: state.rc ?? 0,
    hitFlash: state.hf ?? 0,
    hasteTimer: state.ht ?? 0,
    slowTimer: state.sw ?? 0,
    freezeTimer: state.f ?? 0,
    spinPhase: 0,
    lockedTargetKey: null,
  };
}

function toProjectile(state: MatchState['projectiles'][number], mirror: boolean): Projectile {
  const x = mirror ? ARENA_W - state.x : state.x;
  const y = mirror ? ARENA_H - state.y : state.y;
  const tx = mirror ? ARENA_W - (state.tx ?? state.x) : (state.tx ?? state.x);
  const ty = mirror ? ARENA_H - (state.ty ?? state.y) : (state.ty ?? state.y);
  return {
    id: state.id,
    team: mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm,
    kind: state.k as ProjectileKind,
    x,
    y,
    startX: x,
    startY: y,
    targetX: tx,
    targetY: ty,
    targetKey: null,
    speed: 0,
    progress: 0,
    duration: 0,
    arcHeight: 0,
    damage: 0,
    towerDamageMultiplier: 1,
    splashRadius: 0,
    slowDuration: 0,
    knockback: 0,
    angle: mirror ? state.a + Math.PI : state.a,
    trail: [],
  };
}

/**
 * Updates an existing unit object in place. Rebuilding every unit four times a
 * second (at 30 Hz × 2 snapshots) was the largest source of client GC pauses.
 */
function updateUnit(target: Unit, state: MatchState['units'][number], mirror: boolean, snapshotDt: number): void {
  const def = CARDS[state.c];
  const oldX = target.x;
  const oldY = target.y;
  const x = mirror ? ARENA_W - state.x : state.x;
  const y = mirror ? ARENA_H - state.y : state.y;
  target.team = mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm;
  target.cardId = state.c;
  target.level = state.lv;
  target.isBuilding = state.b === 1;
  target.x = x;
  target.y = y;
  target.kbX = 0;
  target.kbY = 0;
  target.radius = def.radius ?? 14;
  target.moveLayer = def.moveLayer ?? 'ground';
  target.targets = def.targets ?? 'ground';
  target.hp = state.hp;
  target.displayHp = state.hp;
  target.maxHp = state.mx;
  target.damage = def.damage ?? 0;
  target.range = def.range ?? 24;
  target.sightRange = def.sightRange ?? 140;
  target.attackInterval = def.attackInterval ?? 1;
  target.attackCooldown = 0;
  target.speed = def.speed ?? 0;
  target.angle = mirror ? state.a + Math.PI : state.a;
  target.deployTimer = state.d;
  target.deployDuration = def.deployTime ?? 0.55;
  target.lifeTimer = state.lt ?? 0;
  target.maxLife = state.ml ?? def.duration ?? 0;
  target.hitFlash = state.hf ?? 0;
  target.attackAnim = state.aa;
  target.walkPhase = state.w;
  target.stepTimer = 0;
  target.hasteTimer = state.ht ?? 0;
  target.slowTimer = state.sw ?? 0;
  target.freezeTimer = state.f;
  target.stunTimer = state.st ?? 0;
  target.spawnTimer = state.stm ?? 0;
  target.spawnInterval = state.spi ?? def.spawnInterval ?? 0;
  target.spawnPulse = state.sp ?? 0;
  target.chargeRatio = state.cr ?? 0;
  target.aimX = x;
  target.aimY = y;
  target.hasAimLock = false;
  target.lockedTargetKey = null;
  target.lockedEngagedKey = null;
  target.preferredLane =
    mirror ? (state.x < ARENA_W / 2 ? 'right' : 'left') : state.x < ARENA_W / 2 ? 'left' : 'right';
  target.stealthed = state.s === 1;
  target.stealthCooldown = 0;
  target.stealthRevealed = false;
  target.healCooldown = 0;
  target.splitSpawned = false;
  target.beamRamp = 0;
  target.beamAccum = 0;
  target.beamTargetKey = null;
  if (!target.isBuilding) {
    const maxSpeed = Math.max(30, (def.speed ?? 50) * 1.8);
    const vx = (x - oldX) / snapshotDt;
    const vy = (y - oldY) / snapshotDt;
    const speed = Math.hypot(vx, vy);
    const k = speed > maxSpeed ? maxSpeed / speed : 1;
    target.vx = vx * k;
    target.vy = vy * k;
  } else {
    target.vx = 0;
    target.vy = 0;
  }
}

function updateTower(target: Tower, state: MatchState['towers'][number], mirror: boolean): void {
  const rawSlot = state.sl as TowerSlot;
  target.team = mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm;
  target.slot = mirror
    ? rawSlot === 'left'
      ? 'right'
      : rawSlot === 'right'
        ? 'left'
        : rawSlot
    : rawSlot;
  const base = TOWER_POSITIONS[state.tm][rawSlot] ?? TOWER_POSITIONS[state.tm].left;
  target.x = mirror ? ARENA_W - base.x : base.x;
  target.y = mirror ? ARENA_H - base.y : base.y;
  target.level = state.lv;
  target.hp = state.hp;
  target.displayHp = state.hp;
  target.maxHp = state.mx;
  target.active = state.ac === 1;
  target.stunTimer = state.st ?? 0;
  target.awakenProgress = state.aw ?? (state.ac === 1 ? 1 : 0);
  target.destroyed = state.ds === 1;
  target.aimAngle = mirror ? state.a + Math.PI : state.a;
  target.recoil = state.rc ?? 0;
  target.hitFlash = state.hf ?? 0;
  target.hasteTimer = state.ht ?? 0;
  target.slowTimer = state.sw ?? 0;
  target.freezeTimer = state.f ?? 0;
}

function updateProjectile(
  target: Projectile,
  state: MatchState['projectiles'][number],
  mirror: boolean
): void {
  const oldX = target.x;
  const oldY = target.y;
  target.team = mirror ? (state.tm === 'blue' ? 'red' : 'blue') : state.tm;
  target.kind = state.k as ProjectileKind;
  target.x = mirror ? ARENA_W - state.x : state.x;
  target.y = mirror ? ARENA_H - state.y : state.y;
  target.startX = target.x;
  target.startY = target.y;
  target.targetX = mirror ? ARENA_W - (state.tx ?? state.x) : (state.tx ?? state.x);
  target.targetY = mirror ? ARENA_H - (state.ty ?? state.y) : (state.ty ?? state.y);
  target.targetKey = null;
  target.speed = 0;
  target.progress = 0;
  target.duration = 0;
  target.arcHeight = 0;
  target.damage = 0;
  target.towerDamageMultiplier = 1;
  target.splashRadius = 0;
  target.slowDuration = 0;
  target.knockback = 0;
  target.angle = mirror ? state.a + Math.PI : state.a;
  target.trail.push({ x: oldX, y: oldY });
  if (target.trail.length > 16) target.trail.splice(0, target.trail.length - 16);
}

function writePlayer(enginePlayer: GameEngine['players'][Team], state: PlayerStateWire): void {
  enginePlayer.energy = state.energy;
  enginePlayer.maxEnergy = state.maxEnergy ?? enginePlayer.maxEnergy;
  // Mutate in place: this runs twice per 31 Hz snapshot, so handing a fresh
  // tuple to the renderer four times a frame is avoidable GC pressure.
  for (let i = 0; i < enginePlayer.hand.length; i++) {
    enginePlayer.hand[i] = state.hand[i] ?? state.hand[0];
  }
  for (let i = 0; i < enginePlayer.queue.length; i++) enginePlayer.queue[i] = state.next;
  // selectedSlot is a local UI choice (click-to-place never goes through the server),
  // so a snapshot must not overwrite it; deploy reads it on the next click.
  enginePlayer.lastEnergyInt = Math.floor(state.energy);
}

/**
 * Makes the local engine a read-only mirror of the authoritative server state,
 * so the existing renderer, previews and HUD keep working unchanged.
 */
export function syncEngineFromState(
  engine: GameEngine,
  state: MatchState,
  localSide: Team,
  localSeat: 0 | 1 = 0,
  snapshotDt = 1 / 30
): void {
  // For the red player the whole world is mirrored so the local side is always
  // rendered as blue at the bottom of the screen.
  const mirror = localSide === 'red';
  const localPrimary = localSide === 'blue' ? state.blue : state.red;
  const localSecondary = localSide === 'blue' ? state.blue2 : state.red2;
  const own = localSeat === 1 ? localSecondary ?? localPrimary : localPrimary;
  const enemy = localSide === 'blue' ? state.red : state.blue;
  const previousUnits = new Map(engine.units.map((unit) => [unit.id, unit]));
  const nextUnits: Unit[] = [];
  for (const unit of state.units) {
    const existing = previousUnits.get(unit.id);
    if (existing) {
      updateUnit(existing, unit, mirror, snapshotDt);
      nextUnits.push(existing);
    } else {
      nextUnits.push(toUnit(unit, mirror));
    }
  }
  engine.units = nextUnits;

  const previousTowers = new Map(engine.towers.map((tower) => [tower.id, tower]));
  const nextTowers: Tower[] = [];
  for (const tower of state.towers) {
    const existing = previousTowers.get(tower.id);
    if (existing) {
      updateTower(existing, tower, mirror);
      nextTowers.push(existing);
    } else {
      nextTowers.push(toTower(tower, mirror));
    }
  }
  engine.towers = nextTowers;

  const previousProjectiles = new Map(engine.projectiles.map((projectile) => [projectile.id, projectile]));
  const nextProjectiles: Projectile[] = [];
  for (const projectile of state.projectiles) {
    const existing = previousProjectiles.get(projectile.id);
    if (existing) {
      updateProjectile(existing, projectile, mirror);
      nextProjectiles.push(existing);
    } else {
      nextProjectiles.push(toProjectile(projectile, mirror));
    }
  }
  engine.projectiles = nextProjectiles;
  engine.hasteZones = (state.hasteZones ?? []).map((zone) => ({
    id: zone.id,
    team: mirror ? (zone.tm === 'blue' ? 'red' : 'blue') : zone.tm,
    x: mirror ? ARENA_W - zone.x : zone.x,
    y: mirror ? ARENA_H - zone.y : zone.y,
    radius: zone.r,
    timer: zone.timer,
    duration: zone.dur,
    phase: zone.phase,
  }));
  for (const event of state.events ?? []) {
    engine.applyEffectEvent(mirror ? mirrorEffect(event) : event);
  }
  engine.bombs = (state.bombs ?? []).map((bomb) => ({
    id: bomb.id,
    team: mirror ? (bomb.tm === 'blue' ? 'red' : 'blue') : bomb.tm,
    x: mirror ? ARENA_W - bomb.x : bomb.x,
    y: mirror ? ARENA_H - bomb.y : bomb.y,
    timer: bomb.timer,
    duration: bomb.dur,
    radius: bomb.r,
    damage: bomb.d,
  }));
  // A late snapshot must not resurrect a finished battle: the terminal
  // game-over state comes from match.over/match.end and stays until the player
  // returns to the menu.
  if (engine.phase !== 'gameover' || state.phase === 'gameover') {
    engine.phase = state.phase as ScreenPhase;
  }
  engine.doubleEnergy = state.doubleEnergy;
  engine.tripleEnergy = state.tripleEnergy ?? (state.overtime && state.timeLeft <= OVERTIME_TRIPLE_ENERGY_TIME);
  engine.overtime = state.overtime;
  engine.tiebreak = Boolean(state.tiebreak);
  engine.timeLeft = state.timeLeft;
  // In-arena banners, screen shake and the double/triple energy flash.
  engine.banner = state.banner ? { ...state.banner } : null;
  engine.shakeMag = state.shake ?? 0;
  engine.surgeFlash = state.surgeFlash ?? 0;
  // The local player always sits in the blue seat so the existing HUD/tray stay usable;
  // the canvas is rotated for the red side instead.
  writePlayer(engine.players.blue, own);
  writePlayer(engine.players.red, enemy);
}

function playerSnapshot(
  state: PlayerStateWire,
  towers: MatchState['towers'],
  side: Team,
  previous: HudSnapshot['blue'] | null,
  levels: Record<CardId, number>
): HudSnapshot['blue'] {
  const citadel = towers.find((tower) => tower.tm === side && tower.sl === 'citadel');
  const versions = previous
    ? previous.hand.map((card, index) => (card === state.hand[index] ? previous.slotVersions[index] : previous.slotVersions[index] + 1))
    : [1, 1, 1, 1];
  return {
    energy: state.energy,
    maxEnergy: state.maxEnergy ?? 10,
    hand: [...state.hand] as [CardId, CardId, CardId, CardId],
    slotVersions: versions as [number, number, number, number],
    nextCard: state.next,
    selectedSlot: state.selectedSlot,
    citadelHp: citadel ? citadel.hp : 0,
    citadelMaxHp: citadel ? citadel.mx : TOWER_CONFIG.citadel.maxHp,
    citadelActive: citadel ? citadel.ac === 1 : false,
    towerLevel: 1,
    cardLevels: levels,
    crowns: state.crowns,
  };
}

export function hudFromState(
  state: MatchState,
  side: Team,
  base: HudSnapshot,
  previous: HudSnapshot | null = null,
  localSelected: number | null = null,
  seat: 0 | 1 = 0
): HudSnapshot {
  const sidePrimary = side === 'blue' ? state.blue : state.red;
  const sideSecondary = side === 'blue' ? state.blue2 : state.red2;
  const foeTeam: Team = side === 'blue' ? 'red' : 'blue';
  const my = seat === 1 ? sideSecondary ?? sidePrimary : sidePrimary;
  const ally = seat === 1 ? sidePrimary : sideSecondary;
  const foe = side === 'blue' ? state.red : state.blue;
  const foeAlly = side === 'blue' ? state.red2 : state.blue2;
  const duo = Boolean(state.blue2 || state.red2);
  const levels = levelMapFor(base.profile);
  return {
    ...base,
    mode: duo ? '2v2' : 'online',
    timeLimit: true,
    winCondition: 'citadel',
    // Once a result exists the game-over screen is terminal until the player
    // leaves the match, even if a delayed snapshot still says "playing".
    phase: previous?.result ? 'gameover' : (state.phase as ScreenPhase),
    tripleEnergy: state.tripleEnergy ?? (state.overtime && state.timeLeft <= OVERTIME_TRIPLE_ENERGY_TIME),
    overtime: state.overtime,
    tiebreak: Boolean(state.tiebreak),
    timeLeft: state.timeLeft,
    doubleEnergy: state.doubleEnergy,
    // Never drop the game-over screen while waiting for the final match.end
    result:
      previous?.result ??
      (state.phase === 'gameover'
        ? {
            winner:
              state.blue.crowns === state.red.crowns
                ? ('draw' as const)
                : state.blue.crowns > state.red.crowns
                  ? ('blue' as const)
                  : ('red' as const),
            reason: 'Бой завершён',
            blueCrowns: side === 'blue' ? state.blue.crowns : state.red.crowns,
            redCrowns: side === 'blue' ? state.red.crowns : state.blue.crowns,
            blueStats: EMPTY_STATS,
            redStats: EMPTY_STATS,
            durationPlayed: Math.round(180 - state.timeLeft),
            reward: null,
          }
        : null),
    blue: {
      ...playerSnapshot(my, state.towers, side, previous?.blue ?? null, levels),
      selectedSlot: localSelected,
    },
    red: playerSnapshot(foe, state.towers, foeTeam, previous?.red ?? null, levels),
    ally: ally
      ? playerSnapshot(ally, state.towers, side, previous?.ally ?? null, levels)
      : undefined,
    enemyAlly: foeAlly
      ? playerSnapshot(foeAlly, state.towers, foeTeam, previous?.enemyAlly ?? null, levels)
      : undefined,
  };
}

/**
 * Visual-only extrapolation between authoritative snapshots. Gameplay stays on
 * the server; this just keeps units moving smoothly at 60 fps.
 */
function mirrorEffect(event: import('../game/types').EffectEvent): import('../game/types').EffectEvent {
  const flipX = (value: number) => ARENA_W - value;
  const flipY = (value: number) => ARENA_H - value;
  switch (event.k) {
    case 'm':
      return { ...event, x: flipX(event.x), y: flipY(event.y), angle: event.angle + Math.PI };
    case 'beam':
      return {
        ...event,
        x1: flipX(event.x1),
        y1: flipY(event.y1),
        x2: flipX(event.x2),
        y2: flipY(event.y2),
      };
    case 'slash':
      return { ...event, x: flipX(event.x), y: flipY(event.y), angle: event.angle + Math.PI };
    case 'decal':
      return { ...event, x: flipX(event.x), y: flipY(event.y) };
    case 'p':
      return {
        ...event,
        p: {
          ...event.p,
          x: flipX(event.p.x),
          y: flipY(event.p.y),
          vx: -event.p.vx,
          vy: -event.p.vy,
          rotation: event.p.rotation + Math.PI,
        },
      };
    case 's':
      // Sound cues are not positional and must be forwarded unchanged.
      return event;
    default:
      return { ...event, x: flipX(event.x), y: flipY(event.y) };
  }
}

export function extrapolateOnline(engine: GameEngine, dt: number): void {
  for (const unit of engine.units) {
    if (unit.isBuilding || unit.deployTimer > 0) continue;
    if (unit.vx === 0 && unit.vy === 0) continue;
    unit.x = Math.max(8, Math.min(ARENA_W - 8, unit.x + unit.vx * dt));
    unit.y = Math.max(8, Math.min(ARENA_H - 8, unit.y + unit.vy * dt));
  }
}

export function resultFromOver(
  end: {
    winner: Team | 'draw';
    blueCrowns: number;
    redCrowns: number;
    byForfeit: boolean;
    duration: number;
    reason?: string;
  },
  side: Team
): MatchResult {
  const won = end.winner === side;
  const localBlue = side === 'blue';
  return {
    winner: end.winner === 'draw' ? 'draw' : won ? 'blue' : 'red',
    reason: end.reason ?? 'Бой завершён',
    blueCrowns: localBlue ? end.blueCrowns : end.redCrowns,
    redCrowns: localBlue ? end.redCrowns : end.blueCrowns,
    blueStats: EMPTY_STATS,
    redStats: EMPTY_STATS,
    durationPlayed: end.duration,
    reward: null,
  };
}

export function resultFromEnd(end: MatchEndWire, side: Team): MatchResult {
  // The HUD always treats the local player as blue, so translate the server's
  // absolute teams into the local perspective (red players were seeing wins as losses).
  const won = end.winner === side;
  const localBlue = side === 'blue';
  return {
    winner: end.winner === 'draw' ? 'draw' : won ? 'blue' : 'red',
    reason: end.byForfeit
      ? won
        ? 'Соперник покинул бой'
        : 'Вы покинули бой'
      : (end.reason ?? 'Цитадель уничтожена'),
    blueCrowns: localBlue ? end.blueCrowns : end.redCrowns,
    redCrowns: localBlue ? end.redCrowns : end.blueCrowns,
    blueStats: toPlayerStats(localBlue ? end.blueStats : end.redStats),
    redStats: toPlayerStats(localBlue ? end.redStats : end.blueStats),
    durationPlayed: end.duration,
    reward: null,
  };
}
