import type { IncomingMessage } from 'node:http';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { friendCodeFor, hashPassword, issueToken, userIdFromFriendCode, verifyPassword } from './auth';
import { getLastMailFailure, type Mailer } from './mailer';
import type { FriendEntry, DeckRecord, PublicUserRecord } from './db';
import type { DataStore as Repo } from './store';
import type { ServerConfig } from './config';
import { HttpError, json, type Router } from './http';
import { loadProfileState } from './rewards';
import { dailyOffer, lotPrice, moscowDay, nextMoscowMidnight, paidDailyOffer } from './daily';
import { buyShopChest, claimDailyChest, openChest, publicChest } from './chests';
import { CHEST_SHOP_PRICES, CHEST_TIER_LIST, type ChestTier } from '../../src/game/chests';
import { DEFAULT_BLUE_DECK, isCardId, isValidDeck } from '../../src/game/constants';
import { applyCardUpgrade, claimArenaMilestone } from '../../src/game/progression';
import { RateLimiter, clientIp } from './rateLimit';
import { userLocks } from './locks';
import { getTokenVersion, rememberTokenVersion } from './sessionVersion';
import type { CardId } from '../../src/game/types';
import type { AdminRuntimeStats } from './adminTypes';

// A real scrypt hash used for unknown e-mails so login timing does not reveal
// whether an account exists.
const DUMMY_HASH =
  'scrypt$fecf895b2f91851d74f921f0fdb642da$e32aaf0f1a752ec992dc8194b5f82c4a3407e009cfc0c7f94e9da52ff6e75412f38fbf8b7e3da83c042d025b9e61375fdc8aef2062dc78dfa32e5054d1da5b7a';

/** Positive safe integer from a path/body value; null for NaN/Infinity/overflow. */
function entityId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= Number.MAX_SAFE_INTEGER ? parsed : null;
}
import type { TelemetryQueryMode } from './telemetry';
import {
  normalizeCosmetics,
  normalizeDeck,
  normalizeDeckName,
  normalizeEmail,
  normalizeNick,
  normalizePassword,
} from './validation';


export type PresenceStatus = 'online' | 'in_battle' | 'offline';

export interface RealtimeNotifier {
  isOnline(userId: number): boolean;
  statusOf(userId: number): PresenceStatus;
  notifyUser(userId: number, message: unknown): void;
  issueWsTicket(userId: number, role: 'lobby' | 'game'): { ticket: string; expiresAt: number };
  closeUserSockets(userId: number): void;
  adminStats(): AdminRuntimeStats;
}

export interface PublicUser {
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

function publicUserFromRecord(user: PublicUserRecord): PublicUser {
  return {
    id: user.id,
    nick: user.nick,
    tag: user.tag,
    avatar: user.avatar,
    banner: user.banner,
    trophies: user.trophies,
    level: user.level,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
  };
}

async function publicUser(repo: Repo, userId: number): Promise<PublicUser | null> {
  const [user] = await repo.getPublicUsers([userId]);
  return user ? publicUserFromRecord(user) : null;
}

async function sessionPayload(repo: Repo, config: ServerConfig, userId: number) {
  // All reads are independent: run them in one round-trip window instead of
  // six sequential awaits (login / restore-session latency).
  const [users, profile, decks, cards, claimedMilestones, tokenVersion] = await Promise.all([
    repo.getPublicUsers([userId]),
    repo.getProfile(userId),
    repo.listDecks(userId),
    repo.getCardProgress(userId),
    repo.getClaimedMilestones(userId),
    getTokenVersion(repo, userId),
  ]);
  const user = users[0];
  if (!user) throw new HttpError(404, 'user_not_found', 'Игрок не найден');
  return {
    token: issueToken(userId, config.authSecret, config.tokenTtlMs, config.now(), tokenVersion),
    user,
    profile,
    decks,
    cards,
    claimedMilestones,
  };
}

function verificationHash(userId: number, code: string, secret: string): string {
  return createHmac('sha256', secret).update(`${userId}:${code}`).digest('hex');
}

function sameVerificationHash(stored: string, actual: string): boolean {
  if (!stored || stored.length !== actual.length) return false;
  try {
    return timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(actual, 'hex'));
  } catch {
    return false;
  }
}

export function registerApi(
  router: Router,
  repo: Repo,
  config: ServerConfig,
  notifier: RealtimeNotifier,
  mailer: Mailer | null
): void {
  const limiter = new RateLimiter(config.now);
  const enforce = (key: string, max: number, windowMs: number): void => {
    if (config.rateLimitEnabled && !limiter.consume(key, max, windowMs)) {
      throw new HttpError(429, 'rate_limited', 'Слишком много запросов. Попробуйте позже.');
    }
  };
  const enforceIp = (req: IncomingMessage, bucket: string, max: number, windowMs: number): void => {
    enforce(`${bucket}:ip:${clientIp(req, config.trustProxy)}`, max, windowMs);
  };
  const enforceUser = (userId: number, bucket: string, max: number, windowMs: number): void => {
    enforce(`${bucket}:user:${userId}`, max, windowMs);
  };

  const issueVerificationCode = async (user: { id: number; email: string; nick: string }): Promise<void> => {
    if (!mailer) {
      throw new HttpError(503, 'mail_unavailable', 'Отправка писем временно не настроена');
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const now = config.now();
    await repo.saveVerificationCode(
      user.id,
      verificationHash(user.id, code, config.authSecret),
      now + config.verificationTtlMs,
      now
    );
    try {
      await mailer.sendVerificationCode({ to: user.email, code, nick: user.nick });
    } catch (error) {
      console.error('[mail] failed to send verification code', error);
      throw new HttpError(503, 'email_send_failed', 'Не удалось отправить письмо. Попробуйте ещё раз.');
    }
  };

  // ------------------------------------------------------------- auth

  router.add('POST', '/api/auth/register', async ({ req, res, body }) => {
    enforceIp(req, 'register', 20, 10 * 60_000);
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    const nick = normalizeNick(input.nick);
    const password = normalizePassword(input.password);
    if (!email) throw new HttpError(400, 'invalid_email', 'Некорректный e-mail');
    if (!nick) throw new HttpError(400, 'invalid_nick', 'Ник: 3–16 символов, буквы/цифры/_-');
    if (!password) throw new HttpError(400, 'weak_password', 'Пароль от 6 символов');
    const existing = await repo.findUserByEmail(email);
    if (existing) {
      // Allow an unverified account to request a fresh code with the right password.
      const samePassword = await verifyPassword(password, existing.pass_hash);
      if (existing.banned_at > 0) {
        if (!samePassword) throw new HttpError(409, 'email_taken', 'Этот e-mail уже занят');
        throw new HttpError(
          403,
          'account_banned',
          existing.ban_reason ? `Аккаунт заблокирован: ${existing.ban_reason}` : 'Аккаунт заблокирован'
        );
      }
      if (existing.email_verified === 1 || !samePassword) {
        throw new HttpError(409, 'email_taken', 'Этот e-mail уже занят');
      }
      if (!config.emailVerificationEnabled) {
        await repo.markEmailVerified(existing.id);
        json(res, 201, await sessionPayload(repo, config, existing.id));
        return;
      }
      await issueVerificationCode(existing);
      json(res, 201, { verificationRequired: true, email });
      return;
    }

    let user;
    try {
      user = await repo.createUser(email, await hashPassword(password), nick, config.now());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/users_email_key|users\.email|UNIQUE constraint failed: users\.email/i.test(message)) {
        throw new HttpError(409, 'email_taken', 'Этот e-mail уже занят');
      }
      throw error;
    }
    if (!config.emailVerificationEnabled) {
      await repo.markEmailVerified(user.id);
      json(res, 201, await sessionPayload(repo, config, user.id));
      return;
    }
    await issueVerificationCode(user);
    json(res, 201, { verificationRequired: true, email });
  });

  router.add('POST', '/api/auth/login', async ({ req, res, body }) => {
    enforceIp(req, 'login', 30, 60_000);
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    const password = typeof input.password === 'string' ? input.password : '';
    if (!email || !password) throw new HttpError(400, 'invalid_credentials', 'Укажите e-mail и пароль');
    enforce(`login:email:${email}`, 10, 60_000);

    const user = await repo.findUserByEmail(email);
    const valid = await verifyPassword(password, user ? user.pass_hash : DUMMY_HASH);
    if (!user || !valid) {
      throw new HttpError(401, 'invalid_credentials', 'Неверный e-mail или пароль');
    }
    if (user.banned_at > 0) {
      throw new HttpError(
        403,
        'account_banned',
        user.ban_reason ? `Аккаунт заблокирован: ${user.ban_reason}` : 'Аккаунт заблокирован'
      );
    }
    if (config.emailVerificationEnabled && user.email_verified !== 1) {
      throw new HttpError(403, 'email_not_verified', 'Подтвердите e-mail: введите код из письма');
    }
    if (user.email_verified !== 1) await repo.markEmailVerified(user.id);
    json(res, 200, await sessionPayload(repo, config, user.id));
  });

  router.add('POST', '/api/auth/verify', async ({ req, res, body }) => {
    enforceIp(req, 'verify', 30, 10 * 60_000);
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    const code = String(input.code ?? '').replace(/\s+/g, '');
    if (!email) throw new HttpError(400, 'invalid_email', 'Некорректный e-mail');
    if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'invalid_code', 'Введите 6-значный код из письма');
    enforce(`verify:email:${email}`, 12, 10 * 60_000);

    const user = await repo.findUserByEmail(email);
    if (!user) throw new HttpError(400, 'invalid_code', 'Неверный код');
    if (user.banned_at > 0) {
      throw new HttpError(403, 'account_banned', 'Аккаунт заблокирован');
    }
    if (user.email_verified === 1) {
      // Never mint a session from an email alone: a verified account must sign in.
      throw new HttpError(409, 'already_verified', 'Почта уже подтверждена. Войдите в аккаунт.');
    }
    const now = config.now();
    if (!user.verify_code_hash || user.verify_expires_at <= now) {
      throw new HttpError(400, 'code_expired', 'Код истёк. Запросите новый.');
    }
    if (user.verify_attempts >= 5) {
      throw new HttpError(429, 'too_many_attempts', 'Слишком много попыток. Запросите новый код.');
    }
    const actual = verificationHash(user.id, code, config.authSecret);
    if (!sameVerificationHash(user.verify_code_hash, actual)) {
      await repo.incrementVerificationAttempts(user.id);
      throw new HttpError(400, 'invalid_code', 'Неверный код');
    }
    await repo.markEmailVerified(user.id);
    json(res, 200, await sessionPayload(repo, config, user.id));
  });

  router.add('POST', '/api/auth/resend', async ({ req, res, body }) => {
    enforceIp(req, 'resend', 15, 10 * 60_000);
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    if (!email) throw new HttpError(400, 'invalid_email', 'Некорректный e-mail');
    enforce(`resend:email:${email}`, 8, 10 * 60_000);
    const user = await repo.findUserByEmail(email);
    if (!user || user.email_verified === 1 || user.banned_at > 0) {
      // Do not reveal whether an account exists.
      json(res, 200, { ok: true });
      return;
    }
    if (!config.emailVerificationEnabled) {
      await repo.markEmailVerified(user.id);
      json(res, 200, { ok: true });
      return;
    }
    const now = config.now();
    if (user.verify_sent_at && now - user.verify_sent_at < config.verificationResendMs) {
      const wait = Math.ceil((config.verificationResendMs - (now - user.verify_sent_at)) / 1000);
      throw new HttpError(429, 'resend_too_soon', `Код уже отправлен. Повторите через ${wait} с`);
    }
    await issueVerificationCode(user);
    json(res, 200, { ok: true, email });
  });

  router.add(
    'POST',
    '/api/auth/logout',
    async ({ res, userId }) => {
      enforceUser(userId!, 'logout', 20, 60_000);
      const version = await repo.bumpTokenVersion(userId!);
      rememberTokenVersion(userId!, version);
      notifier.closeUserSockets(userId!);
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  // ------------------------------------------------------------- me

  router.add(
    'POST',
    '/api/ws-ticket',
    async ({ res, body, userId }) => {
      enforceUser(userId!, 'ws_ticket', 60, 60_000);
      const role = (body as Record<string, unknown> | undefined)?.role === 'lobby' ? 'lobby' : 'game';
      json(res, 200, notifier.issueWsTicket(userId!, role));
    },
    { auth: true }
  );

  router.add(
    'GET',
    '/api/me',
    async ({ res, userId }) => {
      json(res, 200, await sessionPayload(repo, config, userId!));
    },
    { auth: true }
  );

  router.add(
    'PATCH',
    '/api/me',
    async ({ res, body, userId }) => {
      const input = (body ?? {}) as Record<string, unknown>;
      if (input.nick !== undefined) {
        const nick = normalizeNick(input.nick);
        if (!nick) throw new HttpError(400, 'invalid_nick', 'Ник: 3–16 символов');
        await repo.updateNick(userId!, nick);
      }
      const avatar = normalizeCosmetics(input.avatar, 128);
      const banner = normalizeCosmetics(input.banner, 64);
      if (avatar !== null || banner !== null) await repo.updateCosmetics(userId!, avatar, banner);
      json(res, 200, await sessionPayload(repo, config, userId!));
    },
    { auth: true }
  );

  // ------------------------------------------------------------- decks

  router.add(
    'PUT',
    '/api/decks/:slot',
    async ({ res, body, params, userId }) => {
      const slot = Number(params.slot);
      if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
        throw new HttpError(400, 'invalid_slot', 'Слот колоды: 0–2');
      }
      const input = (body ?? {}) as Record<string, unknown>;
      const cards = normalizeDeck(input.cards);
      if (!cards) throw new HttpError(400, 'invalid_deck', 'Колода: ровно 8 уникальных карт');
      const deck = await repo.saveDeck(userId!, slot, normalizeDeckName(input.name), cards);
      json(res, 200, { deck });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/decks/:slot/main',
    async ({ res, params, userId }) => {
      const slot = Number(params.slot);
      const deck = await repo.setMainDeck(userId!, slot);
      if (!deck) throw new HttpError(404, 'deck_not_found', 'Колода не найдена');
      json(res, 200, { mainDeck: deck, decks: await repo.listDecks(userId!) });
    },
    { auth: true }
  );

  // ----------------------------------------------------------- friends

  const serializeFriend = (entry: FriendEntry) => ({
    ...entry,
    online: notifier.isOnline(entry.userId),
    presence: notifier.statusOf(entry.userId),
  });

  router.add(
    'GET',
    '/api/friends',
    async ({ res, userId }) => {
      const all = await repo.listFriends(userId!);
      json(res, 200, {
        friends: all.filter((entry) => entry.status === 'friend').map(serializeFriend),
        incoming: all.filter((entry) => entry.status === 'incoming').map(serializeFriend),
        outgoing: all.filter((entry) => entry.status === 'outgoing').map(serializeFriend),
      });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/friends/request',
    async ({ res, body, userId }) => {
      const input = (body ?? {}) as Record<string, unknown>;
      const targetId = entityId(input.userId);
      if (targetId === null) throw new HttpError(400, 'invalid_user', 'Укажите игрока');
      if (targetId === userId) throw new HttpError(400, 'self_request', 'Нельзя добавить себя');
      if (!(await repo.findUserById(targetId))) throw new HttpError(404, 'user_not_found', 'Игрок не найден');

      const result = await repo.requestFriendship(userId!, targetId, config.now());
      const me = await publicUser(repo, userId!);
      if (result.autoAccepted) {
        notifier.notifyUser(targetId, { t: 'friends.accepted', user: me });
        notifier.notifyUser(userId!, { t: 'friends.accepted', user: await publicUser(repo, targetId) });
      } else if (!(await repo.areFriends(userId!, targetId))) {
        notifier.notifyUser(targetId, { t: 'friends.request', user: me, friendshipId: result.id });
      }
      json(res, 200, { friendshipId: result.id, autoAccepted: result.autoAccepted });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/friends/:id/accept',
    async ({ res, params, userId }) => {
      const id = entityId(params.id);
      if (id === null) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      const ok = await repo.respondFriendship(id, userId!, true, config.now());
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      const friends = await repo.listFriends(userId!);
      const accepted = friends.find((entry) => entry.friendshipId === id);
      if (accepted) {
        notifier.notifyUser(accepted.userId, { t: 'friends.accepted', user: await publicUser(repo, userId!) });
      }
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/friends/:id/decline',
    async ({ res, params, userId }) => {
      const id = entityId(params.id);
      if (id === null) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      const ok = await repo.respondFriendship(id, userId!, false, config.now());
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'DELETE',
    '/api/friends/requests/:id',
    async ({ res, params, userId }) => {
      const id = entityId(params.id);
      const ok = id !== null && (await repo.deleteFriendship(id, userId!));
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'DELETE',
    '/api/friends/:id',
    async ({ res, params, userId }) => {
      const id = entityId(params.id);
      const ok = id !== null && (await repo.deleteFriendship(id, userId!));
      if (!ok) throw new HttpError(404, 'friend_not_found', 'Друг не найден');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'GET',
    '/api/friends/code',
    async ({ res, userId }) => {
      json(res, 200, { code: friendCodeFor(userId!, config.authSecret) });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/friends/claim',
    async ({ res, body, userId }) => {
      enforceUser(userId!, 'friend_claim', 30, 60_000);
      const input = (body ?? {}) as Record<string, unknown>;
      const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
      const targetId = userIdFromFriendCode(code, config.authSecret);
      if (targetId === null) {
        throw new HttpError(400, 'invalid_code', 'Некорректный код дружбы');
      }
      const target = await repo.findUserById(targetId);
      if (!target) throw new HttpError(404, 'code_not_found', 'Игрок с таким кодом не найден');
      const result = await repo.addFriendByCode(userId!, target.id, config.now());
      if (result === 'self') throw new HttpError(400, 'self_request', 'Это ваш собственный код');
      if (result === 'added') {
        notifier.notifyUser(target.id, { t: 'friends.accepted', user: await publicUser(repo, userId!) });
        notifier.notifyUser(userId!, { t: 'friends.accepted', user: await publicUser(repo, target.id) });
      }
      json(res, 200, { status: result, friend: await publicUser(repo, target.id) });
    },
    { auth: true }
  );

  // Card upgrades and arena milestones are settled by the server. The client
  // may not send absolute copies/levels/coins: those are derived from the
  // server-owned profile, exactly like rewards from matches and chests.
  router.add(
    'POST',
    '/api/cards/:id/upgrade',
    async ({ res, params, userId }) => {
      const cardId = params.id;
      if (!isCardId(cardId)) throw new HttpError(400, 'invalid_card', 'Неизвестная карта');
      enforceUser(userId!, 'upgrade', 120, 60_000);
      const outcome = await userLocks.run(String(userId), () =>
        repo.mutateProfile(userId!, (state) => {
          if (!state.cards[cardId]) return 'invalid' as const;
          return applyCardUpgrade(state, cardId) ? ('ok' as const) : ('cannot' as const);
        })
      );
      if (outcome === 'invalid') throw new HttpError(400, 'invalid_card', 'Неизвестная карта');
      if (outcome === 'cannot') throw new HttpError(409, 'cannot_upgrade', 'Недостаточно копий или монет');
      json(res, 200, await sessionPayload(repo, config, userId!));
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/arenas/:index/claim',
    async ({ res, params, userId }) => {
      const index = entityId(params.index);
      if (index === null) {
        throw new HttpError(400, 'invalid_arena', 'Некорректная арена');
      }
      enforceUser(userId!, 'milestone', 30, 60_000);
      const mainDeck = (await repo.getMainDeck(userId!))?.cards ?? DEFAULT_BLUE_DECK;
      const activeDeck = isValidDeck(mainDeck) ? mainDeck : DEFAULT_BLUE_DECK;
      const rewards = await userLocks.run(String(userId), () =>
        repo.mutateProfile(userId!, (state) => claimArenaMilestone(state, index, activeDeck))
      );
      if (!rewards) throw new HttpError(409, 'milestone_unavailable', 'Награда ещё недоступна');
      const session = await sessionPayload(repo, config, userId!);
      json(res, 200, { rewards, ...session });
    },
    { auth: true }
  );

  // -------------------------------------------------------------- shop

  router.add(
    'GET',
    '/api/shop',
    async ({ res, userId }) => {
      const day = moscowDay(config.now());
      const claim = await repo.getShopClaim(userId!, day);
      const purchases = await repo.getShopLotPurchases(userId!, day);
      const profile = await loadProfileState(repo, userId!);
      const chestDay = await repo.getChestDaily(userId!, day);
      const [chestPurchases, chestSlots] = await Promise.all([
        repo.getChestShopPurchases(userId!, day),
        repo.listChests(userId!),
      ]);
      json(res, 200, {
        day,
        cards: dailyOffer(userId!, day),
        claimed: Boolean(claim),
        resetAt: nextMoscowMidnight(config.now()),
        coins: profile.coins,
        dailyChest: {
          available: chestDay.bonusClaimedAt === null,
          resetAt: nextMoscowMidnight(config.now()),
        },
        freeChestSlots: Math.max(0, 4 - chestSlots.length),
        chestOffers: CHEST_TIER_LIST.map((tier) => ({
          tier,
          price: CHEST_SHOP_PRICES[tier],
          bought: chestPurchases.includes(tier),
        })),
        lots: paidDailyOffer(userId!, day).map((cardId: CardId, slot: number) => ({
          slot,
          cardId,
          price: lotPrice(cardId),
          bought: purchases.includes(slot),
        })),
      });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/shop/buy',
    async ({ res, body, userId }) => {
      enforceUser(userId!, 'shop_buy', 120, 60_000);
      await userLocks.run(String(userId), async () => {
        const day = moscowDay(config.now());
        const slot = Number((body as Record<string, unknown> | undefined)?.slot);
        if (!Number.isInteger(slot) || slot < 0 || slot > 3) {
          throw new HttpError(400, 'invalid_slot', 'Некорректный лот');
        }
        const cardId = paidDailyOffer(userId!, day)[slot];
        if (!cardId) throw new HttpError(400, 'invalid_slot', 'Некорректный лот');
        const purchases = await repo.getShopLotPurchases(userId!, day);
        if (purchases.includes(slot)) {
          throw new HttpError(409, 'already_bought', 'Этот лот уже куплен сегодня');
        }
        const price = lotPrice(cardId);
        const result = await repo.mutateProfile(userId!, (state) => {
          if (state.coins < price) return null;
          state.coins -= price;
          const entry = state.cards[cardId];
          if (entry) entry.copies += 3;
          return { coins: state.coins, cards: state.cards };
        });
        if (!result) throw new HttpError(400, 'not_enough_coins', 'Недостаточно монет');
        await repo.saveShopLotPurchase(userId!, day, slot);
        json(res, 200, {
          ok: true,
          cardId,
          profile: await repo.getProfile(userId!),
          cardProgress: result.cards,
          coins: result.coins,
        });
      });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/shop/claim',
    async ({ res, userId }) => {
      enforceUser(userId!, 'shop_claim', 60, 60_000);
      await userLocks.run(String(userId), async () => {
        const day = moscowDay(config.now());
        const cards = dailyOffer(userId!, day);
        if (await repo.getShopClaim(userId!, day)) {
          throw new HttpError(409, 'already_claimed', 'Сегодняшние карты уже получены');
        }
        await repo.mutateProfile(userId!, (state) => {
          for (const id of cards) {
            const entry = state.cards[id];
            if (entry) entry.copies += 2;
          }
        });
        await repo.saveShopClaim(userId!, day, cards, config.now());
        json(res, 200, {
          cards,
          profile: await repo.getProfile(userId!),
          cardProgress: await repo.getCardProgress(userId!),
          resetAt: nextMoscowMidnight(config.now()),
        });
      });
    },
    { auth: true }
  );

  // -------------------------------------------------------------- chests

  router.add(
    'GET',
    '/api/chests',
    async ({ res, userId }) => {
      const day = moscowDay(config.now());
      const [chests, daily] = await Promise.all([
        repo.listChests(userId!),
        repo.getChestDaily(userId!, day),
      ]);
      const slots: Array<ReturnType<typeof publicChest> | null> = [0, 1, 2, 3].map(
        (slot) => {
          const chest = chests.find((entry) => entry.slot === slot);
          return chest ? publicChest(chest) : null;
        }
      );
      json(res, 200, {
        slots,
        dailyBonus: {
          available: daily.bonusClaimedAt === null,
          resetAt: nextMoscowMidnight(config.now()),
        },
        winsToday: daily.rankedWins,
        maxWins: 4,
        freeSlots: Math.max(0, 4 - chests.length),
        resetAt: nextMoscowMidnight(config.now()),
      });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/chests/daily/claim',
    async ({ res, userId }) => {
      json(res, 200, await claimDailyChest(repo, config, userId!));
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/chests/shop/buy',
    async ({ res, body, userId }) => {
      const raw = (body as Record<string, unknown> | undefined)?.tier;
      const tier = typeof raw === 'string' ? (raw as ChestTier) : null;
      if (!tier || !CHEST_TIER_LIST.includes(tier)) {
        throw new HttpError(400, 'invalid_chest_tier', 'Неизвестный тип сундука');
      }
      json(res, 200, await buyShopChest(repo, config, userId!, tier));
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/chests/:id/open',
    async ({ res, params, userId }) => {
      const chestId = entityId(params.id);
      if (chestId === null) {
        throw new HttpError(400, 'invalid_chest', 'Некорректный сундук');
      }
      json(res, 200, await openChest(repo, userId!, chestId, config.now()));
    },
    { auth: true }
  );

  // ------------------------------------------------------------ public

  router.add('GET', '/api/users/:id', async ({ res, params, userId }) => {
    const id = entityId(params.id);
    if (id === null) throw new HttpError(404, 'user_not_found', 'Игрок не найден');
    const user = await publicUser(repo, id);
    if (!user) throw new HttpError(404, 'user_not_found', 'Игрок не найден');
    const mainDeck: DeckRecord | null = await repo.getMainDeck(id);
    const friendship = userId ? await repo.findFriendship(userId, id) : null;
    json(res, 200, {
      user,
      mainDeck,
      presence: notifier.statusOf(id),
      friendship: friendship ? { id: friendship.id, status: friendship.status } : null,
    });
  });

  router.add('GET', '/api/leaderboard', async ({ res, url, userId }) => {
    const rawLimit = Number(url.searchParams.get('limit') ?? 50);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;
    const [entries, me] = await Promise.all([
      repo.getLeaderboard(limit),
      userId ? repo.getLeaderboardEntry(userId) : Promise.resolve(null),
    ]);
    json(res, 200, { entries, me });
  });

  router.add(
    'GET',
    '/api/history',
    async ({ res, userId }) => {
      const rows = await repo.listHistory(userId!, 30);
      const opponentIds = [
        ...new Set(
          rows
            .map((row) => row.opponentId)
            .filter((id): id is number => typeof id === 'number' && id > 0)
        ),
      ];
      const users = await repo.getPublicUsers(opponentIds);
      const byId = new Map(users.map((user) => [user.id, publicUserFromRecord(user)]));
      const matches = rows.map((row) => {
        const opponentId = row.opponentId as number | null;
        return { ...row, opponent: opponentId ? (byId.get(opponentId) ?? null) : null };
      });
      json(res, 200, { matches });
    },
    { auth: true }
  );

  // ------------------------------------------------------- balance telemetry

  // Aggregated card audit data. No PII: counts and rates only.
  router.add('GET', '/api/balance/cards', async ({ res, url }) => {
    const rawMode = url.searchParams.get('mode') ?? 'ranked';
    const mode: TelemetryQueryMode =
      rawMode === 'all' || rawMode === 'friendly' || rawMode === 'bot' || rawMode === 'ranked'
        ? rawMode
        : 'ranked';
    const rawDays = Number(url.searchParams.get('days') ?? 7);
    const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(90, Math.floor(rawDays))) : 7;
    json(res, 200, await repo.getCardTelemetryReport({ mode, days, now: config.now() }));
  });

  // Liveness: the process is up. Readiness: the datastore answers quickly.
  router.add('GET', '/api/healthz', async ({ res }) => {
    json(res, 200, { ok: true, now: config.now() });
  });

  router.add('GET', '/api/health', async ({ res }) => {
    const persistence = config.databaseUrl ? 'postgres' : 'sqlite';
    const mail = config.notisendApiKey
      ? 'notisend'
      : config.brevoApiKey
        ? 'brevo'
        : config.yandexUser && config.yandexPass
          ? 'yandex'
          : config.gmailUser && config.gmailPass
            ? 'smtp'
            : 'off';
    try {
      await Promise.race([
        repo.ping(),
        new Promise<never>((_, reject) => {
          const timer = setTimeout(() => reject(new Error('ping_timeout')), 2000);
          timer.unref?.();
        }),
      ]);
      const mailFailure = getLastMailFailure();
      json(res, 200, {
        ok: true,
        cards: 23,
        persistence,
        db: 'ok',
        mail,
        ...(mailFailure ? { mailError: mailFailure } : {}),
        now: config.now(),
      });
    } catch {
      const mailFailure = getLastMailFailure();
      json(res, 503, {
        ok: false,
        cards: 23,
        persistence,
        db: 'unavailable',
        mail,
        ...(mailFailure ? { mailError: mailFailure } : {}),
        now: config.now(),
      });
    }
  });
}


