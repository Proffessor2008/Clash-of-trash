import { decideAiMove } from './ai';
import { DEFAULT_MATCH_RULES, type MatchRules, type TrainingOptions } from './matchRules';
import { loadQuality, QUALITY_PRESETS, type GraphicsQuality } from './quality';
import { getArenaForTrophies, getMasterTier, getNextArena } from './arenas';
import { sound } from './audio';
import type { GameAudio } from './types';
import {
  ARENA_W,
  BOT_DECKS,
  BRIDGE_HALF_W,
  BRIDGE_LEFT_X,
  BRIDGE_RIGHT_X,
  CARDS,
  DEFAULT_BLUE_DECK,
  DEFAULT_RED_DECK,
  DEPLOY_MARGIN_RIVER,
  HASTE_ATTACK_MULT,
  OVERTIME_DURATION,
  OVERTIME_TRIPLE_ENERGY_TIME,
  SUDDEN_DEATH_WINDOW,
  TIEBREAK_TOWER_DPS,
  HASTE_SPEED_MULT,
  MATCH_DURATION,
  MAX_ENERGY,
  MELEE_SIGHT_RANGE,
  PLAY_BOTTOM,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  POCKET_BLUE_MIN_Y,
  POCKET_RED_MAX_Y,
  RIVER_BOTTOM,
  RIVER_TOP,
  RIVER_Y,
  SLOW_ATTACK_MULT,
  SLOW_SPEED_MULT,
  START_ENERGY,
  PENTAGON_OFFSETS,
  SWARM_OFFSETS,
  TEAM_PALETTE,
  TRIO_OFFSETS,
  TOWER_CONFIG,
  TOWER_POSITIONS,
  getEnemyTeam,
  getUnitAltitude,
  isCardId,
  isValidDeck,
} from './constants';
import {
  applyCardUpgrade,
  canUpgradeCard,
  claimArenaMilestone,
  cloneProfile,
  getBotLevelForTrophies,
  getProfileCardLevels,
  getTowerLevelForTrophies,
  getScaledCardStats,
  getScaledTowerStats,
  getStatMultiplier,
  getUniformCardLevels,
  loadProfile,
  settleRankedMatch,
} from './progression';
import type {
  ArenaTheme,
  EffectEvent,
  BannerEvent,
  BeamEffect,
  CardId,
  CardReward,
  Decal,
  Difficulty,
  FloatingText,
  GameMode,
  HasteZone,
  HudPlayerSnapshot,
  HudSnapshot,
  KeyboardReticle,
  MatchResult,
  MuzzleFlash,
  Particle,
  PlayerState,
  ProfileState,
  Projectile,
  ScreenPhase,
  SlashEffect,
  Team,
  TimedBomb,
  Tower,
  Unit,
} from './types';

const DECK_STORAGE_KEYS: Record<Team, string> = {
  blue: 'reactor_arena_deck_blue_v2',
  red: 'reactor_arena_deck_red_v2',
};

function loadSavedDeck(team: Team): CardId[] {
  const fallback = team === 'blue' ? [...DEFAULT_BLUE_DECK] : [...DEFAULT_RED_DECK];
  try {
    const raw = localStorage.getItem(DECK_STORAGE_KEYS[team]);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isValidDeck(parsed) ? [...parsed] : fallback;
  } catch {
    return fallback;
  }
}

function saveDeck(team: Team, deck: CardId[]): void {
  try {
    localStorage.setItem(DECK_STORAGE_KEYS[team], JSON.stringify(deck));
  } catch {
    // Ignore storage failures
  }
}

function shuffleCards(source: CardId[]): CardId[] {
  const arr = [...source];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createPlayer(
  team: Team,
  deckSource: CardId[],
  startEnergy = START_ENERGY,
  maxEnergy = MAX_ENERGY
): PlayerState {
  const deck = shuffleCards(deckSource);
  const energy = Math.max(0, Math.min(startEnergy, maxEnergy));
  return {
    team,
    energy,
    maxEnergy,
    hand: [deck[0], deck[1], deck[2], deck[3]],
    slotVersions: [1, 1, 1, 1],
    queue: [deck[4], deck[5], deck[6], deck[7]],
    selectedSlot: null,
    lastEnergyInt: Math.floor(energy),
    energyPulse: 0,
    stats: {
      cardsPlayed: 0,
      energySpent: 0,
      towerDamage: 0,
      unitsDestroyed: 0,
      // Null-prototype map: card IDs are attacker-influenced, so never inherit
      // Object.prototype properties (e.g. "__proto__", "constructor").
      byCard: Object.create(null) as Partial<Record<CardId, { plays: number; elixir: number }>>,
    },
  };
}

function createTowers(levels: Record<Team, number>): Tower[] {
  const list: Tower[] = [];
  for (const team of ['red', 'blue'] as const) {
    const level = levels[team];
    for (const slot of ['left', 'right', 'citadel'] as const) {
      const pos = TOWER_POSITIONS[team][slot];
      const cfg = slot === 'citadel' ? TOWER_CONFIG.citadel : TOWER_CONFIG.lane;
      const scaled = getScaledTowerStats(slot, level);
      list.push({
        id: `${team}_${slot}`,
        team,
        slot,
        level,
        x: pos.x,
        y: pos.y,
        radius: cfg.radius,
        hp: scaled.maxHp,
        displayHp: scaled.maxHp,
        maxHp: scaled.maxHp,
        damage: scaled.damage,
        range: cfg.range,
        attackInterval: cfg.attackInterval,
        attackCooldown: 0.4,
        active: slot !== 'citadel',
        awakenProgress: slot !== 'citadel' ? 1 : 0,
        destroyed: false,
        aimAngle: team === 'red' ? Math.PI / 2 : -Math.PI / 2,
        recoil: 0,
        hitFlash: 0,
        hasteTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        stunTimer: 0,
        spinPhase: Math.random() * Math.PI * 2,
        lockedTargetKey: null,
      });
    }
  }
  return list;
}

type TargetRef =
  | { key: string; kind: 'unit'; unit: Unit; x: number; y: number; radius: number }
  | { key: string; kind: 'tower'; tower: Tower; x: number; y: number; radius: number };

export interface EngineOptions {
  /** Sound engine override. Pass null to run headless (server simulation). */
  audio?: GameAudio | null;
  /** Authoritative profile instead of localStorage. */
  profile?: ProfileState;
  /** Authoritative decks instead of localStorage. */
  decks?: Record<Team, CardId[]>;
}

export class GameEngine {
  public phase: ScreenPhase = 'menu';
  public mode: GameMode = 'bot';
  public difficulty: Difficulty = 'tactician';

  public elapsed = 0;
  public worldTime = 0;
  public timeLeft = MATCH_DURATION;
  public doubleEnergy = false;
  public tripleEnergy = false;
  public overtime = false;
  /** Tiebreaker: no troops, remaining towers decay until the weakest one falls. */
  public tiebreak = false;
  private suddenDeath: { team: Team; at: number; both: boolean } | null = null;
  private tiebreakLoser: Team | null = null;
  private tiebreakTowerId: string | null = null;
  public rules: MatchRules = { ...DEFAULT_MATCH_RULES };
  public trainingOptions: TrainingOptions | null = null;
  public aiEnabled = true;
  public aiFrozen = false;
  /** Seat 0 is the primary player used by the legacy 1v1 HUD; seat 1 is the 2v2 ally. */
  public seats: Record<Team, PlayerState[]> = { blue: [], red: [] };
  /** AI-controlled seats used for 2v2 bots and disconnected players, keyed as "team:seat". */
  private aiSeats = new Set<string>();
  private aiSeatTimers: Record<string, number> = {};

  public profile: ProfileState = loadProfile();
  public currentArena: ArenaTheme = getArenaForTrophies(this.profile.trophies);

  public decks: Record<Team, CardId[]> = {
    blue: loadSavedDeck('blue'),
    red: loadSavedDeck('red'),
  };

  public teamCardLevels: Record<Team, Record<CardId, number>> = {
    blue: getUniformCardLevels(1),
    red: getUniformCardLevels(1),
  };

  public teamTowerLevels: Record<Team, number> = {
    blue: 1,
    red: 1,
  };

  public players: Record<Team, PlayerState>;
  public towers: Tower[] = createTowers({ blue: 1, red: 1 });
  public units: Unit[] = [];
  public projectiles: Projectile[] = [];
  /** Spell impacts are animated by live rigs, so the old canvas blasts are skipped. */
  public liveSpellVisuals = false;
  public hasteZones: HasteZone[] = [];
  public bombs: TimedBomb[] = [];
  /** When true (server battles), transient effects are queued for clients. */
  public recordEffectEvents = false;
  public effectEvents: EffectEvent[] = [];
  /** Visual effects already queued for online clients (beams/slashes/decals). */
  private recordedVisuals = new WeakSet<object>();
  public particles: Particle[] = [];
  /** Dead particles are recycled instead of allocated again on every burst. */
  private particlePool: Particle[] = [];
  public beams: BeamEffect[] = [];
  public muzzleFlashes: MuzzleFlash[] = [];
  public slashes: SlashEffect[] = [];
  public decals: Decal[] = [];
  public texts: FloatingText[] = [];
  public banner: BannerEvent | null = null;

  public shakeMag = 0;
  public shakeX = 0;
  public shakeY = 0;
  public surgeFlash = 0;
  public finishTimer = 0;
  public pendingResult: MatchResult | null = null;
  public result: MatchResult | null = null;

  public reticles: Record<Team, KeyboardReticle> = {
    blue: { active: false, x: BRIDGE_LEFT_X, y: RIVER_BOTTOM + 78 },
    red: { active: false, x: BRIDGE_RIGHT_X, y: RIVER_TOP - 78 },
  };

  private nextId = 1;
  private aiTimerRed = 1.1;
  private aiTimerBlue = 1.4;
  private attractResetTimer = 0;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onDenyCard?: (team: Team, slot: number) => void;
  private audio: GameAudio | null = sound;
  /** Offline bot matches award progress locally; server-matched ones are settled by the server. */
  private localRewards = true;
  /** Graphics quality affects how many effects the engine spawns. */
  public quality: GraphicsQuality = loadQuality();

  constructor(
    onHudUpdate: (snap: HudSnapshot) => void,
    onDenyCard?: (team: Team, slot: number) => void,
    options?: EngineOptions
  ) {
    this.onHudUpdate = onHudUpdate;
    this.onDenyCard = onDenyCard;
    if (options) {
      if (options.audio !== undefined) this.audio = options.audio;
      if (options.profile) {
        this.profile = options.profile;
        this.currentArena = getArenaForTrophies(this.profile.trophies);
      }
      if (options.decks) {
        this.decks = { blue: [...options.decks.blue], red: [...options.decks.red] };
      }
    }
    this.players = {
      blue: createPlayer('blue', this.decks.blue),
      red: createPlayer('red', this.decks.red),
    };
    this.seats = { blue: [this.players.blue], red: [this.players.red] };
    this.seedAttractBattle();
  }

  private isAudioLive(): boolean {
    return this.phase === 'playing' || this.phase === 'finishing';
  }

  public setTeamDeck(team: Team, deck: CardId[]): void {
    if (!isValidDeck(deck)) return;
    this.decks[team] = [...deck];
    saveDeck(team, deck);
    this.emitHud(true);
  }

  public setLocalRewards(enabled: boolean): void {
    this.localRewards = enabled;
  }

  public upgradeCard(cardId: CardId): boolean {
    const ok = applyCardUpgrade(this.profile, cardId);
    if (!ok) return false;
    this.audio?.playCardUpgrade();
    // Refresh live canUpgradeNow badges when upgrading directly from the Game Over overlay
    if (this.result?.reward) {
      this.result = {
        ...this.result,
        reward: {
          ...this.result.reward,
          cards: this.result.reward.cards.map((cr) => ({
            ...cr,
            canUpgradeNow: canUpgradeCard(this.profile, cr.cardId),
          })),
        },
      };
    }
    this.emitHud(true);
    return true;
  }

  public claimMilestone(arenaIndex: number): CardReward[] | null {
    const rewards = claimArenaMilestone(this.profile, arenaIndex, this.decks.blue);
    if (!rewards) return null;
    this.audio?.playCapsuleOpen();
    if (this.result?.reward) {
      this.result = {
        ...this.result,
        reward: {
          ...this.result.reward,
          unlockedMilestone:
            this.result.reward.unlockedMilestone === arenaIndex
              ? null
              : this.result.reward.unlockedMilestone,
          cards: this.result.reward.cards.map((cr) => ({
            ...cr,
            canUpgradeNow: canUpgradeCard(this.profile, cr.cardId),
          })),
        },
      };
    }
    this.emitHud(true);
    return rewards;
  }

  private resetWorld(
    blueDeck: CardId[],
    redDeck: CardId[],
    blueLevels: Record<CardId, number>,
    redLevels: Record<CardId, number>,
    blueTowerLevel: number,
    redTowerLevel: number,
    allyDecks?: { blue?: CardId[]; red?: CardId[] }
  ): void {
    this.elapsed = 0;
    this.timeLeft = this.rules.timeLimit ? this.rules.durationSec : Number.POSITIVE_INFINITY;
    this.doubleEnergy = this.rules.doubleEnergyAtSec === 0;
    this.tripleEnergy = false;
    this.overtime = false;
    this.tiebreak = false;
    this.suddenDeath = null;
    this.tiebreakLoser = null;
    this.tiebreakTowerId = null;
    this.currentArena = getArenaForTrophies(this.profile.trophies);
    this.teamCardLevels = { blue: blueLevels, red: redLevels };
    this.teamTowerLevels = { blue: blueTowerLevel, red: redTowerLevel };
    const blue = createPlayer('blue', blueDeck, this.rules.startEnergy, this.rules.maxEnergy);
    const red = createPlayer('red', redDeck, this.rules.startEnergy, this.rules.maxEnergy);
    this.players = { blue, red };
    this.seats = {
      blue: allyDecks?.blue
        ? [blue, createPlayer('blue', allyDecks.blue, this.rules.startEnergy, this.rules.maxEnergy)]
        : [blue],
      red: allyDecks?.red
        ? [red, createPlayer('red', allyDecks.red, this.rules.startEnergy, this.rules.maxEnergy)]
        : [red],
    };
    this.towers = createTowers(this.teamTowerLevels);
    this.units = [];
    this.projectiles = [];
    this.hasteZones = [];
    this.bombs = [];
    this.particles = [];
    this.beams = [];
    this.muzzleFlashes = [];
    this.slashes = [];
    this.decals = [];
    this.texts = [];
    this.banner = null;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.surgeFlash = 0;
    this.finishTimer = 0;
    this.hitstopTimer = 0;
    this.pendingResult = null;
    this.result = null;
    this.recordedVisuals = new WeakSet<object>();
    this.reticles = {
      blue: { active: false, x: BRIDGE_LEFT_X, y: RIVER_BOTTOM + 74 },
      red: { active: false, x: BRIDGE_RIGHT_X, y: RIVER_TOP - 74 },
    };
    this.aiTimerRed = this.difficulty === 'tactician' ? 0.95 : 1.55;
    this.aiTimerBlue = 1.05;
    this.aiSeats.clear();
    this.aiSeatTimers = {};
  }

  private seedAttractBattle(): void {
    this.rules = { ...DEFAULT_MATCH_RULES };
    this.trainingOptions = null;
    this.aiEnabled = true;
    this.aiFrozen = false;
    this.mode = 'bot';
    const blueDemo = [...DEFAULT_BLUE_DECK];
    const redDemo = [...DEFAULT_RED_DECK];
    this.resetWorld(
      blueDemo,
      redDemo,
      getUniformCardLevels(1),
      getUniformCardLevels(1),
      1,
      1
    );
    this.phase = 'menu';
    this.players.blue.energy = 7.0;
    this.players.red.energy = 7.0;
    // Showcase both classic and new cyber-fantasy models right on the live menu backdrop
    this.spawnCardEffect('blue', 'valkyrie', BRIDGE_LEFT_X, RIVER_BOTTOM + 66);
    this.spawnCardEffect('blue', 'cryomage', BRIDGE_LEFT_X - 24, RIVER_BOTTOM + 132);
    this.spawnCardEffect('blue', 'sniper', BRIDGE_RIGHT_X - 10, RIVER_BOTTOM + 165);
    this.spawnCardEffect('red', 'dreadnought', BRIDGE_RIGHT_X, RIVER_TOP - 84);
    this.spawnCardEffect('red', 'swarm', BRIDGE_LEFT_X, RIVER_TOP - 60);
    this.spawnCardEffect('red', 'wasps', BRIDGE_LEFT_X + 12, RIVER_TOP - 112);
    this.spawnCardEffect('blue', 'shards', BRIDGE_RIGHT_X + 16, RIVER_BOTTOM + 92);
    this.spawnCardEffect('blue', 'duelist', 255, 520);
    this.spawnCardEffect('blue', 'raider', 470, 700);
    this.spawnCardEffect('blue', 'pyromancer', 320, 610);
    this.spawnCardEffect('red', 'colossus', 250, 250);
    this.spawnCardEffect('red', 'reactor', BRIDGE_LEFT_X - 22, 124);
    this.attractResetTimer = 44;
    this.emitHud(true);
  }

  /** The bot's skill is rolled by the game (later: by the matchmaking server), never chosen by the player. */
  private rollDifficulty(): Difficulty {
    return Math.random() < 0.62 ? 'normal' : 'tactician';
  }

  public startMatch(mode: GameMode, difficulty?: Difficulty): void {
    this.audio?.unlock();
    this.rules = { ...DEFAULT_MATCH_RULES };
    this.trainingOptions = null;
    this.aiEnabled = true;
    this.aiFrozen = false;
    this.mode = mode;
    this.difficulty = difficulty ?? this.rollDifficulty();
    const blueDeck = this.decks.blue;
    const redDeck =
      mode === 'bot'
        ? BOT_DECKS[Math.floor(Math.random() * BOT_DECKS.length)]
        : this.decks.red;

    if (mode === 'bot') {
      const botLvl = getBotLevelForTrophies(this.profile.trophies);
      this.resetWorld(
        blueDeck,
        redDeck,
        getProfileCardLevels(this.profile),
        getUniformCardLevels(botLvl),
        getTowerLevelForTrophies(this.profile.trophies),
        getTowerLevelForTrophies(this.profile.trophies)
      );
    } else {
      // Friendly local 2P duel uses fair equalized Level 1 stats
      this.resetWorld(
        blueDeck,
        redDeck,
        getUniformCardLevels(1),
        getUniformCardLevels(1),
        1,
        1
      );
    }

    this.phase = 'playing';
    this.showBanner(
      mode === 'local2p'
        ? 'ДУЭЛЬ НА ДВОИХ'
        : `АРЕНА ${this.currentArena.roman}: ${this.currentArena.name.toUpperCase()}`,
      mode === 'local2p'
        ? 'Дружеский матч · равные уровни (Ур. 1)'
        : 'Уничтожьте Цитадель противника',
      mode === 'local2p' ? '#67e8f9' : this.currentArena.accent,
      2.2
    );
    this.audio?.playMatchStart();
    this.emitHud(true);
  }

  /**
   * Starts an authoritative online duel with per-player decks and card levels.
   * Used by the match server; the browser never calls this directly.
   */
  public startPvpMatch(
    blueDeck: CardId[],
    redDeck: CardId[],
    blueLevels: Record<CardId, number>,
    redLevels: Record<CardId, number>,
    blueTowerLevel: number,
    redTowerLevel: number,
    options?: {
      mode?: 'online' | '2v2';
      allyDecks?: { blue?: CardId[]; red?: CardId[] };
    }
  ): void {
    this.audio?.unlock();
    this.mode = options?.mode ?? 'online';
    this.difficulty = 'normal';
    this.rules = { ...DEFAULT_MATCH_RULES };
    this.trainingOptions = null;
    this.aiEnabled = true;
    this.aiFrozen = false;
    this.decks = { blue: [...blueDeck], red: [...redDeck] };
    this.resetWorld(
      blueDeck,
      redDeck,
      blueLevels,
      redLevels,
      blueTowerLevel,
      redTowerLevel,
      options?.allyDecks
    );
    this.phase = 'playing';
    this.showBanner(
      options?.mode === '2v2' ? '2 НА 2' : 'ОНЛАЙН-БОЙ',
      options?.mode === '2v2' ? 'Командный бой · без рейтинга' : 'Уничтожьте Цитадель противника',
      '#67e8f9',
      2.0
    );
    this.audio?.playMatchStart();
    this.emitHud(true);
  }

  public startTraining(options: TrainingOptions): void {
    this.audio?.unlock();
    this.mode = 'training';
    this.difficulty = options.difficulty;
    this.rules = { ...options.rules };
    this.trainingOptions = options;
    this.aiEnabled = options.aiEnabled;
    this.aiFrozen = options.aiFrozen;
    this.localRewards = false;
    const playerLevels =
      options.playerCardLevel === 'profile'
        ? getProfileCardLevels(this.profile)
        : getUniformCardLevels(options.playerCardLevel);
    const aiLevels = getUniformCardLevels(options.aiCardLevel);
    this.decks = { blue: [...options.playerDeck], red: [...options.aiDeck] };
    this.resetWorld(
      options.playerDeck,
      options.aiDeck,
      playerLevels,
      aiLevels,
      options.playerTowerLevel,
      options.aiTowerLevel
    );
    this.phase = 'playing';
    this.showBanner(
      'ТРЕНИРОВКА',
      this.rules.timeLimit
        ? `${this.rules.durationSec >= 60 ? `${Math.round(this.rules.durationSec / 60)} мин` : `${Math.round(this.rules.durationSec)} с`} · без рейтинга`
        : 'Бесконечный режим · без рейтинга',
      '#34d399',
      2.4
    );
    this.audio?.playMatchStart();
    this.emitHud(true);
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.emitHud(true);
  }

  public setSeatAi(team: Team, seat: number, enabled: boolean): void {
    const key = `${team}:${seat}`;
    if (enabled) {
      this.aiSeats.add(key);
      if (!this.aiSeatTimers[key]) this.aiSeatTimers[key] = 0.9 + Math.random() * 0.7;
    } else {
      this.aiSeats.delete(key);
      delete this.aiSeatTimers[key];
    }
  }

  public isSeatAi(team: Team, seat: number): boolean {
    return this.aiSeats.has(`${team}:${seat}`);
  }

  /** Removes every transient effect, projectile and text from the battlefield. */
  /** Applies a compact visual event received from the authoritative server. */
  public applyEffectEvent(event: EffectEvent): void {
    switch (event.k) {
      case 'b':
        this.spawnBurst(
          event.x,
          event.y,
          event.count,
          event.colors,
          event.speedMin,
          event.speedMax,
          event.sizeMin,
          event.sizeMax,
          event.lifeMin,
          event.lifeMax,
          event.shape,
          event.additive
        );
        break;
      case 'r':
        this.spawnRing(event.x, event.y, event.startSize, event.endSize, event.color, event.maxLife, event.additive);
        break;
      case 'm':
        this.spawnMuzzleFlash(event.x, event.y, event.angle, event.size, event.color);
        break;
      case 't':
        this.spawnFloatingText(event.x, event.y, event.text, event.color, event.bold, event.scale);
        break;
      case 's':
        // Authoritative world sound recorded by the server simulation.
        this.audio?.playCue(event.cue);
        break;
      case 'beam':
        this.beams.push({
          x1: event.x1,
          y1: event.y1,
          x2: event.x2,
          y2: event.y2,
          color: event.color,
          coreColor: event.coreColor,
          width: event.width,
          life: 0,
          maxLife: event.maxLife,
          jagged: event.jagged,
          kind: event.kind,
        });
        break;
      case 'slash':
        this.slashes.push({
          x: event.x,
          y: event.y,
          angle: event.angle,
          radius: event.radius,
          color: event.color,
          life: 0,
          maxLife: event.maxLife,
          heavy: event.heavy,
          fullCircle: event.fullCircle,
        });
        break;
      case 'decal':
        this.decals.push({
          x: event.x,
          y: event.y,
          radius: event.radius,
          kind: event.kind,
          color: event.color,
          life: 0,
          maxLife: event.maxLife,
          seed: event.seed,
        });
        break;
      case 'p':
        this.particles.push({ ...event.p });
        break;
    }
  }

  /** Ages visual-only arrays while the online client is not running the full sim. */
  public updateVisualEffects(dt: number): void {
    this.updateParticles(dt);
    this.updateBeams(dt);
    this.updateMuzzleFlashes(dt);
    this.updateSlashes(dt);
    this.updateDecals(dt);
    this.updateTexts(dt);
    this.updateShake(dt);
    this.surgeFlash = Math.max(0, this.surgeFlash - dt * 1.4);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    // Haste zones are re-sent in snapshots; keep their ring spinning smoothly.
    for (const zone of this.hasteZones) zone.phase += dt * 2.4;
  }

  private recordEffect(event: EffectEvent): void {
    if (!this.recordEffectEvents) return;
    if (this.effectEvents.length >= 240) return;
    this.effectEvents.push(event);
  }

  /**
   * Sends beams, melee slashes and ground decals the simulation just spawned to
   * online clients. They are tracked by identity so each effect is recorded once
   * and then aged locally by the client, exactly like in an offline match.
   */
  private recordNewVisuals(): void {
    if (!this.recordEffectEvents) return;
    for (const beam of this.beams) {
      if (this.recordedVisuals.has(beam)) continue;
      this.recordedVisuals.add(beam);
      this.recordEffect({
        k: 'beam',
        x1: beam.x1,
        y1: beam.y1,
        x2: beam.x2,
        y2: beam.y2,
        color: beam.color,
        coreColor: beam.coreColor,
        width: beam.width,
        maxLife: beam.maxLife,
        jagged: beam.jagged,
        kind: beam.kind,
      });
    }
    for (const slash of this.slashes) {
      if (this.recordedVisuals.has(slash)) continue;
      this.recordedVisuals.add(slash);
      this.recordEffect({
        k: 'slash',
        x: slash.x,
        y: slash.y,
        angle: slash.angle,
        radius: slash.radius,
        color: slash.color,
        maxLife: slash.maxLife,
        heavy: slash.heavy,
        fullCircle: slash.fullCircle,
      });
    }
    for (const decal of this.decals) {
      if (this.recordedVisuals.has(decal)) continue;
      this.recordedVisuals.add(decal);
      this.recordEffect({
        k: 'decal',
        x: decal.x,
        y: decal.y,
        radius: decal.radius,
        kind: decal.kind,
        color: decal.color,
        maxLife: decal.maxLife,
        seed: decal.seed,
      });
    }
  }

  /** Pushes a world-effect particle and records it for online clients. */
  private spawnParticle(p: Particle): void {
    this.particles.push(p);
    if (this.recordEffectEvents) this.recordEffect({ k: 'p', p: { ...p } });
  }

  public clearBattlefield(): void {
    this.units = [];
    this.projectiles = [];
    this.hasteZones = [];
    this.bombs = [];
    this.particles = [];
    this.beams = [];
    this.muzzleFlashes = [];
    this.slashes = [];
    this.decals = [];
    this.texts = [];
    this.banner = null;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.surgeFlash = 0;
    this.hitstopTimer = 0;
  }

  public returnToMenu(): void {
    this.clearBattlefield();
    this.seedAttractBattle();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emitHud(true);
    }
  }

  public toggleMute(): void {
    this.audio?.toggleMute();
    this.emitHud(true);
  }

  public selectSlot(team: Team, slot: number | null, seat = 0): void {
    if (this.phase !== 'playing') return;
    if (this.mode === 'bot' && team === 'red') return;
    const p = this.seats[team][seat] ?? this.players[team];
    if (slot === null) {
      p.selectedSlot = null;
      this.emitHud(true);
      return;
    }
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) return;
    if (p.selectedSlot === slot) {
      p.selectedSlot = null;
    } else {
      const def = CARDS[p.hand[slot]];
      if (p.energy < def.cost) {
        this.audio?.playCantAfford();
        this.onDenyCard?.(team, slot);
      } else {
        this.audio?.playSelect();
      }
      p.selectedSlot = slot;
    }
    this.emitHud(true);
  }

  public moveReticle(team: Team, dx: number, dy: number, dt: number, seat = 0): void {
    if (this.phase !== 'playing') return;
    if (this.mode === 'bot' && team === 'red') return;
    if (dx === 0 && dy === 0) return;
    const r = this.reticles[team];
    r.active = true;
    const speed = 340;
    const len = Math.hypot(dx, dy) || 1;
    r.x = Math.max(PLAY_LEFT + 14, Math.min(PLAY_RIGHT - 14, r.x + (dx / len) * speed * dt));
    r.y = Math.max(PLAY_TOP + 14, Math.min(PLAY_BOTTOM - 14, r.y + (dy / len) * speed * dt));
    const p = this.seats[team][seat] ?? this.players[team];
    if (p.selectedSlot === null) {
      p.selectedSlot = 0;
      this.emitHud(true);
    }
  }

  public deployAtReticle(team: Team, seat = 0): void {
    if (this.phase !== 'playing') return;
    if (this.mode === 'bot' && team === 'red') return;
    const p = this.seats[team][seat] ?? this.players[team];
    const slot = p.selectedSlot;
    if (slot === null) return;
    const r = this.reticles[team];
    const cardId = p.hand[slot];
    const clamped = this.clampDropPoint(team, cardId, r.x, r.y);
    this.tryPlayCard(team, slot, clamped.x, clamped.y, true, seat);
  }

  public isPocketUnlocked(team: Team, side: 'left' | 'right'): boolean {
    const enemy = getEnemyTeam(team);
    const t = this.towers.find((tw) => tw.team === enemy && tw.slot === side);
    return Boolean(t && t.destroyed);
  }

  public isInsideTerritory(team: Team, cardId: CardId, x: number, y: number): boolean {
    const def = CARDS[cardId];
    const pad = def.role === 'spell' ? 12 : Math.max(12, (def.radius ?? 14) * 0.72);
    const riverPad = def.role === 'building' ? Math.max(DEPLOY_MARGIN_RIVER, (def.radius ?? 14) + 4) : DEPLOY_MARGIN_RIVER;
    if (x < PLAY_LEFT + pad || x > PLAY_RIGHT - pad || y < PLAY_TOP + pad || y > PLAY_BOTTOM - pad) {
      return false;
    }
    if (def.role === 'spell' && cardId !== 'log') {
      if (cardId === 'desant') return y <= RIVER_TOP - 6 || y >= RIVER_BOTTOM + 6;
      return true;
    }
    // The drill tunnels from the citadel, so it may surface anywhere on the arena
    if (cardId === 'drill') return true;

    const leftUnlocked = this.isPocketUnlocked(team, 'left');
    const rightUnlocked = this.isPocketUnlocked(team, 'right');
    // Both enemy side towers are down: the two forward pockets are one
    // continuous deployable area, including the centre strip between them.
    const mergedPocket = leftUnlocked && rightUnlocked;

    if (team === 'blue') {
      if (y >= RIVER_BOTTOM + riverPad) return true;
      if (y >= POCKET_BLUE_MIN_Y && y <= RIVER_TOP - riverPad) {
        if (mergedPocket) return true;
        if (leftUnlocked && x <= ARENA_W / 2 - 6) return true;
        if (rightUnlocked && x >= ARENA_W / 2 + 6) return true;
      }
      return false;
    } else {
      if (y <= RIVER_TOP - riverPad) return true;
      if (y <= POCKET_RED_MAX_Y && y >= RIVER_BOTTOM + riverPad) {
        if (mergedPocket) return true;
        if (leftUnlocked && x <= ARENA_W / 2 - 6) return true;
        if (rightUnlocked && x >= ARENA_W / 2 + 6) return true;
      }
      return false;
    }
  }

  public pushOutOfStructures(cardId: CardId, x: number, y: number): { x: number; y: number } {
    const def = CARDS[cardId];
    if (def.role === 'spell' || def.moveLayer === 'air') return { x, y };
    const r = def.radius ?? 14;
    let px = x;
    let py = y;

    for (let iter = 0; iter < 3; iter++) {
      for (const t of this.towers) {
        if (t.destroyed) continue;
        const minDist = t.radius + r + 5;
        const dx = px - t.x;
        const dy = py - t.y;
        const d = Math.hypot(dx, dy);
        if (d < minDist) {
          const ang = d > 0.01 ? Math.atan2(dy, dx) : Math.PI / 2;
          px = t.x + Math.cos(ang) * minDist;
          py = t.y + Math.sin(ang) * minDist;
        }
      }
      for (const u of this.units) {
        if (!u.isBuilding || u.hp <= 0) continue;
        const minDist = u.radius + r + 4;
        const dx = px - u.x;
        const dy = py - u.y;
        const d = Math.hypot(dx, dy);
        if (d < minDist) {
          const ang = d > 0.01 ? Math.atan2(dy, dx) : Math.PI / 2;
          px = u.x + Math.cos(ang) * minDist;
          py = u.y + Math.sin(ang) * minDist;
        }
      }
      px = Math.max(PLAY_LEFT + r + 2, Math.min(PLAY_RIGHT - r - 2, px));
      py = Math.max(PLAY_TOP + r + 2, Math.min(PLAY_BOTTOM - r - 2, py));
    }

    return { x: px, y: py };
  }

  public isValidDrop(team: Team, cardId: CardId, x: number, y: number): boolean {
    if (!this.isInsideTerritory(team, cardId, x, y)) return false;
    if (cardId === 'drill') return true;
    const def = CARDS[cardId];
    if (def.role === 'building') {
      const r = def.radius ?? 18;
      for (const t of this.towers) {
        if (!t.destroyed && Math.hypot(x - t.x, y - t.y) < t.radius + r + 4) return false;
      }
      for (const u of this.units) {
        if (u.isBuilding && u.hp > 0 && Math.hypot(x - u.x, y - u.y) < u.radius + r + 4) return false;
      }
    }
    return true;
  }

  public clampDropPoint(team: Team, cardId: CardId, rawX: number, rawY: number): { x: number; y: number } {
    const def = CARDS[cardId];
    const riverPad = def.role === 'building' ? Math.max(DEPLOY_MARGIN_RIVER, (def.radius ?? 14) + 4) : DEPLOY_MARGIN_RIVER;
    const pad = def.role === 'spell' ? 14 : Math.max(14, (def.radius ?? 14) + 2);
    let x = Math.max(PLAY_LEFT + pad, Math.min(PLAY_RIGHT - pad, rawX));
    let y = Math.max(PLAY_TOP + pad, Math.min(PLAY_BOTTOM - pad, rawY));

    if (cardId === 'drill') return { x, y };

    if (def.role !== 'spell' || cardId === 'log') {
      const leftUnlocked = this.isPocketUnlocked(team, 'left');
      const rightUnlocked = this.isPocketUnlocked(team, 'right');
      const mergedPocket = leftUnlocked && rightUnlocked;

      if (team === 'blue') {
        const inLeftPocket = leftUnlocked && x <= ARENA_W / 2 - 6 && rawY < RIVER_Y;
        const inRightPocket = rightUnlocked && x >= ARENA_W / 2 + 6 && rawY < RIVER_Y;
        const inMergedPocket = mergedPocket && rawY < RIVER_Y;
        if (inMergedPocket || inLeftPocket || inRightPocket) {
          y = Math.max(POCKET_BLUE_MIN_Y, Math.min(RIVER_TOP - riverPad, y));
        } else {
          y = Math.max(RIVER_BOTTOM + riverPad, y);
        }
      } else {
        const inLeftPocket = leftUnlocked && x <= ARENA_W / 2 - 6 && rawY > RIVER_Y;
        const inRightPocket = rightUnlocked && x >= ARENA_W / 2 + 6 && rawY > RIVER_Y;
        const inMergedPocket = mergedPocket && rawY > RIVER_Y;
        if (inMergedPocket || inLeftPocket || inRightPocket) {
          y = Math.max(RIVER_BOTTOM + riverPad, Math.min(POCKET_RED_MAX_Y, y));
        } else {
          y = Math.min(RIVER_TOP - riverPad, y);
        }
      }

      const pushed = this.pushOutOfStructures(cardId, x, y);
      x = pushed.x;
      y = pushed.y;
      if (!this.isInsideTerritory(team, cardId, x, y)) {
        if (team === 'blue') {
          y = Math.max(RIVER_BOTTOM + riverPad, y);
        } else {
          y = Math.min(RIVER_TOP - riverPad, y);
        }
      }
    }
    return { x, y };
  }

  public tryPlayCard(
    team: Team,
    slot: number,
    rawX: number,
    rawY: number,
    allowClamp = false,
    seat = 0
  ): boolean {
    if (this.phase !== 'playing' && this.phase !== 'menu') return false;
    // During the tiebreaker the battlefield is frozen: no new troops.
    if (this.tiebreak) return false;
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) return false;
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return false;
    const player = this.seats[team][seat] ?? this.players[team];
    const cardId = player.hand[slot];
    if (!isCardId(cardId)) return false;
    const def = CARDS[cardId];

    let x = rawX;
    let y = rawY;

    if (allowClamp) {
      const clamped = this.clampDropPoint(team, cardId, x, y);
      x = clamped.x;
      y = clamped.y;
    } else if (def.role === 'troop' || cardId === 'log') {
      if (!this.isInsideTerritory(team, cardId, x, y)) return false;
      const pushed = this.pushOutOfStructures(cardId, x, y);
      x = pushed.x;
      y = pushed.y;
      if (!this.isInsideTerritory(team, cardId, x, y)) return false;
    } else if (!this.isValidDrop(team, cardId, x, y)) {
      return false;
    }

    if (player.energy < def.cost) {
      if (this.isAudioLive()) {
        this.audio?.playCantAfford();
        this.onDenyCard?.(team, slot);
      }
      return false;
    }

    if (!this.rules.infiniteEnergy) {
      player.energy = Math.max(0, player.energy - def.cost);
    } else {
      player.energy = player.maxEnergy;
    }
    player.lastEnergyInt = Math.floor(player.energy);
    player.stats.cardsPlayed += 1;
    player.stats.energySpent += def.cost;
    const cardStats = (player.stats.byCard[cardId] ??= { plays: 0, elixir: 0 });
    cardStats.plays += 1;
    cardStats.elixir += def.cost;

    const nextCard = player.queue[0];
    player.hand[slot] = nextCard;
    player.slotVersions[slot] += 1;
    player.queue = [player.queue[1], player.queue[2], player.queue[3], cardId];

    if (player.selectedSlot === slot) {
      player.selectedSlot = null;
    }

    this.spawnCardEffect(team, cardId, x, y);
    if (this.phase === 'playing') {
      this.emitHud(true);
    }
    return true;
  }

  private spawnSingleUnit(
    team: Team,
    cardId: CardId,
    rawX: number,
    rawY: number,
    customDeploy?: number,
    overrideLevel?: number
  ): void {
    const def = CARDS[cardId];
    const level = overrideLevel ?? this.teamCardLevels[team][cardId] ?? 1;
    const scaled = getScaledCardStats(cardId, level);
    const pal = TEAM_PALETTE[team];
    let sx = rawX;
    let sy = rawY;
    if (def.moveLayer === 'ground') {
      const safe = this.pushOutOfStructures(cardId, sx, sy);
      sx = safe.x;
      sy = safe.y;
    }
    const r = def.radius ?? 14;
    sx = Math.max(PLAY_LEFT + r + 2, Math.min(PLAY_RIGHT - r - 2, sx));
    sy = Math.max(PLAY_TOP + r + 2, Math.min(PLAY_BOTTOM - r - 2, sy));

    const deployDuration = customDeploy ?? def.deployTime ?? 0.55;
    const maxHp = scaled.hp ?? def.hp ?? 500;
    const maxLife = def.role === 'building' ? (def.duration ?? 28) : 0;
    const spawnInterval = def.spawnInterval ?? 0;

    this.units.push({
      id: this.nextId++,
      team,
      cardId,
      level,
      isBuilding: def.role === 'building',
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      kbX: 0,
      kbY: 0,
      radius: r,
      moveLayer: def.moveLayer ?? 'ground',
      targets: def.targets ?? 'ground',
      hp: maxHp,
      displayHp: maxHp,
      maxHp,
      damage: scaled.damage ?? def.damage ?? 0,
      range: def.range ?? 24,
      sightRange: def.sightRange ?? 140,
      attackInterval: def.attackInterval ?? 1,
      attackCooldown: cardId === 'sniper' ? 1.16 : 0.16,
      speed: def.speed ?? 55,
      angle: team === 'blue' ? -Math.PI / 2 : Math.PI / 2,
      deployTimer: deployDuration,
      deployDuration,
      lifeTimer: maxLife,
      maxLife,
      hitFlash: 0,
      attackAnim: 0,
      walkPhase: Math.random() * Math.PI * 2,
      stepTimer: 0.25,
      hasteTimer: 0,
      slowTimer: 0,
      freezeTimer: 0,
      stunTimer: 0,
      spawnTimer: spawnInterval > 0 ? (cardId === 'necromancer' ? 1.0 : 1.25) : 0,
      spawnInterval,
      spawnPulse: 0,
      chargeRatio: 0,
      aimX: sx,
      aimY: sy,
      hasAimLock: false,
      lockedTargetKey: null,
      lockedEngagedKey: null,
      preferredLane: sx < ARENA_W / 2 ? 'left' : 'right',
      stealthed: Boolean(def.stealth),
      stealthCooldown: 0,
      stealthRevealed: false,
      healCooldown: 0.6,
      splitSpawned: false,
      beamRamp: 0,
      beamAccum: 0,
      beamTargetKey: null,
    });

    const isHeavy =
        cardId === 'golem' ||
        cardId === 'dreadnought' ||
        cardId === 'duelist' ||
        cardId === 'raider' ||
        cardId === 'colossus';
    this.spawnRing(sx, sy, r * 2.25, r * 0.6, pal.bright, deployDuration, true);
    for (let i = 0; i < (isHeavy ? 18 : 8); i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * (isHeavy ? 95 : 68);
      this.spawnParticle({
        x: sx + Math.cos(a) * (r * 0.4),
        y: sy + Math.sin(a) * (r * 0.4),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 26,
        size: isHeavy ? 6 : 3.8,
        endSize: 0.4,
        color: i % 2 === 0 ? pal.core : def.accent,
        alpha: 0.95,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.24,
        shape: 'diamond',
        rotation: a,
        vRot: (Math.random() - 0.5) * 6,
        drag: 0.92,
        additive: true,
      });
    }
  }

  private spawnCardEffect(team: Team, cardId: CardId, x: number, y: number): void {
    const def = CARDS[cardId];
    const level = this.teamCardLevels[team][cardId] ?? 1;
    const scaled = getScaledCardStats(cardId, level);

    if (cardId === 'desant') {
      const citadel = TOWER_POSITIONS[team].citadel;
      const dist = Math.hypot(x - citadel.x, y - citadel.y);
      const duration = def.deployTime ?? 0.8;
      this.projectiles.push({
        id: this.nextId++,
        team,
        kind: 'desant',
        x: citadel.x,
        y: citadel.y - 26,
        startX: citadel.x,
        startY: citadel.y - 26,
        targetX: x,
        targetY: y,
        targetKey: null,
        speed: dist / duration,
        progress: 0,
        duration,
        arcHeight: Math.min(170, 110 + dist * 0.08),
        damage: 0,
        towerDamageMultiplier: 0,
        splashRadius: 0,
        slowDuration: 0,
        knockback: 0,
        angle: Math.atan2(y - citadel.y, x - citadel.x),
        trail: [],
      });
      this.spawnRing(citadel.x, citadel.y - 26, 10, 40, '#38bdf8', 0.28, true);
      if (this.isAudioLive()) this.audio?.playAirShot();
      return;
    }

    if (cardId === 'rocket') {
      const citadel = TOWER_POSITIONS[team].citadel;
      const originY = citadel.y - 26;
      const dist = Math.hypot(x - citadel.x, y - originY);
      // 1.8s is the reference flight time to an enemy side tower.
      // Other targets scale linearly with distance.
      const enemySideTower = TOWER_POSITIONS[getEnemyTeam(team)].left;
      const referenceDist = Math.hypot(enemySideTower.x - citadel.x, enemySideTower.y - originY);
      const duration = Math.max(0.35, 1.8 * (dist / referenceDist));
      this.projectiles.push({
        id: this.nextId++,
        team,
        kind: 'rocket',
        x: citadel.x,
        y: citadel.y - 26,
        startX: citadel.x,
        startY: citadel.y - 26,
        targetX: x,
        targetY: y,
        targetKey: null,
        speed: dist / duration,
        progress: 0,
        duration,
        arcHeight: Math.min(190, 150 + dist * 0.06),
        damage: scaled.damage ?? def.damage ?? 780,
        towerDamageMultiplier: def.towerDamageMultiplier ?? 0.3,
        splashRadius: def.spellRadius ?? 65,
        slowDuration: 0,
        knockback: 0,
        angle: Math.atan2(y - citadel.y, x - citadel.x),
        trail: [],
      });
      this.spawnRing(citadel.x, citadel.y - 26, 12, 46, '#fb923c', 0.3, true);
      if (this.isAudioLive()) this.audio?.playOrbLaunch();
      return;
    }

    if (cardId === 'orb') {
      const citadel = TOWER_POSITIONS[team].citadel;
      const dist = Math.hypot(x - citadel.x, y - citadel.y);
      const duration = Math.max(0.38, Math.min(0.68, dist / 980 + 0.16));
      this.projectiles.push({
        id: this.nextId++,
        team,
        kind: 'orb',
        x: citadel.x,
        y: citadel.y - 22,
        startX: citadel.x,
        startY: citadel.y - 22,
        targetX: x,
        targetY: y,
        targetKey: null,
        speed: dist / duration,
        progress: 0,
        duration,
        arcHeight: Math.min(135, 62 + dist * 0.11),
        damage: scaled.damage ?? def.damage ?? 325,
        towerDamageMultiplier: def.towerDamageMultiplier ?? 0.4,
        splashRadius: def.spellRadius ?? 78,
        slowDuration: 0,
        knockback: def.knockback ?? 150,
        angle: Math.atan2(y - citadel.y, x - citadel.x),
        trail: [],
      });
      this.spawnRing(citadel.x, citadel.y - 22, 12, 54, '#fb923c', 0.3, true);
      if (this.isAudioLive()) this.audio?.playOrbLaunch();
      return;
    }

    if (cardId === 'frost') {
      const enemy = getEnemyTeam(team);
      const r = def.spellRadius ?? 92;
      const dmg = scaled.damage ?? def.damage ?? 85;
      const towerDmg = Math.round(dmg * (def.towerDamageMultiplier ?? 0.35));
      const unitFreeze = scaled.freezeDuration ?? def.freezeDuration ?? 3.2;
      const towerFreeze = scaled.towerFreezeDuration ?? def.towerFreezeDuration ?? 2.1;

      for (const u of this.units) {
        if (u.team !== enemy || u.hp <= 0) continue;
        if (Math.hypot(u.x - x, u.y - y) <= r + u.radius) {
          u.freezeTimer = Math.max(u.freezeTimer, unitFreeze);
          u.slowTimer = Math.max(u.slowTimer, unitFreeze + 1.1);
          u.slowFactor = SLOW_SPEED_MULT;
          u.hasAimLock = false;
          // Freeze also breaks the target lock: after thawing the unit picks a fresh target.
          u.lockedTargetKey = null;
          u.lockedEngagedKey = null;
          u.chargeRatio = 0;
          this.applyDamage(
            team,
            { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius },
            dmg,
            true
          );
        }
      }
      for (const tw of this.towers) {
        if (tw.team !== enemy || tw.destroyed) continue;
        if (Math.hypot(tw.x - x, tw.y - y) <= r + tw.radius) {
          tw.freezeTimer = Math.max(tw.freezeTimer, towerFreeze);
          tw.slowTimer = Math.max(tw.slowTimer, towerFreeze + 1.0);
          tw.slowFactor = SLOW_SPEED_MULT;
          tw.lockedTargetKey = null;
          this.applyDamage(
            team,
            { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius },
            towerDmg,
            true
          );
        }
      }

      this.decals.push({
        x,
        y,
        radius: r,
        kind: 'frost',
        color: '#7dd3fc',
        life: 0,
        maxLife: unitFreeze + 0.45,
        seed: Math.random() * 100,
      });
      this.spawnRing(x, y, 14, r * 1.12, '#e0f2fe', 0.34, true);
      this.spawnRing(x, y, 10, r * 0.94, '#38bdf8', 0.46, true);
      this.spawnBurst(x, y, 22, ['#ffffff', '#bae6fd', '#7dd3fc', '#38bdf8'], 55, 195, 4, 9, 0.36, 0.72, 'shard', true);
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const rad = 14 + Math.random() * (r - 16);
        this.spawnParticle({
          x: x + Math.cos(a) * rad,
          y: y + Math.sin(a) * rad,
          vx: (Math.random() - 0.5) * 18,
          vy: -18 - Math.random() * 28,
          size: 4.5 + Math.random() * 4,
          endSize: 0.8,
          color: i % 2 === 0 ? '#ffffff' : '#bae6fd',
          alpha: 0.95,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.55,
          shape: 'snowflake',
          rotation: a,
          vRot: (Math.random() - 0.5) * 3,
          drag: 0.97,
          additive: true,
        });
      }
      this.addShake(5.5);
      if (this.isAudioLive()) this.audio?.playFrostNova();
      return;
    }

    if (cardId === 'haste') {
      const dur = scaled.duration ?? def.duration ?? 5.5;
      this.hasteZones.push({
        id: this.nextId++,
        team,
        x,
        y,
        radius: def.spellRadius ?? 94,
        timer: dur,
        duration: dur,
        phase: 0,
      });
      this.spawnRing(x, y, 16, (def.spellRadius ?? 94) * 1.08, '#e879f9', 0.36, true);
      this.spawnRing(x, y, 10, (def.spellRadius ?? 94) * 0.72, '#fde047', 0.28, true);
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18;
        const r = 18 + Math.random() * ((def.spellRadius ?? 94) - 24);
        this.spawnParticle({
          x: x + Math.cos(ang) * r,
          y: y + Math.sin(ang) * r,
          vx: Math.cos(ang) * 18,
          vy: -44 - Math.random() * 46,
          size: 7.5,
          endSize: 2,
          color: i % 2 === 0 ? '#f0abfc' : '#fde047',
          alpha: 0.95,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
          shape: 'chevron',
          rotation: 0,
          vRot: 0,
          drag: 0.96,
          additive: true,
        });
      }
      if (this.isAudioLive()) this.audio?.playHaste();
      return;
    }

    if (cardId === 'log') {
      const blue = team === 'blue';
      const dir = blue ? -1 : 1;
      const startX = Math.max(PLAY_LEFT + 30, Math.min(PLAY_RIGHT - 30, x));
      const startY = Math.max(PLAY_TOP + 24, Math.min(PLAY_BOTTOM - 24, y));
      // Fixed siege range: from the own bridge head to the enemy side tower (+5 px past it).
      const startBridgeY = team === 'blue' ? RIVER_BOTTOM : RIVER_TOP;
      const enemyTowerY = TOWER_POSITIONS[getEnemyTeam(team)].left.y;
      const travelDist = Math.abs(enemyTowerY - startBridgeY) + 5;
      const endY = startY + dir * travelDist;
      this.projectiles.push({
        id: this.nextId++,
        team,
        kind: 'log',
        x: startX,
        y: startY,
        startX,
        startY,
        targetX: startX,
        targetY: endY,
        targetKey: null,
        speed: Math.max(1, travelDist / 1.5),
        progress: 0,
        duration: 0,
        arcHeight: 0,
        damage: def.damage ?? 160,
        towerDamageMultiplier: def.towerDamageMultiplier ?? 0.5,
        splashRadius: def.spellRadius ?? 30,
        slowDuration: 0,
        knockback: 0,
        angle: blue ? -Math.PI / 2 : Math.PI / 2,
        trail: [],
        hitIds: [],
        hitTowerIds: [],
      });
      this.spawnRing(startX, startY, 10, 34, '#b45309', 0.3, true);
      if (this.isAudioLive()) this.audio?.playDeploy(team, 'spell');
      return;
    }

    if (cardId === 'flak') {
      // Cluster of microbombs lofted from the Citadel: airburst over any point of the arena
      const citadel = TOWER_POSITIONS[team].citadel;
      const dist = Math.hypot(x - citadel.x, y - citadel.y);
      const duration = Math.max(0.42, Math.min(0.74, dist / 1180 + 0.2));
      this.projectiles.push({
        id: this.nextId++,
        team,
        kind: 'flak',
        x: citadel.x,
        y: citadel.y - 26,
        startX: citadel.x,
        startY: citadel.y - 26,
        targetX: x,
        targetY: y,
        targetKey: null,
        speed: dist / duration,
        progress: 0,
        duration,
        arcHeight: Math.min(150, 64 + dist * 0.12),
        damage: scaled.damage ?? def.damage ?? 130,
        towerDamageMultiplier: def.towerDamageMultiplier ?? 0.5,
        splashRadius: def.spellRadius ?? 100,
        slowDuration: 0,
        knockback: 0,
        angle: Math.atan2(y - citadel.y, x - citadel.x),
        trail: [],
      });
      this.spawnRing(citadel.x, citadel.y - 26, 10, 46, '#fb923c', 0.3, true);
      if (this.isAudioLive()) this.audio?.playOrbLaunch();
      return;
    }

    if (cardId === 'glitch') {
      // Digital interference: an instant hex glyph, a static ring and a hard target-lock reset.
      const enemy = getEnemyTeam(team);
      const r = def.spellRadius ?? 70;
      const dmg = scaled.damage ?? def.damage ?? 70;
      const towerDmg = Math.round(dmg * (def.towerDamageMultiplier ?? 0.5));
      const stun = scaled.stunDuration ?? def.stunDuration ?? 0.7;

      for (const u of this.units) {
        if (u.team !== enemy || u.hp <= 0) continue;
        const uy = u.y - getUnitAltitude(u.cardId);
        if (Math.hypot(u.x - x, uy - y) > r + u.radius) continue;
        this.applyDamage(
          team,
          { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius },
          dmg,
          true
        );
        u.stunTimer = Math.max(u.stunTimer, stun);
        u.lockedTargetKey = null;
        u.lockedEngagedKey = null;
        u.hasAimLock = false;
        u.chargeRatio = 0;
        u.vx = 0;
        u.vy = 0;
      }

      for (const tw of this.towers) {
        if (tw.team !== enemy || tw.destroyed) continue;
        if (Math.hypot(tw.x - x, tw.y - y) > r + tw.radius) continue;
        this.applyDamage(
          team,
          { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius },
          towerDmg,
          true
        );
        tw.stunTimer = Math.max(tw.stunTimer, stun);
        tw.lockedTargetKey = null;
        tw.recoil = Math.max(tw.recoil, 0.7);
      }

      this.decals.push({
        x,
        y,
        radius: r,
        kind: 'glitch',
        color: '#a855f7',
        life: 0,
        maxLife: 1.5,
        seed: Math.random() * 100,
      });
      this.spawnRing(x, y, 8, r * 1.18, '#a855f7', 0.28, true);
      this.spawnRing(x, y, 6, r * 0.82, '#22d3ee', 0.4, true);
      this.spawnBurst(x, y, 26, ['#c084fc', '#22d3ee', '#ffffff', '#7c3aed'], 30, 190, 3, 7, 0.25, 0.6, 'pixel', true);
      // Hex glyph: six short cracks radiating from the centre
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.2;
        this.beams.push({
          x1: x + Math.cos(a) * 8,
          y1: y + Math.sin(a) * 8,
          x2: x + Math.cos(a) * r * 0.92,
          y2: y + Math.sin(a) * r * 0.92,
          color: '#a855f7',
          coreColor: '#22d3ee',
          width: 2.2,
          life: 0,
          maxLife: 0.22,
          jagged: true,
          kind: 'zap',
        });
      }
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const rad = Math.random() * r * 0.9;
        this.spawnParticle({
          x: x + Math.cos(a) * rad,
          y: y + Math.sin(a) * rad,
          vx: (Math.random() - 0.5) * 26,
          vy: -20 - Math.random() * 46,
          size: 3 + Math.random() * 5,
          endSize: 1.6,
          color: Math.random() > 0.5 ? '#22d3ee' : '#e879f9',
          alpha: 0.95,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.5,
          shape: 'pixel',
          rotation: 0,
          vRot: 0,
          drag: 0.94,
          additive: true,
        });
      }
      this.addShake(2.6);
      if (this.isAudioLive()) this.audio?.playPylonZap();
      return;
    }

    const count = def.count ?? 1;
    const offsets =
      count === 4
        ? SWARM_OFFSETS
        : count === 3
          ? TRIO_OFFSETS
          : count === 5
            ? PENTAGON_OFFSETS
            : count === 2
              ? [
                  { dx: -13, dy: 2 },
                  { dx: 13, dy: -2 },
                ]
            : [{ dx: 0, dy: 0 }];
    for (const off of offsets) {
      this.spawnSingleUnit(team, cardId, x + off.dx, y + off.dy);
    }

    if (this.isAudioLive()) {
      this.audio?.playDeploy(team, def.role);
    }
  }

  private spawnNecroShards(u: Unit): void {
    const count = CARDS.necromancer.spawnCount ?? 2;
    const nx = Math.cos(u.angle);
    const ny = Math.sin(u.angle);
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) / 2) * 26;
      const sx = u.x + nx * (u.radius + 10) - ny * off;
      const sy = u.y + ny * (u.radius + 10) + nx * off;
      this.spawnSingleUnit(u.team, 'shards', sx, sy, 0.3, u.level);
    }
    u.spawnPulse = 1;
    this.spawnRing(u.x, u.y, 12, u.radius * 2.4, '#a855f7', 0.45, true);
    this.spawnRing(u.x, u.y, 8, u.radius * 1.6, '#34d399', 0.34, true);
    this.spawnBurst(u.x, u.y - 8, 14, ['#a855f7', '#34d399', '#e9d5ff'], 26, 90, 2.2, 4.6, 0.25, 0.5, 'shard', true);
    if (this.isAudioLive()) this.audio?.playFactorySpawn();
  }

  private spawnFactoryWave(u: Unit, count: number): void {
    const dir = u.team === 'blue' ? -1 : 1;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 20;
      this.spawnSingleUnit(u.team, 'swarm', u.x + spread, u.y + dir * (u.radius + 13), 0.28, u.level);
    }
    u.spawnPulse = 1;
    this.spawnRing(u.x, u.y, 10, u.radius * 1.9, '#34d399', 0.34, true);
    if (this.isAudioLive()) this.audio?.playFactorySpawn();
  }

  private showBanner(text: string, subtext: string | undefined, color: string, duration: number): void {
    this.banner = { text, subtext, color, life: duration, maxLife: duration };
  }

  private addShake(amount: number): void {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
  }

  private spawnMuzzleFlash(x: number, y: number, angle: number, size: number, color: string): void {
    this.recordEffect({ k: 'm', x, y, angle, size, color });
    this.muzzleFlashes.push({
      x,
      y,
      angle,
      size,
      color,
      life: 0,
      maxLife: 0.11,
    });
  }

  private spawnRing(
    x: number,
    y: number,
    startSize: number,
    endSize: number,
    color: string,
    maxLife: number,
    additive = false
  ): void {
    this.recordEffect({ k: 'r', x, y, startSize, endSize, color, maxLife, additive });
    const particle = this.acquireParticle();
    particle.x = x;
    particle.y = y;
    particle.vx = 0;
    particle.vy = 0;
    particle.size = startSize;
    particle.endSize = endSize;
    particle.color = color;
    particle.alpha = 0.94;
    particle.life = 0;
    particle.maxLife = maxLife;
    particle.shape = 'ring';
    particle.rotation = 0;
    particle.vRot = 0;
    particle.drag = 1;
    particle.additive = additive;
    this.particles.push(particle);
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    colors: string[],
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number,
    shape: Particle['shape'] = 'shard',
    additive = false
  ): void {
    this.recordEffect({
      k: 'b',
      x,
      y,
      count,
      colors: [...colors],
      speedMin,
      speedMax,
      sizeMin,
      sizeMax,
      lifeMin,
      lifeMax,
      shape,
      additive,
    });
    const preset = QUALITY_PRESETS[this.quality];
    count = Math.max(1, Math.round(count * preset.particleFactor));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const particle = this.acquireParticle();
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(a) * spd;
      particle.vy = Math.sin(a) * spd;
      particle.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      particle.endSize = 0.4;
      particle.color = colors[i % colors.length];
      particle.alpha = 1;
      particle.life = 0;
      particle.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      particle.shape = shape;
      particle.rotation = a;
      particle.vRot = (Math.random() - 0.5) * 9;
      particle.drag = 0.91;
      particle.additive = additive;
      this.particles.push(particle);
    }
  }

  private spawnIceBreak(x: number, y: number, radius: number): void {
    this.spawnBurst(
      x,
      y,
      8,
      ['#ffffff', '#bae6fd', '#38bdf8'],
      42,
      125,
      3,
      6.5,
      0.22,
      0.42,
      'shard',
      true
    );
    this.spawnRing(x, y, radius * 0.6, radius * 1.45, '#bae6fd', 0.24, true);
    if (this.isAudioLive()) this.audio?.playIceShatter();
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    bold = false,
    scale = 1
  ): void {
    if (this.phase === 'menu') return;
    this.recordEffect({ k: 't', x, y, text, color, bold, scale });
    if (this.texts.length > 48) {
      this.texts.shift();
    }
    this.texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      vy: bold ? -42 : -32,
      text,
      color,
      scale,
      life: 0,
      maxLife: bold ? 0.85 : 0.62,
      bold,
    });
  }

  public step(rawDt: number): void {
    const baseDt = Math.min(0.05, Math.max(0, rawDt));
    const dt = baseDt * Math.max(0.25, Math.min(2, this.rules.gameSpeed));
    this.worldTime += dt;

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.updateParticles(dt * 0.45);
      return;
    }

    if (this.phase === 'finishing') {
      this.finishTimer -= dt;
      const slowDt = dt * 0.28;
      this.updateShake(dt);
      this.updateParticles(dt * 0.85);
      this.updateBeams(dt);
      this.updateMuzzleFlashes(dt);
      this.updateSlashes(dt);
      this.updateTexts(dt);
      this.updateDecals(slowDt);
      if (this.finishTimer <= 0 && this.pendingResult) {
        this.result = this.pendingResult;
        this.pendingResult = null;
        this.phase = 'gameover';
        this.currentArena = getArenaForTrophies(this.profile.trophies);
        if (this.mode === 'bot') {
          if (this.result.reward?.arenaChanged === 'up') this.audio?.playArenaUp();
          else if (this.result.winner === 'blue') this.audio?.playVictory();
          else if (this.result.winner === 'red') this.audio?.playDefeat();
          else this.audio?.playDoubleEnergy();
        } else {
          this.audio?.playVictory();
        }
        this.emitHud(true);
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateShake(dt);
      return;
    }

    this.elapsed += dt;
    this.surgeFlash = Math.max(0, this.surgeFlash - dt * 1.4);

    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }

    if (this.phase === 'playing' && this.rules.timeLimit) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (
        !this.overtime &&
        !this.doubleEnergy &&
        this.rules.doubleEnergyAtSec !== null &&
        this.timeLeft <= this.rules.doubleEnergyAtSec
      ) {
        this.doubleEnergy = true;
        this.surgeFlash = 1;
        this.addShake(4.5);
        this.showBanner(
          '×2 ЭНЕРГИЯ',
          this.rules.doubleEnergyAtSec === 0
            ? 'Ускоренный заряд с самого начала!'
            : 'Ускоренный заряд до конца боя!',
          '#f0abfc',
          2.6
        );
        this.audio?.playDoubleEnergy();
        this.emitHud(true);
      }
      // Overtime: first minute x2, last minute x3.
      if (this.overtime && !this.tripleEnergy && this.timeLeft <= OVERTIME_TRIPLE_ENERGY_TIME) {
        this.tripleEnergy = true;
        this.surgeFlash = 1;
        this.addShake(4.5);
        this.showBanner('×3 ЭНЕРГИЯ', 'Последняя минута овертайма!', '#f0abfc', 2.6);
        if (this.isAudioLive()) this.audio?.playDoubleEnergy();
        this.emitHud(true);
      }
    } else if (this.phase === 'menu') {
      this.attractResetTimer -= dt;
      if (this.attractResetTimer <= 0) {
        this.seedAttractBattle();
        return;
      }
    }

    const energyRate =
      this.rules.energyRatePerSec * (this.tripleEnergy ? 3 : this.doubleEnergy ? 2 : 1);
    for (const team of ['blue', 'red'] as const) {
      const seats = this.seats[team];
      for (let seat = 0; seat < seats.length; seat += 1) {
        const p = seats[seat];
        const rate = this.phase === 'menu' ? energyRate * 1.4 : energyRate;
        if (this.rules.infiniteEnergy) {
          p.energy = p.maxEnergy;
        } else {
          p.energy = Math.min(p.maxEnergy, p.energy + rate * dt);
        }
        p.energyPulse = Math.max(0, p.energyPulse - dt * 3);
        const curInt = Math.floor(p.energy);
        if (curInt > p.lastEnergyInt) {
          p.lastEnergyInt = curInt;
          p.energyPulse = 1;
          if (
            this.phase === 'playing' &&
            seat === 0 &&
            (team === 'blue' || this.mode === 'local2p')
          ) {
            this.audio?.playEnergyTick();
          }
        }
      }
    }

    const aiActive =
      !this.tiebreak &&
      (this.mode === 'bot' ||
        (this.mode === 'training' && this.aiEnabled && !this.aiFrozen));

    if (this.phase === 'playing' && aiActive) {
      this.aiTimerRed -= dt;
      if (this.aiTimerRed <= 0) {
        const move = decideAiMove(
          'red',
          this.players.red,
          this.players.blue.energy,
          this.units,
          this.towers,
          this.difficulty,
          this.doubleEnergy,
          (t, c, x, y) => this.isValidDrop(t, c, x, y)
        );
        if (move) {
          this.tryPlayCard('red', move.slot, move.x, move.y, false);
          this.aiTimerRed =
            this.difficulty === 'tactician'
              ? 0.56 + Math.random() * 0.42
              : 1.05 + Math.random() * 0.65;
        } else {
          this.aiTimerRed = this.difficulty === 'tactician' ? 0.34 : 0.58;
        }
      }
    }

    if (this.phase === 'playing' && this.aiSeats.size > 0) {
      for (const key of this.aiSeats) {
        const [team, seatRaw] = key.split(':') as [Team, string];
        const seat = Number(seatRaw);
        const player = this.seats[team]?.[seat];
        if (!player) continue;
        this.aiSeatTimers[key] = (this.aiSeatTimers[key] ?? 0.9) - dt;
        if (this.aiSeatTimers[key] > 0) continue;
        const enemy = getEnemyTeam(team);
        const move = decideAiMove(
          team,
          player,
          this.seats[enemy]?.[0]?.energy ?? 0,
          this.units,
          this.towers,
          this.difficulty,
          this.doubleEnergy,
          (t, c, x, y) => this.isValidDrop(t, c, x, y)
        );
        if (move) this.tryPlayCard(team, move.slot, move.x, move.y, false, seat);
        this.aiSeatTimers[key] =
          this.difficulty === 'tactician'
            ? 0.6 + Math.random() * 0.5
            : 1.0 + Math.random() * 0.7;
      }
    }

    if (this.phase === 'menu') {
      this.aiTimerRed -= dt;
      this.aiTimerBlue -= dt;
      if (this.aiTimerRed <= 0) {
        const m = decideAiMove('red', this.players.red, this.players.blue.energy, this.units, this.towers, 'tactician', false, (t, c, x, y) => this.isValidDrop(t, c, x, y));
        if (m) this.tryPlayCard('red', m.slot, m.x, m.y, false);
        this.aiTimerRed = 0.95 + Math.random() * 0.85;
      }
      if (this.aiTimerBlue <= 0) {
        const m = decideAiMove('blue', this.players.blue, this.players.red.energy, this.units, this.towers, 'tactician', false, (t, c, x, y) => this.isValidDrop(t, c, x, y));
        if (m) this.tryPlayCard('blue', m.slot, m.x, m.y, false);
        this.aiTimerBlue = 0.95 + Math.random() * 0.85;
      }
    }

    this.updateHasteZones(dt);
    if (this.tiebreak) {
      // No troops, no new plays: only the towers' structural collapse remains.
      this.updateTiebreak(dt);
    } else {
      this.updateUnits(dt);
      this.resolveCollisions();
      this.updateProjectiles(dt);
      this.updateBombs(dt);
    }
    this.updateTowers(dt);
    this.cleanupDead();
    this.updateSuddenDeath();
    this.updateParticles(dt);
    this.updateBeams(dt);
    this.updateMuzzleFlashes(dt);
    this.updateSlashes(dt);
    this.updateDecals(dt);
    this.updateTexts(dt);
    this.updateShake(dt);
    this.recordNewVisuals();

    // Ambient arena-themed rift motes (snowflakes, molten embers, bio-spores, gold dust, void gems)
    if (Math.random() < (this.doubleEnergy ? 0.68 : 0.38)) {
      const arena = this.currentArena;
      const rx = PLAY_LEFT + 12 + Math.random() * (PLAY_RIGHT - PLAY_LEFT - 24);
      const ry = RIVER_TOP + 6 + Math.random() * (RIVER_BOTTOM - RIVER_TOP - 12);
      this.particles.push({
        x: rx,
        y: ry,
        vx: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 20),
        vy: arena.ambientShape === 'snowflake' ? 10 + Math.random() * 14 : -16 - Math.random() * 24,
        size: arena.ambientShape === 'snowflake' ? 3.4 + Math.random() * 2.2 : 2.5 + Math.random() * 2.2,
        endSize: 0,
        color: this.doubleEnergy
          ? Math.random() > 0.5
            ? '#f0abfc'
            : '#fde047'
          : Math.random() > 0.5
            ? arena.ambientColors[0]
            : arena.ambientColors[1],
        alpha: 0.82,
        life: 0,
        maxLife: 0.78 + Math.random() * 0.52,
        shape: this.doubleEnergy ? 'diamond' : arena.ambientShape,
        rotation: Math.random() * Math.PI,
        vRot: 2.4,
        drag: 0.99,
        additive: true,
      });
    }

    if (
      this.phase === 'playing' &&
      this.rules.timeLimit &&
      this.rules.winCondition !== 'none' &&
      this.timeLeft <= 0 &&
      !this.tiebreak &&
      !this.suddenDeath
    ) {
      if (this.rules.winCondition === 'crowns' || this.mode === 'training') {
        this.finishByTimeout();
      } else if (!this.overtime) {
        const blueCrowns = this.countCrowns('blue');
        const redCrowns = this.countCrowns('red');
        if (blueCrowns === redCrowns) {
          this.startOvertime();
        } else {
          this.finishByTimeout();
        }
      } else {
        this.handleOvertimeEnd();
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06 && this.phase === 'playing') {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private updateHasteZones(dt: number): void {
    for (let i = this.hasteZones.length - 1; i >= 0; i--) {
      const z = this.hasteZones[i];
      z.timer -= dt;
      z.phase += dt * 2.4;

      if (z.timer <= 0) {
        this.hasteZones.splice(i, 1);
        continue;
      }

      for (const u of this.units) {
        if (u.team === z.team && u.hp > 0 && u.deployTimer <= 0) {
          if (Math.hypot(u.x - z.x, u.y - z.y) <= z.radius + u.radius * 0.5) {
            u.hasteTimer = Math.max(u.hasteTimer, 0.22);
          }
        }
      }
      for (const t of this.towers) {
        if (t.team === z.team && !t.destroyed && t.active) {
          if (Math.hypot(t.x - z.x, t.y - z.y) <= z.radius + t.radius * 0.6) {
            t.hasteTimer = Math.max(t.hasteTimer, 0.22);
          }
        }
      }

      if (Math.random() < 0.4) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * (z.radius - 10);
        this.particles.push({
          x: z.x + Math.cos(a) * r,
          y: z.y + Math.sin(a) * r,
          vx: 0,
          vy: -34 - Math.random() * 24,
          size: 5.5,
          endSize: 1.5,
          color: Math.random() > 0.4 ? '#f0abfc' : '#fde047',
          alpha: 0.85,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.25,
          shape: 'chevron',
          rotation: 0,
          vRot: 0,
          drag: 0.98,
          additive: true,
        });
      }
    }
  }

  private canUnitTarget(attacker: Unit, candidate: Unit): boolean {
    if (candidate.team === attacker.team || candidate.hp <= 0) {
      return false;
    }
    // A hidden assassin cannot be picked as a target at all until it strikes
    if (candidate.stealthed) return false;
    if (attacker.targets === 'buildings') return candidate.isBuilding;
    if (attacker.targets === 'ground') return candidate.moveLayer === 'ground';
    return true;
  }

  private resolveTargetByKey(key: string | null, enemyTeam: Team, attacker?: Unit): TargetRef | null {
    if (!key) return null;
    if (key.startsWith('t:')) {
      const id = key.slice(2);
      const t = this.towers.find((tw) => tw.id === id && tw.team === enemyTeam && !tw.destroyed);
      return t ? { key, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius } : null;
    }
    if (key.startsWith('u:')) {
      const id = Number(key.slice(2));
      const u = this.units.find((un) => un.id === id && un.team === enemyTeam && un.hp > 0);
      if (!u) return null;
      if (attacker && !this.canUnitTarget(attacker, u)) return null;
      return { key, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius };
    }
    return null;
  }

  private effectiveDistance(ax: number, ay: number, bx: number, by: number, isAir: boolean): number {
    if (isAir) return Math.hypot(bx - ax, by - ay);
    const crossRiver = (ay < RIVER_Y && by > RIVER_Y) || (ay > RIVER_Y && by < RIVER_Y);
    if (!crossRiver) return Math.hypot(bx - ax, by - ay);
    const dLeft = Math.hypot(BRIDGE_LEFT_X - ax, RIVER_Y - ay) + Math.hypot(bx - BRIDGE_LEFT_X, by - RIVER_Y);
    const dRight = Math.hypot(BRIDGE_RIGHT_X - ax, RIVER_Y - ay) + Math.hypot(bx - BRIDGE_RIGHT_X, by - RIVER_Y);
    return Math.min(dLeft, dRight);
  }

  private acquireUnitTarget(u: Unit): TargetRef | null {
    const enemy = getEnemyTeam(u.team);
    const isAir = u.moveLayer === 'air';

    // If the preferred side tower is gone, the remaining side tower must not pull
    // units across the map. Follow the lane to the citadel instead. If the citadel
    // is gone too, fall back to whatever tower is left.
    const laneTowerAlive = this.towers.some(
      (t) => t.team === enemy && t.slot === u.preferredLane && !t.destroyed
    );
    const citadelAlive = this.towers.some(
      (t) => t.team === enemy && t.slot === 'citadel' && !t.destroyed
    );
    const towerAllowed = (t: Tower) =>
      t.team === enemy &&
      !t.destroyed &&
      (!laneTowerAlive ? (!citadelAlive || t.slot === 'citadel') : true);

    const isMelee = !u.isBuilding && (CARDS[u.cardId].range ?? 0) <= 30;
    // Uniform melee sight: enough for the centre-left unit, not enough to be
    // pulled by a defensive building almost 2 cells off the centre seam.
    const sightRange = isMelee ? MELEE_SIGHT_RANGE : u.sightRange;
    const sightLimit = Math.max(MELEE_SIGHT_RANGE, u.range + 20);
    const locked = this.resolveTargetByKey(u.lockedTargetKey, enemy, u);
    if (locked) {
      const edgeDist = Math.hypot(locked.x - u.x, locked.y - u.y) - u.radius - locked.radius;
      // Troops stay on their target while it is inside sight range (even out of attack
      // range, so they keep walking to it). Buildings cannot chase, so they drop it
      // as soon as it leaves their firing range.
      const keepDistance = u.isBuilding ? u.range + 16 : Math.min(sightRange, sightLimit);
      if (edgeDist <= keepDistance) {
        if (u.isBuilding || u.lockedEngagedKey === locked.key) return locked;
        // The unit has not landed a hit yet: a genuinely closer enemy in sight wins the lock
        let closer: TargetRef | null = null;
        let closerDist = edgeDist - 6;
        const minRange = CARDS[u.cardId].minRange ?? 0;
        for (const c of this.units) {
          if (!this.canUnitTarget(u, c)) continue;
          const dist = Math.hypot(c.x - u.x, c.y - u.y) - u.radius - c.radius;
          if (dist >= closerDist || dist > sightRange || dist < minRange) continue;
          closerDist = dist;
          closer = { key: `u:${c.id}`, kind: 'unit', unit: c, x: c.x, y: c.y, radius: c.radius };
        }
        if (closer) {
          u.lockedTargetKey = closer.key;
          u.lockedEngagedKey = null;
          return closer;
        }
        return locked;
      }
      u.lockedTargetKey = null;
      u.lockedEngagedKey = null;
    }

    let bestInSight: TargetRef | null = null;
    let bestSightDist = Infinity;
    let bestScore = Infinity;
    const attackerDef = CARDS[u.cardId];
    const minRange = attackerDef.minRange ?? 0;

    for (const c of this.units) {
      if (!this.canUnitTarget(u, c)) continue;
      const dist = Math.hypot(c.x - u.x, c.y - u.y) - u.radius - c.radius;
      if (dist > Math.min(sightRange, sightLimit) || dist < minRange) continue;
      const score =
        attackerDef.targetPriority === 'fragile'
          ? dist * 0.25 + (c.hp / c.maxHp) * 220
          : dist;
      if (score < bestScore) {
        bestScore = score;
        bestSightDist = dist;
        bestInSight = { key: `u:${c.id}`, kind: 'unit', unit: c, x: c.x, y: c.y, radius: c.radius };
      }
    }

    if (u.isBuilding) {
      if (bestInSight) return bestInSight;
      // Siege crossbow and the drill also hit towers when no ground troops are in range
      if (u.cardId === 'crossbow' || u.cardId === 'drill') {
        let towerTarget: TargetRef | null = null;
        let towerDist = Infinity;
        const buildingMinRange = CARDS[u.cardId].minRange ?? 0;
        for (const t of this.towers) {
          if (!towerAllowed(t)) continue;
          const dist = Math.hypot(t.x - u.x, t.y - u.y) - u.radius - t.radius;
          if (dist <= u.range && dist >= buildingMinRange && dist < towerDist) {
            towerDist = dist;
            towerTarget = { key: `t:${t.id}`, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius };
          }
        }
        if (towerTarget) {
          u.lockedTargetKey = towerTarget.key;
          u.lockedEngagedKey = null;
        }
        return towerTarget;
      }
      return bestInSight;
    }

    for (const t of this.towers) {
      if (!towerAllowed(t)) continue;
      const dist = Math.hypot(t.x - u.x, t.y - u.y) - u.radius - t.radius;
      if (dist <= u.range + 6 && dist >= minRange && dist < bestSightDist) {
        bestSightDist = dist;
        bestInSight = { key: `t:${t.id}`, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius };
      }
    }

    if (bestInSight) {
      u.lockedTargetKey = bestInSight.key;
      u.lockedEngagedKey = null;
      return bestInSight;
    }

    let bestTower: Tower | null = null;
    let bestTowerScore = Infinity;
    const ignoresRiver = isAir || attackerDef.riverCrossing === 'ford';
    for (const t of this.towers) {
      if (!towerAllowed(t)) continue;
      let score = this.effectiveDistance(u.x, u.y, t.x, t.y, ignoresRiver);
      if (t.slot === u.preferredLane) score -= 32;
      if (t.slot === 'citadel') {
        const sameLaneAlive = this.towers.some(
          (ot) => ot.team === enemy && ot.slot === u.preferredLane && !ot.destroyed
        );
        if (sameLaneAlive) score += 95;
      }
      if (score < bestTowerScore) {
        bestTowerScore = score;
        bestTower = t;
      }
    }

    if (!bestTower) return null;
    const ref: TargetRef = {
      key: `t:${bestTower.id}`,
      kind: 'tower',
      tower: bestTower,
      x: bestTower.x,
      y: bestTower.y,
      radius: bestTower.radius,
    };
    u.lockedTargetKey = ref.key;
    u.lockedEngagedKey = null;
    return ref;
  }

  private getMoveWaypoint(u: Unit, targetX: number, targetY: number): { x: number; y: number } {
    if (u.moveLayer === 'air') return { x: targetX, y: targetY };
    // Amphibious characters swim straight through the rift instead of detouring to a bridge
    if (CARDS[u.cardId].riverCrossing === 'ford') return { x: targetX, y: targetY };

    const uAbove = u.y < RIVER_Y;
    const tAbove = targetY < RIVER_Y;
    const onLeftSpan = Math.abs(u.x - BRIDGE_LEFT_X) <= BRIDGE_HALF_W - u.radius - 2;
    const onRightSpan = Math.abs(u.x - BRIDGE_RIGHT_X) <= BRIDGE_HALF_W - u.radius - 2;

    if (uAbove === tAbove) {
      const insideRiverBand = u.y > RIVER_TOP - u.radius && u.y < RIVER_BOTTOM + u.radius;
      if (insideRiverBand) {
        const bx = onLeftSpan ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
        const exitY = uAbove ? RIVER_TOP - u.radius - 12 : RIVER_BOTTOM + u.radius + 12;
        return { x: bx, y: exitY };
      }
      return { x: targetX, y: targetY };
    }

    const dLeft =
      Math.hypot(BRIDGE_LEFT_X - u.x, RIVER_Y - u.y) +
      Math.hypot(targetX - BRIDGE_LEFT_X, targetY - RIVER_Y) * 0.72;
    const dRight =
      Math.hypot(BRIDGE_RIGHT_X - u.x, RIVER_Y - u.y) +
      Math.hypot(targetX - BRIDGE_RIGHT_X, targetY - RIVER_Y) * 0.72;

    let bridgeX = dLeft <= dRight ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
    if (u.y > RIVER_TOP - 4 && u.y < RIVER_BOTTOM + 4) {
      bridgeX = onLeftSpan ? BRIDGE_LEFT_X : onRightSpan ? BRIDGE_RIGHT_X : bridgeX;
    }

    const safeHalf = BRIDGE_HALF_W - u.radius - 5;
    if (Math.abs(u.x - bridgeX) > safeHalf) {
      const approachY = uAbove ? RIVER_TOP - u.radius - 10 : RIVER_BOTTOM + u.radius + 10;
      return { x: bridgeX, y: approachY };
    }

    const crossY = uAbove ? RIVER_BOTTOM + u.radius + 14 : RIVER_TOP - u.radius - 14;
    return { x: bridgeX, y: crossY };
  }

  private updateUnits(dt: number): void {
        for (const u of this.units) {
            if (u.hp <= 0)
                continue;
            u.displayHp += (u.hp - u.displayHp) * Math.min(1, dt * 8.5);
            u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
            u.attackAnim = Math.max(0, u.attackAnim - dt * (u.cardId === 'valkyrie' ? 2.6 : 4.2));
            u.spawnPulse = Math.max(0, u.spawnPulse - dt * 2.4);
            u.hasteTimer = Math.max(0, u.hasteTimer - dt);
            u.slowTimer = Math.max(0, u.slowTimer - dt);
            const wasFrozen = u.freezeTimer > 0;
            u.freezeTimer = Math.max(0, u.freezeTimer - dt);
            if (wasFrozen && u.freezeTimer === 0) {
                this.spawnIceBreak(u.x, u.y - getUnitAltitude(u.cardId), u.radius);
            }
            const wasStunned = u.stunTimer > 0;
            u.stunTimer = Math.max(0, u.stunTimer - dt);
            if (wasStunned && u.stunTimer === 0) {
                // The lock was dropped on impact; after the glitch the unit re-acquires its target.
                u.lockedTargetKey = null;
                u.lockedEngagedKey = null;
                u.hasAimLock = false;
                u.chargeRatio = 0;
            }
            if (u.stealthCooldown > 0) {
                u.stealthCooldown = Math.max(0, u.stealthCooldown - dt);
                if (u.stealthCooldown === 0 && CARDS[u.cardId].stealth && !u.stealthRevealed)
                    u.stealthed = true;
            }
            if (u.deployTimer <= 0 && !u.isBuilding && (Math.abs(u.kbX) > 1 || Math.abs(u.kbY) > 1)) {
                u.x += u.kbX * dt;
                u.y += u.kbY * dt;
                const damp = Math.pow(0.015, dt);
                u.kbX *= damp;
                u.kbY *= damp;
            }
            if (u.deployTimer > 0) {
                u.deployTimer = Math.max(0, u.deployTimer - dt);
                u.vx = 0;
                u.vy = 0;
                u.hasAimLock = false;
                u.chargeRatio = 0;
                continue;
            }
            if (u.isBuilding && u.maxLife > 0) {
                u.lifeTimer -= dt;
                u.hp -= (u.maxHp / u.maxLife) * dt;
                if (u.hp <= 0 || u.lifeTimer <= 0) {
                    u.hp = 0;
                    continue;
                }
            }
            // Completely immobilized while frozen by Cryo-Nova
            if (u.freezeTimer > 0) {
                u.vx = 0;
                u.vy = 0;
                u.hasAimLock = false;
                u.chargeRatio = Math.max(0, u.chargeRatio - dt * 1.6);
                continue;
            }
            // Glitch stun: no movement, no attacks, no cooldown/spawn timers (building decay still runs).
            if (u.stunTimer > 0) {
                u.vx = 0;
                u.vy = 0;
                u.hasAimLock = false;
                u.chargeRatio = 0;
                continue;
            }
            const hasted = u.hasteTimer > 0;
            const slowed = u.slowTimer > 0;
            const slowPower = slowed ? (u.slowFactor ?? SLOW_SPEED_MULT) : 1;
            const atkRate = (hasted ? HASTE_ATTACK_MULT : 1) * (slowed ? (u.slowFactor ?? SLOW_ATTACK_MULT) : 1);
            const moveRate = (hasted ? HASTE_SPEED_MULT : 1) * (slowed ? slowPower : 1);
            // Support drone: repairs allies instead of fighting
            if (u.cardId === 'medic') {
                this.updateMedic(u, dt, atkRate, moveRate);
                continue;
            }
            // Gentle frost vapor flakes drifting off slowed units
            if (slowed && Math.random() < 0.14) {
                const alt = getUnitAltitude(u.cardId);
                this.particles.push({
                    x: u.x + (Math.random() - 0.5) * u.radius * 1.5,
                    y: u.y - alt + (Math.random() - 0.5) * u.radius,
                    vx: (Math.random() - 0.5) * 14,
                    vy: -12 - Math.random() * 14,
                    size: 2.8,
                    endSize: 0.4,
                    color: '#bae6fd',
                    alpha: 0.78,
                    life: 0,
                    maxLife: 0.42,
                    shape: 'snowflake',
                    rotation: Math.random() * Math.PI,
                    vRot: 2.5,
                    drag: 0.96,
                    additive: true,
                });
            }
            // Orbiting embers around the plasma wand (Pyromancer)
            if (u.cardId === 'pyromancer' && Math.random() < 0.16) {
                const a = Math.random() * Math.PI * 2;
                this.particles.push({
                    x: u.x + Math.cos(a) * (u.radius * 0.95),
                    y: u.y - 8 + Math.sin(a) * (u.radius * 0.7),
                    vx: Math.cos(a) * 12,
                    vy: -20 - Math.random() * 22,
                    size: 2.4 + Math.random() * 2,
                    endSize: 0.4,
                    color: Math.random() > 0.5 ? '#fdba74' : '#e879f9',
                    alpha: 0.9,
                    life: 0,
                    maxLife: 0.5 + Math.random() * 0.4,
                    shape: 'spark',
                    rotation: a,
                    vRot: 2.5,
                    drag: 0.96,
                    additive: true,
                });
            }
            // Moving spawner: the Necromancer keeps walking and shooting while raising shards
            if (u.cardId === 'necromancer') {
                u.spawnTimer -= dt * atkRate;
                if (u.spawnTimer <= 0) {
                    u.spawnTimer = u.spawnInterval;
                    this.spawnNecroShards(u);
                }
            }
            // Passive drone spawner building (Factory)
            if (u.cardId === 'reactor') {
                u.vx = 0;
                u.vy = 0;
                u.angle += dt * 1.4 * atkRate;
                u.spawnTimer -= dt * atkRate;
                if (u.spawnTimer <= 0) {
                    u.spawnTimer = u.spawnInterval;
                    this.spawnFactoryWave(u, CARDS.reactor.spawnCount ?? 2);
                }
                continue;
            }
            if (u.cardId === 'inferno') {
                this.updateInferno(u, dt, atkRate);
                continue;
            }
            u.attackCooldown = Math.max(0, u.attackCooldown - dt * atkRate);
            const target = this.acquireUnitTarget(u);
            if (!target) {
                u.vx = 0;
                u.vy = 0;
                u.hasAimLock = false;
                u.chargeRatio = Math.max(0, u.chargeRatio - dt * 2.2);
                continue;
            }
            const dx = target.x - u.x;
            const dy = target.y - u.y;
            const centerDist = Math.hypot(dx, dy);
            const edgeDist = centerDist - u.radius - target.radius;
            const deadZone = CARDS[u.cardId].minRange ?? 0;
            if (edgeDist <= u.range && edgeDist >= deadZone) {
                u.vx = 0;
                u.vy = 0;
                u.angle = Math.atan2(dy, dx);
                if (u.cardId === 'sniper') {
                    const tAlt = target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4;
                    u.hasAimLock = true;
                    u.aimX = target.x;
                    u.aimY = target.y - tAlt;
                    u.chargeRatio = Math.max(0, Math.min(1, 1 - u.attackCooldown / u.attackInterval));
                }
                if (u.attackCooldown <= 0) {
                    this.performUnitAttack(u, target);
                    u.attackCooldown = u.attackInterval;
                    u.attackAnim = 1;
                    u.chargeRatio = 0;
                }
            }
            else if (!u.isBuilding && edgeDist < deadZone) {
                // Artillery cannot fire point-blank: back away while the crew reloads
                u.hasAimLock = false;
                const backAngle = Math.atan2(-dy, -dx);
                const spd = u.speed * moveRate * 0.72;
                u.vx = Math.cos(backAngle) * spd;
                u.vy = Math.sin(backAngle) * spd;
                u.x = Math.max(PLAY_LEFT + u.radius + 2, Math.min(PLAY_RIGHT - u.radius - 2, u.x + u.vx * dt));
                u.y = Math.max(PLAY_TOP + u.radius + 2, Math.min(PLAY_BOTTOM - u.radius - 2, u.y + u.vy * dt));
                u.angle = Math.atan2(dy, dx);
                u.walkPhase += dt * 7;
            }
            else if (!u.isBuilding) {
                u.hasAimLock = false;
                u.chargeRatio = Math.max(0, u.chargeRatio - dt * 2.4);
                const wp = this.getMoveWaypoint(u, target.x, target.y);
                const wdx = wp.x - u.x;
                const wdy = wp.y - u.y;
                const wd = Math.hypot(wdx, wdy) || 1;
                const spd = u.speed * moveRate;
                u.vx = (wdx / wd) * spd;
                u.vy = (wdy / wd) * spd;
                u.x += u.vx * dt;
                u.y += u.vy * dt;
                u.angle = Math.atan2(u.vy, u.vx);
                u.walkPhase +=
                    dt *
                        (u.cardId === 'swarm'
                            ? 18
                            : u.cardId === 'golem'
                                ? 5.2
                                : u.cardId === 'colossus'
                                    ? 6.4
                                    : u.cardId === 'dreadnought'
                                        ? 3.4
                                        : 10.5) *
                        moveRate;
                if (u.cardId === 'golem') {
                    u.stepTimer -= dt * moveRate;
                    if (u.stepTimer <= 0) {
                        u.stepTimer = 0.62;
                        this.decals.push({
                            x: u.x,
                            y: u.y + 8,
                            radius: 16,
                            kind: 'step',
                            color: TEAM_PALETTE[u.team].bright,
                            life: 0,
                            maxLife: 1.15,
                            seed: Math.random() * 10,
                        });
                    }
                }
                else if (u.cardId === 'cryomage' && Math.random() < 0.22) {
                    this.particles.push({
                        x: u.x + (Math.random() - 0.5) * 14,
                        y: u.y + 4,
                        vx: (Math.random() - 0.5) * 10,
                        vy: -10 - Math.random() * 12,
                        size: 2.8,
                        endSize: 0.4,
                        color: '#a5f3fc',
                        alpha: 0.72,
                        life: 0,
                        maxLife: 0.48,
                        shape: 'snowflake',
                        rotation: Math.random() * Math.PI,
                        vRot: 2,
                        drag: 0.96,
                        additive: true,
                    });
                }
            }
            else {
                u.angle += dt * 1.1;
            }
        }
    }

  /** Helios beam: holds one target and ramps 30 -> 420 DPS over 3.5 s. */
  private updateInferno(u: Unit, dt: number, atkRate: number): void {
    u.vx = 0;
    u.vy = 0;
    if (u.stunTimer > 0 || u.freezeTimer > 0) {
      this.resetInfernoRamp(u);
      return;
    }
    const target = this.acquireUnitTarget(u);
    if (!target) {
      this.resetInfernoRamp(u);
      return;
    }
    const dx = target.x - u.x;
    const dy = target.y - u.y;
    const edgeDist = Math.hypot(dx, dy) - u.radius - target.radius;
    if (edgeDist > u.range) {
      this.resetInfernoRamp(u);
      return;
    }
    // Switching target drops the whole charge, like Inferno Tower.
    if (u.beamTargetKey !== target.key) {
      u.beamTargetKey = target.key;
      u.beamRamp = 0;
      u.beamAccum = 0;
    }
    u.angle = Math.atan2(dy, dx);
    u.beamRamp = Math.min(4, u.beamRamp + dt * atkRate);
    const ramp = u.beamRamp;
    const baseDps = u.damage;
    const maxDps = baseDps * 14; // 30 -> 420 at level 1; +10% per level
    const dps = ramp <= 0.5 ? baseDps : baseDps + (maxDps - baseDps) * Math.min(1, (ramp - 0.5) / 3);
    u.beamAccum += dps * dt * atkRate;
    const whole = Math.floor(u.beamAccum);
    if (whole >= 1) {
      u.beamAccum -= whole;
      this.applyDamage(u.team, target, whole, false, true);
    }
    u.attackAnim = Math.max(u.attackAnim, 0.2);
    u.attackCooldown = Math.max(u.attackCooldown, 0.1);
    // Stage look: thin cyan -> amber -> white-hot.
    const stage = ramp < 0.5 ? 1 : ramp < 1.5 ? 2 : 3;
    const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 4;
    const color = stage === 1 ? '#38bdf8' : stage === 2 ? '#fb923c' : '#f97316';
    const coreColor = stage === 1 ? '#e0f2fe' : stage === 2 ? '#fde047' : '#ffffff';
    const width = stage === 1 ? 3 : stage === 2 ? 6 : 11;
    this.beams.push({
      x1: u.x,
      y1: u.y - 2,
      x2: target.x,
      y2: ty,
      color,
      coreColor,
      width,
      life: 0,
      maxLife: 0.09,
      jagged: false,
      kind: 'rail',
    });
  }

  private resetInfernoRamp(u: Unit): void {
    u.beamRamp = 0;
    u.beamAccum = 0;
    u.beamTargetKey = null;
  }

  private updateMedic(u: Unit, dt: number, atkRate: number, moveRate: number): void {
        const def = CARDS.medic;
        const radius = def.healRadius ?? 92;
        u.attackCooldown = Math.max(0, u.attackCooldown - dt * atkRate);
        let wounded = null;
        let bestMissing = 0;
        for (const ally of this.units) {
            if (ally.team !== u.team || ally === u || ally.hp <= 0 || ally.isBuilding)
                continue;
            // Repair drones never patch each other up
            if (ally.cardId === 'medic')
                continue;
            if (Math.hypot(ally.x - u.x, ally.y - u.y) > radius + ally.radius)
                continue;
            // Heal the ally that is missing the most absolute HP, not the lowest ratio
            const missing = ally.maxHp - ally.hp;
            if (missing <= 0.5)
                continue;
            if (missing > bestMissing) {
                bestMissing = missing;
                wounded = ally;
            }
        }
        if (wounded) {
            u.vx = 0;
            u.vy = 0;
            u.angle = Math.atan2(wounded.y - u.y, wounded.x - u.x);
            if (u.attackCooldown <= 0) {
                u.attackCooldown = u.attackInterval;
                u.attackAnim = 1;
                const mult = u.maxHp / (def.hp ?? 320);
                const heal = Math.max(1, Math.round((def.healAmount ?? 38) * mult));
                wounded.hp = Math.min(wounded.maxHp, wounded.hp + heal);
                const wy = wounded.y - getUnitAltitude(wounded.cardId) - wounded.radius - 8;
                this.spawnFloatingText(wounded.x, wy, `+${heal}`, '#4ade80', true, 0.9);
                this.spawnRing(wounded.x, wounded.y - getUnitAltitude(wounded.cardId), 6, 30, '#86efac', 0.32, true);
                this.spawnBurst(wounded.x, wy + 8, 5, ['#bbf7d0', '#4ade80', '#ecfdf5'], 20, 70, 2, 3.4, 0.18, 0.3, 'spark', true);
                if (this.isAudioLive())
                    this.audio?.playHeal();
            }
            return;
        }
        let escort = null;
        let escortPriority = Infinity;
        for (const ally of this.units) {
            if (ally.team !== u.team || ally === u || ally.hp <= 0 || ally.isBuilding)
                continue;
            const forward = u.team === 'blue' ? u.y - ally.y : ally.y - u.y;
            if (forward < -40)
                continue;
            const priority = Math.hypot(ally.x - u.x, ally.y - u.y) + Math.max(0, forward) * 0.35;
            if (priority < escortPriority) {
                escortPriority = priority;
                escort = ally;
            }
        }
        if (!escort) {
            u.vx = 0;
            u.vy = 0;
            return;
        }
        const gap = Math.hypot(escort.x - u.x, escort.y - u.y);
        if (gap <= 72) {
            u.vx = 0;
            u.vy = 0;
            u.angle = Math.atan2(escort.y - u.y, escort.x - u.x);
            return;
        }
        const wp = this.getMoveWaypoint(u, escort.x, escort.y);
        const wdx = wp.x - u.x;
        const wdy = wp.y - u.y;
        const wd = Math.hypot(wdx, wdy) || 1;
        const spd = u.speed * moveRate;
        u.vx = (wdx / wd) * spd;
        u.vy = (wdy / wd) * spd;
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        u.angle = Math.atan2(u.vy, u.vx);
        u.walkPhase += dt * 8;
    }

  private performUnitAttack(u: Unit, target: TargetRef): void {
        u.lockedEngagedKey = target.key;
        if (u.lockedTargetKey !== target.key) u.lockedTargetKey = target.key;
        const pal = TEAM_PALETTE[u.team];
        if (u.cardId === 'imp') {
            // Contact detonation: the bomber removes itself, cleanupDead fires the blast
            u.hp = 0;
            return;
        }
        if (u.cardId === 'ram') {
            // Ram: 300 impact damage, two Stormtroopers jump out, the hull is spent.
            this.applyDamage(u.team, target, u.damage);
            const fx = u.x + Math.cos(u.angle) * (u.radius + 12);
            const fy = u.y + Math.sin(u.angle) * (u.radius + 12);
            const px = -Math.sin(u.angle);
            const py = Math.cos(u.angle);
            for (const off of [-13, 13]) {
                this.spawnSingleUnit(u.team, 'stormtroopers', fx + px * off, fy + py * off, 0.25, u.level);
            }
            u.splitSpawned = true;
            this.spawnRing(fx, fy, 10, 52, '#fb923c', 0.34, true);
            this.spawnRing(fx, fy, 5, 34, '#fde68a', 0.26, true);
            this.spawnBurst(fx, fy, 16, ['#f97316', '#fbbf24', '#e2e8f0', '#334155'], 42, 130, 2.6, 5.4, 0.24, 0.5, 'shard', true);
            this.addShake(5.2);
            if (this.isAudioLive()) this.audio?.playBombExplode();
            u.hp = 0;
            return;
        }
        if (u.cardId === 'crater') {
            // Cluster mortar: lobbed ground-only bomb with a smoke trail and a splash blast.
            const tAlt = target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4;
            const sx = u.x + Math.cos(u.angle) * 18;
            const sy = u.y - 14;
            const tx = target.x;
            const ty = target.y - tAlt;
            const dist = Math.hypot(tx - sx, ty - sy);
            const duration = 0.6;
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind: 'crater',
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: tx,
                targetY: ty,
                targetKey: null,
                speed: dist / duration,
                progress: 0,
                duration,
                arcHeight: 110,
                damage: u.damage,
                towerDamageMultiplier: 1,
                splashRadius: CARDS.crater.splashRadius ?? 60,
                slowDuration: 0,
                knockback: 0,
                angle: Math.atan2(ty - sy, tx - sx),
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, u.angle, 12, '#fbbf24');
            if (this.isAudioLive()) this.audio?.playArrow();
            return;
        }
        if (u.cardId === 'fang') {
            // Hypervelocity tungsten dart: white hitscan trace with recoil, no explosion or splash.
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 4;
            const mx = u.x + Math.cos(u.angle) * (u.radius + 22);
            const my = u.y - 6 + Math.sin(u.angle) * 16;
            this.applyDamage(u.team, target, u.damage);
            this.beams.push({
                x1: mx,
                y1: my,
                x2: target.x,
                y2: ty,
                color: '#f8fafc',
                coreColor: '#ffffff',
                width: 2.4,
                life: 0,
                maxLife: 0.16,
                jagged: false,
                kind: 'rail',
            });
            this.spawnMuzzleFlash(mx, my, u.angle, 10, '#fef08a');
            this.spawnBurst(target.x, target.y, 3, ['#ffffff', '#fef08a'], 26, 70, 1.8, 3.4, 0.1, 0.2, 'spark', true);
            if (this.isAudioLive()) this.audio?.playArrow();
            return;
        }
        if (u.cardId === 'fighter') {
            this.applyDamage(u.team, target, u.damage);
            this.slashes.push({
                x: u.x + Math.cos(u.angle) * (u.radius + 6),
                y: u.y + Math.sin(u.angle) * (u.radius + 6),
                angle: u.angle,
                radius: 25,
                color: pal.bright,
                life: 0,
                maxLife: 0.2,
                heavy: false,
            });
            this.spawnBurst(target.x, target.y, 4, [pal.core, pal.bright], 40, 110, 2, 4, 0.14, 0.24, 'spark', true);
            if (this.isAudioLive())
                this.audio?.playMelee();
            return;
        }
        if (u.cardId === 'valkyrie') {
            const enemy = getEnemyTeam(u.team);
            const rad = CARDS.valkyrie.whirlwindRadius ?? 56;
            for (const c of this.units) {
                if (c.team !== enemy || c.hp <= 0 || c.moveLayer !== 'ground')
                    continue;
                if (Math.hypot(c.x - u.x, c.y - u.y) <= rad + c.radius) {
                    this.applyDamage(u.team, { key: `u:${c.id}`, kind: 'unit', unit: c, x: c.x, y: c.y, radius: c.radius }, u.damage);
                }
            }
            for (const tw of this.towers) {
                if (tw.team !== enemy || tw.destroyed)
                    continue;
                if (Math.hypot(tw.x - u.x, tw.y - u.y) <= rad + tw.radius) {
                    this.applyDamage(u.team, { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius }, u.damage);
                }
            }
            this.slashes.push({
                x: u.x,
                y: u.y,
                angle: u.angle,
                radius: rad - 4,
                color: pal.rim,
                life: 0,
                maxLife: 0.34,
                heavy: true,
                fullCircle: true,
            });
            this.spawnRing(u.x, u.y, 18, rad, pal.bright, 0.26, true);
            this.spawnBurst(u.x, u.y, 10, ['#fde68a', pal.core, pal.bright], 80, 185, 2.5, 5, 0.18, 0.34, 'spark', true);
            if (this.isAudioLive())
                this.audio?.playWhirlwind();
            return;
        }
        if (u.cardId === 'golem') {
            this.applyDamage(u.team, target, u.damage);
            const hitX = u.x + Math.cos(u.angle) * (u.radius + 8);
            const hitY = u.y + Math.sin(u.angle) * (u.radius + 8);
            this.slashes.push({
                x: hitX,
                y: hitY,
                angle: u.angle,
                radius: 36,
                color: '#fbbf24',
                life: 0,
                maxLife: 0.26,
                heavy: true,
            });
            this.spawnRing(hitX, hitY, 8, 44, '#fbbf24', 0.3, true);
            this.spawnBurst(hitX, hitY, 9, ['#fde68a', '#f59e0b', pal.bright], 45, 135, 3, 6, 0.22, 0.44, 'shard', true);
            this.addShake(3.2);
            if (this.isAudioLive())
                this.audio?.playGolemSlam();
            return;
        }
        if (u.cardId === 'swarm') {
            this.applyDamage(u.team, target, u.damage);
            this.beams.push({
                x1: u.x + Math.cos(u.angle) * 6,
                y1: u.y + Math.sin(u.angle) * 6,
                x2: target.x + (Math.random() - 0.5) * 6,
                y2: target.y + (Math.random() - 0.5) * 6,
                color: pal.bright,
                coreColor: '#ffffff',
                width: 2.1,
                life: 0,
                maxLife: 0.1,
                jagged: true,
                kind: 'zap',
            });
            if (this.isAudioLive())
                this.audio?.playDroneZap();
            return;
        }
        if (u.cardId === 'pylon') {
            this.applyDamage(u.team, target, u.damage);
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y;
            this.beams.push({
                x1: u.x,
                y1: u.y - 20,
                x2: target.x,
                y2: ty,
                color: pal.rim,
                coreColor: pal.core,
                width: 3.6,
                life: 0,
                maxLife: 0.16,
                jagged: true,
                kind: 'zap',
            });
            this.spawnMuzzleFlash(u.x, u.y - 20, u.angle, 12, pal.core);
            this.spawnBurst(target.x, ty, 5, [pal.core, pal.bright], 32, 98, 2.2, 4.2, 0.15, 0.28, 'spark', true);
            if (this.isAudioLive())
                this.audio?.playPylonZap();
            return;
        }
        if (u.cardId === 'sniper') {
            const mx = u.x + Math.cos(u.angle) * 24;
            const my = u.y - 5 + Math.sin(u.angle) * 18;
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 6;
            const towerDamage = target.kind === 'tower'
                ? Math.round(u.damage * (CARDS.sniper.towerDamageMultiplier ?? 1))
                : u.damage;
            this.applyDamage(u.team, target, towerDamage, false);
            this.beams.push({
                x1: mx,
                y1: my,
                x2: target.x,
                y2: ty,
                color: u.team === 'blue' ? '#a855f7' : '#fb7185',
                coreColor: '#ffffff',
                width: 6.2,
                life: 0,
                maxLife: 0.36,
                jagged: false,
                kind: 'rail',
            });
            this.spawnMuzzleFlash(mx, my, u.angle, 20, '#f0abfc');
            this.spawnRing(target.x, ty, 6, 36, '#e879f9', 0.28, true);
            this.spawnBurst(target.x, ty, 12, ['#ffffff', '#f0abfc', pal.bright], 60, 195, 2.5, 5.5, 0.2, 0.42, 'spark', true);
            this.addShake(3.8);
            if (this.isAudioLive())
                this.audio?.playRailgun();
            return;
        }
        if (u.cardId === 'dreadnought') {
            const alt = getUnitAltitude('dreadnought');
            const sx = u.x;
            const sy = u.y - alt + 8;
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind: 'bomb',
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: target.x,
                targetY: target.y,
                targetKey: target.key,
                speed: 0,
                progress: 0,
                duration: 0.34,
                arcHeight: 8,
                damage: u.damage,
                towerDamageMultiplier: 1,
                splashRadius: CARDS.dreadnought.splashRadius ?? 62,
                slowDuration: 0,
                knockback: 75,
                angle: Math.PI / 2,
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, Math.PI / 2, 13, '#fbbf24');
            return;
        }
        if (u.cardId === 'bulwark') {
            const lunge = Math.sin(u.attackAnim * Math.PI) * 2;
            this.applyDamage(u.team, target, u.damage);
            const hx = u.x + Math.cos(u.angle) * (u.radius + 9 + lunge);
            const hy = u.y + Math.sin(u.angle) * (u.radius + 9);
            this.slashes.push({ x: hx, y: hy, angle: u.angle, radius: 30, color: '#cbd5e1', life: 0, maxLife: 0.24, heavy: true });
            this.spawnBurst(hx, hy, 6, ['#f8fafc', '#94a3b8', pal.core], 35, 96, 2.4, 4.6, 0.16, 0.3, 'shard', true);
            if (this.isAudioLive())
                this.audio?.playGolemSlam();
            return;
        }
        if (u.cardId === 'stalker') {
            // Twin shadow daggers: the strike breaks the veil
            u.stealthed = false;
            u.stealthRevealed = true;
            u.stealthCooldown = 0;
            this.applyDamage(u.team, target, u.damage);
            const cx = target.x;
            const cy = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4);
            this.beams.push({
                x1: u.x, y1: u.y - 8, x2: cx, y2: cy,
                color: '#a78bfa', coreColor: '#f5f3ff', width: 2.6, life: 0, maxLife: 0.14, jagged: false, kind: 'zap',
            });
            this.slashes.push({ x: cx, y: cy, angle: u.angle + 0.5, radius: 20, color: '#c4b5fd', life: 0, maxLife: 0.16, heavy: false });
            this.slashes.push({ x: cx, y: cy, angle: u.angle - 0.5, radius: 20, color: '#ede9fe', life: 0, maxLife: 0.16, heavy: false });
            this.spawnBurst(cx, cy, 7, ['#f5f3ff', '#a78bfa', '#7c3aed'], 40, 120, 2, 4.2, 0.14, 0.26, 'spark', true);
            if (this.isAudioLive())
                this.audio?.playMelee();
            return;
        }
        if (u.cardId === 'shards') {
            // A single shard dart: a cyan spike snaps into the target and bursts into splinters
            this.applyDamage(u.team, target, u.damage);
            const ty = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4);
            this.beams.push({
                x1: u.x, y1: u.y - 6, x2: target.x + (Math.random() - 0.5) * 5, y2: ty,
                color: '#38bdf8', coreColor: '#ffffff', width: 2.4, life: 0, maxLife: 0.11, jagged: true, kind: 'zap',
            });
            this.spawnBurst(target.x, ty, 4, ['#ffffff', '#7dd3fc', '#38bdf8'], 40, 118, 1.8, 3.6, 0.12, 0.24, 'shard', true);
            if (this.isAudioLive())
                this.audio?.playDroneZap();
            return;
        }
        if (u.cardId === 'wasps') {
            // Sting: a lime needle flash with violet venom sparks
            this.applyDamage(u.team, target, u.damage);
            const ty = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4);
            this.beams.push({
                x1: u.x, y1: u.y - getUnitAltitude(u.cardId) - 2, x2: target.x, y2: ty,
                color: '#a3e635', coreColor: '#f5f3ff', width: 2.1, life: 0, maxLife: 0.1, jagged: false, kind: 'zap',
            });
            this.spawnBurst(target.x, ty, 4, ['#ecfccb', '#a3e635', '#c084fc'], 45, 125, 1.8, 3.4, 0.12, 0.24, 'spark', true);
            if (this.isAudioLive())
                this.audio?.playDroneZap();
            return;
        }
        if (u.cardId === 'raider') {
            // Shock lance slammed into masonry, with a jet-wheel wash behind the pig
            this.applyDamage(u.team, target, u.damage);
            const hx = u.x + Math.cos(u.angle) * (u.radius + 11);
            const hy = u.y + Math.sin(u.angle) * (u.radius + 8);
            const ty = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 6);
            this.beams.push({
                x1: u.x + Math.cos(u.angle) * 6, y1: u.y - 8, x2: target.x, y2: ty,
                color: '#f97316', coreColor: '#ffffff', width: 3.4, life: 0, maxLife: 0.13, jagged: true, kind: 'zap',
            });
            this.slashes.push({ x: hx, y: hy, angle: u.angle, radius: 30, color: '#fb923c', life: 0, maxLife: 0.22, heavy: true });
            this.spawnRing(hx, hy, 8, 40, '#f97316', 0.28, true);
            this.spawnBurst(hx, hy, 9, ['#fdba74', '#f97316', '#ef4444', '#ffffff'], 45, 150, 2.4, 5, 0.18, 0.36, 'spark', true);
            this.addShake(3.2);
            if (this.isAudioLive())
                this.audio?.playGolemSlam();
            return;
        }
        if (u.cardId === 'duelist') {
            // Plasma zweihander: one wide white-blue crescent and a heavy plate ring
            const lunge = Math.sin(u.attackAnim * Math.PI) * 3;
            this.applyDamage(u.team, target, u.damage);
            const hx = u.x + Math.cos(u.angle) * (u.radius + 14 + lunge);
            const hy = u.y + Math.sin(u.angle) * (u.radius + 10);
            const ty = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 6);
            this.beams.push({
                x1: u.x + Math.cos(u.angle) * 10, y1: u.y - 10, x2: target.x, y2: ty,
                color: '#38bdf8', coreColor: '#ffffff', width: 3.8, life: 0, maxLife: 0.18, jagged: false, kind: 'rail',
            });
            this.slashes.push({ x: hx, y: hy, angle: u.angle, radius: 44, color: '#e2e8f0', life: 0, maxLife: 0.26, heavy: true });
            this.slashes.push({ x: hx, y: hy, angle: u.angle + 0.38, radius: 37, color: '#38bdf8', life: 0, maxLife: 0.2, heavy: false });
            this.spawnRing(hx, hy, 10, 52, '#bae6fd', 0.28, true);
            this.spawnBurst(hx, hy, 12, ['#ffffff', '#e0f2fe', '#38bdf8', '#facc15'], 55, 180, 2.4, 5.6, 0.2, 0.42, 'shard', true);
            this.addShake(4.2);
            if (this.isAudioLive())
                this.audio?.playGolemSlam();
            return;
        }
        if (u.cardId === 'pyromancer') {
            // Plasma wand: a lobbed fireball that splashes both layers
            const targetAlt = target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4;
            const sx = u.x + Math.cos(u.angle) * (u.radius * 0.9);
            const sy = u.y - 6 + Math.sin(u.angle) * (u.radius * 0.55);
            const ty = target.y - targetAlt;
            const ang = Math.atan2(ty - sy, target.x - sx);
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind: 'fire',
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: target.x,
                targetY: ty,
                targetKey: target.key,
                speed: CARDS.pyromancer.projectileSpeed ?? 420,
                progress: 0,
                duration: 0,
                arcHeight: 0,
                damage: u.damage,
                towerDamageMultiplier: 1,
                splashRadius: CARDS.pyromancer.splashRadius ?? 55,
                slowDuration: 0,
                knockback: 0,
                angle: ang,
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, ang, 13, '#fdba74');
            if (this.isAudioLive())
                this.audio?.playArrow();
            return;
        }
        if (u.cardId === 'colossus') {
            // Industrial rail cannon: heavy hitscan slug with a wide muzzle crack
            const mx = u.x + Math.cos(u.angle) * 28;
            const my = u.y - 8 + Math.sin(u.angle) * 18;
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 8;
            this.applyDamage(u.team, target, u.damage);
            this.beams.push({
                x1: mx, y1: my, x2: target.x, y2: ty,
                color: '#f59e0b', coreColor: '#fff7ed', width: 7, life: 0, maxLife: 0.32, jagged: false, kind: 'rail',
            });
            this.spawnMuzzleFlash(mx, my, u.angle, 22, '#fde047');
            this.spawnRing(target.x, ty, 6, 34, '#fbbf24', 0.26, true);
            this.spawnBurst(target.x, ty, 10, ['#ffffff', '#fde68a', '#f59e0b'], 45, 150, 2.4, 5, 0.2, 0.42, 'spark', true);
            this.addShake(4.6);
            if (this.isAudioLive())
                this.audio?.playRailgun();
            return;
        }
        if (u.cardId === 'leviathan') {
            this.applyDamage(u.team, target, u.damage);
            const hy = target.y - (target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4);
            this.spawnRing(target.x, hy, 10, 46, '#5eead4', 0.3, true);
            this.spawnBurst(target.x, hy, 9, ['#99f6e4', '#14b8a6', pal.bright], 45, 130, 3, 6, 0.2, 0.4, 'shard', true);
            if (target.kind === 'unit' && !target.unit.isBuilding) {
                const force = 70;
                target.unit.kbX += Math.cos(u.angle) * force;
                target.unit.kbY += Math.sin(u.angle) * force;
            }
            this.addShake(2.4);
            if (this.isAudioLive())
                this.audio?.playGolemSlam();
            return;
        }
        if (u.cardId === 'mortar') {
            const sx = u.x;
            const sy = u.y - 6;
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 4;
            const flightDist = Math.hypot(target.x - sx, ty - sy);
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind: 'shell',
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: target.x,
                targetY: ty,
                targetKey: target.key,
                speed: 0,
                progress: 0,
                duration: Math.max(0.55, flightDist / (CARDS.mortar.projectileSpeed ?? 300)),
                arcHeight: Math.min(158, 44 + flightDist * 0.34),
                damage: u.damage,
                towerDamageMultiplier: 0.55,
                splashRadius: CARDS.mortar.splashRadius ?? 60,
                slowDuration: 0,
                knockback: 0,
                angle: -Math.PI / 2,
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, u.angle, 15, '#fb923c');
            this.addShake(1.6);
            if (this.isAudioLive())
                this.audio?.playTowerShot(false);
            return;
        }
        if (u.cardId === 'drill') {
            const radius = CARDS.drill.range ?? 56;
            const enemy = getEnemyTeam(u.team);
            for (const c of this.units) {
                if (c.team !== enemy || c.hp <= 0) continue;
                if (c.moveLayer !== 'ground') continue;
                if (Math.hypot(c.x - u.x, c.y - u.y) > radius + c.radius) continue;
                this.applyDamage(
                    u.team,
                    { key: `u:${c.id}`, kind: 'unit', unit: c, x: c.x, y: c.y, radius: c.radius },
                    u.damage,
                    true
                );
            }
            for (const t of this.towers) {
                if (t.team !== enemy || t.destroyed) continue;
                if (Math.hypot(t.x - u.x, t.y - u.y) > radius + t.radius) continue;
                this.applyDamage(
                    u.team,
                    { key: `t:${t.id}`, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius },
                    Math.round(u.damage * 0.5),
                    true
                );
            }
            this.spawnRing(u.x, u.y, 8, radius * 0.9, '#a8a29e', 0.26, true);
            this.spawnBurst(u.x, u.y, 10, ['#d6d3d1', '#78716c', '#f59e0b'], 25, 95, 2.5, 5.5, 0.2, 0.45, 'shard', false);
            this.addShake(2.2);
            if (this.isAudioLive()) this.audio?.playGolemSlam();
            return;
        }

        if (u.cardId === 'crossbow') {
            const ty = target.kind === 'unit' ? target.y - getUnitAltitude(target.unit.cardId) : target.y - 4;
            // The turret stock turns toward the shot: the renderer uses this angle directly.
            u.angle = Math.atan2(ty - (u.y - 10), target.x - u.x);
            const sx = u.x + Math.cos(u.angle) * (u.radius * 0.9);
            const sy = u.y - 10 + Math.sin(u.angle) * (u.radius * 0.5);
            const ang = Math.atan2(ty - sy, target.x - sx);
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind: 'arrow',
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: target.x,
                targetY: ty,
                targetKey: target.key,
                speed: 720,
                progress: 0,
                duration: 0,
                arcHeight: 0,
                damage: u.damage,
                towerDamageMultiplier: 1,
                splashRadius: 0,
                slowDuration: 0,
                knockback: 0,
                angle: ang,
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, ang, 10, '#fbbf24');
            if (this.isAudioLive())
                this.audio?.playArrow();
            return;
        }
        if (u.cardId === 'archer' || u.cardId === 'interceptor' || u.cardId === 'cryomage' || u.cardId === 'necromancer' || u.cardId === 'drake') {
            const startAlt = u.moveLayer === 'air' ? getUnitAltitude(u.cardId) : 6;
            const targetAlt = target.kind === 'unit' ? getUnitAltitude(target.unit.cardId) : 4;
            const speed = CARDS[u.cardId].projectileSpeed ?? 440;
            const sx = u.x + Math.cos(u.angle) * (u.radius * 0.9);
            const sy = u.y - startAlt + Math.sin(u.angle) * (u.radius * 0.55);
            const ty = target.y - targetAlt;
            const ang = Math.atan2(ty - sy, target.x - sx);
            const kind = u.cardId === 'archer' ? 'arrow' : u.cardId === 'cryomage' ? 'frost' : u.cardId === 'necromancer' ? 'necro' : u.cardId === 'drake' ? 'plasma' : 'air';
            this.projectiles.push({
                id: this.nextId++,
                team: u.team,
                kind,
                x: sx,
                y: sy,
                startX: sx,
                startY: sy,
                targetX: target.x,
                targetY: ty,
                targetKey: target.key,
                speed,
                progress: 0,
                duration: 0,
                arcHeight: 0,
                damage: u.damage,
                towerDamageMultiplier: u.cardId === 'drake' ? (CARDS.drake.towerDamageMultiplier ?? 1) : 1,
                splashRadius: u.cardId === 'cryomage' ? (CARDS.cryomage.splashRadius ?? 46) : u.cardId === 'drake' ? (CARDS.drake.splashRadius ?? 36) : 0,
                slowDuration: u.cardId === 'cryomage' ? (CARDS.cryomage.slowDuration ?? 2.6) : 0,
                knockback: 0,
                angle: ang,
                trail: [],
            });
            this.spawnMuzzleFlash(sx, sy, ang, u.cardId === 'cryomage' ? 11 : u.cardId === 'drake' ? 12 : 9, u.cardId === 'cryomage' ? '#bae6fd' : u.cardId === 'drake' ? '#fb923c' : pal.bright);
            if (this.isAudioLive()) {
                if (u.cardId === 'archer')
                    this.audio?.playArrow();
                else if (u.cardId === 'cryomage')
                    this.audio?.playFrostBolt();
                else
                    this.audio?.playAirShot();
            }
            return;
        }
        // Generic close-combat strike for units without a dedicated branch (Stormtroopers, etc.)
        this.applyDamage(u.team, target, u.damage);
        const hx = u.x + Math.cos(u.angle) * (u.radius + 10);
        const hy = u.y + Math.sin(u.angle) * (u.radius + 6);
        this.slashes.push({
            x: hx,
            y: hy,
            angle: u.angle,
            radius: 22,
            color: '#ff6b3d',
            life: 0,
            maxLife: 0.2,
            heavy: false,
        });
        this.spawnBurst(target.x, target.y, 4, [pal.core, '#ff5722', '#ffb38a'], 38, 105, 2, 3.8, 0.14, 0.26, 'spark', true);
        if (this.isAudioLive())
            this.audio?.playMelee();
    }

  private resolveCollisions(): void {
        const n = this.units.length;
        for (let i = 0; i < n; i++) {
            const a = this.units[i];
            if (a.hp <= 0)
                continue;
            for (let j = i + 1; j < n; j++) {
                const b = this.units[j];
                if (b.hp <= 0 || a.moveLayer !== b.moveLayer)
                    continue;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const minDist = a.radius + b.radius + 1.5;
                const dSq = dx * dx + dy * dy;
                if (dSq >= minDist * minDist)
                    continue;
                const d = Math.sqrt(dSq) || 0.01;
                const overlap = minDist - d;
                const nx = dx / d;
                const ny = dy / d;
                const weightOf = (x: Unit) =>
                    x.isBuilding || x.deployTimer > 0
                        ? 0
                        : x.cardId === 'golem' || x.cardId === 'dreadnought'
                            ? 0.16
                            : x.cardId === 'duelist'
                                ? 0.28
                                : x.cardId === 'raider'
                                    ? 0.34
                                    : x.cardId === 'colossus'
                                        ? 0.2
                                        : x.cardId === 'swarm'
                                            ? 0.85
                                            : x.cardId === 'shards' || x.cardId === 'wasps'
                                                ? 0.95
                                                : 0.5;
                const wA = weightOf(a);
                const wB = weightOf(b);
                const wSum = wA + wB || 1;
                const push = overlap * 0.65;
                a.x -= nx * push * (wA / wSum);
                a.y -= ny * push * (wA / wSum);
                b.x += nx * push * (wB / wSum);
                b.y += ny * push * (wB / wSum);
            }
        }
        for (const u of this.units) {
            if (u.hp <= 0 || u.isBuilding || u.deployTimer > 0)
                continue;
            if (u.moveLayer === 'ground') {
                for (const t of this.towers) {
                    if (t.destroyed)
                        continue;
                    const dx = u.x - t.x;
                    const dy = u.y - t.y;
                    const minDist = u.radius + t.radius + 2;
                    const d = Math.hypot(dx, dy);
                    if (d < minDist) {
                        const ang = d > 0.01 ? Math.atan2(dy, dx) : Math.PI / 2;
                        u.x = t.x + Math.cos(ang) * minDist;
                        u.y = t.y + Math.sin(ang) * minDist;
                    }
                }
                const onLeftBridge = Math.abs(u.x - BRIDGE_LEFT_X) <= BRIDGE_HALF_W - u.radius;
                const onRightBridge = Math.abs(u.x - BRIDGE_RIGHT_X) <= BRIDGE_HALF_W - u.radius;
                const canFord = CARDS[u.cardId].riverCrossing === 'ford';
                if (!onLeftBridge && !onRightBridge && !canFord) {
                    if (u.y > RIVER_TOP - u.radius && u.y < RIVER_BOTTOM + u.radius) {
                        const dLeft = Math.abs(u.x - BRIDGE_LEFT_X);
                        const dRight = Math.abs(u.x - BRIDGE_RIGHT_X);
                        const nearBridgeX = dLeft < dRight ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
                        const depthInRiver = Math.min(u.y - (RIVER_TOP - u.radius), RIVER_BOTTOM + u.radius - u.y);
                        if (depthInRiver > 10 && Math.abs(u.x - nearBridgeX) <= BRIDGE_HALF_W + 6) {
                            const sign = u.x >= nearBridgeX ? 1 : -1;
                            u.x = nearBridgeX + sign * (BRIDGE_HALF_W - u.radius);
                        }
                        else if (u.y < RIVER_Y) {
                            u.y = RIVER_TOP - u.radius;
                        }
                        else {
                            u.y = RIVER_BOTTOM + u.radius;
                        }
                    }
                }
            }
            u.x = Math.max(PLAY_LEFT + u.radius, Math.min(PLAY_RIGHT - u.radius, u.x));
            u.y = Math.max(PLAY_TOP + u.radius, Math.min(PLAY_BOTTOM - u.radius, u.y));
        }
    }

  /**
   * Towers defend their own bank only. The bridge deck and the river itself are neutral:
   * a unit standing on the bridge cannot be shot, even if its radius touches the bank.
   */
  private canTowerTarget(t: Tower, u: Unit): boolean {
    if (u.team === t.team || u.hp <= 0 || u.stealthed) return false;
    if (t.team === 'red' && u.y > RIVER_TOP) return false;
    if (t.team === 'blue' && u.y < RIVER_BOTTOM) return false;
    return true;
  }

  private updateTowers(dt: number): void {
        for (const t of this.towers) {
            if (t.destroyed) {
                if (Math.random() < 0.045) {
                    this.particles.push({
                        x: t.x + (Math.random() - 0.5) * t.radius * 0.9,
                        y: t.y + (Math.random() - 0.5) * t.radius * 0.5,
                        vx: (Math.random() - 0.5) * 9,
                        vy: -14 - Math.random() * 14,
                        size: 5 + Math.random() * 5,
                        endSize: 16,
                        color: '#1e293b',
                        alpha: 0.36,
                        life: 0,
                        maxLife: 1.4,
                        shape: 'smoke',
                        rotation: Math.random() * Math.PI,
                        vRot: 0.4,
                        drag: 0.99,
                    });
                }
                continue;
            }
            t.displayHp += (t.hp - t.displayHp) * Math.min(1, dt * 8);
            t.hitFlash = Math.max(0, t.hitFlash - dt * 6);
            t.recoil = Math.max(0, t.recoil - dt * 5.5);
            t.hasteTimer = Math.max(0, t.hasteTimer - dt);
            t.slowTimer = Math.max(0, t.slowTimer - dt);
            const wasFrozen = t.freezeTimer > 0;
            t.freezeTimer = Math.max(0, t.freezeTimer - dt);
            if (wasFrozen && t.freezeTimer === 0) {
                this.spawnIceBreak(t.x, t.y - 10, t.radius);
            }
            const wasStunned = t.stunTimer > 0;
            t.stunTimer = Math.max(0, t.stunTimer - dt);
            if (wasStunned && t.stunTimer === 0) {
                // Ре-таргет после сбоя: замок уже сброшен эффектом, башня ищет ближайшую цель.
                t.lockedTargetKey = null;
            }
            // Emit damage sparks & smoke plumes on battered reactor towers
            const hpRatio = t.hp / t.maxHp;
            if (hpRatio < 0.6 && Math.random() < (hpRatio < 0.3 ? 0.22 : 0.08)) {
                this.particles.push({
                    x: t.x + (Math.random() - 0.5) * t.radius * 1.1,
                    y: t.y - 12 + (Math.random() - 0.5) * 14,
                    vx: (Math.random() - 0.5) * 12,
                    vy: -18 - Math.random() * 18,
                    size: 4 + Math.random() * 4,
                    endSize: 13,
                    color: '#0f172a',
                    alpha: 0.42,
                    life: 0,
                    maxLife: 1.05,
                    shape: 'smoke',
                    rotation: Math.random() * Math.PI,
                    vRot: 0.6,
                    drag: 0.98,
                });
            }
            if (hpRatio < 0.45 && Math.random() < (hpRatio < 0.25 ? 0.2 : 0.07)) {
                const pal = TEAM_PALETTE[t.team];
                this.spawnBurst(t.x + (Math.random() - 0.5) * t.radius, t.y - 10, 2, ['#fef08a', pal.bright], 25, 85, 2, 3.4, 0.18, 0.35, 'spark', true);
            }
            if (t.freezeTimer > 0)
                continue;
            // Glitch: the tower goes dark for the stun window and its cooldown stops ticking.
            if (t.stunTimer > 0)
                continue;
            const rate = (t.hasteTimer > 0 ? HASTE_ATTACK_MULT : 1) * (t.slowTimer > 0 ? (t.slowFactor ?? SLOW_ATTACK_MULT) : 1);
            t.spinPhase += dt * (t.active ? 1.85 * rate : 0.65);
            if (t.active && t.awakenProgress < 1) {
                t.awakenProgress = Math.min(1, t.awakenProgress + dt * 2.1);
            }
            if (!t.active)
                continue;
            t.attackCooldown = Math.max(0, t.attackCooldown - dt * rate);
            const enemy = getEnemyTeam(t.team);
            let best: Unit | null = null;
            let bestDist = Infinity;
            // A tower keeps firing at its chosen target until that target dies or
            // leaves the firing range; only then does it look for a new one.
            if (t.lockedTargetKey) {
                const id = Number(t.lockedTargetKey.slice(2));
                const locked = this.units.find(
                    (u) => u.id === id && u.team === enemy && u.hp > 0
                );
                if (locked) {
                    const d = Math.hypot(locked.x - t.x, locked.y - t.y) - t.radius - locked.radius;
                    if (d <= t.range && this.canTowerTarget(t, locked)) {
                        best = locked;
                        bestDist = d;
                    }
                }
                if (!best) t.lockedTargetKey = null;
            }
            if (!best) {
                for (const u of this.units) {
                    if (u.team !== enemy || u.hp <= 0) continue;
                    if (!this.canTowerTarget(t, u)) continue;
                    const d = Math.hypot(u.x - t.x, u.y - t.y) - t.radius - u.radius;
                    if (d <= t.range && d < bestDist) {
                        bestDist = d;
                        best = u;
                    }
                }
                if (best) t.lockedTargetKey = `u:${best.id}`;
            }
            if (best) {
                t.aimAngle = Math.atan2(best.y - t.y, best.x - t.x);
                if (t.attackCooldown <= 0) {
                    const isCitadel = t.slot === 'citadel';
                    const sy = t.y - (isCitadel ? 28 : 22);
                    const ty = best.y - getUnitAltitude(best.cardId) - 2;
                    const ang = Math.atan2(ty - sy, best.x - t.x);
                    this.projectiles.push({
                        id: this.nextId++,
                        team: t.team,
                        kind: isCitadel ? 'citadel' : 'tower',
                        x: t.x,
                        y: sy,
                        startX: t.x,
                        startY: sy,
                        targetX: best.x,
                        targetY: ty,
                        targetKey: `u:${best.id}`,
                        speed: isCitadel ? 530 : 485,
                        progress: 0,
                        duration: 0,
                        arcHeight: 0,
                        damage: t.damage,
                        towerDamageMultiplier: 1,
                        splashRadius: 0,
                        slowDuration: 0,
                        knockback: 0,
                        angle: ang,
                        trail: [],
                    });
                    this.spawnMuzzleFlash(t.x, sy, ang, isCitadel ? 15 : 11, TEAM_PALETTE[t.team].core);
                    t.attackCooldown = t.attackInterval;
                    t.recoil = 1;
                    if (this.isAudioLive())
                        this.audio?.playTowerShot(isCitadel);
                }
            }
        }
    }

  private updateProjectiles(dt: number): void {
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            if (p.kind === 'desant') {
                p.progress = Math.min(1, p.progress + dt / p.duration);
                const k = p.progress;
                const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
                const nx = p.startX + (p.targetX - p.startX) * eased;
                const ny = p.startY + (p.targetY - p.startY) * eased - Math.sin(eased * Math.PI) * p.arcHeight;
                p.angle = Math.atan2(ny - p.y, nx - p.x);
                p.x = nx;
                p.y = ny;
                p.trail.push({ x: p.x, y: p.y });
                if (p.trail.length > 14) p.trail.shift();
                if (p.progress >= 1) {
                    const level = this.teamCardLevels[p.team]['desant'] ?? 1;
                    const scatter = CARDS.desant.spawnScatter ?? 26;
                    const offsets = [
                        { dx: 0, dy: -scatter * 0.35 },
                        { dx: -scatter * 0.8, dy: scatter * 0.45 },
                        { dx: scatter * 0.8, dy: scatter * 0.45 },
                    ];
                    for (const off of offsets) {
                        let sx = Math.max(PLAY_LEFT + 18, Math.min(PLAY_RIGHT - 18, p.targetX + off.dx));
                        let sy = Math.max(PLAY_TOP + 18, Math.min(PLAY_BOTTOM - 18, p.targetY + off.dy));
                        // Аэросани не высаживаются в воду: сдвигаем точку к ближайшему берегу.
                        if (sy > RIVER_TOP - 6 && sy < RIVER_BOTTOM + 6) {
                            sy = sy < RIVER_Y ? RIVER_TOP - 8 : RIVER_BOTTOM + 8;
                        }
                        this.spawnSingleUnit(p.team, 'swarm', sx, sy, 0.45, level);
                    }
                    this.spawnRing(p.targetX, p.targetY, 10, 44, '#38bdf8', 0.3, true);
                    this.spawnRing(p.targetX, p.targetY, 4, 30, '#e0f2fe', 0.26, true);
                    this.spawnBurst(p.targetX, p.targetY, 12, ['#ffffff', '#7dd3fc', '#38bdf8'], 32, 110, 2.4, 5, 0.2, 0.4, 'spark', true);
                    this.projectiles.splice(i, 1);
                }
                continue;
            }
            if (p.kind === 'log') {
                const dir = p.team === 'blue' ? -1 : 1;
                p.y += dir * p.speed * dt;
                p.x = p.startX;
                p.angle = dir < 0 ? -Math.PI / 2 : Math.PI / 2;
                p.trail.push({ x: p.x, y: p.y });
                if (p.trail.length > 10) p.trail.shift();
                const enemy = getEnemyTeam(p.team);
                const hit = p.hitIds ?? (p.hitIds = []);
                for (const u of this.units) {
                    if (u.team !== enemy || u.hp <= 0 || u.moveLayer !== 'ground') continue;
                    if (hit.includes(u.id)) continue;
                    if (Math.abs(u.x - p.x) > p.splashRadius + u.radius) continue;
                    if (Math.abs(u.y - p.y) > p.splashRadius + u.radius) continue;
                    hit.push(u.id);
                    this.applyDamage(
                        p.team,
                        { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius },
                        p.damage,
                        true
                    );
                    u.kbX += dir * 18;
                }
                const towerHits = p.hitTowerIds ?? (p.hitTowerIds = []);
                for (const t of this.towers) {
                    if (t.team !== enemy || t.destroyed) continue;
                    const key = `t:${t.id}`;
                    if (towerHits.includes(key)) continue;
                    if (Math.abs(t.x - p.x) > p.splashRadius + t.radius) continue;
                    if (Math.abs(t.y - p.y) > p.splashRadius + t.radius) continue;
                    towerHits.push(key);
                    this.applyDamage(
                        p.team,
                        { key, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius },
                        Math.round(p.damage * p.towerDamageMultiplier),
                        true
                    );
                }
                if ((dir < 0 && p.y <= p.targetY) || (dir > 0 && p.y >= p.targetY) || p.y < PLAY_TOP || p.y > PLAY_BOTTOM) {
                    this.spawnBurst(p.x, p.y, 8, ['#b45309', '#f59e0b', '#78350f'], 30, 90, 2.5, 5, 0.2, 0.4, 'shard', true);
                    this.projectiles.splice(i, 1);
                }
                continue;
            }
            p.trail.push({ x: p.x, y: p.y });
            const maxTrail = p.kind === 'orb' ? 16 : p.kind === 'bomb' || p.kind === 'shell' || p.kind === 'flak' ? 10 : p.kind === 'rocket' ? 18 : p.kind === 'frost' ? 9 : 7;
            if (p.trail.length > maxTrail)
                p.trail.shift();
            if (p.kind === 'orb' || p.kind === 'bomb' || p.kind === 'shell' || p.kind === 'flak' || p.kind === 'rocket' || p.kind === 'crater') {
                p.progress = Math.min(1, p.progress + dt / p.duration);
                const ease = p.kind === 'bomb' || p.kind === 'shell' || p.kind === 'flak' || p.kind === 'rocket' || p.kind === 'crater' ? p.progress * p.progress : p.progress;
                const linX = p.startX + (p.targetX - p.startX) * p.progress;
                const linY = p.startY + (p.targetY - p.startY) * ease;
                const lift = Math.sin(p.progress * Math.PI) * p.arcHeight;
                const prevX = p.x;
                const prevY = p.y;
                p.x = linX;
                p.y = linY - lift;
                p.angle = Math.atan2(p.y - prevY, p.x - prevX);
                if (Math.random() < 0.85) {
                    this.particles.push({
                        x: p.x + (Math.random() - 0.5) * 8,
                        y: p.y + (Math.random() - 0.5) * 8,
                        vx: (Math.random() - 0.5) * 28,
                        vy: (Math.random() - 0.5) * 28,
                        size: p.kind === 'orb' ? 5 + Math.random() * 4.5 : p.kind === 'shell' ? 2.4 + Math.random() * 2 : 3.5 + Math.random() * 3,
                        endSize: 0.5,
                        color: p.kind === 'shell'
                            ? Math.random() > 0.45 ? '#fdba74' : '#fde68a'
                            : p.kind === 'flak'
                                ? Math.random() > 0.4 ? '#fb923c' : '#fef08a'
                                : p.kind === 'bomb'
                                    ? Math.random() > 0.4 ? '#fbbf24' : TEAM_PALETTE[p.team].bright
                                    : Math.random() > 0.4 ? '#fb923c' : '#fef08a',
                        alpha: 0.92,
                        life: 0,
                        maxLife: 0.24 + Math.random() * 0.14,
                        shape: 'diamond',
                        rotation: Math.random() * Math.PI,
                        vRot: 5,
                        drag: 0.9,
                        additive: true,
                    });
                }
                if (p.progress >= 1) {
                    this.detonateExplosive(p);
                    this.projectiles.splice(i, 1);
                }
                continue;
            }
            const enemy = getEnemyTeam(p.team);
            const ref = this.resolveTargetByKey(p.targetKey, enemy);
            if (ref) {
                p.targetX = ref.x;
                p.targetY = ref.kind === 'unit' ? ref.y - getUnitAltitude(ref.unit.cardId) - 2 : ref.y - 4;
            }
            const dx = p.targetX - p.x;
            const dy = p.targetY - p.y;
            const dist = Math.hypot(dx, dy);
            const step = p.speed * dt;
            p.angle = Math.atan2(dy, dx);
            if (dist <= step + 5) {
                if (p.kind === 'frost') {
                    this.detonateFrostBolt(p);
                }
                else if (p.kind === 'fire') {
                    this.detonateFireball(p);
                }
                else if (p.kind === 'plasma') {
                    this.detonatePlasmaBolt(p);
                }
                else {
                    const pal = TEAM_PALETTE[p.team];
                    if (ref)
                        this.applyDamage(p.team, ref, p.damage);
                    this.spawnBurst(p.targetX, p.targetY, p.kind === 'citadel' ? 8 : 5, [pal.core, pal.bright, '#ffffff'], 38, 115, 2.2, 4.5, 0.14, 0.26, 'spark', true);
                }
                this.projectiles.splice(i, 1);
            }
            else {
                p.x += (dx / dist) * step;
                p.y += (dy / dist) * step;
            }
        }
    }


  private detonatePlasmaBolt(p: Projectile): void {
    const enemy = getEnemyTeam(p.team);
    const r = p.splashRadius || 42;
    for (const u of this.units) {
      if (u.team !== enemy || u.hp <= 0) continue;
      const uy = u.y - getUnitAltitude(u.cardId);
      if (Math.hypot(u.x - p.targetX, uy - p.targetY) <= r + u.radius) {
        this.applyDamage(p.team, { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius }, p.damage);
      }
    }
    for (const tw of this.towers) {
      if (tw.team !== enemy || tw.destroyed) continue;
      if (Math.hypot(tw.x - p.targetX, tw.y - p.targetY) <= r + tw.radius) {
        this.applyDamage(
          p.team,
          { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius },
          Math.round(p.damage * (p.towerDamageMultiplier || 0.8))
        );
      }
    }
    this.spawnRing(p.targetX, p.targetY, 6, r * 1.2, '#fb923c', 0.3, true);
    this.spawnRing(p.targetX, p.targetY, 4, r * 0.86, '#c084fc', 0.24, true);
    this.spawnBurst(p.targetX, p.targetY, 14, ['#fde047', '#f97316', '#c084fc', '#ffffff'], 42, 150, 2.4, 5.2, 0.22, 0.46, 'spark', true);
    if (this.isAudioLive()) this.audio?.playOrbExplode();
  }

  private detonateFrostBolt(p: Projectile): void {
        const enemy = getEnemyTeam(p.team);
        const r = p.splashRadius || 46;
        const slow = p.slowDuration || 2.5;
        for (const u of this.units) {
            if (u.team !== enemy || u.hp <= 0)
                continue;
            const uy = u.y - getUnitAltitude(u.cardId);
            if (Math.hypot(u.x - p.targetX, uy - p.targetY) <= r + u.radius) {
                u.slowTimer = Math.max(u.slowTimer, slow);
                u.slowFactor = SLOW_SPEED_MULT;
                this.applyDamage(p.team, { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius }, p.damage);
            }
        }
        for (const tw of this.towers) {
            if (tw.team !== enemy || tw.destroyed)
                continue;
            if (Math.hypot(tw.x - p.targetX, tw.y - p.targetY) <= r + tw.radius) {
                tw.slowTimer = Math.max(tw.slowTimer, slow * 0.85);
                tw.slowFactor = SLOW_SPEED_MULT;
                this.applyDamage(p.team, { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius }, p.damage);
            }
        }
        this.spawnRing(p.targetX, p.targetY, 6, r, '#7dd3fc', 0.28, true);
        this.spawnBurst(p.targetX, p.targetY, 10, ['#ffffff', '#bae6fd', '#38bdf8'], 32, 118, 2.8, 5.5, 0.22, 0.45, 'snowflake', true);
        if (this.isAudioLive())
            this.audio?.playFrostHit();
    }

  private detonateFireball(p: Projectile): void {
        const enemy = getEnemyTeam(p.team);
        const r = p.splashRadius || 55;
        for (const u of this.units) {
            if (u.team !== enemy || u.hp <= 0)
                continue;
            const uy = u.y - getUnitAltitude(u.cardId);
            if (Math.hypot(u.x - p.targetX, uy - p.targetY) <= r + u.radius) {
                this.applyDamage(p.team, { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius }, p.damage);
            }
        }
        for (const tw of this.towers) {
            if (tw.team !== enemy || tw.destroyed)
                continue;
            if (Math.hypot(tw.x - p.targetX, tw.y - p.targetY) <= r + tw.radius) {
                this.applyDamage(p.team, { key: `t:${tw.id}`, kind: 'tower', tower: tw, x: tw.x, y: tw.y, radius: tw.radius }, p.damage);
            }
        }
        this.decals.push({
            x: p.targetX,
            y: p.targetY,
            radius: r * 0.85,
            kind: 'scorch',
            color: '#f97316',
            life: 0,
            maxLife: 1.7,
            seed: Math.random() * 100,
        });
        this.spawnRing(p.targetX, p.targetY, 6, r * 1.18, '#fb923c', 0.28, true);
        this.spawnRing(p.targetX, p.targetY, 4, r * 0.8, '#fde68a', 0.22, true);
        this.spawnBurst(p.targetX, p.targetY, 12, ['#fef08a', '#fb923c', '#f97316', '#e879f9'], 45, 155, 2.4, 5.4, 0.22, 0.44, 'spark', true);
        for (let i = 0; i < 5; i++) {
            this.spawnParticle({
                x: p.targetX + (Math.random() - 0.5) * r,
                y: p.targetY + (Math.random() - 0.5) * r * 0.6,
                vx: (Math.random() - 0.5) * 22,
                vy: -14 - Math.random() * 26,
                size: 5 + Math.random() * 5,
                endSize: 11,
                color: '#0f172a',
                alpha: 0.4,
                life: 0,
                maxLife: 0.55 + Math.random() * 0.4,
                shape: 'smoke',
                rotation: Math.random() * Math.PI,
                vRot: 0.7,
                drag: 0.97,
            });
        }
        if (this.isAudioLive())
            this.audio?.playBombExplode();
    }

  private detonateExplosive(p: Projectile): void {
        const enemy = getEnemyTeam(p.team);
        const pal = TEAM_PALETTE[p.team];
        const r = p.splashRadius;
        const isOrb = p.kind === 'orb';
        // Flak and the meteor are the only two area spells that reach the air layer
        const hitsAir = isOrb || p.kind === 'flak' || p.kind === 'rocket';
        for (const u of this.units) {
            if (u.team !== enemy || u.hp <= 0)
                continue;
            if (!hitsAir && u.moveLayer === 'air')
                continue;
            const dx = u.x - p.targetX;
            const dy = u.y - p.targetY;
            const d = Math.hypot(dx, dy);
            if (d <= r + u.radius) {
                this.applyDamage(p.team, { key: `u:${u.id}`, kind: 'unit', unit: u, x: u.x, y: u.y, radius: u.radius }, p.damage, hitsAir);
                if (!u.isBuilding && u.cardId !== 'golem' && p.knockback > 0) {
                    const ang = d > 0.1 ? Math.atan2(dy, dx) : p.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
                    const force = p.knockback * (1 - Math.min(0.65, d / (r + 30)));
                    u.kbX += Math.cos(ang) * force;
                    u.kbY += Math.sin(ang) * force;
                }
            }
        }
        const towerDmg = Math.round(p.damage * p.towerDamageMultiplier);
        for (const t of this.towers) {
            if (t.team !== enemy || t.destroyed)
                continue;
            if (Math.hypot(t.x - p.targetX, t.y - p.targetY) <= r + t.radius) {
                this.applyDamage(p.team, { key: `t:${t.id}`, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius }, towerDmg, hitsAir);
            }
        }
        if (this.liveSpellVisuals && (isOrb || p.kind === 'flak')) {
            this.addShake(6);
            return;
        }
        if (p.kind === 'rocket') {
            // Hyperion-V: hypervelocity strike with a fireball, shock rings and a burnt crater.
            this.decals.push({
                x: p.targetX,
                y: p.targetY,
                radius: r * 0.95,
                kind: 'scorch',
                color: '#f97316',
                life: 0,
                maxLife: 5.2,
                seed: Math.random() * 100,
            });
            this.spawnRing(p.targetX, p.targetY, 8, r * 1.28, '#fef08a', 0.36, true);
            this.spawnRing(p.targetX, p.targetY, 14, r * 0.98, '#f97316', 0.5, true);
            this.spawnRing(p.targetX, p.targetY, 6, r * 0.56, '#38bdf8', 0.3, true);
            this.spawnBurst(p.targetX, p.targetY, 36, ['#ffffff', '#fef08a', '#f97316', '#38bdf8'], 85, 315, 3, 8, 0.3, 0.62, 'shard', true);
            this.spawnBurst(p.targetX, p.targetY, 16, ['#ffffff', '#fde047'], 20, 95, 7, 16, 0.16, 0.34, 'circle', true);
            this.spawnBurst(p.targetX, p.targetY, 12, ['#1e293b', '#334155', '#f97316'], 14, 62, 8, 20, 0.5, 0.95, 'smoke', false);
            this.addShake(13);
            if (this.isAudioLive()) this.audio?.playBombExplode();
            return;
        }
        if (p.kind === 'crater') {
            // Ground cluster strike: dark crater, ring of dirt clods, no air damage.
            this.decals.push({
                x: p.targetX,
                y: p.targetY,
                radius: r * 0.95,
                kind: 'scorch',
                color: '#f97316',
                life: 0,
                maxLife: 5,
                seed: Math.random() * 100,
            });
            this.spawnRing(p.targetX, p.targetY, 10, r * 1.15, '#fb923c', 0.32, true);
            this.spawnRing(p.targetX, p.targetY, 5, r * 0.7, '#fbbf24', 0.24, true);
            this.spawnBurst(p.targetX, p.targetY, 16, ['#f97316', '#334155', '#1e293b', '#fbbf24'], 34, 110, 2.6, 5.4, 0.2, 0.42, 'shard', true);
            this.spawnBurst(p.targetX, p.targetY, 10, ['#64748b', '#475569'], 16, 58, 7, 14, 0.4, 0.7, 'smoke', false);
            this.addShake(5.5);
            if (this.isAudioLive()) this.audio?.playBombExplode();
            return;
        }
        if (p.kind === 'flak') {
            // Mid-air cluster detonation: no scorch on the floor, just a shrapnel halo
            const by = p.targetY - 34;
            this.spawnRing(p.targetX, by, 8, r * 1.2, '#fef08a', 0.3, true);
            this.spawnRing(p.targetX, by, 12, r * 0.94, '#fb923c', 0.44, true);
            this.spawnRing(p.targetX, p.targetY, 10, r * 1.06, 'rgba(253, 186, 116, 0.6)', 0.34, true);
            this.spawnBurst(p.targetX, by, 26, ['#ffffff', '#fde047', '#fb923c', '#f43f5e'], 90, 255, 2.4, 6.4, 0.26, 0.56, 'shard', true);
            this.spawnBurst(p.targetX, p.targetY, 12, ['#fdba74', '#f59e0b', '#fef08a'], 26, 120, 2.6, 6, 0.3, 0.62, 'chevron', true);
            for (let k = 0; k < 9; k++) {
                const a = Math.random() * Math.PI * 2;
                this.spawnParticle({
                    x: p.targetX + Math.cos(a) * (8 + Math.random() * 22),
                    y: by + Math.sin(a) * (6 + Math.random() * 14),
                    vx: Math.cos(a) * (40 + Math.random() * 70),
                    vy: Math.sin(a) * (24 + Math.random() * 48) - 18,
                    size: 3 + Math.random() * 3,
                    endSize: 0.4,
                    color: k % 2 === 0 ? '#ffffff' : '#fdba74',
                    alpha: 0.95,
                    life: 0,
                    maxLife: 0.3 + Math.random() * 0.35,
                    shape: 'spark',
                    rotation: a,
                    vRot: 3,
                    drag: 0.9,
                    additive: true,
                });
            }
            this.addShake(7.2);
            if (this.isAudioLive())
                this.audio?.playBombExplode();
            return;
        }
        this.decals.push({
            x: p.targetX,
            y: p.targetY,
            radius: r * 0.88,
            kind: 'scorch',
            color: isOrb ? '#fb923c' : '#fbbf24',
            life: 0,
            maxLife: isOrb ? 4.8 : 3.4,
            seed: Math.random() * 100,
        });
        this.spawnRing(p.targetX, p.targetY, 10, r * 1.18, '#fef08a', 0.34, true);
        this.spawnRing(p.targetX, p.targetY, 14, r * 0.96, isOrb ? '#fb923c' : pal.bright, 0.44, true);
        this.spawnBurst(p.targetX, p.targetY, isOrb ? 30 : 20, ['#fef08a', '#fb923c', '#f43f5e', pal.bright], 65, isOrb ? 260 : 195, 3.5, isOrb ? 9 : 7, 0.32, 0.66, 'shard', true);
        this.spawnBurst(p.targetX, p.targetY, isOrb ? 12 : 8, ['#ffffff', '#fde047'], 18, 90, 7, 15, 0.16, 0.32, 'circle', true);
        this.spawnBurst(p.targetX, p.targetY, 6, ['#1e293b', '#334155'], 12, 46, 8, 18, 0.45, 0.85, 'smoke', false);
        this.addShake(isOrb ? 9.5 : 6.2);
        if (this.isAudioLive()) {
            if (isOrb)
                this.audio?.playOrbExplode();
            else
                this.audio?.playBombExplode();
        }
    }

  private detonateDeathBlast(u: Unit, damage: number, radius: number): void {
        const enemy = getEnemyTeam(u.team);
        const pal = TEAM_PALETTE[u.team];
        const py = u.y - 4;
        const deathSlow = CARDS[u.cardId].deathSlowDuration ?? 0;
        for (const c of this.units) {
            if (c.team !== enemy || c.hp <= 0 || c === u)
                continue;
            const cy = c.y - getUnitAltitude(c.cardId);
            const d = Math.hypot(c.x - u.x, cy - py);
            if (d > radius + c.radius)
                continue;
            this.applyDamage(u.team, { key: `u:${c.id}`, kind: 'unit', unit: c, x: c.x, y: c.y, radius: c.radius }, damage, true);
            if (deathSlow > 0) {
                c.slowTimer = Math.max(c.slowTimer, deathSlow);
                c.slowFactor = CARDS[u.cardId].deathSlowPower ?? SLOW_SPEED_MULT;
            }
            if (!c.isBuilding) {
                const ang = d > 0.1 ? Math.atan2(cy - py, c.x - u.x) : u.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
                const force = 120 * (1 - Math.min(0.7, d / (radius + 30)));
                c.kbX += Math.cos(ang) * force;
                c.kbY += Math.sin(ang) * force;
            }
        }
        for (const t of this.towers) {
            if (t.team !== enemy || t.destroyed)
                continue;
            if (Math.hypot(t.x - u.x, t.y - py) > radius + t.radius)
                continue;
            this.applyDamage(u.team, { key: `t:${t.id}`, kind: 'tower', tower: t, x: t.x, y: t.y, radius: t.radius }, Math.round(damage * 0.6), true);
            if (deathSlow > 0) {
                t.slowTimer = Math.max(t.slowTimer, deathSlow);
                t.slowFactor = CARDS[u.cardId].deathSlowPower ?? SLOW_SPEED_MULT;
            }
        }
        this.decals.push({
            x: u.x,
            y: u.y,
            radius: radius * 0.8,
            kind: 'scorch',
            color: '#f59e0b',
            life: 0,
            maxLife: 3.2,
            seed: Math.random() * 100,
        });
        this.spawnRing(u.x, py, 8, radius * 1.15, '#fef08a', 0.34, true);
        this.spawnRing(u.x, py, 12, radius * 0.85, '#fb923c', 0.42, true);
        this.spawnBurst(u.x, py, 26, ['#fef08a', '#fb923c', '#f43f5e', pal.bright], 60, 230, 3.4, 8, 0.3, 0.62, 'shard', true);
        this.spawnBurst(u.x, py, 8, ['#0f172a', '#334155'], 14, 55, 8, 18, 0.45, 0.85, 'smoke', false);
        this.addShake(7.2);
        if (this.isAudioLive())
            this.audio?.playBombExplode();
    }

  private applyDamage(attackerTeam: Team, target: TargetRef, amount: number, isSpell = false, silent = false): void {
        let dmg = Math.max(1, Math.round(amount));
        if (target.kind === 'unit') {
            const u = target.unit;
            if (u.hp <= 0)
                return;
            const def = CARDS[u.cardId];
            // Plate armor shrugs off lots of small hits, but never spell damage.
            // Armor is a flat number at level 1, so it scales with the defender's level:
            // otherwise a level-10 drone hit (127) would ignore the same 18 armor that
            // defines the matchup at level 1 (54 - 18 = 36).
            if (!isSpell && def.armor) {
                const armor = Math.round(def.armor * getStatMultiplier(u.level));
                dmg = Math.max(1, dmg - armor);
            }
            if (def.riverDamageReduction && u.y > RIVER_TOP && u.y < RIVER_BOTTOM) {
                dmg = Math.max(1, Math.round(dmg * (1 - def.riverDamageReduction)));
            }
            u.hp = Math.max(0, u.hp - dmg);
            u.hitFlash = 1;
            const fy = u.y - getUnitAltitude(u.cardId) - u.radius - 10;
            if (!silent)
                this.spawnFloatingText(u.x, fy, `-${dmg}`, isSpell ? '#fde047' : dmg >= 250 ? '#f0abfc' : attackerTeam === 'blue' ? '#bae6fd' : '#fecdd3', isSpell || dmg >= 150, isSpell ? 1.18 : dmg >= 250 ? 1.26 : dmg >= 150 ? 1.1 : 0.92);
            if (u.hp <= 0) {
                this.players[attackerTeam].stats.unitsDestroyed += 1;
            }
            return;
        }
        const t = target.tower;
        if (t.destroyed)
            return;
        const dealt = Math.min(t.hp, dmg);
        t.hp = Math.max(0, t.hp - dmg);
        t.hitFlash = 1;
        this.players[attackerTeam].stats.towerDamage += dealt;
        if (!silent)
            this.spawnFloatingText(t.x, t.y - t.radius - 22, `-${dmg}`, isSpell ? '#fde047' : dmg >= 250 ? '#f0abfc' : '#ffffff', true, isSpell || dmg >= 250 ? 1.24 : 1.08);
        if (t.slot === 'citadel' && !t.active && t.hp > 0) {
            this.awakenCitadel(t.team);
        }
    }

  private awakenCitadel(team: Team): void {
        const c = this.towers.find((t) => t.team === team && t.slot === 'citadel');
        if (!c || c.active || c.destroyed)
            return;
        c.active = true;
        const pal = TEAM_PALETTE[team];
        this.spawnRing(c.x, c.y, 18, 92, pal.bright, 0.5, true);
        this.spawnBurst(c.x, c.y - 12, 18, [pal.core, pal.bright, '#fde047'], 50, 160, 3, 6.5, 0.3, 0.58, 'shard', true);
        if (this.isAudioLive())
            this.audio?.playCitadelAwaken();
    }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      bomb.timer -= dt;
      if (bomb.timer > 0) continue;
      this.bombs.splice(i, 1);
      const pal = TEAM_PALETTE[bomb.team];
      this.spawnRing(bomb.x, bomb.y, 10, bomb.radius * 1.7, '#f97316', 0.45, true);
      this.spawnRing(bomb.x, bomb.y, 4, bomb.radius * 1.2, '#fde047', 0.3, true);
      this.spawnBurst(bomb.x, bomb.y, 28, ['#ffffff', '#fde047', '#f97316', '#7f1d1d'], 60, 240, 3, 8, 0.3, 0.7, 'shard', true);
      this.addShake(9);
      if (this.isAudioLive()) this.audio?.playTowerDestroy(false);
      // The blast is indiscriminate: it hurts both teams' units and towers.
      for (const target of this.units) {
        if (target.hp <= 0) continue;
        if (Math.hypot(target.x - bomb.x, (target.y - getUnitAltitude(target.cardId)) - bomb.y) > bomb.radius + target.radius) continue;
        target.hp = Math.max(0, target.hp - bomb.damage);
        target.hitFlash = 1;
        this.spawnFloatingText(
          target.x,
          target.y - getUnitAltitude(target.cardId) - target.radius - 10,
          `-${bomb.damage}`,
          '#fdba74',
          true,
          1.12
        );
      }
      for (const tower of this.towers) {
        if (tower.destroyed) continue;
        if (Math.hypot(tower.x - bomb.x, tower.y - bomb.y) > bomb.radius + tower.radius) continue;
        tower.hp = Math.max(0, tower.hp - bomb.damage);
        tower.hitFlash = 1;
        this.spawnFloatingText(tower.x, tower.y - tower.radius - 22, `-${bomb.damage}`, '#fdba74', true, 1.1);
      }
      this.spawnBurst(bomb.x, bomb.y, 10, [pal.core, pal.bright], 40, 140, 2.5, 5, 0.2, 0.4, 'spark', true);
    }
  }

  private cleanupDead(): void {
        const deathSpawns: Array<{
            team: Team;
            x: number;
            y: number;
            count: number;
            level: number;
            cardId?: CardId;
            r?: number;
        }> = [];
        for (let i = this.units.length - 1; i >= 0; i--) {
            const u = this.units[i];
            if (u.hp > 0)
                continue;
            const pal = TEAM_PALETTE[u.team];
            const py = u.y - getUnitAltitude(u.cardId);
            const isHeavy =
                u.cardId === 'golem' ||
                u.cardId === 'dreadnought' ||
                u.cardId === 'leviathan' ||
                u.cardId === 'bulwark' ||
                u.cardId === 'colossus' ||
                u.cardId === 'duelist';
            const count = isHeavy
                ? 24
                : u.isBuilding
                    ? 18
                    : u.cardId === 'swarm' || u.cardId === 'shards' || u.cardId === 'wasps'
                        ? 6
                        : 12;
            this.spawnRing(u.x, py, u.radius * 0.4, u.radius * 2.4, pal.bright, 0.32, true);
            this.spawnBurst(u.x, py, count, [pal.core, pal.bright, pal.primary, CARDS[u.cardId].accent, '#cbd5e1'], 40, isHeavy ? 195 : 130, 2.5, isHeavy ? 8 : 5, 0.24, 0.56, 'shard', true);
            if (isHeavy || u.isBuilding) {
                this.spawnBurst(u.x, py, 6, ['#1e293b', '#0f172a'], 15, 52, 7, 16, 0.4, 0.82, 'smoke', false);
                this.decals.push({
                    x: u.x,
                    y: u.y,
                    radius: u.radius * 1.2,
                    kind: 'rubble',
                    color: pal.deep,
                    life: 0,
                    maxLife: 5.5,
                    seed: Math.random() * 100,
                });
            }
            const blast = CARDS[u.cardId].deathBlast;
            if (blast) {
                // Blast damage is card damage: it follows the same +10% per level rule.
                this.detonateDeathBlast(
                    u,
                    Math.round(blast * getStatMultiplier(u.level)),
                    CARDS[u.cardId].deathBlastRadius ?? 70
                );
            }
            if (u.cardId === 'golem') {
                deathSpawns.push({
                    team: u.team,
                    x: u.x,
                    y: u.y,
                    count: 2,
                    level: u.level,
                    cardId: 'golemite',
                });
            }
            if (u.cardId === 'ram' && !u.splitSpawned) {
                deathSpawns.push({
                    team: u.team,
                    x: u.x,
                    y: u.y,
                    count: CARDS.ram.spawnCount ?? 2,
                    level: u.level,
                    cardId: 'stormtroopers',
                });
            }
            if (u.cardId === 'reactor') {
                deathSpawns.push({
                    team: u.team,
                    x: u.x,
                    y: u.y,
                    r: u.radius,
                    count: CARDS.reactor.deathSpawnCount ?? 2,
                    level: u.level,
                });
            }
            if (this.isAudioLive()) {
                if (isHeavy)
                    this.audio?.playBombExplode();
                else
                    this.audio?.playUnitDeath();
            }
            if (u.cardId === 'dreadnought') {
                this.bombs.push({
                    id: this.nextId++,
                    team: u.team,
                    x: u.x,
                    y: u.y,
                    timer: 1.5,
                    duration: 1.5,
                    radius: 68,
                    damage: Math.round(150 * getStatMultiplier(u.level)),
                });
            }
            this.units.splice(i, 1);
        }
        for (const ds of deathSpawns) {
            const dir = ds.team === 'blue' ? -1 : 1;
            for (let i = 0; i < ds.count; i++) {
                const spread = (i - (ds.count - 1) / 2) * 22;
                this.spawnSingleUnit(ds.team, ds.cardId ?? 'swarm', ds.x + spread, ds.y + dir * 10, 0.25, ds.level);
            }
        }
        for (const t of this.towers) {
            if (t.destroyed || t.hp > 0)
                continue;
            t.destroyed = true;
            const isCitadel = t.slot === 'citadel';
            const pal = TEAM_PALETTE[t.team];
            this.decals.push({
                x: t.x,
                y: t.y,
                radius: isCitadel ? 46 : 35,
                kind: 'towerRuin',
                color: pal.deep,
                life: 0,
                maxLife: 999,
                seed: t.x * 0.17 + t.y * 0.31,
            });
            this.spawnRing(t.x, t.y, 12, isCitadel ? 175 : 114, '#ffffff', isCitadel ? 0.68 : 0.44, true);
            this.spawnRing(t.x, t.y, 18, isCitadel ? 142 : 90, pal.bright, isCitadel ? 0.82 : 0.56, true);
            this.spawnBurst(t.x, t.y, isCitadel ? 62 : 36, ['#ffffff', '#fde047', pal.bright, pal.primary, '#94a3b8'], 65, isCitadel ? 320 : 235, 4, isCitadel ? 11.5 : 8.5, 0.45, isCitadel ? 1.18 : 0.82, 'shard', true);
            this.spawnBurst(t.x, t.y, isCitadel ? 16 : 9, ['#0f172a', '#1e293b'], 22, 85, 10, 24, 0.6, 1.3, 'smoke', false);
            this.addShake(isCitadel ? 17 : 11);
            this.hitstopTimer = isCitadel ? 0.08 : 0.035;
            if (this.isAudioLive())
                this.audio?.playTowerDestroy(isCitadel);
            if (!isCitadel) {
                this.awakenCitadel(t.team);
                const attacker = getEnemyTeam(t.team);
                if (this.phase === 'playing') {
                    if (this.overtime && !this.tiebreak) {
                        this.registerSuddenDeath(attacker);
                        this.showBanner('БАШНЯ УНИЧТОЖЕНА!', 'Овертайм · исход решает эта секунда', TEAM_PALETTE[attacker].bright, 1.4);
                    } else {
                        this.showBanner('БАШНЯ УНИЧТОЖЕНА!', `Зона высадки ${attacker === 'blue' ? 'синих' : 'красных'} расширена`, TEAM_PALETTE[attacker].bright, 2.1);
                    }
                    this.emitHud(true);
                }
            }
            else if (this.phase === 'playing') {
                const winner = getEnemyTeam(t.team);
                const blueCrowns = winner === 'blue' ? 3 : this.countCrowns('blue');
                const redCrowns = winner === 'red' ? 3 : this.countCrowns('red');
                if (this.rules.winCondition !== 'citadel') {
                    this.showBanner(
                        'ЦИТАДЕЛЬ УНИЧТОЖЕНА',
                        this.rules.winCondition === 'crowns'
                            ? 'Режим по коронам · бой продолжается'
                            : 'Песочница · бой продолжается',
                        TEAM_PALETTE[winner].bright,
                        2.2
                    );
                    this.emitHud(true);
                } else {
                    const reward = this.mode === 'bot' && this.localRewards
                        ? settleRankedMatch(this.profile, winner, this.difficulty, blueCrowns, this.decks.blue)
                        : null;
                    this.pendingResult = {
                        winner,
                        reason: `Цитадель ${t.team === 'red' ? 'красных' : 'синих'} уничтожена`,
                        blueCrowns,
                        redCrowns,
                        blueStats: { ...this.players.blue.stats },
                        redStats: { ...this.players.red.stats },
                        durationPlayed: Math.round(this.elapsed),
                        reward,
                    };
                    this.phase = 'finishing';
                    this.finishTimer = 1.15;
                    this.showBanner(winner === 'blue' ? 'ЦИТАДЕЛЬ ПОВЕРЖЕНА!' : 'РЕАКТОР РАЗРУШЕН!', undefined, TEAM_PALETTE[winner].bright, 1.4);
                    this.emitHud(true);
                }
            }
            else if (this.phase === 'menu') {
                this.attractResetTimer = Math.min(this.attractResetTimer, 1.8);
            }
        }
    }

  private countCrowns(team: Team): number {
        const enemy = getEnemyTeam(team);
        // Towers at 0 HP are counted immediately, before cleanupDead marks them,
        // so results computed in the same step as the killing blow are correct.
        const isDown = (t: Tower) => t.destroyed || t.hp <= 0;
        const enemyCitadel = this.towers.find((t) => t.team === enemy && t.slot === 'citadel');
        if (enemyCitadel && isDown(enemyCitadel))
            return 3;
        return this.towers.filter((t) => t.team === enemy && isDown(t)).length;
    }

  private getWeakestSurvivingTower(team: Team): Tower | null {
        let weakest = null;
        for (const t of this.towers) {
            if (t.team !== team || t.destroyed)
                continue;
            // Tiebreaker rules use absolute remaining HP, not HP percentage.
            if (!weakest || t.hp < weakest.hp) {
                weakest = t;
            }
        }
        return weakest;
    }

  private startOvertime(): void {
    this.overtime = true;
    this.timeLeft = OVERTIME_DURATION;
    this.doubleEnergy = true;
    this.tripleEnergy = false;
    this.suddenDeath = null;
    this.tiebreak = false;
    this.surgeFlash = 1;
    this.addShake(5.5);
    this.showBanner('ОВЕРТАЙМ', '2 минуты · энергия ×2, последняя минута ×3', '#f0abfc', 3);
    if (this.isAudioLive()) this.audio?.playDoubleEnergy();
    this.emitHud(true);
  }

  /** At the end of overtime: crowns decide, equal crowns go to the tiebreaker. */
  private handleOvertimeEnd(): void {
    const blueCrowns = this.countCrowns('blue');
    const redCrowns = this.countCrowns('red');
    if (blueCrowns !== redCrowns) {
      // A same-second double break can leave the crown count unequal.
      this.finishByTimeout();
      return;
    }
    const blueWeakest = this.getWeakestSurvivingTower('blue');
    const redWeakest = this.getWeakestSurvivingTower('red');
    const blueHp = blueWeakest ? blueWeakest.hp : 0;
    const redHp = redWeakest ? redWeakest.hp : 0;
    if (!blueWeakest || !redWeakest || Math.abs(blueHp - redHp) <= 0.5) {
      // Absolutely equal weakest towers: skip the collapse and record a draw.
      this.finishByTimeout('Тай-брейк · у слабейших башен равный запас HP');
      return;
    }
    this.startTiebreak(blueHp, redHp, blueWeakest, redWeakest);
  }

  private startTiebreak(
    blueHp: number,
    redHp: number,
    blueWeakest: Tower,
    redWeakest: Tower
  ): void {
    this.tiebreak = true;
    this.suddenDeath = null;
    this.timeLeft = 0;
    this.tiebreakLoser = blueHp < redHp ? 'blue' : 'red';
    this.tiebreakTowerId = (this.tiebreakLoser === 'blue' ? blueWeakest : redWeakest).id;
    this.units = [];
    this.projectiles = [];
    this.bombs = [];
    this.hasteZones = [];
    this.showBanner('ТАЙ-БРЕЙК', 'Войска исчезли · башни теряют прочность', '#f0abfc', 3);
    if (this.isAudioLive()) this.audio?.playDoubleEnergy();
    this.emitHud(true);
  }

  private updateTiebreak(dt: number): void {
    if (!this.tiebreak) return;
    for (const t of this.towers) {
      if (t.destroyed) continue;
      t.hp = Math.max(0, t.hp - TIEBREAK_TOWER_DPS * dt);
      if (Math.random() < dt * 6) {
        this.spawnBurst(
          t.x + (Math.random() - 0.5) * t.radius,
          t.y - 8,
          2,
          ['#fda4af', '#f43f5e', '#fde047'],
          18,
          70,
          2,
          4,
          0.15,
          0.3,
          'spark',
          true
        );
      }
    }
    const losingTower = this.towers.find((t) => t.id === this.tiebreakTowerId);
    if (losingTower && losingTower.hp <= 0 && !losingTower.destroyed) {
      this.tiebreak = false;
      const winner = getEnemyTeam(losingTower.team);
      this.finishMatch(
        winner,
        `Тай-брейк · башня ${losingTower.team === 'red' ? 'красных' : 'синих'} пала первой`
      );
    }
  }

  private updateSuddenDeath(): void {
    if (!this.suddenDeath) return;
    const waited = this.elapsed - this.suddenDeath.at;
    if (this.suddenDeath.both) {
      // Both players broke a tower in the same second: overtime continues.
      if (waited > SUDDEN_DEATH_WINDOW) this.suddenDeath = null;
      return;
    }
    if (waited >= SUDDEN_DEATH_WINDOW) {
      const winner = this.suddenDeath.team;
      this.suddenDeath = null;
      this.finishMatch(winner, 'Овертайм · первая разрушенная башня');
    }
  }

  /** Queues a sudden-death win, giving the opponent the same second to answer. */
  private registerSuddenDeath(team: Team): void {
    if (!this.overtime || this.tiebreak) return;
    // A tower destroyed after the previous window has expired starts a new one.
    if (this.suddenDeath && this.elapsed - this.suddenDeath.at > SUDDEN_DEATH_WINDOW) {
      this.suddenDeath = null;
    }
    if (!this.suddenDeath) {
      this.suddenDeath = { team, at: this.elapsed, both: false };
    } else if (
      this.suddenDeath.team !== team &&
      this.elapsed - this.suddenDeath.at <= SUDDEN_DEATH_WINDOW
    ) {
      this.suddenDeath.both = true;
    }
  }

  private finishMatch(winner: Team | 'draw', reason: string): void {
    const blueCrowns = this.countCrowns('blue');
    const redCrowns = this.countCrowns('red');
    const reward =
      this.mode === 'bot' && this.localRewards
        ? settleRankedMatch(this.profile, winner, this.difficulty, blueCrowns, this.decks.blue)
        : null;
    this.pendingResult = {
      winner,
      reason,
      blueCrowns,
      redCrowns,
      blueStats: { ...this.players.blue.stats },
      redStats: { ...this.players.red.stats },
      durationPlayed: Math.round(this.elapsed),
      reward,
    };
    this.phase = 'finishing';
    this.finishTimer = 1.15;
    this.showBanner(
      winner === 'draw' ? 'НИЧЬЯ' : winner === 'blue' ? 'ПОБЕДА СИНИХ!' : 'ПОБЕДА КРАСНЫХ!',
      reason,
      winner === 'draw' ? '#fbbf24' : TEAM_PALETTE[winner].bright,
      1.4
    );
    this.emitHud(true);
  }

  private finishByTimeout(reasonOverride?: string): void {
        const blueCrowns = this.countCrowns('blue');
        const redCrowns = this.countCrowns('red');
        let winner: Team | 'draw' = 'draw';
        let reason = 'Полное равенство по башням';
        if (blueCrowns > redCrowns) {
            winner = 'blue';
            reason = `Время истекло · счет по башням ${blueCrowns} : ${redCrowns}`;
        }
        else if (redCrowns > blueCrowns) {
            winner = 'red';
            reason = `Время истекло · счет по башням ${blueCrowns} : ${redCrowns}`;
        }
        else {
            const bw = this.getWeakestSurvivingTower('blue');
            const rw = this.getWeakestSurvivingTower('red');
            // Only surviving tower HP matters here: total damage is ignored.
            const bHp = bw ? bw.hp : 0;
            const rHp = rw ? rw.hp : 0;
            if (Math.abs(bHp - rHp) > 0.5) {
                winner = bHp > rHp ? 'blue' : 'red';
                reason = `Тай-брейк · слабейшая башня: ${Math.ceil(bHp)} против ${Math.ceil(rHp)} HP`;
            }
        }
        if (reasonOverride) reason = reasonOverride;
        const reward = this.mode === 'bot'
            ? this.localRewards
            ? settleRankedMatch(this.profile, winner, this.difficulty, blueCrowns, this.decks.blue)
            : null
            : null;
        this.result = {
            winner,
            reason,
            blueCrowns,
            redCrowns,
            blueStats: { ...this.players.blue.stats },
            redStats: { ...this.players.red.stats },
            durationPlayed: Math.round(this.elapsed),
            reward,
        };
        this.phase = 'gameover';
        this.currentArena = getArenaForTrophies(this.profile.trophies);
        if (this.mode === 'bot') {
            if (reward?.arenaChanged === 'up')
                this.audio?.playArenaUp();
            else if (winner === 'blue')
                this.audio?.playVictory();
            else if (winner === 'red')
                this.audio?.playDefeat();
            else
                this.audio?.playDoubleEnergy();
        }
        else {
            this.audio?.playVictory();
        }
        this.emitHud(true);
    }

  private updateParticles(dt: number): void {
        // Swap-remove: particle order is irrelevant visually, and avoiding
        // splice()/shift() keeps this O(1) per dead particle instead of O(n).
        const particles = this.particles;
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                const last = particles.pop();
                if (last && last !== p) particles[i] = last;
                this.releaseParticle(p);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const damp = Math.pow(p.drag, dt * 60);
            p.vx *= damp;
            p.vy *= damp;
            p.rotation += p.vRot * dt;
        }
        const cap = QUALITY_PRESETS[this.quality].particleCap;
        if (particles.length > cap) {
            const excess = particles.length - cap;
            for (let i = 0; i < excess; i++) this.releaseParticle(particles[i]);
            particles.splice(0, excess);
        }
    }

  private acquireParticle(): Particle {
        const reused = this.particlePool.pop();
        if (reused) return reused;
        return {
            x: 0, y: 0, vx: 0, vy: 0, size: 1, endSize: 0, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 1, shape: 'spark', rotation: 0, vRot: 0, drag: 0.9, additive: false,
        };
    }

  private releaseParticle(particle: Particle): void {
        if (this.particlePool.length < 512) this.particlePool.push(particle);
    }

  private updateBeams(dt: number): void {
        for (let i = this.beams.length - 1; i >= 0; i--) {
            const b = this.beams[i];
            b.life += dt;
            if (b.life >= b.maxLife)
                this.beams.splice(i, 1);
        }
    }

  private updateMuzzleFlashes(dt: number): void {
        for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
            const f = this.muzzleFlashes[i];
            f.life += dt;
            if (f.life >= f.maxLife)
                this.muzzleFlashes.splice(i, 1);
        }
    }

  private updateSlashes(dt: number): void {
        for (let i = this.slashes.length - 1; i >= 0; i--) {
            const s = this.slashes[i];
            s.life += dt;
            if (s.life >= s.maxLife)
                this.slashes.splice(i, 1);
        }
    }

  private updateDecals(dt: number): void {
        for (let i = this.decals.length - 1; i >= 0; i--) {
            const d = this.decals[i];
            d.life += dt;
            if (d.life >= d.maxLife)
                this.decals.splice(i, 1);
        }
    }

  private updateTexts(dt: number): void {
        for (let i = this.texts.length - 1; i >= 0; i--) {
            const t = this.texts[i];
            t.life += dt;
            if (t.life >= t.maxLife) {
                this.texts.splice(i, 1);
                continue;
            }
            t.y += t.vy * dt;
            t.vy *= Math.pow(0.2, dt);
        }
    }

  private updateShake(dt: number): void {
        if (this.shakeMag > 0.1) {
            this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
            this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
            this.shakeMag *= Math.pow(0.0025, dt);
        }
        else {
            this.shakeMag = 0;
            this.shakeX = 0;
            this.shakeY = 0;
        }
    }

  private buildPlayerSnap(team: Team, seat = 0): HudPlayerSnapshot {
        const p = this.seats[team][seat] ?? this.players[team];
        const citadel = this.towers.find((t) => t.team === team && t.slot === 'citadel');
        return {
            energy: p.energy,
            maxEnergy: p.maxEnergy,
            hand: [...p.hand],
            slotVersions: [...p.slotVersions],
            nextCard: p.queue[0],
            selectedSlot: p.selectedSlot,
            citadelHp: citadel ? Math.ceil(citadel.hp) : 0,
            citadelMaxHp: citadel ? citadel.maxHp : TOWER_CONFIG.citadel.maxHp,
            citadelActive: citadel ? citadel.active : false,
            towerLevel: this.teamTowerLevels[team],
            cardLevels: { ...this.teamCardLevels[team] },
            crowns: this.countCrowns(team),
        };
    }

  public getSnapshot(): HudSnapshot {
        const arena = this.currentArena;
        return {
            phase: this.phase,
            mode: this.mode,
            difficulty: this.difficulty,
            timeLeft: this.timeLeft,
            doubleEnergy: this.doubleEnergy,
            tripleEnergy: this.tripleEnergy,
            overtime: this.overtime,
            tiebreak: this.tiebreak,
            blue: this.buildPlayerSnap('blue'),
            red: this.buildPlayerSnap('red'),
            timeLimit: this.rules.timeLimit,
            winCondition: this.rules.winCondition,
            decks: {
                blue: [...this.decks.blue],
                red: [...this.decks.red],
            },
            profile: cloneProfile(this.profile),
            arena,
            nextArena: getNextArena(arena.index),
            masterTier: getMasterTier(this.profile.trophies),
            result: this.result,
            muted: this.audio?.isMuted() ?? true,
        };
    }

  public emitHud(resetAccum: boolean): void {
        if (resetAccum)
            this.hudEmitAccum = 0;
        this.onHudUpdate(this.getSnapshot());
    }
}
