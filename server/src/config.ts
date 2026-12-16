import { randomBytes, randomInt } from 'node:crypto';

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
  /** Browser origins allowed to call the API cross-origin. */
  corsOrigins: string[];
  /** Set to true behind a trusted reverse proxy that writes X-Forwarded-For. */
  trustProxy: boolean;
  /** Disable API/WS throttling only for local tests. */
  rateLimitEnabled: boolean;
  /** Shared secret for the built-in admin API (x-admin-key header). */
  adminSecret?: string;
  /** Require e-mail confirmation for new accounts. */
  emailVerificationEnabled: boolean;
  /** Yandex mailbox + app password (preferred SMTP provider). */
  yandexUser?: string;
  yandexPass?: string;
  /** Personal Gmail account used as SMTP sender (App Password, not account password). */
  gmailUser?: string;
  gmailPass?: string;
  mailFrom?: string;
  /** Optional overrides for non-Gmail SMTP providers. */
  smtpHost?: string;
  smtpPort: number;
  smtpSecure: boolean;
  /** NotiSend HTTPS API key (works on Render where SMTP ports are blocked). */
  notisendApiKey?: string;
  /** Optional sender override, e.g. "Trash Manal <Abdulla-000@yandex.ru>". */
  notisendFrom?: string;
  /** Optional alternate API base (e.g. api-reserve.msndr.net for RU restrictions). */
  notisendApiUrl?: string;
  /** Brevo HTTPS API key; preferred when SMTP ports are blocked by the host. */
  brevoApiKey?: string;
  verificationTtlMs: number;
  verificationResendMs: number;
  queueTickMs: number;
  rng: () => number;
  now: () => number;
}

/** Known production clients; additional origins can be supplied via CORS_ORIGINS. */
const DEFAULT_CORS_ORIGINS = [
  'https://trashmanal.ru',
  'https://www.trashmanal.ru',
  'https://clash-of-trash.onrender.com',
  'https://proffessor2008.github.io',
  // Capacitor WebView (Android uses https://localhost, iOS capacitor://localhost)
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

const CAPACITOR_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];

function parseOrigins(value: string | undefined): string[] {
  const configured = value
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (configured && configured.length > 0) {
    // Native Capacitor WebViews must work even when CORS_ORIGINS is overridden.
    return Array.from(new Set([...configured, ...CAPACITOR_ORIGINS]));
  }
  return [...DEFAULT_CORS_ORIGINS];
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
    // Never use a public constant. In production index.ts refuses to start
    // without an explicit AUTH_SECRET; dev gets an ephemeral random secret.
    authSecret: env.AUTH_SECRET?.trim() || randomBytes(32).toString('hex'),
    tokenTtlMs: num(env.TOKEN_TTL_MS, 1000 * 60 * 60 * 24 * 30),
    matchWindowMs: num(env.MATCH_WINDOW_MS, 10_000),
    inviteTtlMs: num(env.INVITE_TTL_MS, 30_000),
    reconnectGraceMs: num(env.RECONNECT_GRACE_MS, 25_000),
    staticDir: env.STATIC_DIR?.trim() || 'dist',
    databaseUrl: env.DATABASE_URL?.trim() || undefined,
    directUrl: env.DIRECT_URL?.trim() || undefined,
    corsOrigins: parseOrigins(env.CORS_ORIGINS),
    trustProxy: env.TRUST_PROXY === '1' || env.RENDER === 'true',
    rateLimitEnabled: env.RATE_LIMIT_ENABLED !== '0',
    adminSecret: env.ADMIN_SECRET?.trim() || undefined,
    emailVerificationEnabled: env.EMAIL_VERIFICATION !== '0',
    yandexUser: env.YANDEX_USER?.trim() || undefined,
    yandexPass: env.YANDEX_PASS?.replace(/\s+/g, '') || undefined,
    gmailUser: env.GMAIL_USER?.trim() || env.SMTP_USER?.trim() || undefined,
    gmailPass: env.GMAIL_PASS?.replace(/\s+/g, '') || env.SMTP_PASS?.replace(/\s+/g, '') || undefined,
    mailFrom: env.MAIL_FROM?.trim() || undefined,
    smtpHost: env.SMTP_HOST?.trim() || undefined,
    smtpPort: num(env.SMTP_PORT, 465),
    smtpSecure:
      env.SMTP_SECURE !== undefined
        ? env.SMTP_SECURE !== '0'
        : num(env.SMTP_PORT, 465) !== 587,
    notisendApiKey: env.NOTISEND_API_KEY?.trim() || undefined,
    notisendFrom: env.NOTISEND_FROM?.trim() || undefined,
    notisendApiUrl: env.NOTISEND_API_URL?.trim() || undefined,
    brevoApiKey: env.BREVO_API_KEY?.trim() || undefined,
    verificationTtlMs: num(env.VERIFY_TTL_MS, 15 * 60_000),
    verificationResendMs: num(env.VERIFY_RESEND_MS, 60_000),
    queueTickMs: num(env.QUEUE_TICK_MS, 250),
    // Cryptographically strong default for loot boxes, bot decks and drafts.
    rng: () => randomInt(0, 0x1_0000_0000) / 0x1_0000_0000,
    now: Date.now,
    ...overrides,
  };
}
