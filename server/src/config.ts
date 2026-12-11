export interface ServerConfig {
  port: number;
  host: string;
  dbPath: string;
  authSecret: string;
  tokenTtlMs: number;
  /** How long a player waits in the queue before the bot fallback fires. */
  matchWindowMs: number;
  /** Lifetime of a friendly-battle invite banner. */
  inviteTtlMs: number;
  /** How long a disconnected player may rejoin before forfeiting. */
  reconnectGraceMs: number;
  /** Directory with the built single-file client (served when it exists). */
  staticDir: string;
  /** PostgreSQL connection string. When set, PostgreSQL is used instead of SQLite. */
  databaseUrl?: string;
  /** Direct (session-mode) connection used only for schema creation. */
  directUrl?: string;
  queueTickMs: number;
  rng: () => number;
  now: () => number;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const env = process.env;
  const num = (value: string | undefined, fallback: number): number => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };

  return {
    port: num(env.PORT, 8787),
    // Empty values from hosting panels must behave like "not set"
    host: env.HOST?.trim() || '0.0.0.0',
    dbPath: env.DB_PATH?.trim() || 'server/data/arena.db',
    authSecret: env.AUTH_SECRET?.trim() || 'dev-secret-change-me',
    tokenTtlMs: num(env.TOKEN_TTL_MS, 1000 * 60 * 60 * 24 * 30),
    matchWindowMs: num(env.MATCH_WINDOW_MS, 10_000),
    inviteTtlMs: num(env.INVITE_TTL_MS, 30_000),
    reconnectGraceMs: num(env.RECONNECT_GRACE_MS, 25_000),
    staticDir: env.STATIC_DIR?.trim() || 'dist',
    databaseUrl: env.DATABASE_URL?.trim() || undefined,
    directUrl: env.DIRECT_URL?.trim() || undefined,
    queueTickMs: num(env.QUEUE_TICK_MS, 250),
    rng: Math.random,
    now: Date.now,
    ...overrides,
  };
}
