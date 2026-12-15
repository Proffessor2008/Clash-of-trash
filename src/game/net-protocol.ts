import type { BannerEvent, CardId, PlayerStats, Team } from './types';
import type { FriendlyMode } from './friendlyModes';

/**
 * Wire protocol shared by the browser client and the match server.
 * Keep this file free of platform APIs: it is imported by both sides.
 */

export type WireSide = Team;

export interface UnitState {
  id: number;
  c: CardId;
  tm: Team;
  x: number;
  y: number;
  hp: number;
  mx: number;
  a: number;
  d: number;
  w: number;
  f: number;
  /** Glitch stun timer (seconds); online snapshots may omit it. */
  st?: number;
  s: 0 | 1;
  aa: number;
  b: 0 | 1;
  lv: number;
  /** Extra visual state (online mirror): hit flash, statuses, timers. */
  hf?: number;
  ht?: number;
  sw?: number;
  cr?: number;
  sp?: number;
  lt?: number;
  ml?: number;
  stm?: number;
  spi?: number;
}

export interface TowerState {
  id: string;
  tm: Team;
  sl: string;
  hp: number;
  mx: number;
  ac: 0 | 1;
  ds: 0 | 1;
  lv: number;
  a: number;
  st?: number;
  /** Extra visual state (online mirror): statuses, recoil, flash. */
  f?: number;
  sw?: number;
  ht?: number;
  rc?: number;
  hf?: number;
  aw?: number;
}

export interface ProjectileState {
  id: number;
  k: string;
  tm: Team;
  x: number;
  y: number;
  a: number;
  /** Target point, used for spell impact visuals. */
  tx?: number;
  ty?: number;
}

export interface HasteZoneState {
  id: number;
  tm: Team;
  x: number;
  y: number;
  r: number;
  timer: number;
  dur: number;
  phase: number;
}

export interface PlayerStateWire {
  energy: number;
  maxEnergy?: number;
  hand: CardId[];
  next: CardId;
  crowns: number;
  citadelHp: number;
  selectedSlot: number | null;
}

export interface TimedBombState {
  id: number;
  tm: Team;
  x: number;
  y: number;
  timer: number;
  dur: number;
  r: number;
  d: number;
}

export interface MatchState {
  t: 'match.state';
  matchId: number;
  tick: number;
  timeLeft: number;
  doubleEnergy: boolean;
  overtime: boolean;
  /** Last minute of overtime: x3 elixir. */
  tripleEnergy?: boolean;
  /** Tiebreaker: troops are gone and towers are collapsing. */
  tiebreak?: boolean;
  phase: string;
  blue: PlayerStateWire;
  red: PlayerStateWire;
  blue2?: PlayerStateWire;
  red2?: PlayerStateWire;
  units: UnitState[];
  towers: TowerState[];
  projectiles: ProjectileState[];
  bombs?: TimedBombState[];
  hasteZones?: HasteZoneState[];
  /** In-arena event banner (tower destroyed, overtime, x2/x3 energy...). */
  banner?: BannerEvent | null;
  /** Screen shake strength and the surge flash after a mode switch. */
  shake?: number;
  surgeFlash?: number;
  events?: import('./types').EffectEvent[];
}

/** Battle emote/phrase relayed by the server (sender does not receive an echo). */
export interface MatchEmoteWire {
  t: 'match.emote';
  kind: 'emote' | 'phrase';
  id: string;
  /** Authoritative team of the sender. */
  team: Team;
  /** Seat within the team (0 = primary, 1 = ally in 2v2). */
  seat: number;
}

export interface OpponentWire {
  id: number;
  nick: string;
  tag: string;
  avatar: string;
  trophies: number;
}

export interface MatchStartWire {
  t: 'match.start';
  matchId: number;
  mode: 'ranked' | 'friendly' | 'bot' | '2v2';
  ranked: boolean;
  side: Team;
  /** Friendly sub-mode; absent for ranked/bot/2v2. */
  friendlyMode?: FriendlyMode;
  /** 2v2 seat: 0 or 1. Absent in 1v1. */
  seat?: 0 | 1;
  teammate?: OpponentWire | null;
  opponents?: OpponentWire[];
  opponent: OpponentWire | null;
  difficulty?: 'normal' | 'tactician';
}

export interface MatchOverWire {
  t: 'match.over';
  /** Server-side finish reason (overtime, tiebreaker, timeout...). */
  reason?: string;
  matchId: number;
  winner: Team | 'draw';
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  ranked: boolean;
  byForfeit: boolean;
  blueStats?: PlayerStats;
  redStats?: PlayerStats;
}

export interface ChestDropWire {
  id: number;
  slot: number;
  tier: 'common' | 'rare' | 'epic';
  source: 'win' | 'daily' | 'shop';
  createdAt: number;
}

export interface MatchEndWire {
  t: 'match.end';
  /** Server-side finish reason (overtime, tiebreaker, timeout...). */
  reason?: string;
  matchId: number;
  winner: Team | 'draw';
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  ranked: boolean;
  byForfeit: boolean;
  trophyDelta: number;
  chest?: ChestDropWire | null;
  coins?: number;
  cards?: Array<{ cardId: string; amount: number; canUpgradeNow: boolean }>;
  blueStats?: {
    cardsPlayed: number;
    energySpent: number;
    towerDamage: number;
    unitsDestroyed: number;
    byCard?: Partial<Record<CardId, { plays: number; elixir: number }>>;
  };
  redStats?: {
    cardsPlayed: number;
    energySpent: number;
    towerDamage: number;
    unitsDestroyed: number;
    byCard?: Partial<Record<CardId, { plays: number; elixir: number }>>;
  };
  profile: {
    trophies: number;
    best_trophies: number;
    wins: number;
    losses: number;
    draws: number;
    streak: number;
    level: number;
  };
}

export interface OpponentDisconnectedWire {
  t: 'match.opponent_disconnected';
  matchId: number;
  secondsLeft: number;
  /** True when the disconnected player is the local player's 2v2 teammate. */
  teammate?: boolean;
}

export interface OpponentReconnectedWire {
  t: 'match.opponent_reconnected';
  matchId: number;
  teammate?: boolean;
}

export interface MatchResumeWire {
  t: 'match.resume';
  matchId: number;
  mode: 'ranked' | 'friendly' | '2v2' | 'bot';
  ranked: boolean;
  side: Team;
  friendlyMode?: FriendlyMode;
  seat?: 0 | 1;
  teammate?: OpponentWire | null;
  opponents?: OpponentWire[];
  opponent: OpponentWire | null;
  difficulty?: 'normal' | 'tactician';
}

export type DraftMode = 'draft' | 'megadraft';
export type DraftCardGroup = 'tank' | 'spell' | 'building' | 'air' | 'support';

export interface DraftPoolCardWire {
  id: CardId;
  group: DraftCardGroup;
  /** null while the card is still in the pool. */
  owner: Team | null;
}

export interface DraftStateWire {
  t: 'draft.state';
  draftId: number;
  mode: DraftMode;
  phase: 'drafting' | 'complete';
  yourSide: Team;
  /** Mega Draft: all 16 cards with their current owner. */
  pool?: DraftPoolCardWire[];
  /** Draft: the current pair for you, only when it is your turn. */
  offer?: [CardId, CardId] | null;
  /** Cards you personally picked (max 8). */
  yourPicks: CardId[];
  /** Mega Draft only: opponent picks are open information. */
  opponentPicks?: CardId[];
  /** How many cards the opponent has already sent to you (Draft only). */
  hiddenReceived: number;
  turn: Team;
  yourTurn: boolean;
  /** 1-based turn number (16 for Mega Draft, 8 for Draft). */
  round: number;
  totalRounds: number;
  /** Unix ms when the auto-pick fires. */
  turnEndsAt: number;
}

export interface DraftCanceledWire {
  t: 'draft.canceled';
  reason: string;
}

export type ClientInput =
  | { t: 'match.input'; action: 'play'; slot: number; x: number; y: number }
  | { t: 'match.input'; action: 'select'; slot: number | null }
  | { t: 'match.input'; action: 'forfeit' }
  | { t: 'draft.pick'; draftId: number; cardId: CardId }
  | { t: 'draft.cancel'; draftId: number };
