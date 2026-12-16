import { DatabaseSync } from 'node:sqlite';
import { CARD_ORDER, DEFAULT_BLUE_DECK } from '../../src/game/constants';
import type { CardId, CardReward, ProfileState } from '../../src/game/types';
import { applyChestRewards, type ChestRewardBundle, type ChestSource, type ChestTier } from '../../src/game/chests';
import type { FriendlyMode } from '../../src/game/friendlyModes';
import {
  ADMIN_TABLES,
  type AdminDatabaseStats,
  type AdminPlayer,
  type AdminPlayerPatch,
  type AdminPlayerSearchResult,
  type AdminTableName,
} from './adminTypes';
import { generateTag } from './auth';
import {
  buildCardTelemetryReport,
  telemetrySince,
  type CardTelemetryReport,
  type CardTelemetryRow,
  type CardTelemetrySample,
  type CardTelemetryTotals,
  type TelemetryMode,
  type TelemetryQueryMode,
} from './telemetry';

export interface UserRecord {
  id: number;
  email: string;
  nick: string;
  tag: string;
  avatar: string;
  banner: string;
  created_at: number;
  email_verified: number;
}

export interface UserWithSecret extends UserRecord {
  pass_hash: string;
  verify_code_hash: string;
  verify_expires_at: number;
  verify_attempts: number;
  verify_sent_at: number;
  banned_at: number;
  ban_reason: string;
}

export interface PublicUserRecord {
  id: number;
  nick: string;
  tag: string;
  avatar: string;
  banner: string;
  trophies: number;
  level: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface ProfileRecord {
  user_id: number;
  coins: number;
  trophies: number;
  best_trophies: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  level: number;
}

export interface LeaderboardRecord {
  rank: number;
  userId: number;
  nick: string;
  tag: string;
  avatar: string;
  trophies: number;
  wins: number;
  losses: number;
  level: number;
}

export interface DeckRecord {
  slot: number;
  name: string;
  cards: CardId[];
  isMain: boolean;
}

export interface FriendEntry {
  friendshipId: number;
  userId: number;
  nick: string;
  tag: string;
  avatar: string;
  trophies: number;
  status: 'friend' | 'incoming' | 'outgoing';
}

export interface MatchRecord {
  id: number;
  mode: 'ranked' | 'friendly' | 'bot' | '2v2';
  ranked: boolean;
  blueId: number | null;
  redId: number | null;
  winner: string | null;
  blueCrowns: number;
  redCrowns: number;
  duration: number;
  arenaId: string | null;
  startedAt: number;
  endedAt: number | null;
}

export interface InviteRecord {
  id: number;
  fromId: number;
  toId: number;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  matchId: number | null;
  expiresAt: number;
  friendlyMode: FriendlyMode;
}

export interface ChestRecord {
  id: number;
  userId: number;
  slot: number;
  tier: ChestTier;
  source: ChestSource;
  rewards: ChestRewardBundle;
  createdAt: number;
  openedAt: number | null;
}

export interface ChestDailyRecord {
  rankedWins: number;
  drops: number;
  bonusClaimedAt: number | null;
}

export interface CreateChestInput {
  slot: number;
  tier: ChestTier;
  source: ChestSource;
  rewards: ChestRewardBundle;
  now: number;
}

export type OpenChestAtomicResult =
  | { ok: true; chest: ChestRecord; cards: CardReward[]; profile: ProfileRecord }
  | { ok: false; reason: 'not_found' | 'already_opened' };

export interface BuyChestAtomicInput {
  tier: ChestTier;
  price: number;
  day: string;
  rewards: ChestRewardBundle;
  now: number;
}

export type BuyChestAtomicResult =
  | { ok: true; chest: ChestRecord; coins: number; freeSlots: number; profile: ProfileRecord }
  | { ok: false; reason: 'already_bought' | 'slots_full' | 'not_enough_coins' };

export type ClaimDailyChestAtomicResult =
  | { ok: true; cards: CardReward[]; profile: ProfileRecord }
  | { ok: false; reason: 'already_claimed' };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  nick TEXT NOT NULL,
  tag TEXT NOT NULL UNIQUE,
  avatar TEXT NOT NULL DEFAULT '{}',
  banner TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  email_verified INTEGER NOT NULL DEFAULT 1,
  verify_code_hash TEXT NOT NULL DEFAULT '',
  verify_expires_at INTEGER NOT NULL DEFAULT 0,
  verify_attempts INTEGER NOT NULL DEFAULT 0,
  verify_sent_at INTEGER NOT NULL DEFAULT 0,
  banned_at INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY,
  trophies INTEGER NOT NULL DEFAULT 0,
  best_trophies INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  claimed_milestones TEXT NOT NULL DEFAULT '[]',
  coins INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS card_progress (
  user_id INTEGER NOT NULL,
  card_id TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  copies INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, card_id)
);
CREATE TABLE IF NOT EXISTS decks (
  user_id INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  name TEXT NOT NULL,
  cards TEXT NOT NULL,
  is_main INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, slot)
);
CREATE TABLE IF NOT EXISTS friendships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL,
  addressee_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (requester_id, addressee_id)
);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL,
  ranked INTEGER NOT NULL,
  blue_id INTEGER,
  red_id INTEGER,
  blue_bot_level INTEGER,
  red_bot_level INTEGER,
  winner TEXT,
  blue_crowns INTEGER NOT NULL DEFAULT 0,
  red_crowns INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  arena_id TEXT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  match_id INTEGER,
  friendly_mode TEXT NOT NULL DEFAULT 'standard',
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS card_telemetry (
  card_id TEXT NOT NULL,
  day TEXT NOT NULL,
  mode TEXT NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  plays INTEGER NOT NULL DEFAULT 0,
  elixir INTEGER NOT NULL DEFAULT 0,
  crowns INTEGER NOT NULL DEFAULT 0,
  opponent_crowns INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (card_id, day, mode)
);
CREATE TABLE IF NOT EXISTS balance_samples (
  day TEXT NOT NULL,
  mode TEXT NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  side_decks INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (day, mode)
);
CREATE INDEX IF NOT EXISTS idx_matches_blue ON matches (blue_id, started_at);
CREATE INDEX IF NOT EXISTS idx_matches_red ON matches (red_id, started_at);
CREATE INDEX IF NOT EXISTS idx_invites_to ON invites (to_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships (addressee_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_invites_from ON invites (from_id, status);
CREATE INDEX IF NOT EXISTS idx_card_telemetry_day ON card_telemetry (day, mode);
CREATE INDEX IF NOT EXISTS idx_profiles_rank ON profiles (trophies DESC, wins DESC, user_id);
CREATE TABLE IF NOT EXISTS shop_lot_purchases (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  slot INTEGER NOT NULL,
  PRIMARY KEY (user_id, day, slot)
);
CREATE TABLE IF NOT EXISTS shop_claims (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  cards TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS chests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  tier TEXT NOT NULL,
  source TEXT NOT NULL,
  rewards TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  opened_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_chests_open_slot
  ON chests (user_id, slot) WHERE opened_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_chests_user ON chests (user_id, opened_at);
CREATE TABLE IF NOT EXISTS chest_daily (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  ranked_wins INTEGER NOT NULL DEFAULT 0,
  drops INTEGER NOT NULL DEFAULT 0,
  bonus_claimed_at INTEGER,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS chest_shop_purchases (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  tier TEXT NOT NULL,
  purchased_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day, tier)
);
`;

type Row = Record<string, unknown>;

export class Repo {
  public readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
    // Lightweight migration for databases created before milestones were tracked
    try {
      this.db.exec("ALTER TABLE profiles ADD COLUMN claimed_milestones TEXT NOT NULL DEFAULT '[]'");
    } catch {
      // column already exists
    }
    try {
      this.db.exec("ALTER TABLE profiles ADD COLUMN coins INTEGER NOT NULL DEFAULT 0");
    } catch {
      // column already exists
    }
    // Existing accounts are treated as verified; only new registrations start unverified.
    for (const sql of [
      "ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1",
      "ALTER TABLE users ADD COLUMN verify_code_hash TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE users ADD COLUMN verify_expires_at INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN verify_attempts INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN verify_sent_at INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN banned_at INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN ban_reason TEXT NOT NULL DEFAULT ''",
    ]) {
      try {
        this.db.exec(sql);
      } catch {
        // column already exists
      }
    }
    try {
      this.db.exec("ALTER TABLE invites ADD COLUMN friendly_mode TEXT NOT NULL DEFAULT 'standard'");
    } catch {
      // column already exists
    }
    try {
      this.db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1');
    } catch {
      // column already exists
    }
  }

  public ping(): void {
    this.db.prepare('SELECT 1').get();
  }

  public close(): void {
    this.db.close();
  }

  // ---------------------------------------------------------------- users

  public createUser(email: string, passHash: string, nick: string, now: number): UserRecord {
    const insert = this.db.prepare(
      'INSERT INTO users (email, pass_hash, nick, tag, avatar, banner, created_at, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?, 0)'
    );
    let tag = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      tag = generateTag();
      try {
        const result = insert.run(email, passHash, nick, tag, '{}', '', now);
        const id = Number(result.lastInsertRowid);
        this.ensureStarterData(id);
        return { id, email, nick, tag, avatar: '{}', banner: '', created_at: now, email_verified: 0 };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (!message.includes('UNIQUE') || message.includes('users.email')) throw error;
      }
    }
    throw new Error('could not allocate a unique tag');
  }

  public findUserByEmail(email: string): UserWithSecret | null {
    const row = this.db
      .prepare('SELECT id, email, pass_hash, nick, tag, avatar, banner, created_at, email_verified, verify_code_hash, verify_expires_at, verify_attempts, verify_sent_at, banned_at, ban_reason FROM users WHERE email = ?')
      .get(email) as Row | undefined;
    return row ? this.toUserWithSecret(row) : null;
  }

  public getPublicUsers(ids: number[]): PublicUserRecord[] {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    const rows = this.db
      .prepare(
        `SELECT u.id, u.nick, u.tag, u.avatar, u.banner,
                COALESCE(p.trophies, 0) AS trophies,
                COALESCE(p.level, 1) AS level,
                COALESCE(p.wins, 0) AS wins,
                COALESCE(p.losses, 0) AS losses,
                COALESCE(p.draws, 0) AS draws
           FROM users u
           LEFT JOIN profiles p ON p.user_id = u.id
          WHERE u.id IN (${placeholders})`
      )
      .all(...ids) as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      nick: String(row.nick),
      tag: String(row.tag),
      avatar: String(row.avatar),
      banner: String(row.banner),
      trophies: Number(row.trophies),
      level: Number(row.level),
      wins: Number(row.wins),
      losses: Number(row.losses),
      draws: Number(row.draws),
    }));
  }

  public findUserByTag(tag: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT id, email, nick, tag, avatar, banner, created_at, email_verified FROM users WHERE UPPER(tag) = UPPER(?)')
      .get(tag) as Row | undefined;
    return row ? this.toUser(row) : null;
  }

  public findUserById(id: number): UserRecord | null {
    const row = this.db
      .prepare('SELECT id, email, nick, tag, avatar, banner, created_at, email_verified FROM users WHERE id = ?')
      .get(id) as Row | undefined;
    return row ? this.toUser(row) : null;
  }

  public getTokenVersion(userId: number): number {
    const row = this.db.prepare('SELECT token_version FROM users WHERE id = ?').get(userId) as Row | undefined;
    return row ? Number(row.token_version ?? 1) : 1;
  }

  public bumpTokenVersion(userId: number): number {
    const row = this.db
      .prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ? RETURNING token_version')
      .get(userId) as Row | undefined;
    return row ? Number(row.token_version) : 1;
  }

  private toUser(row: Row): UserRecord {
    return {
      id: Number(row.id),
      email: String(row.email),
      nick: String(row.nick),
      tag: String(row.tag),
      avatar: String(row.avatar),
      banner: String(row.banner),
      created_at: Number(row.created_at),
      email_verified: Number(row.email_verified ?? 1),
    };
  }

  private toUserWithSecret(row: Row): UserWithSecret {
    return {
      ...this.toUser(row),
      pass_hash: String(row.pass_hash),
      verify_code_hash: String(row.verify_code_hash ?? ''),
      verify_expires_at: Number(row.verify_expires_at ?? 0),
      verify_attempts: Number(row.verify_attempts ?? 0),
      verify_sent_at: Number(row.verify_sent_at ?? 0),
      banned_at: Number(row.banned_at ?? 0),
      ban_reason: String(row.ban_reason ?? ''),
    };
  }

  // -------------------------------------------------------------- admin

  private toAdminPlayer(row: Row): AdminPlayer {
    return {
      id: Number(row.id),
      email: String(row.email),
      nick: String(row.nick),
      tag: String(row.tag),
      avatar: String(row.avatar ?? '{}'),
      banner: String(row.banner ?? ''),
      createdAt: Number(row.created_at),
      emailVerified: Number(row.email_verified ?? 0) === 1,
      banned: Number(row.banned_at ?? 0) > 0,
      banReason: String(row.ban_reason ?? ''),
      coins: Number(row.coins ?? 0),
      trophies: Number(row.trophies ?? 0),
      bestTrophies: Number(row.best_trophies ?? 0),
      level: Number(row.level ?? 1),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      draws: Number(row.draws ?? 0),
    };
  }

  private static readonly ADMIN_PLAYER_SELECT = `
    SELECT u.id, u.email, u.nick, u.tag, u.avatar, u.banner, u.created_at,
           u.email_verified, u.banned_at, u.ban_reason,
           COALESCE(p.coins, 0) AS coins,
           COALESCE(p.trophies, 0) AS trophies,
           COALESCE(p.best_trophies, 0) AS best_trophies,
           COALESCE(p.level, 1) AS level,
           COALESCE(p.wins, 0) AS wins,
           COALESCE(p.losses, 0) AS losses,
           COALESCE(p.draws, 0) AS draws
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
  `;

  public getAdminPlayer(id: number): AdminPlayer | null {
    const row = this.db
      .prepare(`${Repo.ADMIN_PLAYER_SELECT} WHERE u.id = ?`)
      .get(id) as Row | undefined;
    return row ? this.toAdminPlayer(row) : null;
  }

  public searchAdminPlayers(query: string, limit: number, offset: number): AdminPlayerSearchResult {
    const term = query.trim();
    const where = term
      ? `WHERE (
          CAST(u.id AS TEXT) = ? OR
          u.nick LIKE ? COLLATE NOCASE OR
          u.email LIKE ? COLLATE NOCASE OR
          UPPER(u.tag) = UPPER(?)
        )`
      : '';
    const like = `%${term}%`;
    const args = term ? [term, like, like, term] : [];
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS n FROM users u ${where}`)
      .get(...args) as Row | undefined;
    const rows = this.db
      .prepare(`${Repo.ADMIN_PLAYER_SELECT} ${where} ORDER BY u.id DESC LIMIT ? OFFSET ?`)
      .all(...args, limit, offset) as Row[];
    return { players: rows.map((row) => this.toAdminPlayer(row)), total: Number(totalRow?.n ?? 0) };
  }

  public getAdminDatabaseStats(now: number): AdminDatabaseStats {
    const row = this.db
      .prepare(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS recent FROM users'
      )
      .get(now - 24 * 60 * 60_000) as Row | undefined;
    return {
      totalPlayers: Number(row?.total ?? 0),
      newPlayers24h: Number(row?.recent ?? 0),
    };
  }

  public updateAdminPlayer(id: number, patch: AdminPlayerPatch, now: number): AdminPlayer | null {
    const exists = this.db.prepare('SELECT 1 AS x FROM users WHERE id = ?').get(id);
    if (!exists) return null;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('INSERT OR IGNORE INTO profiles (user_id) VALUES (?)').run(id);
      if (patch.coins !== undefined) {
        this.db.prepare('UPDATE profiles SET coins = ? WHERE user_id = ?').run(patch.coins, id);
      }
      if (patch.trophies !== undefined) {
        this.db
          .prepare('UPDATE profiles SET trophies = ?, best_trophies = MAX(best_trophies, ?) WHERE user_id = ?')
          .run(patch.trophies, patch.trophies, id);
      }
      if (patch.emailVerified !== undefined) {
        this.db
          .prepare(
            "UPDATE users SET email_verified = ?, verify_code_hash = '', verify_expires_at = 0, verify_attempts = 0 WHERE id = ?"
          )
          .run(patch.emailVerified ? 1 : 0, id);
      }
      if (patch.banned !== undefined) {
        if (patch.banned) {
          this.db
            .prepare(
              'UPDATE users SET banned_at = CASE WHEN banned_at = 0 THEN ? ELSE banned_at END, ban_reason = ? WHERE id = ?'
            )
            .run(now, patch.banReason ?? '', id);
        } else {
          this.db.prepare("UPDATE users SET banned_at = 0, ban_reason = '' WHERE id = ?").run(id);
        }
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.getAdminPlayer(id);
  }

  public listAdminTableRows(
    table: AdminTableName,
    limit: number,
    offset: number
  ): Array<Record<string, unknown>> {
    const spec = ADMIN_TABLES[table];
    if (!spec) return [];
    const sql = `SELECT ${spec.columns.join(', ')} FROM ${table} ORDER BY ${spec.orderBy} LIMIT ? OFFSET ?`;
    return this.db.prepare(sql).all(limit, offset) as Row[];
  }

  public saveVerificationCode(userId: number, codeHash: string, expiresAt: number, sentAt: number): void {
    this.db
      .prepare(
        'UPDATE users SET verify_code_hash = ?, verify_expires_at = ?, verify_attempts = 0, verify_sent_at = ? WHERE id = ?'
      )
      .run(codeHash, expiresAt, sentAt, userId);
  }

  public markEmailVerified(userId: number): void {
    this.db
      .prepare(
        "UPDATE users SET email_verified = 1, verify_code_hash = '', verify_expires_at = 0, verify_attempts = 0 WHERE id = ?"
      )
      .run(userId);
  }

  public incrementVerificationAttempts(userId: number): number {
    this.db.prepare('UPDATE users SET verify_attempts = verify_attempts + 1 WHERE id = ?').run(userId);
    const row = this.db.prepare('SELECT verify_attempts FROM users WHERE id = ?').get(userId) as Row | undefined;
    return Number(row?.verify_attempts ?? 0);
  }

  public updateCosmetics(userId: number, avatar: string | null, banner: string | null): void {
    if (avatar !== null) this.db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, userId);
    if (banner !== null) this.db.prepare('UPDATE users SET banner = ? WHERE id = ?').run(banner, userId);
  }

  public updateNick(userId: number, nick: string): void {
    this.db.prepare('UPDATE users SET nick = ? WHERE id = ?').run(nick, userId);
  }

  private ensureStarterData(userId: number): void {
    this.db
      .prepare('INSERT INTO profiles (user_id, trophies, best_trophies) VALUES (?, 0, 0)')
      .run(userId);
    const insertCard = this.db.prepare(
      'INSERT OR IGNORE INTO card_progress (user_id, card_id, level, copies) VALUES (?, ?, 1, 0)'
    );
    for (const cardId of CARD_ORDER) insertCard.run(userId, cardId);
    this.db
      .prepare('INSERT INTO decks (user_id, slot, name, cards, is_main) VALUES (?, 0, ?, ?, 1)')
      .run(userId, 'Основная', JSON.stringify(DEFAULT_BLUE_DECK));
  }

  // -------------------------------------------------------------- profile

  public getProfile(userId: number): ProfileRecord {
    const row = this.db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as Row | undefined;
    if (!row) {
      this.db.prepare('INSERT INTO profiles (user_id) VALUES (?)').run(userId);
      return {
        user_id: userId,
        coins: 0,
        trophies: 0,
        best_trophies: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        streak: 0,
        level: 1,
      };
    }
    return {
      user_id: Number(row.user_id),
      coins: Number(row.coins ?? 0),
      trophies: Number(row.trophies),
      best_trophies: Number(row.best_trophies),
      wins: Number(row.wins),
      losses: Number(row.losses),
      draws: Number(row.draws),
      streak: Number(row.streak),
      level: Number(row.level),
    };
  }

  public recordRankedResult(
    userId: number,
    outcome: 'win' | 'loss' | 'draw',
    trophyDelta: number
  ): ProfileRecord {
    const profile = this.getProfile(userId);
    const trophies = Math.max(0, profile.trophies + trophyDelta);
    const wins = profile.wins + (outcome === 'win' ? 1 : 0);
    const losses = profile.losses + (outcome === 'loss' ? 1 : 0);
    const draws = profile.draws + (outcome === 'draw' ? 1 : 0);
    const streak = outcome === 'win' ? profile.streak + 1 : 0;
    this.db
      .prepare(
        `UPDATE profiles SET trophies = ?, best_trophies = MAX(best_trophies, ?), wins = ?, losses = ?, draws = ?, streak = ?
         WHERE user_id = ?`
      )
      .run(trophies, trophies, wins, losses, draws, streak, userId);
    return { ...profile, trophies, best_trophies: Math.max(profile.best_trophies, trophies), wins, losses, draws, streak };
  }

  public getClaimedMilestones(userId: number): number[] {
    const row = this.db.prepare('SELECT claimed_milestones FROM profiles WHERE user_id = ?').get(userId) as
      | Row
      | undefined;
    if (!row) return [];
    try {
      const parsed = JSON.parse(String(row.claimed_milestones ?? '[]')) as unknown;
      return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === 'number') : [];
    } catch {
      return [];
    }
  }

  public saveClaimedMilestones(userId: number, milestones: number[]): void {
    this.db
      .prepare('UPDATE profiles SET claimed_milestones = ? WHERE user_id = ?')
      .run(JSON.stringify(milestones), userId);
  }

  public saveProfileState(
    userId: number,
    state: {
      coins: number;
      trophies: number;
      bestTrophies: number;
      wins: number;
      losses: number;
      draws: number;
      streak: number;
    }
  ): void {
    const sql = `UPDATE profiles SET coins = ?, trophies = ?, best_trophies = ?, wins = ?, losses = ?, draws = ?, streak = ?
         WHERE user_id = ?`;
    const params = [
      state.coins,
      state.trophies,
      state.bestTrophies,
      state.wins,
      state.losses,
      state.draws,
      state.streak,
      userId,
    ];
    try {
      this.db.prepare(sql).run(...params);
    } catch (error) {
      if (!/coins/i.test(error instanceof Error ? error.message : String(error))) throw error;
      this.db.exec("ALTER TABLE profiles ADD COLUMN coins INTEGER NOT NULL DEFAULT 0");
      this.db.prepare(sql).run(...params);
    }
  }

  /**
   * Runs a synchronous mutation against a locked snapshot of the profile and
   * persists only the changed rows in one transaction. Gameplay/reward helpers
   * (applyCardUpgrade, claimArenaMilestone, settleRankedMatch) are synchronous
   * and can be used directly as mutators.
   */
  public mutateProfile<T>(userId: number, mutator: (state: ProfileState) => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const profile = this.getProfile(userId);
      const progress = this.getCardProgress(userId);
      const cards = {} as ProfileState['cards'];
      const before = new Map<CardId, { level: number; copies: number }>();
      for (const id of CARD_ORDER) {
        const current = progress[id] ?? { level: 1, copies: 0 };
        cards[id] = { ...current };
        before.set(id, { ...current });
      }
      const state: ProfileState = {
        coins: profile.coins,
        trophies: profile.trophies,
        bestTrophies: profile.best_trophies,
        wins: profile.wins,
        losses: profile.losses,
        draws: profile.draws,
        streak: profile.streak,
        cards,
        claimedMilestones: this.getClaimedMilestones(userId),
      };
      const result = mutator(state);
      this.saveProfileState(userId, {
        coins: state.coins,
        trophies: state.trophies,
        bestTrophies: state.bestTrophies,
        wins: state.wins,
        losses: state.losses,
        draws: state.draws,
        streak: state.streak,
      });
      const changed: Record<string, { level: number; copies: number }> = {};
      for (const id of CARD_ORDER) {
        const next = state.cards[id];
        const previous = before.get(id);
        if (!next || (previous && previous.level === next.level && previous.copies === next.copies)) continue;
        changed[id] = { level: next.level, copies: next.copies };
      }
      if (Object.keys(changed).length > 0) this.saveCardProgress(userId, changed);
      this.saveClaimedMilestones(userId, state.claimedMilestones);
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback errors; the original failure is more useful
      }
      throw error;
    }
  }


  /** Loads profile+cards+milestones inside an already-open SQLite transaction. */
  private loadProfileStateForUpdate(userId: number): {
    state: ProfileState;
    before: Map<CardId, { level: number; copies: number }>;
  } {
    const profile = this.getProfile(userId);
    const progress = this.getCardProgress(userId);
    const cards = {} as ProfileState['cards'];
    const before = new Map<CardId, { level: number; copies: number }>();
    for (const id of CARD_ORDER) {
      const current = progress[id] ?? { level: 1, copies: 0 };
      cards[id] = { ...current };
      before.set(id, { ...current });
    }
    return {
      state: {
        coins: profile.coins,
        trophies: profile.trophies,
        bestTrophies: profile.best_trophies,
        wins: profile.wins,
        losses: profile.losses,
        draws: profile.draws,
        streak: profile.streak,
        cards,
        claimedMilestones: this.getClaimedMilestones(userId),
      },
      before,
    };
  }

  private persistProfileStateDiff(
    userId: number,
    state: ProfileState,
    before: Map<CardId, { level: number; copies: number }>
  ): void {
    this.saveProfileState(userId, {
      coins: state.coins,
      trophies: state.trophies,
      bestTrophies: state.bestTrophies,
      wins: state.wins,
      losses: state.losses,
      draws: state.draws,
      streak: state.streak,
    });
    const changed: Record<string, { level: number; copies: number }> = {};
    for (const id of CARD_ORDER) {
      const next = state.cards[id];
      const previous = before.get(id);
      if (!next || (previous && previous.level === next.level && previous.copies === next.copies)) continue;
      changed[id] = { level: next.level, copies: next.copies };
    }
    if (Object.keys(changed).length > 0) this.saveCardProgress(userId, changed);
    this.saveClaimedMilestones(userId, state.claimedMilestones);
  }

  public openChestAtomic(userId: number, chestId: number, now: number): OpenChestAtomicResult {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const chest = this.getChest(userId, chestId);
      if (!chest) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'not_found' };
      }
      if (chest.openedAt !== null) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'already_opened' };
      }
      const loaded = this.loadProfileStateForUpdate(userId);
      const cards = applyChestRewards(loaded.state, chest.rewards);
      if (!this.markChestOpened(userId, chestId, now)) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'already_opened' };
      }
      this.persistProfileStateDiff(userId, loaded.state, loaded.before);
      const profile = this.getProfile(userId);
      this.db.exec('COMMIT');
      return { ok: true, chest: { ...chest, openedAt: now }, cards, profile };
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // keep the original error
      }
      throw error;
    }
  }

  public claimDailyChestAtomic(
    userId: number,
    day: string,
    bundle: ChestRewardBundle,
    now: number
  ): ClaimDailyChestAtomicResult {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (!this.claimChestBonus(userId, day, now)) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'already_claimed' };
      }
      const loaded = this.loadProfileStateForUpdate(userId);
      const cards = applyChestRewards(loaded.state, bundle);
      this.persistProfileStateDiff(userId, loaded.state, loaded.before);
      const profile = this.getProfile(userId);
      this.db.exec('COMMIT');
      return { ok: true, cards, profile };
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // keep the original error
      }
      throw error;
    }
  }

  public buyChestAtomic(userId: number, input: BuyChestAtomicInput): BuyChestAtomicResult {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const purchases = this.getChestShopPurchases(userId, input.day);
      if (purchases.includes(input.tier)) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'already_bought' };
      }
      const existing = this.listChests(userId);
      if (existing.length >= 4) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'slots_full' };
      }
      const profile = this.getProfile(userId);
      if (profile.coins < input.price) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'not_enough_coins' };
      }
      const used = new Set(existing.map((chest) => chest.slot));
      const slot = [0, 1, 2, 3].find((candidate) => !used.has(candidate));
      if (slot === undefined) {
        this.db.exec('ROLLBACK');
        return { ok: false, reason: 'slots_full' };
      }

      this.saveProfileState(userId, {
        coins: profile.coins - input.price,
        trophies: profile.trophies,
        bestTrophies: profile.best_trophies,
        wins: profile.wins,
        losses: profile.losses,
        draws: profile.draws,
        streak: profile.streak,
      });
      const id = this.createChest(userId, {
        slot,
        tier: input.tier,
        source: 'shop',
        rewards: input.rewards,
        now: input.now,
      });
      this.saveChestShopPurchase(userId, input.day, input.tier, input.now);
      const chest = this.getChest(userId, id);
      if (!chest) throw new Error('created chest disappeared');
      const updatedProfile = this.getProfile(userId);
      this.db.exec('COMMIT');
      return {
        ok: true,
        chest,
        coins: profile.coins - input.price,
        freeSlots: Math.max(0, 4 - existing.length - 1),
        profile: updatedProfile,
      };
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // keep the original error
      }
      throw error;
    }
  }

  public saveCardProgress(userId: number, cards: Record<string, { level: number; copies: number }>): void {
    const update = this.db.prepare('UPDATE card_progress SET level = ?, copies = ? WHERE user_id = ? AND card_id = ?');
    const insert = this.db.prepare(
      'INSERT INTO card_progress (user_id, card_id, level, copies) VALUES (?, ?, ?, ?)'
    );
    for (const [cardId, progress] of Object.entries(cards)) {
      const changed = update.run(progress.level, progress.copies, userId, cardId);
      if (Number(changed.changes) === 0) insert.run(userId, cardId, progress.level, progress.copies);
    }
  }

  public getShopLotPurchases(userId: number, day: string): number[] {
    const rows = this.db
      .prepare('SELECT slot FROM shop_lot_purchases WHERE user_id = ? AND day = ?')
      .all(userId, day) as Row[];
    return rows.map((row) => Number(row.slot));
  }

  public saveShopLotPurchase(userId: number, day: string, slot: number): void {
    this.db
      .prepare('INSERT INTO shop_lot_purchases (user_id, day, slot) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(userId, day, slot);
  }

  public getCardProgress(userId: number): Record<string, { level: number; copies: number }> {
    const rows = this.db
      .prepare('SELECT card_id, level, copies FROM card_progress WHERE user_id = ?')
      .all(userId) as Row[];
    const map: Record<string, { level: number; copies: number }> = {};
    for (const row of rows) {
      map[String(row.card_id)] = { level: Number(row.level), copies: Number(row.copies) };
    }
    return map;
  }

  // ---------------------------------------------------------------- decks

  public listDecks(userId: number): DeckRecord[] {
    const rows = this.db
      .prepare('SELECT slot, name, cards, is_main FROM decks WHERE user_id = ? ORDER BY slot')
      .all(userId) as Row[];
    return rows.map((row) => ({
      slot: Number(row.slot),
      name: String(row.name),
      cards: JSON.parse(String(row.cards)) as CardId[],
      isMain: Number(row.is_main) === 1,
    }));
  }

  public saveDeck(userId: number, slot: number, name: string, cards: CardId[]): DeckRecord {
    this.db
      .prepare(
        `INSERT INTO decks (user_id, slot, name, cards, is_main) VALUES (?, ?, ?, ?, 0)
         ON CONFLICT (user_id, slot) DO UPDATE SET name = excluded.name, cards = excluded.cards`
      )
      .run(userId, slot, name, JSON.stringify(cards));
    return this.listDecks(userId).find((deck) => deck.slot === slot)!;
  }

  public setMainDeck(userId: number, slot: number): DeckRecord | null {
    const exists = this.listDecks(userId).some((deck) => deck.slot === slot);
    if (!exists) return null;
    this.db.prepare('UPDATE decks SET is_main = 0 WHERE user_id = ?').run(userId);
    this.db.prepare('UPDATE decks SET is_main = 1 WHERE user_id = ? AND slot = ?').run(userId, slot);
    return this.listDecks(userId).find((deck) => deck.isMain) ?? null;
  }

  public getMainDeck(userId: number): DeckRecord | null {
    return this.listDecks(userId).find((deck) => deck.isMain) ?? this.listDecks(userId)[0] ?? null;
  }

  // ---------------------------------------------------------- leaderboard

  private toLeaderboard(row: Row, rank: number): LeaderboardRecord {
    return {
      rank,
      userId: Number(row.user_id),
      nick: String(row.nick),
      tag: String(row.tag),
      avatar: String(row.avatar),
      trophies: Number(row.trophies ?? 0),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      level: Number(row.level ?? 1),
    };
  }

  public getLeaderboard(limit: number): LeaderboardRecord[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit) || 50));
    const rows = this.db
      .prepare(
        `SELECT u.id AS user_id, u.nick, u.tag, u.avatar,
                p.trophies, p.wins, p.losses, p.level
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         ORDER BY p.trophies DESC, p.wins DESC, u.id ASC
         LIMIT ?`
      )
      .all(safeLimit) as Row[];
    return rows.map((row, index) => this.toLeaderboard(row, index + 1));
  }

  public getLeaderboardEntry(userId: number): LeaderboardRecord | null {
    const row = this.db
      .prepare(
        `SELECT u.id AS user_id, u.nick, u.tag, u.avatar,
                p.trophies, p.wins, p.losses, p.level
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(userId) as Row | undefined;
    if (!row) return null;
    const trophies = Number(row.trophies ?? 0);
    const wins = Number(row.wins ?? 0);
    const ahead = this.db
      .prepare(
        `SELECT COUNT(*) AS ahead
         FROM profiles p2
         JOIN users u2 ON u2.id = p2.user_id
         WHERE p2.trophies > ?
            OR (p2.trophies = ? AND (p2.wins > ? OR (p2.wins = ? AND u2.id < ?)))`
      )
      .get(trophies, trophies, wins, wins, userId) as Row | undefined;
    return this.toLeaderboard(row, Number(ahead?.ahead ?? 0) + 1);
  }

  // -------------------------------------------------------------- friends

  public listFriends(userId: number): FriendEntry[] {
    const accepted = this.db
      .prepare(
        `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE (f.requester_id = ? OR f.addressee_id = ?) AND f.status = 'accepted'
         ORDER BY u.nick COLLATE NOCASE`
      )
      .all(userId, userId, userId) as Row[];

    const incoming = this.db
      .prepare(
        `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = f.requester_id
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE f.addressee_id = ? AND f.status = 'pending'
         ORDER BY f.created_at DESC`
      )
      .all(userId) as Row[];

    const outgoing = this.db
      .prepare(
        `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = f.addressee_id
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE f.requester_id = ? AND f.status = 'pending'
         ORDER BY f.created_at DESC`
      )
      .all(userId) as Row[];

    const map = (rows: Row[], status: FriendEntry['status']): FriendEntry[] =>
      rows.map((row) => ({
        friendshipId: Number(row.friendship_id),
        userId: Number(row.user_id),
        nick: String(row.nick),
        tag: String(row.tag),
        avatar: String(row.avatar),
        trophies: Number(row.trophies ?? 0),
        status,
      }));

    return [...map(incoming, 'incoming'), ...map(outgoing, 'outgoing'), ...map(accepted, 'friend')];
  }

  public findFriendship(a: number, b: number): { id: number; status: string; requesterId: number } | null {
    const row = this.db
      .prepare(
        'SELECT id, status, requester_id FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)'
      )
      .get(a, b, b, a) as Row | undefined;
    return row ? { id: Number(row.id), status: String(row.status), requesterId: Number(row.requester_id) } : null;
  }

  public addFriendByCode(userId: number, targetId: number, now: number): 'added' | 'already' | 'self' {
    if (userId === targetId) return 'self';
    const existing = this.findFriendship(userId, targetId);
    if (existing) {
      if (existing.status === 'accepted') return 'already';
      this.db
        .prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
        .run(now, existing.id);
      return 'added';
    }
    this.db
      .prepare(
        "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES (?, ?, 'accepted', ?, ?)"
      )
      .run(userId, targetId, now, now);
    return 'added';
  }

  public getShopClaim(userId: number, day: string): CardId[] | null {
    const row = this.db
      .prepare('SELECT cards FROM shop_claims WHERE user_id = ? AND day = ?')
      .get(userId, day) as Row | undefined;
    if (!row) return null;
    try {
      return JSON.parse(String(row.cards)) as CardId[];
    } catch {
      return [];
    }
  }

  public saveShopClaim(userId: number, day: string, cards: CardId[], now: number): void {
    this.db
      .prepare(
        'INSERT INTO shop_claims (user_id, day, cards, claimed_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, day) DO NOTHING'
      )
      .run(userId, day, JSON.stringify(cards), now);
  }

  // -------------------------------------------------------------- chests

  private toChest(row: Row): ChestRecord {
    let rewards: ChestRewardBundle = { coins: 0, cards: [] };
    try {
      rewards = JSON.parse(String(row.rewards)) as ChestRewardBundle;
    } catch {
      // A corrupted row still must not break the chest screen.
    }
    return {
      id: Number(row.id),
      userId: Number(row.user_id),
      slot: Number(row.slot),
      tier: String(row.tier) as ChestTier,
      source: String(row.source) as ChestSource,
      rewards,
      createdAt: Number(row.created_at),
      openedAt: row.opened_at === null || row.opened_at === undefined ? null : Number(row.opened_at),
    };
  }

  public listChests(userId: number): ChestRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM chests WHERE user_id = ? AND opened_at IS NULL ORDER BY slot')
      .all(userId) as Row[];
    return rows.map((row) => this.toChest(row));
  }

  public getChest(userId: number, id: number): ChestRecord | null {
    const row = this.db.prepare('SELECT * FROM chests WHERE user_id = ? AND id = ?').get(userId, id) as
      | Row
      | undefined;
    return row ? this.toChest(row) : null;
  }

  public createChest(userId: number, input: CreateChestInput): number {
    const result = this.db
      .prepare(
        'INSERT INTO chests (user_id, slot, tier, source, rewards, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(userId, input.slot, input.tier, input.source, JSON.stringify(input.rewards), input.now);
    return Number(result.lastInsertRowid);
  }

  public markChestOpened(userId: number, id: number, now: number): boolean {
    const result = this.db
      .prepare('UPDATE chests SET opened_at = ? WHERE user_id = ? AND id = ? AND opened_at IS NULL')
      .run(now, userId, id);
    return Number(result.changes) > 0;
  }

  public getChestDaily(userId: number, day: string): ChestDailyRecord {
    const row = this.db
      .prepare('SELECT ranked_wins, drops, bonus_claimed_at FROM chest_daily WHERE user_id = ? AND day = ?')
      .get(userId, day) as Row | undefined;
    return {
      rankedWins: Number(row?.ranked_wins ?? 0),
      drops: Number(row?.drops ?? 0),
      bonusClaimedAt:
        row?.bonus_claimed_at === null || row?.bonus_claimed_at === undefined
          ? null
          : Number(row.bonus_claimed_at),
    };
  }

  public recordChestWin(userId: number, day: string): number {
    const row = this.db
      .prepare(
        `INSERT INTO chest_daily (user_id, day, ranked_wins) VALUES (?, ?, 1)
         ON CONFLICT (user_id, day) DO UPDATE SET ranked_wins = chest_daily.ranked_wins + 1
         RETURNING ranked_wins`
      )
      .get(userId, day) as Row | undefined;
    return Number(row?.ranked_wins ?? 1);
  }

  public markChestDrop(userId: number, day: string): void {
    this.db
      .prepare('UPDATE chest_daily SET drops = drops + 1 WHERE user_id = ? AND day = ?')
      .run(userId, day);
  }

  public claimChestBonus(userId: number, day: string, now: number): boolean {
    const existing = this.db
      .prepare('SELECT bonus_claimed_at FROM chest_daily WHERE user_id = ? AND day = ?')
      .get(userId, day) as Row | undefined;
    if (existing?.bonus_claimed_at !== null && existing?.bonus_claimed_at !== undefined) return false;
    if (existing) {
      const result = this.db
        .prepare(
          'UPDATE chest_daily SET bonus_claimed_at = ? WHERE user_id = ? AND day = ? AND bonus_claimed_at IS NULL'
        )
        .run(now, userId, day);
      return Number(result.changes) > 0;
    }
    try {
      this.db
        .prepare('INSERT INTO chest_daily (user_id, day, bonus_claimed_at) VALUES (?, ?, ?)')
        .run(userId, day, now);
      return true;
    } catch (error) {
      // Only a concurrent claim is a normal failure; real DB errors must surface.
      if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) return false;
      throw error;
    }
  }

  public getChestShopPurchases(userId: number, day: string): ChestTier[] {
    const rows = this.db
      .prepare('SELECT tier FROM chest_shop_purchases WHERE user_id = ? AND day = ?')
      .all(userId, day) as Row[];
    return rows.map((row) => String(row.tier) as ChestTier);
  }

  public saveChestShopPurchase(userId: number, day: string, tier: ChestTier, now: number): void {
    this.db
      .prepare(
        'INSERT INTO chest_shop_purchases (user_id, day, tier, purchased_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'
      )
      .run(userId, day, tier, now);
  }

  public requestFriendship(from: number, to: number, now: number): { id: number; autoAccepted: boolean } {
    const existing = this.findFriendship(from, to);
    if (existing) {
      if (existing.status === 'pending' && existing.requesterId === to) {
        this.db
          .prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
          .run(now, existing.id);
        return { id: existing.id, autoAccepted: true };
      }
      if (existing.status === 'declined') {
        this.db
          .prepare("UPDATE friendships SET status = 'pending', requester_id = ?, addressee_id = ?, updated_at = ? WHERE id = ?")
          .run(from, to, now, existing.id);
        return { id: existing.id, autoAccepted: false };
      }
      return { id: existing.id, autoAccepted: existing.status === 'accepted' };
    }
    const result = this.db
      .prepare(
        "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)"
      )
      .run(from, to, now, now);
    return { id: Number(result.lastInsertRowid), autoAccepted: false };
  }

  public respondFriendship(id: number, userId: number, accept: boolean, now: number): boolean {
    const row = this.db
      .prepare('SELECT id FROM friendships WHERE id = ? AND addressee_id = ? AND status = ?')
      .get(id, userId, 'pending') as Row | undefined;
    if (!row) return false;
    this.db
      .prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?')
      .run(accept ? 'accepted' : 'declined', now, id);
    return true;
  }

  public deleteFriendship(id: number, userId: number): boolean {
    const row = this.db
      .prepare('SELECT id FROM friendships WHERE id = ? AND (requester_id = ? OR addressee_id = ?)')
      .get(id, userId, userId) as Row | undefined;
    if (!row) return false;
    this.db.prepare('DELETE FROM friendships WHERE id = ?').run(id);
    return true;
  }

  public areFriends(a: number, b: number): boolean {
    const found = this.findFriendship(a, b);
    return Boolean(found && found.status === 'accepted');
  }

  // -------------------------------------------------------------- matches

  public createMatch(input: {
    mode: MatchRecord['mode'];
    ranked: boolean;
    blueId: number | null;
    redId: number | null;
    blueBotLevel?: number | null;
    redBotLevel?: number | null;
    arenaId?: string | null;
    now: number;
  }): number {
    const result = this.db
      .prepare(
        `INSERT INTO matches (mode, ranked, blue_id, red_id, blue_bot_level, red_bot_level, arena_id, started_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.mode,
        input.ranked ? 1 : 0,
        input.blueId,
        input.redId,
        input.blueBotLevel ?? null,
        input.redBotLevel ?? null,
        input.arenaId ?? null,
        input.now
      );
    return Number(result.lastInsertRowid);
  }

  public finishMatch(
    id: number,
    input: { winner: string; blueCrowns: number; redCrowns: number; duration: number; now: number }
  ): void {
    this.db
      .prepare('UPDATE matches SET winner = ?, blue_crowns = ?, red_crowns = ?, duration = ?, ended_at = ? WHERE id = ?')
      .run(input.winner, input.blueCrowns, input.redCrowns, input.duration, input.now, id);
  }

  /** Upserts one match worth of card telemetry and its sample counters atomically. */
  public recordCardTelemetry(
    rows: CardTelemetryRow[],
    sample: { day: string; mode: TelemetryMode; matches: number; sideDecks: number },
    now: number
  ): void {
    if (rows.length === 0) return;
    const upsertCard = this.db.prepare(
      `INSERT INTO card_telemetry
         (card_id, day, mode, matches, wins, losses, draws, plays, elixir, crowns, opponent_crowns, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (card_id, day, mode) DO UPDATE SET
         matches = matches + excluded.matches,
         wins = wins + excluded.wins,
         losses = losses + excluded.losses,
         draws = draws + excluded.draws,
         plays = plays + excluded.plays,
         elixir = elixir + excluded.elixir,
         crowns = crowns + excluded.crowns,
         opponent_crowns = opponent_crowns + excluded.opponent_crowns,
         updated_at = excluded.updated_at`
    );
    const upsertSample = this.db.prepare(
      `INSERT INTO balance_samples (day, mode, matches, side_decks, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (day, mode) DO UPDATE SET
         matches = matches + excluded.matches,
         side_decks = side_decks + excluded.side_decks,
         updated_at = excluded.updated_at`
    );
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of rows) {
        upsertCard.run(
          row.cardId,
          row.day,
          row.mode,
          row.matches,
          row.wins,
          row.losses,
          row.draws,
          row.plays,
          row.elixir,
          row.crowns,
          row.opponentCrowns,
          now
        );
      }
      upsertSample.run(sample.day, sample.mode, sample.matches, sample.sideDecks, now);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** Aggregated card audit report for a rolling UTC window. */
  public getCardTelemetryReport(input: {
    mode: TelemetryQueryMode;
    days: number;
    now: number;
  }): CardTelemetryReport {
    const days = Math.max(1, Math.min(90, Math.floor(input.days)));
    const since = telemetrySince(input.now, days);
    const params: Array<string | number> = [since];
    let where = 'day >= ?';
    if (input.mode !== 'all') {
      where += ' AND mode = ?';
      params.push(input.mode);
    }
    const rows = this.db
      .prepare(
        `SELECT card_id, SUM(matches) AS matches, SUM(wins) AS wins, SUM(losses) AS losses,
                SUM(draws) AS draws, SUM(plays) AS plays, SUM(elixir) AS elixir,
                SUM(crowns) AS crowns, SUM(opponent_crowns) AS opponent_crowns
           FROM card_telemetry WHERE ${where} GROUP BY card_id`
      )
      .all(...params) as Row[];
    const sampleRow = this.db
      .prepare(
        `SELECT COALESCE(SUM(matches), 0) AS matches, COALESCE(SUM(side_decks), 0) AS side_decks
           FROM balance_samples WHERE ${where}`
      )
      .get(...params) as Row | undefined;
    const totals: CardTelemetryTotals[] = rows.map((row) => ({
      cardId: String(row.card_id) as CardId,
      matches: Number(row.matches ?? 0),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      draws: Number(row.draws ?? 0),
      plays: Number(row.plays ?? 0),
      elixir: Number(row.elixir ?? 0),
      crowns: Number(row.crowns ?? 0),
      opponentCrowns: Number(row.opponent_crowns ?? 0),
    }));
    const sample: CardTelemetrySample = {
      matches: Number(sampleRow?.matches ?? 0),
      sideDecks: Number(sampleRow?.side_decks ?? 0),
    };
    return buildCardTelemetryReport(totals, sample, input.mode, days, since);
  }

  public listHistory(userId: number, limit = 30): Array<Record<string, unknown>> {
    const rows = this.db
      .prepare(
        `SELECT m.*,
                CASE WHEN m.blue_id = ? THEN m.red_id ELSE m.blue_id END AS opponent_id,
                CASE WHEN m.blue_id = ? THEN 'blue' ELSE 'red' END AS my_side
         FROM matches m
         WHERE m.blue_id = ? OR m.red_id = ?
         ORDER BY m.started_at DESC
         LIMIT ?`
      )
      .all(userId, userId, userId, userId, limit) as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      mode: String(row.mode),
      ranked: Number(row.ranked) === 1,
      opponentId: row.opponent_id === null ? null : Number(row.opponent_id),
      mySide: String(row.my_side),
      winner: row.winner === null ? null : String(row.winner),
      blueCrowns: Number(row.blue_crowns),
      redCrowns: Number(row.red_crowns),
      duration: Number(row.duration),
      arenaId: row.arena_id === null ? null : String(row.arena_id),
      startedAt: Number(row.started_at),
      endedAt: row.ended_at === null ? null : Number(row.ended_at),
    }));
  }

  // -------------------------------------------------------------- invites

  public createInvite(
    fromId: number,
    toId: number,
    ttlMs: number,
    now: number,
    friendlyMode: FriendlyMode = 'standard'
  ): InviteRecord {
    const expiresAt = now + ttlMs;
    const result = this.db
      .prepare(
        "INSERT INTO invites (from_id, to_id, status, friendly_mode, expires_at, created_at) VALUES (?, ?, 'pending', ?, ?, ?)"
      )
      .run(fromId, toId, friendlyMode, expiresAt, now);
    return {
      id: Number(result.lastInsertRowid),
      fromId,
      toId,
      status: 'pending',
      matchId: null,
      expiresAt,
      friendlyMode,
    };
  }

  public getInvite(id: number): InviteRecord | null {
    const row = this.db.prepare('SELECT * FROM invites WHERE id = ?').get(id) as Row | undefined;
    if (!row) return null;
    return {
      id: Number(row.id),
      fromId: Number(row.from_id),
      toId: Number(row.to_id),
      status: String(row.status) as InviteRecord['status'],
      matchId: row.match_id === null ? null : Number(row.match_id),
      expiresAt: Number(row.expires_at),
      friendlyMode: String(row.friendly_mode ?? 'standard') as FriendlyMode,
    };
  }

  public respondInvite(id: number, userId: number, accept: boolean, now: number): InviteRecord | null {
    const row = this.db
      .prepare(
        "UPDATE invites SET status = ? WHERE id = ? AND to_id = ? AND status = 'pending' AND expires_at > ? RETURNING *"
      )
      .get(accept ? 'accepted' : 'declined', id, userId, now) as Row | undefined;
    if (!row) {
      this.db
        .prepare(
          "UPDATE invites SET status = 'expired' WHERE id = ? AND to_id = ? AND status = 'pending' AND expires_at <= ?"
        )
        .run(id, userId, now);
      return null;
    }
    return {
      id: Number(row.id),
      fromId: Number(row.from_id),
      toId: Number(row.to_id),
      status: String(row.status) as InviteRecord['status'],
      matchId: row.match_id === null ? null : Number(row.match_id),
      expiresAt: Number(row.expires_at),
      friendlyMode: String(row.friendly_mode ?? 'standard') as FriendlyMode,
    };
  }

  public expireInvites(now: number): number {
    const result = this.db
      .prepare("UPDATE invites SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?")
      .run(now);
    return Number(result.changes);
  }

  public pendingInvitesFor(userId: number, now: number): InviteRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM invites WHERE to_id = ? AND status = 'pending' AND expires_at > ?")
      .all(userId, now) as Row[];
    return rows.map((row) => ({
      id: Number(row.id),
      fromId: Number(row.from_id),
      toId: Number(row.to_id),
      status: 'pending' as const,
      matchId: row.match_id === null ? null : Number(row.match_id),
      expiresAt: Number(row.expires_at),
      friendlyMode: String(row.friendly_mode ?? 'standard') as FriendlyMode,
    }));
  }
}
