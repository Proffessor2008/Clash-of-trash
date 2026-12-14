export type Team = 'blue' | 'red';

export type GameMode = 'bot' | 'local2p' | 'online' | 'training' | '2v2';
export type Difficulty = 'normal' | 'tactician';
export type WinCondition = 'citadel' | 'crowns' | 'none';
export type ScreenPhase = 'menu' | 'playing' | 'paused' | 'finishing' | 'gameover';

export type CardId =
  | 'fighter'
  | 'archer'
  | 'golem'
  | 'swarm'
  | 'interceptor'
  | 'orb'
  | 'haste'
  | 'pylon'
  | 'valkyrie'
  | 'cryomage'
  | 'sniper'
  | 'dreadnought'
  | 'frost'
  | 'reactor'
  | 'bulwark'
  | 'medic'
  | 'stalker'
  | 'mortar'
  | 'leviathan'
  | 'imp'
  | 'crossbow'
  | 'log'
  | 'drill'
  | 'golemite'
  | 'shards'
  | 'wasps'
  | 'flak'
  | 'raider'
  | 'duelist'
  | 'pyromancer'
  | 'colossus'
  | 'glitch'
  | 'necromancer'
  | 'drake'
  | 'inferno'
  | 'rocket'
  | 'desant'
  | 'fang'
  | 'crater'
  | 'icebreaker'
  | 'stormtroopers'
  | 'ram';

export type CardRole = 'troop' | 'spell' | 'building';
export type CardRarity = 'core' | 'rare' | 'epic';
export type MoveLayer = 'ground' | 'air';
export type TargetPreference = 'ground' | 'both' | 'buildings';
export type TowerSlot = 'left' | 'right' | 'citadel';
/** How the character deals its damage — shown in the collection UI and used by balance rules. */
export type AttackType = 'melee' | 'ranged' | 'splash' | 'beam' | 'artillery' | 'heal' | 'none';
/** How the character crosses the plasma rift: over the bridges, straight through, or flying. */
export type RiverCrossing = 'bridge' | 'ford' | 'air';
/** Target selection flavour: closest enemy or the squishiest one in sight. */
export type TargetPriority = 'nearest' | 'fragile';

export interface CardDef {
  id: CardId;
  name: string;
  subtitle: string;
  cost: number;
  role: CardRole;
  rarity: CardRarity;
  isNew?: boolean;
  count?: number;
  hp?: number;
  damage?: number;
  towerDamageMultiplier?: number;
  attackInterval?: number;
  range?: number;
  sightRange?: number;
  speed?: number;
  radius?: number;
  moveLayer?: MoveLayer;
  targets?: TargetPreference;
  spellRadius?: number;
  splashRadius?: number;
  whirlwindRadius?: number;
  slowDuration?: number;
  freezeDuration?: number;
  towerFreezeDuration?: number;
  /** Digital stun: the target cannot move, attack or tick cooldowns. */
  stunDuration?: number;
  spawnInterval?: number;
  spawnCount?: number;
  /** Card spawned by a passive spawner unit (Necromancer). */
  spawnCardId?: CardId;
  /** Scatter radius used by spell drop-pods (Десант). */
  spawnScatter?: number;
  deathSpawnCount?: number;
  duration?: number;
  projectileSpeed?: number;
  deployTime?: number;
  knockback?: number;
  /** Presentation + balance metadata */
  attackType?: AttackType;
  riverCrossing?: RiverCrossing;
  targetPriority?: TargetPriority;
  /** Flat reduction of every non-spell hit (spells ignore armor). */
  armor?: number;
  /** Opens the fight hidden; attacks and nearby enemies reveal the character. */
  stealth?: boolean;
  stealthReveal?: number;
  /** Support characters: healing pulse. */
  healAmount?: number;
  healRadius?: number;
  /** Artillery dead zone: cannot attack targets closer than this. */
  minRange?: number;
  /** Takes reduced damage while standing in the rift. */
  riverDamageReduction?: number;
  /** Detonates on death, damaging enemies of the owner. */
  deathBlast?: number;
  deathBlastRadius?: number;
  /** Slow applied to enemy units by the death explosion (Icebreaker). */
  deathSlowDuration?: number;
  /** Multiplier for the death slow (0.35 = slowed by 65%). */
  deathSlowPower?: number;
  accent: string;
  description: string;
}

export interface DeckPreset {
  id: string;
  name: string;
  cards: CardId[];
}

export interface Tower {
  id: string;
  team: Team;
  slot: TowerSlot;
  level: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  displayHp: number;
  maxHp: number;
  damage: number;
  range: number;
  attackInterval: number;
  attackCooldown: number;
  active: boolean;
  awakenProgress: number;
  destroyed: boolean;
  aimAngle: number;
  recoil: number;
  hitFlash: number;
  hasteTimer: number;
  slowTimer: number;
  /** Per-effect slow multiplier; undefined = default slow strength. */
  slowFactor?: number;
  freezeTimer: number;
  stunTimer: number;
  spinPhase: number;
  /** Tower keeps shooting this unit until it dies or leaves firing range. */
  lockedTargetKey: string | null;
}

export interface Unit {
  id: number;
  team: Team;
  cardId: CardId;
  level: number;
  isBuilding: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kbX: number;
  kbY: number;
  radius: number;
  moveLayer: MoveLayer;
  targets: TargetPreference;
  hp: number;
  displayHp: number;
  maxHp: number;
  damage: number;
  range: number;
  sightRange: number;
  attackInterval: number;
  attackCooldown: number;
  speed: number;
  angle: number;
  deployTimer: number;
  deployDuration: number;
  lifeTimer: number;
  maxLife: number;
  hitFlash: number;
  attackAnim: number;
  walkPhase: number;
  stepTimer: number;
  hasteTimer: number;
  slowTimer: number;
  /** Per-effect slow multiplier; undefined = default slow strength. */
  slowFactor?: number;
  freezeTimer: number;
  /** Glitch stun: freezes AI, attack and cooldown timers without the ice visuals. */
  stunTimer: number;
  spawnTimer: number;
  spawnInterval: number;
  spawnPulse: number;
  chargeRatio: number;
  aimX: number;
  aimY: number;
  hasAimLock: boolean;
  lockedTargetKey: string | null;
  /** Set once the unit has actually attacked the locked target. */
  lockedEngagedKey: string | null;
  preferredLane: 'left' | 'right';
  /** Hidden from enemies until they get too close or the character strikes. */
  stealthed: boolean;
  /** Seconds left until a revealed assassin can hide again. */
  stealthCooldown: number;
  /** Once the assassin strikes, it stays visible for the rest of the battle. */
  stealthRevealed: boolean;
  /** Support characters: cooldown until the next healing pulse. */
  healCooldown: number;
  /** Ram spends itself on impact and must not spawn its two troops twice. */
  splitSpawned: boolean;
  /** Helios beam ramp: seconds held on the current target and fractional damage accumulator. */
  beamRamp: number;
  beamAccum: number;
  beamTargetKey: string | null;
}

export type ProjectileKind =
  | 'arrow'
  | 'drone'
  | 'air'
  | 'frost'
  | 'bomb'
  | 'shell'
  | 'tower'
  | 'citadel'
  | 'pylon'
  | 'orb'
  | 'log'
  | 'flak'
  | 'fire'
  | 'necro'
  | 'plasma'
  | 'rocket'
  | 'desant'
  | 'crater'
  | 'rail';

export interface Projectile {
  id: number;
  team: Team;
  kind: ProjectileKind;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetKey: string | null;
  speed: number;
  progress: number;
  duration: number;
  arcHeight: number;
  damage: number;
  towerDamageMultiplier: number;
  splashRadius: number;
  slowDuration: number;
  knockback: number;
  angle: number;
  trail: Array<{ x: number; y: number }>;
  /** Units already damaged by a rolling log (one hit per unit). */
  hitIds?: number[];
  /** Towers already damaged by a rolling log. */
  hitTowerIds?: string[];
}

/** World sounds produced by the authoritative simulation and replayed by online clients. */
export type WorldSoundId =
  | 'deploy'
  | 'melee'
  | 'heal'
  | 'droneZap'
  | 'golemSlam'
  | 'arrow'
  | 'airShot'
  | 'towerShot'
  | 'pylonZap'
  | 'orbLaunch'
  | 'orbExplode'
  | 'whirlwind'
  | 'frostBolt'
  | 'frostHit'
  | 'frostNova'
  | 'iceShatter'
  | 'railgun'
  | 'bombExplode'
  | 'factorySpawn'
  | 'haste'
  | 'towerDestroy'
  | 'citadelAwaken'
  | 'doubleEnergy'
  | 'unitDeath';

/** A single sound the world simulation would have played. */
export interface SoundCue {
  id: WorldSoundId;
  team?: Team;
  role?: CardRole;
  /** Heavy citadel shot vs a regular tower shot. */
  heavy?: boolean;
  /** Citadel destruction vs a regular tower. */
  citadel?: boolean;
}

/**
 * The sound API used by the game simulation. The browser plays it through
 * `SoundEngine`; the server records it and forwards cues to both clients.
 */
export interface GameAudio {
  unlock(): void;
  isMuted(): boolean;
  setMuted(value: boolean): void;
  toggleMute(): boolean;
  playSelect(): void;
  playCantAfford(): void;
  playDeploy(team: Team, role: CardRole): void;
  playMelee(): void;
  playHeal(): void;
  playDroneZap(): void;
  playGolemSlam(): void;
  playArrow(): void;
  playAirShot(): void;
  playTowerShot(heavy?: boolean): void;
  playPylonZap(): void;
  playOrbLaunch(): void;
  playOrbExplode(): void;
  playWhirlwind(): void;
  playFrostBolt(): void;
  playFrostHit(): void;
  playFrostNova(): void;
  playIceShatter(): void;
  playRailgun(): void;
  playBombExplode(): void;
  playFactorySpawn(): void;
  playHaste(): void;
  playTowerDestroy(isCitadel: boolean): void;
  playCitadelAwaken(): void;
  playDoubleEnergy(): void;
  playMatchStart(): void;
  playUnitDeath(): void;
  playEnergyTick(): void;
  playVictory(): void;
  playDefeat(): void;
  playCardUpgrade(): void;
  playCapsuleOpen(): void;
  playArenaUp(): void;
  playCue(cue: SoundCue): void;
}

export type EffectEvent =
  | {
      k: 'b';
      x: number;
      y: number;
      count: number;
      colors: string[];
      speedMin: number;
      speedMax: number;
      sizeMin: number;
      sizeMax: number;
      lifeMin: number;
      lifeMax: number;
      shape: Particle['shape'];
      additive: boolean;
    }
  | {
      k: 'r';
      x: number;
      y: number;
      startSize: number;
      endSize: number;
      color: string;
      maxLife: number;
      additive: boolean;
    }
  | { k: 'm'; x: number; y: number; angle: number; size: number; color: string }
  | { k: 't'; x: number; y: number; text: string; color: string; bold: boolean; scale: number }
  | { k: 's'; cue: SoundCue }
  | {
      k: 'beam';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      coreColor: string;
      width: number;
      maxLife: number;
      jagged: boolean;
      kind: BeamEffect['kind'];
    }
  | {
      k: 'slash';
      x: number;
      y: number;
      angle: number;
      radius: number;
      color: string;
      maxLife: number;
      heavy: boolean;
      fullCircle?: boolean;
    }
  | {
      k: 'decal';
      x: number;
      y: number;
      radius: number;
      kind: Decal['kind'];
      color: string;
      maxLife: number;
      seed: number;
    }
  | { k: 'p'; p: Particle };

export interface TimedBomb {
  id: number;
  team: Team;
  x: number;
  y: number;
  timer: number;
  duration: number;
  radius: number;
  damage: number;
}

export interface HasteZone {
  id: number;
  team: Team;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape:
    | 'circle'
    | 'diamond'
    | 'spark'
    | 'ring'
    | 'shard'
    | 'chevron'
    | 'snowflake'
    | 'smoke'
    | 'pixel';
  rotation: number;
  vRot: number;
  drag: number;
  additive?: boolean;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  width: number;
  life: number;
  maxLife: number;
  jagged: boolean;
  kind: 'zap' | 'rail';
}

export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  heavy: boolean;
  fullCircle?: boolean;
}

export interface Decal {
  x: number;
  y: number;
  radius: number;
  kind: 'scorch' | 'rubble' | 'step' | 'frost' | 'towerRuin' | 'glitch';
  color: string;
  life: number;
  maxLife: number;
  seed: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  bold: boolean;
}

export interface BannerEvent {
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

/** Per-card contribution inside one match. Powers balance telemetry. */
export interface CardMatchStats {
  plays: number;
  elixir: number;
}

export interface PlayerStats {
  cardsPlayed: number;
  energySpent: number;
  towerDamage: number;
  unitsDestroyed: number;
  /** Keyed by card id; cards that were never played are absent. */
  byCard: Partial<Record<CardId, CardMatchStats>>;
}

export interface PlayerState {
  team: Team;
  energy: number;
  maxEnergy: number;
  hand: [CardId, CardId, CardId, CardId];
  slotVersions: [number, number, number, number];
  queue: [CardId, CardId, CardId, CardId];
  selectedSlot: number | null;
  lastEnergyInt: number;
  energyPulse: number;
  stats: PlayerStats;
}

export interface PreviewInput {
  team: Team;
  slot: number;
  cardId: CardId;
  x: number;
  y: number;
  inArena: boolean;
  valid: boolean;
  clampedX: number;
  clampedY: number;
  source: 'drag' | 'hover' | 'reticle';
}

export interface KeyboardReticle {
  active: boolean;
  x: number;
  y: number;
}

export type ArenaId =
  | 'bastion'
  | 'frost'
  | 'forge'
  | 'biolab'
  | 'ziggurat'
  | 'astral'
  | 'dunes'
  | 'neon'
  | 'clockwork'
  | 'abyss'
  | 'storm'
  | 'aurora';

export type ArenaGlyphShape =
  | 'hex'
  | 'snowflake'
  | 'chevron'
  | 'circle'
  | 'sun'
  | 'star'
  | 'wave'
  | 'grid'
  | 'gear'
  | 'bolt'
  | 'shell'
  | 'aurora';

/** Border/edge architecture family, drawn around the battlefield frame. */
export type ArenaEdgeStyle =
  | 'armored'
  | 'crystal'
  | 'magma'
  | 'bio'
  | 'temple'
  | 'astral'
  | 'sandstone'
  | 'circuit'
  | 'riveted'
  | 'coral'
  | 'storm'
  | 'aurora';

/** Set dressing family, drawn on the floor near the edges of the arena. */
export type ArenaDecorStyle =
  | 'bastion'
  | 'frost'
  | 'forge'
  | 'biolab'
  | 'ziggurat'
  | 'astral'
  | 'dunes'
  | 'neon'
  | 'clockwork'
  | 'abyss'
  | 'storm'
  | 'aurora';

export interface ArenaTheme {
  id: ArenaId;
  index: number;
  roman: string;
  name: string;
  subtitle: string;
  minTrophies: number;
  botLevel: number;
  accent: string;
  badgeClass: string;
  pageBg: string;
  topHalo: string;
  bottomHalo: string;
  outerStops: [string, string, string];
  floorStops: [string, string, string, string, string, string];
  tileNorthTint: string;
  tileSouthTint: string;
  tileDarkAlpha: number;
  glyphShape: ArenaGlyphShape;
  glyphNorth: string;
  glyphSouth: string;
  centerEmblemNorth: string;
  centerEmblemSouth: string;
  redAura: string;
  blueAura: string;
  roadMidAlpha: number;
  roadTintRgb: string;
  rearLinkRed: string;
  rearLinkBlue: string;
  padRedStroke: string;
  padRedFill: string;
  padRedGlow: string;
  padBlueStroke: string;
  padBlueFill: string;
  padBlueGlow: string;
  wallStops: [string, string, string];
  rimTop: string;
  rimMid: string;
  rimBot: string;
  cornerTop: string;
  cornerTopCore: string;
  cornerBot: string;
  cornerBotCore: string;
  riftStops: [string, string, string, string, string];
  riftVein: string;
  riftWellCore: string;
  riftWellRing: string;
  riftWaveBright: string;
  riftWaveSoft: string;
  riftStreak: string;
  riftCurb: string;
  riftVent: string;
  bridgeTop: string;
  bridgeMid: string;
  bridgeBot: string;
  bridgeAura: string;
  bridgeCenterMid: string;
  bridgeRailLight: string;
  bridgeRailMid: string;
  bridgeRailDark: string;
  bridgeLampMid: string;
  ambientColors: [string, string];
  ambientShape: 'diamond' | 'snowflake' | 'circle' | 'spark';
  /** Edge frame architecture — each arena gets a recognisable border silhouette. */
  edgeStyle: ArenaEdgeStyle;
  /** Environmental set dressing placed around the map edges. */
  decor: ArenaDecorStyle;
  hasLavaCracks?: boolean;
  hasIceSheen?: boolean;
  hasStars?: boolean;
  hasBioBubbles?: boolean;
}

export interface CardProgress {
  level: number;
  copies: number;
}

export interface ProfileState {
  coins: number;
  trophies: number;
  bestTrophies: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  cards: Record<CardId, CardProgress>;
  claimedMilestones: number[];
}

export interface CardReward {
  cardId: CardId;
  amount: number;
  canUpgradeNow: boolean;
}

export interface MatchReward {
  trophyDelta: number;
  coins: number;
  streakBonus: number;
  previousTrophies: number;
  newTrophies: number;
  previousArenaIndex: number;
  newArenaIndex: number;
  arenaChanged: 'up' | 'down' | 'none';
  unlockedMilestone: number | null;
  cards: CardReward[];
  ranked: boolean;
}

export interface MatchResult {
  winner: Team | 'draw';
  reason: string;
  blueCrowns: number;
  redCrowns: number;
  blueStats: PlayerStats;
  redStats: PlayerStats;
  durationPlayed: number;
  reward: MatchReward | null;
}

export interface HudPlayerSnapshot {
  energy: number;
  maxEnergy: number;
  hand: [CardId, CardId, CardId, CardId];
  slotVersions: [number, number, number, number];
  nextCard: CardId;
  selectedSlot: number | null;
  citadelHp: number;
  citadelMaxHp: number;
  citadelActive: boolean;
  towerLevel: number;
  cardLevels: Record<CardId, number>;
  crowns: number;
}

export interface HudSnapshot {
  phase: ScreenPhase;
  mode: GameMode;
  difficulty: Difficulty;
  timeLeft: number;
  doubleEnergy: boolean;
  tripleEnergy: boolean;
  /** Overtime is running (2 minutes of sudden death). */
  overtime: boolean;
  /** Troops are gone and towers are collapsing to decide the match. */
  tiebreak: boolean;
  blue: HudPlayerSnapshot;
  red: HudPlayerSnapshot;
  /** 2v2 teammate and second opponent; absent in 1v1/training. */
  ally?: HudPlayerSnapshot;
  enemyAlly?: HudPlayerSnapshot;
  timeLimit: boolean;
  winCondition: WinCondition;
  decks: Record<Team, CardId[]>;
  profile: ProfileState;
  arena: ArenaTheme;
  nextArena: ArenaTheme | null;
  masterTier: number;
  result: MatchResult | null;
  muted: boolean;
}
