import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { HttpError, json, type Router } from './http';
import type { DataStore as Repo } from './store';
import type { ServerConfig } from './config';
import type { RealtimeNotifier } from './api';
import { ADMIN_TABLES, type AdminPlayerPatch, type AdminTableName } from './adminTypes';
import { RateLimiter, clientIp } from './rateLimit';
import { rememberTokenVersion } from './sessionVersion';

function constantTimeEqual(provided: string, expected: string): boolean {
  // Hashing first equalises lengths and avoids timing leaks through Buffer length.
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

function headerValue(req: IncomingMessage, name: string): string {
  const raw = req.headers[name];
  if (Array.isArray(raw)) return raw[0] ?? '';
  return typeof raw === 'string' ? raw : '';
}

function parsePositiveInt(value: string | null, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(parsed)));
}

function playerId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'invalid_player_id', 'Некорректный ID игрока');
  }
  return id;
}

function parsePatch(input: Record<string, unknown>): AdminPlayerPatch {
  const allowed = new Set(['coins', 'trophies', 'emailVerified', 'banned', 'banReason']);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) throw new HttpError(400, 'unknown_field', `Неизвестное поле: ${key}`);
  }
  const patch: AdminPlayerPatch = {};
  if ('coins' in input) {
    const coins = input.coins;
    if (typeof coins !== 'number' || !Number.isInteger(coins) || coins < 0 || coins > 1_000_000_000_000) {
      throw new HttpError(400, 'invalid_coins', 'Баланс: целое число от 0 до 1 000 000 000 000');
    }
    patch.coins = coins;
  }
  if ('trophies' in input) {
    const trophies = input.trophies;
    if (typeof trophies !== 'number' || !Number.isInteger(trophies) || trophies < 0 || trophies > 1_000_000_000) {
      throw new HttpError(400, 'invalid_trophies', 'Кубки: целое число от 0 до 1 000 000 000');
    }
    patch.trophies = trophies;
  }
  if ('emailVerified' in input) {
    if (typeof input.emailVerified !== 'boolean') {
      throw new HttpError(400, 'invalid_email_verified', 'emailVerified должен быть true/false');
    }
    patch.emailVerified = input.emailVerified;
  }
  if ('banned' in input) {
    if (typeof input.banned !== 'boolean') {
      throw new HttpError(400, 'invalid_banned', 'banned должен быть true/false');
    }
    patch.banned = input.banned;
    if (input.banned) {
      const reason = typeof input.banReason === 'string' ? input.banReason.trim() : '';
      if (!reason || reason.length > 500) {
        throw new HttpError(400, 'ban_reason_required', 'Укажите причину бана (1–500 символов)');
      }
      patch.banReason = reason;
    } else {
      if ('banReason' in input && input.banReason !== null && typeof input.banReason !== 'string') {
        throw new HttpError(400, 'invalid_ban_reason', 'Некорректная причина бана');
      }
      patch.banReason = '';
    }
  } else if ('banReason' in input) {
    throw new HttpError(400, 'ban_reason_without_ban', 'Причина бана указывается вместе с banned=true');
  }
  if (
    patch.coins === undefined &&
    patch.trophies === undefined &&
    patch.emailVerified === undefined &&
    patch.banned === undefined
  ) {
    throw new HttpError(400, 'empty_patch', 'Нет полей для изменения');
  }
  return patch;
}

/** Admin API, mounted on the same native node:http Router as the game API. */
export function registerAdmin(
  router: Router,
  repo: Repo,
  config: ServerConfig,
  notifier: RealtimeNotifier
): void {
  const limiter = new RateLimiter(config.now);
  const enforce = (key: string, max: number, windowMs: number): void => {
    if (config.rateLimitEnabled && !limiter.consume(key, max, windowMs)) {
      throw new HttpError(429, 'rate_limited', 'Слишком много запросов. Попробуйте позже.');
    }
  };

  const guard = (req: IncomingMessage): void => {
    const ip = clientIp(req, config.trustProxy);
    enforce(`admin:ip:${ip}`, 120, 60_000);
    const expected = config.adminSecret?.trim() ?? '';
    if (!expected) {
      throw new HttpError(503, 'admin_disabled', 'Админ-панель отключена: ADMIN_SECRET не задан');
    }
    const provided = headerValue(req, 'x-admin-key');
    if (!constantTimeEqual(provided, expected)) {
      enforce(`admin_fail:ip:${ip}`, 10, 10 * 60_000);
      throw new HttpError(401, 'invalid_admin_key', 'Неверный ключ администратора');
    }
  };

  router.add('GET', '/api/admin/stats', async ({ req, res }) => {
    guard(req);
    const [db, runtime] = await Promise.all([
      repo.getAdminDatabaseStats(config.now()),
      Promise.resolve(notifier.adminStats()),
    ]);
    json(res, 200, {
      totalPlayers: db.totalPlayers,
      newPlayers24h: db.newPlayers24h,
      activeBattles: runtime.activeBattles,
      onlineUsers: runtime.onlineUsers,
      onlineSockets: runtime.onlineSockets,
      activeDrafts: runtime.activeDrafts,
      now: config.now(),
    });
  });

  router.add('GET', '/api/admin/players', async ({ req, res, url }) => {
    guard(req);
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
    const page = parsePositiveInt(url.searchParams.get('page'), 1, 1, 100_000);
    const limit = parsePositiveInt(url.searchParams.get('limit'), 25, 1, 100);
    const result = await repo.searchAdminPlayers(q, limit, (page - 1) * limit);
    json(res, 200, { players: result.players, total: result.total, page, limit });
  });

  router.add('GET', '/api/admin/players/:id', async ({ req, res, params }) => {
    guard(req);
    const player = await repo.getAdminPlayer(playerId(params.id));
    if (!player) throw new HttpError(404, 'player_not_found', 'Игрок не найден');
    json(res, 200, { player });
  });

  router.add('PATCH', '/api/admin/players/:id', async ({ req, res, params, body }) => {
    guard(req);
    const id = playerId(params.id);
    const input = (body ?? {}) as Record<string, unknown>;
    const patch = parsePatch(input);
    const before = await repo.getAdminPlayer(id);
    if (!before) throw new HttpError(404, 'player_not_found', 'Игрок не найден');
    const player = await repo.updateAdminPlayer(id, patch, config.now());
    if (!player) throw new HttpError(404, 'player_not_found', 'Игрок не найден');

    if (patch.banned === true) {
      // Revoke all existing sessions immediately and close live WebSockets.
      const version = await repo.bumpTokenVersion(id);
      rememberTokenVersion(id, version);
      notifier.closeUserSockets(id);
      console.info(`[admin] banned player ${id}`);
    } else if (patch.banned === false && before.banned) {
      console.info(`[admin] unbanned player ${id}`);
    }
    json(res, 200, { player });
  });

  router.add('GET', '/api/admin/tables', async ({ req, res }) => {
    guard(req);
    json(res, 200, {
      tables: Object.entries(ADMIN_TABLES).map(([name, spec]) => ({
        name,
        columns: spec.columns,
      })),
    });
  });

  router.add('GET', '/api/admin/tables/:table', async ({ req, res, params, url }) => {
    guard(req);
    const table = params.table as AdminTableName;
    if (!Object.prototype.hasOwnProperty.call(ADMIN_TABLES, table)) {
      throw new HttpError(404, 'table_not_found', 'Таблица не найдена');
    }
    const limit = parsePositiveInt(url.searchParams.get('limit'), 25, 1, 200);
    const offset = parsePositiveInt(url.searchParams.get('offset'), 0, 0, 10_000_000);
    const rows = await repo.listAdminTableRows(table, limit, offset);
    json(res, 200, {
      table,
      columns: ADMIN_TABLES[table].columns,
      rows,
      limit,
      offset,
    });
  });
}
