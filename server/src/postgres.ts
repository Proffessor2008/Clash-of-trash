import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { CARD_ORDER, DEFAULT_BLUE_DECK } from '../../src/game/constants';
import type { CardId, ProfileState } from '../../src/game/types';
import { applyChestRewards, type ChestRewardBundle } from '../../src/game/chests';
import type { FriendlyMode } from '../../src/game/friendlyModes';
import { generateTag } from './auth';
import type {
  BuyChestAtomicInput,
  BuyChestAtomicResult,
  ChestDailyRecord,
  ChestRecord,
  ClaimDailyChestAtomicResult,
  CreateChestInput,
  DeckRecord,
  FriendEntry,
  InviteRecord,
  LeaderboardRecord,
  MatchRecord,
  OpenChestAtomicResult,
  ProfileRecord,
  PublicUserRecord,
  UserRecord,
  UserWithSecret,
} from './db';
import type { DataStore } from './store';
import {
  ADMIN_TABLES,
  type AdminDatabaseStats,
  type AdminPlayer,
  type AdminPlayerPatch,
  type AdminPlayerSearchResult,
  type AdminTableName,
} from './adminTypes';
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

type Row = Record<string, unknown>;

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    nick TEXT NOT NULL,
    tag TEXT NOT NULL UNIQUE,
    avatar TEXT NOT NULL DEFAULT '{}',
    banner TEXT NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 1,
    email_verified INTEGER NOT NULL DEFAULT 1,
    verify_code_hash TEXT NOT NULL DEFAULT '',
    verify_expires_at BIGINT NOT NULL DEFAULT 0,
    verify_attempts INTEGER NOT NULL DEFAULT 0,
    verify_sent_at BIGINT NOT NULL DEFAULT 0,
    banned_at BIGINT NOT NULL DEFAULT 0,
    ban_reason TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    trophies INTEGER NOT NULL DEFAULT 0,
    best_trophies INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    claimed_milestones TEXT NOT NULL DEFAULT '[]',
    coins INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS card_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    copies INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, card_id)
  )`,
  `CREATE TABLE IF NOT EXISTS decks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slot INTEGER NOT NULL,
    name TEXT NOT NULL,
    cards TEXT NOT NULL,
    is_main INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, slot)
  )`,
  `CREATE TABLE IF NOT EXISTS friendships (
    id SERIAL PRIMARY KEY,
    requester_id INTEGER NOT NULL,
    addressee_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    UNIQUE (requester_id, addressee_id)
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id SERIAL PRIMARY KEY,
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
    started_at BIGINT NOT NULL,
    ended_at BIGINT
  )`,
  `CREATE TABLE IF NOT EXISTS invites (
    id SERIAL PRIMARY KEY,
    from_id INTEGER NOT NULL,
    to_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    match_id INTEGER,
    friendly_mode TEXT NOT NULL DEFAULT 'standard',
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  "ALTER TABLE invites ADD COLUMN IF NOT EXISTS friendly_mode TEXT NOT NULL DEFAULT 'standard'",
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1',
  `CREATE TABLE IF NOT EXISTS shop_lot_purchases (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    slot INTEGER NOT NULL,
    PRIMARY KEY (user_id, day, slot)
  )`,
  `CREATE TABLE IF NOT EXISTS shop_claims (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    cards TEXT NOT NULL,
    claimed_at BIGINT NOT NULL,
    PRIMARY KEY (user_id, day)
  )`,
  `CREATE TABLE IF NOT EXISTS chests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slot INTEGER NOT NULL,
    tier TEXT NOT NULL,
    source TEXT NOT NULL,
    rewards TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    opened_at BIGINT
  )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_chests_open_slot ON chests (user_id, slot) WHERE opened_at IS NULL',
  'CREATE INDEX IF NOT EXISTS idx_chests_user ON chests (user_id, opened_at)',
  `CREATE TABLE IF NOT EXISTS chest_daily (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    ranked_wins INTEGER NOT NULL DEFAULT 0,
    drops INTEGER NOT NULL DEFAULT 0,
    bonus_claimed_at BIGINT,
    PRIMARY KEY (user_id, day)
  )`,
  `CREATE TABLE IF NOT EXISTS chest_shop_purchases (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    tier TEXT NOT NULL,
    purchased_at BIGINT NOT NULL,
    PRIMARY KEY (user_id, day, tier)
  )`,
  `CREATE TABLE IF NOT EXISTS card_telemetry (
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
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (card_id, day, mode)
  )`,
  `CREATE TABLE IF NOT EXISTS balance_samples (
    day TEXT NOT NULL,
    mode TEXT NOT NULL,
    matches INTEGER NOT NULL DEFAULT 0,
    side_decks INTEGER NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (day, mode)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_matches_blue ON matches (blue_id, started_at)',
  'CREATE INDEX IF NOT EXISTS idx_matches_red ON matches (red_id, started_at)',
  'CREATE INDEX IF NOT EXISTS idx_invites_to ON invites (to_id, status)',
  'CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships (addressee_id, status)',
  'CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships (requester_id, status)',
  'CREATE INDEX IF NOT EXISTS idx_invites_from ON invites (from_id, status)',
  'CREATE INDEX IF NOT EXISTS idx_card_telemetry_day ON card_telemetry (day, mode)',
  'CREATE INDEX IF NOT EXISTS idx_profiles_rank ON profiles (trophies DESC, wins DESC, user_id)',
];

/**
 * PostgreSQL implementation. Uses $n placeholders, SERIAL ids and explicit
 * transactions for multi-statement operations (registration, starter data).
 */
/**
 * Supabase (and most managed providers) require TLS. PGSSL=disable/require overrides,
 * otherwise TLS is enabled for `sslmode=require` and for Supabase hosts.
 */
export function requiresSsl(databaseUrl: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const mode = (env.PGSSL ?? '').toLowerCase();
  if (mode === 'disable') return false;
  if (mode === 'require') return true;
  if (/sslmode=require/i.test(databaseUrl)) return true;
  return /supabase\.(com|co|net)/i.test(databaseUrl);
}

interface SslOptions {
  ca?: string;
  rejectUnauthorized: boolean;
}

function isSupabaseUrl(databaseUrl: string): boolean {
  try {
    return /(^|\.)supabase\.(com|co|net)$/i.test(new URL(databaseUrl).hostname);
  } catch {
    return /supabase\.(com|co|net)/i.test(databaseUrl);
  }
}

/**
 * Uses PG_CA_CERT (PEM; \n may be escaped), PG_CA_PATH, the bundled official
 * Supabase CA for Supabase hosts, or the system trust store. Verification is
 * on unless PG_TLS_INSECURE=1 is explicitly set by the operator.
 */
function sslConfigFor(databaseUrl: string): SslOptions | undefined {
  if (!requiresSsl(databaseUrl)) return undefined;
  let ca: string | undefined;
  const inline = process.env.PG_CA_CERT?.trim();
  if (inline) {
    ca = inline.replace(/\\n/g, '\n');
  } else {
    const caPath = process.env.PG_CA_PATH?.trim();
    if (caPath) {
      try {
        ca = readFileSync(caPath, 'utf8');
      } catch (error) {
        console.warn('[arena] Не удалось прочитать PG_CA_PATH; используется системное хранилище сертификатов', error);
      }
    } else if (isSupabaseUrl(databaseUrl)) {
      const candidates = [
        resolve(process.cwd(), 'server', 'certs', 'supabase-prod-ca-2021.crt'),
        resolve(__dirname, '..', '..', '..', 'certs', 'supabase-prod-ca-2021.crt'),
      ];
      const bundled = candidates.find((candidate) => existsSync(candidate));
      if (bundled) ca = readFileSync(bundled, 'utf8');
    }
  }
  return { ...(ca ? { ca } : {}), rejectUnauthorized: process.env.PG_TLS_INSECURE !== '1' };
}

export class PostgresStore implements DataStore {
  private pool: Pool;
  private readonly url: string;
  private readonly poolMax: number;
  private readonly ssl: SslOptions | undefined;

  constructor(databaseUrl: string, existingPool?: Pool) {
    this.url = databaseUrl;
    const parsedMax = Number(process.env.PG_POOL_MAX);
    this.poolMax = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 10;
    this.ssl = sslConfigFor(databaseUrl);
    this.pool = existingPool ?? this.makePool(this.url, this.poolMax, this.ssl);
  }

  private makePool(url: string, max: number, ssl: SslOptions | undefined): Pool {
    const pool = new Pool({
      connectionString: url,
      ...(ssl ? { ssl } : {}),
      max,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 10_000,
      query_timeout: 15_000,
    });
    // Idle-client errors are emitted on the Pool, not on individual queries.
    // Without a listener Node treats the EventEmitter 'error' as uncaught.
    pool.on('error', (error) => {
      console.error('[pg] idle client error', error);
    });
    return pool;
  }

  /** No silent downgrade: a TLS/auth failure is surfaced to the caller. */
  private async ensureRuntimePool(): Promise<void> {
    try {
      await this.pool.query('SELECT 1');
    } catch (error) {
      console.error(
        '[arena] PostgreSQL connection failed. Проверьте PG_CA_PATH/PG_CA_CERT/PGSSL; ' +
          'откат на незашифрованное соединение отключён.'
      );
      throw error;
    }
  }

  private async runSchemaOn(url: string, max: number): Promise<void> {
    const pool = this.makePool(url, max, sslConfigFor(url));
    try {
      await this.runSchema(pool);
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  /**
   * Creates the schema. With a Supabase pooler the transaction pooler (6543) is not
   * meant for DDL, so DIRECT_URL (session pooler, 5432) is used when provided.
   */
  public async init(directUrl?: string): Promise<void> {
    await this.ensureRuntimePool();
    if (directUrl && directUrl !== this.url) {
      await this.runSchemaOn(directUrl, 2);
      return;
    }
    await this.runSchema(this.pool);
  }

  private async runSchema(pool: Pool): Promise<void> {
    for (let index = 0; index < STATEMENTS.length; index++) {
      const statement = STATEMENTS[index];
      if (process.env.DEBUG_SCHEMA === '1') {
        console.log('[schema]', index + 1, statement.replace(/\s+/g, ' ').slice(0, 70));
      }
      await pool.query(statement);
    }
    try {
      await pool.query('ALTER TABLE profiles ADD COLUMN coins INTEGER NOT NULL DEFAULT 0');
    } catch {
      // column already exists
    }
    // Existing accounts are treated as verified; only new registrations start unverified.
    for (const sql of [
      'ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1',
      "ALTER TABLE users ADD COLUMN verify_code_hash TEXT NOT NULL DEFAULT ''",
      'ALTER TABLE users ADD COLUMN verify_expires_at BIGINT NOT NULL DEFAULT 0',
      'ALTER TABLE users ADD COLUMN verify_attempts INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE users ADD COLUMN verify_sent_at BIGINT NOT NULL DEFAULT 0',
      'ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at BIGINT NOT NULL DEFAULT 0',
      "ALTER TABLE users ADD COLUMN IF NOT EXISTS ban_reason TEXT NOT NULL DEFAULT ''",
    ]) {
      try {
        await pool.query(sql);
      } catch {
        // column already exists
      }
    }
  }

  public async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }

  // ---------------------------------------------------------------- users

  public async createUser(email: string, passHash: string, nick: string, now: number): Promise<UserRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      let id = 0;
      let tag = '';
      let inserted = false;
      for (let attempt = 0; attempt < 8 && !inserted; attempt++) {
        tag = generateTag();
        try {
          const result = await client.query(
            'INSERT INTO users (email, pass_hash, nick, tag, avatar, banner, created_at, email_verified) VALUES ($1, $2, $3, $4, $5, $6, $7, 0) RETURNING id',
            [email, passHash, nick, tag, '{}', '', now]
          );
          id = Number((result.rows[0] as Row).id);
          inserted = true;
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const code = (error as { code?: string }).code;
          if (code === '23505' && message.includes('tag')) continue;
          throw error;
        }
      }
      if (!inserted) throw new Error('could not allocate a unique tag');

      await this.starterData(client, id);
      await client.query('COMMIT');
      return { id, email, nick, tag, avatar: '{}', banner: '', created_at: now, email_verified: 0 };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public async findUserByEmail(email: string): Promise<UserWithSecret | null> {
    const result = await this.pool.query(
      'SELECT id, email, pass_hash, nick, tag, avatar, banner, created_at, email_verified, verify_code_hash, verify_expires_at, verify_attempts, verify_sent_at, banned_at, ban_reason FROM users WHERE email = $1',
      [email]
    );
    const row = result.rows[0] as Row | undefined;
    return row
      ? {
          ...this.toUser(row),
          pass_hash: String(row.pass_hash),
          verify_code_hash: String(row.verify_code_hash ?? ''),
          verify_expires_at: Number(row.verify_expires_at ?? 0),
          verify_attempts: Number(row.verify_attempts ?? 0),
          verify_sent_at: Number(row.verify_sent_at ?? 0),
          banned_at: Number(row.banned_at ?? 0),
          ban_reason: String(row.ban_reason ?? ''),
        }
      : null;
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

  public async getAdminPlayer(id: number): Promise<AdminPlayer | null> {
    const result = await this.pool.query(`${PostgresStore.ADMIN_PLAYER_SELECT} WHERE u.id = $1`, [id]);
    const row = result.rows[0] as Row | undefined;
    return row ? this.toAdminPlayer(row) : null;
  }

  public async searchAdminPlayers(
    query: string,
    limit: number,
    offset: number
  ): Promise<AdminPlayerSearchResult> {
    const term = query.trim();
    const like = `%${term}%`;
    const where = term
      ? `WHERE (
          CAST(u.id AS TEXT) = $1 OR
          u.nick ILIKE $2 OR
          u.email ILIKE $2 OR
          UPPER(u.tag) = UPPER($1)
        )`
      : '';
    const args = term ? [term, like] : [];
    const totalResult = await this.pool.query(
      `SELECT COUNT(*) AS n FROM users u ${where}`,
      args
    );
    const rows = await this.pool.query(
      `${PostgresStore.ADMIN_PLAYER_SELECT} ${where}
        ORDER BY u.id DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
      [...args, limit, offset]
    );
    return {
      players: (rows.rows as Row[]).map((row) => this.toAdminPlayer(row)),
      total: Number((totalResult.rows[0] as Row | undefined)?.n ?? 0),
    };
  }

  public async getAdminDatabaseStats(now: number): Promise<AdminDatabaseStats> {
    const result = await this.pool.query(
      'SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= $1 THEN 1 ELSE 0 END) AS recent FROM users',
      [now - 24 * 60 * 60_000]
    );
    const row = result.rows[0] as Row | undefined;
    return {
      totalPlayers: Number(row?.total ?? 0),
      newPlayers24h: Number(row?.recent ?? 0),
    };
  }

  public async updateAdminPlayer(
    id: number,
    patch: AdminPlayerPatch,
    now: number
  ): Promise<AdminPlayer | null> {
    const exists = await this.pool.query('SELECT 1 AS x FROM users WHERE id = $1', [id]);
    if (exists.rowCount === 0) return null;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [id]);
      if (patch.coins !== undefined) {
        await client.query('UPDATE profiles SET coins = $1 WHERE user_id = $2', [patch.coins, id]);
      }
      if (patch.trophies !== undefined) {
        await client.query(
          'UPDATE profiles SET trophies = $1, best_trophies = GREATEST(best_trophies, $1) WHERE user_id = $2',
          [patch.trophies, id]
        );
      }
      if (patch.emailVerified !== undefined) {
        await client.query(
          "UPDATE users SET email_verified = $1, verify_code_hash = '', verify_expires_at = 0, verify_attempts = 0 WHERE id = $2",
          [patch.emailVerified ? 1 : 0, id]
        );
      }
      if (patch.banned !== undefined) {
        if (patch.banned) {
          await client.query(
            'UPDATE users SET banned_at = CASE WHEN banned_at = 0 THEN $1 ELSE banned_at END, ban_reason = $2 WHERE id = $3',
            [now, patch.banReason ?? '', id]
          );
        } else {
          await client.query("UPDATE users SET banned_at = 0, ban_reason = '' WHERE id = $1", [id]);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return this.getAdminPlayer(id);
  }

  public async listAdminTableRows(
    table: AdminTableName,
    limit: number,
    offset: number
  ): Promise<Array<Record<string, unknown>>> {
    const spec = ADMIN_TABLES[table];
    if (!spec) return [];
    const sql = `SELECT ${spec.columns.join(', ')} FROM ${table} ORDER BY ${spec.orderBy} LIMIT $1 OFFSET $2`;
    const result = await this.pool.query(sql, [limit, offset]);
    return result.rows as Row[];
  }

  public async getPublicUsers(ids: number[]): Promise<PublicUserRecord[]> {
    if (ids.length === 0) return [];
    const placeholders = ids.map((_, index) => `$${index + 1}`).join(',');
    const result = await this.pool.query(
      `SELECT u.id, u.nick, u.tag, u.avatar, u.banner,
              COALESCE(p.trophies, 0) AS trophies,
              COALESCE(p.level, 1) AS level,
              COALESCE(p.wins, 0) AS wins,
              COALESCE(p.losses, 0) AS losses,
              COALESCE(p.draws, 0) AS draws
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
        WHERE u.id IN (${placeholders})`,
      ids
    );
    return (result.rows as Row[]).map((row) => ({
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

  public async findUserByTag(tag: string): Promise<UserRecord | null> {
    const result = await this.pool.query(
      'SELECT id, email, nick, tag, avatar, banner, created_at, email_verified FROM users WHERE UPPER(tag) = UPPER($1)',
      [tag]
    );
    const row = result.rows[0] as Row | undefined;
    return row ? this.toUser(row) : null;
  }

  public async findUserById(id: number): Promise<UserRecord | null> {
    const result = await this.pool.query(
      'SELECT id, email, nick, tag, avatar, banner, created_at, email_verified FROM users WHERE id = $1',
      [id]
    );
    const row = result.rows[0] as Row | undefined;
    return row ? this.toUser(row) : null;
  }

  public async getTokenVersion(userId: number): Promise<number> {
    const result = await this.pool.query('SELECT token_version FROM users WHERE id = $1', [userId]);
    const row = result.rows[0] as Row | undefined;
    return row ? Number(row.token_version ?? 1) : 1;
  }

  public async bumpTokenVersion(userId: number): Promise<number> {
    const result = await this.pool.query(
      'UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING token_version',
      [userId]
    );
    const row = result.rows[0] as Row | undefined;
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

  public async saveVerificationCode(
    userId: number,
    codeHash: string,
    expiresAt: number,
    sentAt: number
  ): Promise<void> {
    await this.pool.query(
      'UPDATE users SET verify_code_hash = $1, verify_expires_at = $2, verify_attempts = 0, verify_sent_at = $3 WHERE id = $4',
      [codeHash, expiresAt, sentAt, userId]
    );
  }

  public async markEmailVerified(userId: number): Promise<void> {
    await this.pool.query(
      "UPDATE users SET email_verified = 1, verify_code_hash = '', verify_expires_at = 0, verify_attempts = 0 WHERE id = $1",
      [userId]
    );
  }

  public async incrementVerificationAttempts(userId: number): Promise<number> {
    const result = await this.pool.query(
      'UPDATE users SET verify_attempts = verify_attempts + 1 WHERE id = $1 RETURNING verify_attempts',
      [userId]
    );
    return Number((result.rows[0] as Row | undefined)?.verify_attempts ?? 0);
  }

  public async updateCosmetics(userId: number, avatar: string | null, banner: string | null): Promise<void> {
    if (avatar !== null) await this.pool.query('UPDATE users SET avatar = $1 WHERE id = $2', [avatar, userId]);
    if (banner !== null) await this.pool.query('UPDATE users SET banner = $1 WHERE id = $2', [banner, userId]);
  }

  public async updateNick(userId: number, nick: string): Promise<void> {
    await this.pool.query('UPDATE users SET nick = $1 WHERE id = $2', [nick, userId]);
  }

  private async starterData(client: PoolClient, userId: number): Promise<void> {
    await client.query('INSERT INTO profiles (user_id, trophies, best_trophies) VALUES ($1, 0, 0)', [userId]);
    for (const cardId of CARD_ORDER) {
      await client.query(
        'INSERT INTO card_progress (user_id, card_id, level, copies) VALUES ($1, $2, 1, 0) ON CONFLICT DO NOTHING',
        [userId, cardId]
      );
    }
    await client.query(
      'INSERT INTO decks (user_id, slot, name, cards, is_main) VALUES ($1, 0, $2, $3, 1)',
      [userId, 'Основная', JSON.stringify(DEFAULT_BLUE_DECK)]
    );
  }

  // -------------------------------------------------------------- profile

  public async getProfile(userId: number): Promise<ProfileRecord> {
    const result = await this.pool.query('SELECT * FROM profiles WHERE user_id = $1', [userId]);
    let row = result.rows[0] as Row | undefined;
    if (!row) {
      await this.pool.query('INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      const again = await this.pool.query('SELECT * FROM profiles WHERE user_id = $1', [userId]);
      row = again.rows[0] as Row | undefined;
    }
    return {
      user_id: userId,
      coins: Number(row?.coins ?? 0),
      trophies: Number(row?.trophies ?? 0),
      best_trophies: Number(row?.best_trophies ?? 0),
      wins: Number(row?.wins ?? 0),
      losses: Number(row?.losses ?? 0),
      draws: Number(row?.draws ?? 0),
      streak: Number(row?.streak ?? 0),
      level: Number(row?.level ?? 1),
    };
  }

  public async recordRankedResult(
    userId: number,
    outcome: 'win' | 'loss' | 'draw',
    trophyDelta: number
  ): Promise<ProfileRecord> {
    const profile = await this.getProfile(userId);
    const trophies = Math.max(0, profile.trophies + trophyDelta);
    const wins = profile.wins + (outcome === 'win' ? 1 : 0);
    const losses = profile.losses + (outcome === 'loss' ? 1 : 0);
    const draws = profile.draws + (outcome === 'draw' ? 1 : 0);
    const streak = outcome === 'win' ? profile.streak + 1 : 0;
    await this.pool.query(
      `UPDATE profiles SET trophies = $1,
              best_trophies = CASE WHEN best_trophies > $1 THEN best_trophies ELSE $1 END,
              wins = $2, losses = $3, draws = $4, streak = $5
        WHERE user_id = $6`,
      [trophies, wins, losses, draws, streak, userId]
    );
    return {
      ...profile,
      trophies,
      best_trophies: Math.max(profile.best_trophies, trophies),
      wins,
      losses,
      draws,
      streak,
    };
  }

  public async getCardProgress(userId: number): Promise<Record<string, { level: number; copies: number }>> {
    const result = await this.pool.query('SELECT card_id, level, copies FROM card_progress WHERE user_id = $1', [
      userId,
    ]);
    const map: Record<string, { level: number; copies: number }> = {};
    for (const row of result.rows as Row[]) {
      map[String(row.card_id)] = { level: Number(row.level), copies: Number(row.copies) };
    }
    return map;
  }

  public async getClaimedMilestones(userId: number): Promise<number[]> {
    const result = await this.pool.query('SELECT claimed_milestones FROM profiles WHERE user_id = $1', [userId]);
    const row = result.rows[0] as Row | undefined;
    if (!row) return [];
    try {
      const parsed = JSON.parse(String(row.claimed_milestones ?? '[]')) as unknown;
      return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === 'number') : [];
    } catch {
      return [];
    }
  }

  public async saveClaimedMilestones(userId: number, milestones: number[]): Promise<void> {
    await this.pool.query('UPDATE profiles SET claimed_milestones = $1 WHERE user_id = $2', [
      JSON.stringify(milestones),
      userId,
    ]);
  }

  public async saveProfileState(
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
  ): Promise<void> {
    const sql = `UPDATE profiles SET coins = $1, trophies = $2, best_trophies = $3, wins = $4, losses = $5, draws = $6, streak = $7
        WHERE user_id = $8`;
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
      await this.pool.query(sql, params);
    } catch (error) {
      // Older databases predate the coins column; add it and retry once.
      if (!/coins/i.test(error instanceof Error ? error.message : String(error))) throw error;
      await this.pool.query('ALTER TABLE profiles ADD COLUMN coins INTEGER NOT NULL DEFAULT 0');
      await this.pool.query(sql, params);
    }
  }

  private async loadProfileStateOn(
    client: PoolClient,
    userId: number
  ): Promise<{
    state: ProfileState;
    before: Map<CardId, { level: number; copies: number }>;
  }> {
    let profileResult = await client.query('SELECT * FROM profiles WHERE user_id = $1 FOR UPDATE', [userId]);
    let profileRow = profileResult.rows[0] as Row | undefined;
    if (!profileRow) {
      await client.query('INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [userId]);
      profileResult = await client.query('SELECT * FROM profiles WHERE user_id = $1 FOR UPDATE', [userId]);
      profileRow = profileResult.rows[0] as Row | undefined;
    }
    const progressResult = await client.query(
      'SELECT card_id, level, copies FROM card_progress WHERE user_id = $1',
      [userId]
    );
    const progress = new Map<string, { level: number; copies: number }>();
    for (const row of progressResult.rows as Row[]) {
      progress.set(String(row.card_id), { level: Number(row.level), copies: Number(row.copies) });
    }
    const cards = {} as ProfileState['cards'];
    const before = new Map<CardId, { level: number; copies: number }>();
    for (const id of CARD_ORDER) {
      const current = progress.get(id) ?? { level: 1, copies: 0 };
      cards[id] = { ...current };
      before.set(id, { ...current });
    }
    let claimedMilestones: number[] = [];
    try {
      const parsed = JSON.parse(String(profileRow?.claimed_milestones ?? '[]')) as unknown;
      if (Array.isArray(parsed)) {
        claimedMilestones = parsed.filter((value): value is number => typeof value === 'number');
      }
    } catch {
      // corrupted JSON is treated as no claims; it will be overwritten on commit
    }
    return {
      state: {
        coins: Number(profileRow?.coins ?? 0),
        trophies: Number(profileRow?.trophies ?? 0),
        bestTrophies: Number(profileRow?.best_trophies ?? 0),
        wins: Number(profileRow?.wins ?? 0),
        losses: Number(profileRow?.losses ?? 0),
        draws: Number(profileRow?.draws ?? 0),
        streak: Number(profileRow?.streak ?? 0),
        cards,
        claimedMilestones,
      },
      before,
    };
  }

  private async saveProfileStateOn(
    client: PoolClient,
    userId: number,
    state: ProfileState,
    before: Map<CardId, { level: number; copies: number }>
  ): Promise<void> {
    await client.query(
      `UPDATE profiles SET coins = $1, trophies = $2, best_trophies = $3, wins = $4,
            losses = $5, draws = $6, streak = $7, claimed_milestones = $8
        WHERE user_id = $9`,
      [
        state.coins,
        state.trophies,
        state.bestTrophies,
        state.wins,
        state.losses,
        state.draws,
        state.streak,
        JSON.stringify(state.claimedMilestones),
        userId,
      ]
    );
    for (const id of CARD_ORDER) {
      const next = state.cards[id];
      const previous = before.get(id);
      if (!next || (previous && previous.level === next.level && previous.copies === next.copies)) continue;
      await client.query(
        `INSERT INTO card_progress (user_id, card_id, level, copies) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, card_id) DO UPDATE SET level = EXCLUDED.level, copies = EXCLUDED.copies`,
        [userId, id, next.level, next.copies]
      );
    }
  }

  private async profileRecordOn(client: PoolClient, userId: number): Promise<ProfileRecord> {
    const result = await client.query('SELECT * FROM profiles WHERE user_id = $1', [userId]);
    const row = (result.rows[0] ?? {}) as Row;
    return {
      user_id: userId,
      coins: Number(row.coins ?? 0),
      trophies: Number(row.trophies ?? 0),
      best_trophies: Number(row.best_trophies ?? 0),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      draws: Number(row.draws ?? 0),
      streak: Number(row.streak ?? 0),
      level: Number(row.level ?? 1),
    };
  }

  /** Same contract as SqliteStore/Repo.mutateProfile, using a row lock and one transaction. */
  public async mutateProfile<T>(userId: number, mutator: (state: ProfileState) => T): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { state, before } = await this.loadProfileStateOn(client, userId);
      const result = mutator(state);
      await this.saveProfileStateOn(client, userId, state, before);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  public async openChestAtomic(userId: number, chestId: number, now: number): Promise<OpenChestAtomicResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const chestResult = await client.query(
        'SELECT * FROM chests WHERE user_id = $1 AND id = $2 FOR UPDATE',
        [userId, chestId]
      );
      const chestRow = chestResult.rows[0] as Row | undefined;
      if (!chestRow) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'not_found' };
      }
      const chest = this.toChest(chestRow);
      if (chest.openedAt !== null) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_opened' };
      }
      const { state, before } = await this.loadProfileStateOn(client, userId);
      const cards = applyChestRewards(state, chest.rewards);
      await client.query('UPDATE chests SET opened_at = $1 WHERE user_id = $2 AND id = $3', [
        now,
        userId,
        chestId,
      ]);
      await this.saveProfileStateOn(client, userId, state, before);
      const profile = await this.profileRecordOn(client, userId);
      await client.query('COMMIT');
      return {
        ok: true,
        chest: { ...chest, openedAt: now },
        cards,
        profile,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  public async claimDailyChestAtomic(
    userId: number,
    day: string,
    bundle: ChestRewardBundle,
    now: number
  ): Promise<ClaimDailyChestAtomicResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        'SELECT bonus_claimed_at FROM chest_daily WHERE user_id = $1 AND day = $2 FOR UPDATE',
        [userId, day]
      );
      const dailyRow = existing.rows[0] as Row | undefined;
      if (dailyRow?.bonus_claimed_at !== null && dailyRow?.bonus_claimed_at !== undefined) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_claimed' };
      }
      if (dailyRow) {
        await client.query(
          'UPDATE chest_daily SET bonus_claimed_at = $1 WHERE user_id = $2 AND day = $3 AND bonus_claimed_at IS NULL',
          [now, userId, day]
        );
      } else {
        await client.query('INSERT INTO chest_daily (user_id, day, bonus_claimed_at) VALUES ($1, $2, $3)', [
          userId,
          day,
          now,
        ]);
      }
      const { state, before } = await this.loadProfileStateOn(client, userId);
      const cards = applyChestRewards(state, bundle);
      await this.saveProfileStateOn(client, userId, state, before);
      const profile = await this.profileRecordOn(client, userId);
      await client.query('COMMIT');
      return { ok: true, cards, profile };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  public async buyChestAtomic(userId: number, input: BuyChestAtomicInput): Promise<BuyChestAtomicResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { state, before } = await this.loadProfileStateOn(client, userId);
      const purchases = await client.query(
        'SELECT tier FROM chest_shop_purchases WHERE user_id = $1 AND day = $2',
        [userId, input.day]
      );
      if (purchases.rows.some((row) => String((row as Row).tier) === input.tier)) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'already_bought' };
      }
      const slots = await client.query(
        'SELECT slot FROM chests WHERE user_id = $1 AND opened_at IS NULL ORDER BY slot',
        [userId]
      );
      const existingSlots = slots.rows.map((row) => Number((row as Row).slot));
      if (existingSlots.length >= 4) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'slots_full' };
      }
      const used = new Set(existingSlots);
      const slot = [0, 1, 2, 3].find((candidate) => !used.has(candidate));
      if (slot === undefined) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'slots_full' };
      }
      if (state.coins < input.price) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'not_enough_coins' };
      }
      state.coins -= input.price;
      await this.saveProfileStateOn(client, userId, state, before);
      const chestResult = await client.query(
        `INSERT INTO chests (user_id, slot, tier, source, rewards, created_at)
         VALUES ($1, $2, $3, 'shop', $4, $5) RETURNING *`,
        [userId, slot, input.tier, JSON.stringify(input.rewards), input.now]
      );
      await client.query(
        'INSERT INTO chest_shop_purchases (user_id, day, tier, purchased_at) VALUES ($1, $2, $3, $4)',
        [userId, input.day, input.tier, input.now]
      );
      const profile = await this.profileRecordOn(client, userId);
      await client.query('COMMIT');
      return {
        ok: true,
        chest: this.toChest(chestResult.rows[0] as Row),
        coins: state.coins,
        freeSlots: Math.max(0, 4 - existingSlots.length - 1),
        profile,
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  public async saveCardProgress(
    userId: number,
    cards: Record<string, { level: number; copies: number }>
  ): Promise<void> {
    for (const [cardId, progress] of Object.entries(cards)) {
      const result = await this.pool.query(
        'UPDATE card_progress SET level = $1, copies = $2 WHERE user_id = $3 AND card_id = $4',
        [progress.level, progress.copies, userId, cardId]
      );
      if ((result.rowCount ?? 0) === 0) {
        await this.pool.query(
          'INSERT INTO card_progress (user_id, card_id, level, copies) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
          [userId, cardId, progress.level, progress.copies]
        );
      }
    }
  }

  // ---------------------------------------------------------------- decks

  public async listDecks(userId: number): Promise<DeckRecord[]> {
    const result = await this.pool.query(
      'SELECT slot, name, cards, is_main FROM decks WHERE user_id = $1 ORDER BY slot',
      [userId]
    );
    return (result.rows as Row[]).map((row) => ({
      slot: Number(row.slot),
      name: String(row.name),
      cards: JSON.parse(String(row.cards)) as CardId[],
      isMain: Number(row.is_main) === 1,
    }));
  }

  public async saveDeck(userId: number, slot: number, name: string, cards: CardId[]): Promise<DeckRecord> {
    await this.pool.query(
      `INSERT INTO decks (user_id, slot, name, cards, is_main) VALUES ($1, $2, $3, $4, 0)
       ON CONFLICT (user_id, slot) DO UPDATE SET name = EXCLUDED.name, cards = EXCLUDED.cards`,
      [userId, slot, name, JSON.stringify(cards)]
    );
    const decks = await this.listDecks(userId);
    return decks.find((deck) => deck.slot === slot)!;
  }

  public async setMainDeck(userId: number, slot: number): Promise<DeckRecord | null> {
    const decks = await this.listDecks(userId);
    if (!decks.some((deck) => deck.slot === slot)) return null;
    await this.pool.query('UPDATE decks SET is_main = 0 WHERE user_id = $1', [userId]);
    await this.pool.query('UPDATE decks SET is_main = 1 WHERE user_id = $1 AND slot = $2', [userId, slot]);
    const updated = await this.listDecks(userId);
    return updated.find((deck) => deck.isMain) ?? null;
  }

  public async getMainDeck(userId: number): Promise<DeckRecord | null> {
    const decks = await this.listDecks(userId);
    return decks.find((deck) => deck.isMain) ?? decks[0] ?? null;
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

  public async getLeaderboard(limit: number): Promise<LeaderboardRecord[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit) || 50));
    const result = await this.pool.query(
      `SELECT u.id AS user_id, u.nick, u.tag, u.avatar,
              p.trophies, p.wins, p.losses, p.level
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       ORDER BY p.trophies DESC, p.wins DESC, u.id ASC
       LIMIT $1`,
      [safeLimit]
    );
    return (result.rows as Row[]).map((row, index) => this.toLeaderboard(row, index + 1));
  }

  public async getLeaderboardEntry(userId: number): Promise<LeaderboardRecord | null> {
    const result = await this.pool.query(
      `SELECT u.id AS user_id, u.nick, u.tag, u.avatar,
              p.trophies, p.wins, p.losses, p.level
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       WHERE u.id = $1`,
      [userId]
    );
    const row = result.rows[0] as Row | undefined;
    if (!row) return null;
    const trophies = Number(row.trophies ?? 0);
    const wins = Number(row.wins ?? 0);
    const ahead = await this.pool.query(
      `SELECT COUNT(*) AS ahead
       FROM profiles p2
       JOIN users u2 ON u2.id = p2.user_id
       WHERE p2.trophies > $1
          OR (p2.trophies = $2 AND (p2.wins > $3 OR (p2.wins = $4 AND u2.id < $5)))`,
      [trophies, trophies, wins, wins, userId]
    );
    const aheadRow = ahead.rows[0] as Row | undefined;
    return this.toLeaderboard(row, Number(aheadRow?.ahead ?? 0) + 1);
  }

  // -------------------------------------------------------------- friends

  public async listFriends(userId: number): Promise<FriendEntry[]> {
    const accepted = await this.pool.query(
      `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
         LEFT JOIN profiles p ON p.user_id = u.id
        WHERE (f.requester_id = $1 OR f.addressee_id = $1) AND f.status = 'accepted'
        ORDER BY LOWER(u.nick)`,
      [userId]
    );
    const incoming = await this.pool.query(
      `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = f.requester_id
         LEFT JOIN profiles p ON p.user_id = u.id
        WHERE f.addressee_id = $1 AND f.status = 'pending'
        ORDER BY f.created_at DESC`,
      [userId]
    );
    const outgoing = await this.pool.query(
      `SELECT f.id AS friendship_id, u.id AS user_id, u.nick, u.tag, u.avatar, p.trophies
         FROM friendships f
         JOIN users u ON u.id = f.addressee_id
         LEFT JOIN profiles p ON p.user_id = u.id
        WHERE f.requester_id = $1 AND f.status = 'pending'
        ORDER BY f.created_at DESC`,
      [userId]
    );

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

    return [
      ...map(incoming.rows as Row[], 'incoming'),
      ...map(outgoing.rows as Row[], 'outgoing'),
      ...map(accepted.rows as Row[], 'friend'),
    ];
  }

  public async findFriendship(
    a: number,
    b: number
  ): Promise<{ id: number; status: string; requesterId: number } | null> {
    const result = await this.pool.query(
      'SELECT id, status, requester_id FROM friendships WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $3 AND addressee_id = $4)',
      [a, b, b, a]
    );
    const row = result.rows[0] as Row | undefined;
    return row ? { id: Number(row.id), status: String(row.status), requesterId: Number(row.requester_id) } : null;
  }

  public async addFriendByCode(
    userId: number,
    targetId: number,
    now: number
  ): Promise<'added' | 'already' | 'self'> {
    if (userId === targetId) return 'self';
    const existing = await this.findFriendship(userId, targetId);
    if (existing) {
      if (existing.status === 'accepted') return 'already';
      await this.pool.query("UPDATE friendships SET status = 'accepted', updated_at = $1 WHERE id = $2", [
        now,
        existing.id,
      ]);
      return 'added';
    }
    await this.pool.query(
      "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES ($1, $2, 'accepted', $3, $4)",
      [userId, targetId, now, now]
    );
    return 'added';
  }

  public async getShopLotPurchases(userId: number, day: string): Promise<number[]> {
    const result = await this.pool.query('SELECT slot FROM shop_lot_purchases WHERE user_id = $1 AND day = $2', [
      userId,
      day,
    ]);
    return result.rows.map((row) => Number((row as Row).slot));
  }

  public async saveShopLotPurchase(userId: number, day: string, slot: number): Promise<void> {
    await this.pool.query(
      'INSERT INTO shop_lot_purchases (user_id, day, slot) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [userId, day, slot]
    );
  }

  public async getShopClaim(userId: number, day: string): Promise<CardId[] | null> {
    const result = await this.pool.query('SELECT cards FROM shop_claims WHERE user_id = $1 AND day = $2', [
      userId,
      day,
    ]);
    const row = result.rows[0] as Row | undefined;
    if (!row) return null;
    try {
      return JSON.parse(String(row.cards)) as CardId[];
    } catch {
      return [];
    }
  }

  public async saveShopClaim(userId: number, day: string, cards: CardId[], now: number): Promise<void> {
    await this.pool.query(
      'INSERT INTO shop_claims (user_id, day, cards, claimed_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [userId, day, JSON.stringify(cards), now]
    );
  }

  // -------------------------------------------------------------- chests

  private toChest(row: Row): ChestRecord {
    let rewards: ChestRecord['rewards'] = { coins: 0, cards: [] };
    try {
      rewards = JSON.parse(String(row.rewards)) as ChestRecord['rewards'];
    } catch {
      // Keep the chest screen alive even if a row is corrupted.
    }
    return {
      id: Number(row.id),
      userId: Number(row.user_id),
      slot: Number(row.slot),
      tier: String(row.tier) as ChestRecord['tier'],
      source: String(row.source) as ChestRecord['source'],
      rewards,
      createdAt: Number(row.created_at),
      openedAt: row.opened_at === null || row.opened_at === undefined ? null : Number(row.opened_at),
    };
  }

  public async listChests(userId: number): Promise<ChestRecord[]> {
    const result = await this.pool.query(
      'SELECT * FROM chests WHERE user_id = $1 AND opened_at IS NULL ORDER BY slot',
      [userId]
    );
    return result.rows.map((row) => this.toChest(row as Row));
  }

  public async getChest(userId: number, id: number): Promise<ChestRecord | null> {
    const result = await this.pool.query('SELECT * FROM chests WHERE user_id = $1 AND id = $2', [userId, id]);
    const row = result.rows[0] as Row | undefined;
    return row ? this.toChest(row) : null;
  }

  public async createChest(userId: number, input: CreateChestInput): Promise<number> {
    const result = await this.pool.query(
      'INSERT INTO chests (user_id, slot, tier, source, rewards, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [userId, input.slot, input.tier, input.source, JSON.stringify(input.rewards), input.now]
    );
    return Number((result.rows[0] as Row).id);
  }

  public async markChestOpened(userId: number, id: number, now: number): Promise<boolean> {
    const result = await this.pool.query(
      'UPDATE chests SET opened_at = $1 WHERE user_id = $2 AND id = $3 AND opened_at IS NULL',
      [now, userId, id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  public async getChestDaily(userId: number, day: string): Promise<ChestDailyRecord> {
    const result = await this.pool.query(
      'SELECT ranked_wins, drops, bonus_claimed_at FROM chest_daily WHERE user_id = $1 AND day = $2',
      [userId, day]
    );
    const row = result.rows[0] as Row | undefined;
    return {
      rankedWins: Number(row?.ranked_wins ?? 0),
      drops: Number(row?.drops ?? 0),
      bonusClaimedAt:
        row?.bonus_claimed_at === null || row?.bonus_claimed_at === undefined
          ? null
          : Number(row.bonus_claimed_at),
    };
  }

  public async recordChestWin(userId: number, day: string): Promise<number> {
    const result = await this.pool.query(
      `INSERT INTO chest_daily (user_id, day, ranked_wins) VALUES ($1, $2, 1)
       ON CONFLICT (user_id, day) DO UPDATE SET ranked_wins = chest_daily.ranked_wins + 1
       RETURNING ranked_wins`,
      [userId, day]
    );
    return Number((result.rows[0] as Row | undefined)?.ranked_wins ?? 1);
  }

  public async markChestDrop(userId: number, day: string): Promise<void> {
    await this.pool.query('UPDATE chest_daily SET drops = drops + 1 WHERE user_id = $1 AND day = $2', [
      userId,
      day,
    ]);
  }

  public async claimChestBonus(userId: number, day: string, now: number): Promise<boolean> {
    const existing = await this.pool.query(
      'SELECT bonus_claimed_at FROM chest_daily WHERE user_id = $1 AND day = $2',
      [userId, day]
    );
    const row = existing.rows[0] as Row | undefined;
    if (row?.bonus_claimed_at !== null && row?.bonus_claimed_at !== undefined) return false;
    if (row) {
      const updated = await this.pool.query(
        'UPDATE chest_daily SET bonus_claimed_at = $1 WHERE user_id = $2 AND day = $3 AND bonus_claimed_at IS NULL',
        [now, userId, day]
      );
      return (updated.rowCount ?? 0) > 0;
    }
    try {
      await this.pool.query('INSERT INTO chest_daily (user_id, day, bonus_claimed_at) VALUES ($1, $2, $3)', [
        userId,
        day,
        now,
      ]);
      return true;
    } catch (error) {
      // Only a concurrent claim is a normal failure; real DB errors must surface.
      if ((error as { code?: string }).code === '23505') return false;
      throw error;
    }
  }

  public async getChestShopPurchases(userId: number, day: string): Promise<ChestRecord['tier'][]> {
    const result = await this.pool.query(
      'SELECT tier FROM chest_shop_purchases WHERE user_id = $1 AND day = $2',
      [userId, day]
    );
    return result.rows.map((row) => String((row as Row).tier) as ChestRecord['tier']);
  }

  public async saveChestShopPurchase(
    userId: number,
    day: string,
    tier: ChestRecord['tier'],
    now: number
  ): Promise<void> {
    await this.pool.query(
      'INSERT INTO chest_shop_purchases (user_id, day, tier, purchased_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [userId, day, tier, now]
    );
  }

  public async requestFriendship(from: number, to: number, now: number): Promise<{ id: number; autoAccepted: boolean }> {
    const existing = await this.findFriendship(from, to);
    if (existing) {
      if (existing.status === 'pending' && existing.requesterId === to) {
        await this.pool.query("UPDATE friendships SET status = 'accepted', updated_at = $1 WHERE id = $2", [
          now,
          existing.id,
        ]);
        return { id: existing.id, autoAccepted: true };
      }
      if (existing.status === 'declined') {
        await this.pool.query(
          "UPDATE friendships SET status = 'pending', requester_id = $1, addressee_id = $2, updated_at = $3 WHERE id = $4",
          [from, to, now, existing.id]
        );
        return { id: existing.id, autoAccepted: false };
      }
      return { id: existing.id, autoAccepted: existing.status === 'accepted' };
    }
    const result = await this.pool.query(
      "INSERT INTO friendships (requester_id, addressee_id, status, created_at, updated_at) VALUES ($1, $2, 'pending', $3, $4) RETURNING id",
      [from, to, now, now]
    );
    return { id: Number((result.rows[0] as Row).id), autoAccepted: false };
  }

  public async respondFriendship(id: number, userId: number, accept: boolean, now: number): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT id FROM friendships WHERE id = $1 AND addressee_id = $2 AND status = $3',
      [id, userId, 'pending']
    );
    if (!result.rows[0]) return false;
    await this.pool.query('UPDATE friendships SET status = $1, updated_at = $2 WHERE id = $3', [
      accept ? 'accepted' : 'declined',
      now,
      id,
    ]);
    return true;
  }

  public async deleteFriendship(id: number, userId: number): Promise<boolean> {
    const result = await this.pool.query(
      'DELETE FROM friendships WHERE id = $1 AND (requester_id = $2 OR addressee_id = $3)',
      [id, userId, userId]
    );
    return (result.rowCount ?? 0) > 0;
  }

  public async areFriends(a: number, b: number): Promise<boolean> {
    const found = await this.findFriendship(a, b);
    return Boolean(found && found.status === 'accepted');
  }

  // -------------------------------------------------------------- matches

  public async createMatch(input: {
    mode: MatchRecord['mode'];
    ranked: boolean;
    blueId: number | null;
    redId: number | null;
    blueBotLevel?: number | null;
    redBotLevel?: number | null;
    arenaId?: string | null;
    now: number;
  }): Promise<number> {
    const result = await this.pool.query(
      `INSERT INTO matches (mode, ranked, blue_id, red_id, blue_bot_level, red_bot_level, arena_id, started_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        input.mode,
        input.ranked ? 1 : 0,
        input.blueId,
        input.redId,
        input.blueBotLevel ?? null,
        input.redBotLevel ?? null,
        input.arenaId ?? null,
        input.now,
      ]
    );
    return Number((result.rows[0] as Row).id);
  }

  public async finishMatch(
    id: number,
    input: { winner: string; blueCrowns: number; redCrowns: number; duration: number; now: number }
  ): Promise<void> {
    await this.pool.query(
      'UPDATE matches SET winner = $1, blue_crowns = $2, red_crowns = $3, duration = $4, ended_at = $5 WHERE id = $6',
      [input.winner, input.blueCrowns, input.redCrowns, input.duration, input.now, id]
    );
  }

  public async recordCardTelemetry(
    rows: CardTelemetryRow[],
    sample: { day: string; mode: TelemetryMode; matches: number; sideDecks: number },
    now: number
  ): Promise<void> {
    if (rows.length === 0) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const row of rows) {
        await client.query(
          `INSERT INTO card_telemetry
             (card_id, day, mode, matches, wins, losses, draws, plays, elixir, crowns, opponent_crowns, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (card_id, day, mode) DO UPDATE SET
             matches = card_telemetry.matches + EXCLUDED.matches,
             wins = card_telemetry.wins + EXCLUDED.wins,
             losses = card_telemetry.losses + EXCLUDED.losses,
             draws = card_telemetry.draws + EXCLUDED.draws,
             plays = card_telemetry.plays + EXCLUDED.plays,
             elixir = card_telemetry.elixir + EXCLUDED.elixir,
             crowns = card_telemetry.crowns + EXCLUDED.crowns,
             opponent_crowns = card_telemetry.opponent_crowns + EXCLUDED.opponent_crowns,
             updated_at = EXCLUDED.updated_at`,
          [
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
            now,
          ]
        );
      }
      await client.query(
        `INSERT INTO balance_samples (day, mode, matches, side_decks, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (day, mode) DO UPDATE SET
           matches = balance_samples.matches + EXCLUDED.matches,
           side_decks = balance_samples.side_decks + EXCLUDED.side_decks,
           updated_at = EXCLUDED.updated_at`,
        [sample.day, sample.mode, sample.matches, sample.sideDecks, now]
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  public async getCardTelemetryReport(input: {
    mode: TelemetryQueryMode;
    days: number;
    now: number;
  }): Promise<CardTelemetryReport> {
    const days = Math.max(1, Math.min(90, Math.floor(input.days)));
    const since = telemetrySince(input.now, days);
    const params: Array<string | number> = [since];
    let where = 'day >= $1';
    if (input.mode !== 'all') {
      where += ' AND mode = $2';
      params.push(input.mode);
    }
    const rowsResult = await this.pool.query(
      `SELECT card_id, SUM(matches) AS matches, SUM(wins) AS wins, SUM(losses) AS losses,
              SUM(draws) AS draws, SUM(plays) AS plays, SUM(elixir) AS elixir,
              SUM(crowns) AS crowns, SUM(opponent_crowns) AS opponent_crowns
         FROM card_telemetry WHERE ${where} GROUP BY card_id`,
      params
    );
    const sampleResult = await this.pool.query(
      `SELECT COALESCE(SUM(matches), 0) AS matches, COALESCE(SUM(side_decks), 0) AS side_decks
         FROM balance_samples WHERE ${where}`,
      params
    );
    const totals: CardTelemetryTotals[] = (rowsResult.rows as Row[]).map((row) => ({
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
    const sampleRow = sampleResult.rows[0] as Row | undefined;
    const sample: CardTelemetrySample = {
      matches: Number(sampleRow?.matches ?? 0),
      sideDecks: Number(sampleRow?.side_decks ?? 0),
    };
    return buildCardTelemetryReport(totals, sample, input.mode, days, since);
  }

  public async listHistory(userId: number, limit = 30): Promise<Array<Record<string, unknown>>> {
    const result = await this.pool.query(
      `SELECT m.*,
              CASE WHEN m.blue_id = $1 THEN m.red_id ELSE m.blue_id END AS opponent_id,
              CASE WHEN m.blue_id = $1 THEN 'blue' ELSE 'red' END AS my_side
         FROM matches m
        WHERE m.blue_id = $2 OR m.red_id = $3
        ORDER BY m.started_at DESC
        LIMIT $4`,
      [userId, userId, userId, limit]
    );
    return (result.rows as Row[]).map((row) => ({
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

  public async createInvite(
    fromId: number,
    toId: number,
    ttlMs: number,
    now: number,
    friendlyMode: FriendlyMode = 'standard'
  ): Promise<InviteRecord> {
    const expiresAt = now + ttlMs;
    const result = await this.pool.query(
      "INSERT INTO invites (from_id, to_id, status, friendly_mode, expires_at, created_at) VALUES ($1, $2, 'pending', $3, $4, $5) RETURNING id",
      [fromId, toId, friendlyMode, expiresAt, now]
    );
    return {
      id: Number((result.rows[0] as Row).id),
      fromId,
      toId,
      status: 'pending',
      matchId: null,
      expiresAt,
      friendlyMode,
    };
  }

  public async getInvite(id: number): Promise<InviteRecord | null> {
    const result = await this.pool.query('SELECT * FROM invites WHERE id = $1', [id]);
    const row = result.rows[0] as Row | undefined;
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

  public async respondInvite(id: number, userId: number, accept: boolean, now: number): Promise<InviteRecord | null> {
    const result = await this.pool.query(
      "UPDATE invites SET status = $1 WHERE id = $2 AND to_id = $3 AND status = 'pending' AND expires_at > $4 RETURNING *",
      [accept ? 'accepted' : 'declined', id, userId, now]
    );
    if (!result.rows[0]) {
      await this.pool.query(
        "UPDATE invites SET status = 'expired' WHERE id = $1 AND to_id = $2 AND status = 'pending' AND expires_at <= $3",
        [id, userId, now]
      );
      return null;
    }
    const row = result.rows[0] as Row;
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

  public async expireInvites(now: number): Promise<number> {
    const result = await this.pool.query("UPDATE invites SET status = 'expired' WHERE status = 'pending' AND expires_at <= $1", [
      now,
    ]);
    return result.rowCount ?? 0;
  }

  public async pendingInvitesFor(userId: number, now: number): Promise<InviteRecord[]> {
    const result = await this.pool.query(
      "SELECT * FROM invites WHERE to_id = $1 AND status = 'pending' AND expires_at > $2",
      [userId, now]
    );
    return (result.rows as Row[]).map((row) => ({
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
