import { hashPassword, issueToken, verifyPassword } from './auth';
import type { FriendEntry, DeckRecord } from './db';
import type { DataStore as Repo } from './store';
import type { ServerConfig } from './config';
import { HttpError, json, type Router } from './http';
import { settleBotMatch, loadProfileState, persistProfileState } from './rewards';
import { dailyOffer, lotPrice, moscowDay, nextMoscowMidnight, paidDailyOffer } from './daily';
import { buyShopChest, claimDailyChest, maybeDropChest, openChest, publicChest } from './chests';
import { CHEST_SHOP_PRICES, CHEST_TIER_LIST, type ChestTier } from '../../src/game/chests';
import { MAX_CARD_LEVEL } from '../../src/game/progression';
import type { CardId } from '../../src/game/types';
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

async function publicUser(repo: Repo, userId: number): Promise<PublicUser | null> {
  const user = await repo.findUserById(userId);
  if (!user) return null;
  const profile = await repo.getProfile(userId);
  return {
    id: user.id,
    nick: user.nick,
    tag: user.tag,
    avatar: user.avatar,
    banner: user.banner,
    trophies: profile.trophies,
    level: profile.level,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
  };
}

async function sessionPayload(repo: Repo, config: ServerConfig, userId: number) {
  const user = await publicUser(repo, userId);
  if (!user) throw new HttpError(404, 'user_not_found', 'Игрок не найден');
  return {
    token: issueToken(userId, config.authSecret, config.tokenTtlMs, config.now()),
    user,
    profile: await repo.getProfile(userId),
    decks: await repo.listDecks(userId),
    cards: await repo.getCardProgress(userId),
  };
}

export function registerApi(router: Router, repo: Repo, config: ServerConfig, notifier: RealtimeNotifier): void {
  // ------------------------------------------------------------- auth

  router.add('POST', '/api/auth/register', async ({ res, body }) => {
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    const nick = normalizeNick(input.nick);
    const password = normalizePassword(input.password);
    if (!email) throw new HttpError(400, 'invalid_email', 'Некорректный e-mail');
    if (!nick) throw new HttpError(400, 'invalid_nick', 'Ник: 3–16 символов, буквы/цифры/_-');
    if (!password) throw new HttpError(400, 'weak_password', 'Пароль от 6 символов');
    if (await repo.findUserByEmail(email)) throw new HttpError(409, 'email_taken', 'Этот e-mail уже занят');

    const user = await repo.createUser(email, hashPassword(password), nick, config.now());
    json(res, 201, await sessionPayload(repo, config, user.id));
  });

  router.add('POST', '/api/auth/login', async ({ res, body }) => {
    const input = (body ?? {}) as Record<string, unknown>;
    const email = normalizeEmail(input.email);
    const password = typeof input.password === 'string' ? input.password : '';
    if (!email || !password) throw new HttpError(400, 'invalid_credentials', 'Укажите e-mail и пароль');

    const user = await repo.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.pass_hash)) {
      throw new HttpError(401, 'invalid_credentials', 'Неверный e-mail или пароль');
    }
    json(res, 200, await sessionPayload(repo, config, user.id));
  });

  // ------------------------------------------------------------- me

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
      const targetId = Number(input.userId);
      if (!Number.isInteger(targetId)) throw new HttpError(400, 'invalid_user', 'Укажите игрока');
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
      const ok = await repo.respondFriendship(Number(params.id), userId!, true, config.now());
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      const friends = await repo.listFriends(userId!);
      const accepted = friends.find((entry) => entry.friendshipId === Number(params.id));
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
      const ok = await repo.respondFriendship(Number(params.id), userId!, false, config.now());
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'DELETE',
    '/api/friends/requests/:id',
    async ({ res, params, userId }) => {
      const ok = await repo.deleteFriendship(Number(params.id), userId!);
      if (!ok) throw new HttpError(404, 'request_not_found', 'Заявка не найдена');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'DELETE',
    '/api/friends/:id',
    async ({ res, params, userId }) => {
      const ok = await repo.deleteFriendship(Number(params.id), userId!);
      if (!ok) throw new HttpError(404, 'friend_not_found', 'Друг не найден');
      json(res, 200, { ok: true });
    },
    { auth: true }
  );

  router.add(
    'GET',
    '/api/friends/code',
    async ({ res, userId }) => {
      const me = await publicUser(repo, userId!);
      if (!me) throw new HttpError(404, 'user_not_found', 'Игрок не найден');
      json(res, 200, { code: me.tag });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/friends/claim',
    async ({ res, body, userId }) => {
      const input = (body ?? {}) as Record<string, unknown>;
      const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
      if (!/^[A-Z0-9]{4,12}$/.test(code)) {
        throw new HttpError(400, 'invalid_code', 'Код дружбы: 4–12 символов (буквы и цифры)');
      }
      const target = await repo.findUserByTag(code);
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

  router.add(
    'PUT',
    '/api/cards',
    async ({ res, body, userId }) => {
      const input = (body ?? {}) as Record<string, unknown>;
      const raw = input.cards;
      if (!raw || typeof raw !== 'object') throw new HttpError(400, 'invalid_cards', 'Нет данных карт');
      const clean: Record<string, { level: number; copies: number }> = {};
      for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
        const entry = value as { level?: unknown; copies?: unknown };
        const level = Number(entry?.level);
        const copies = Number(entry?.copies);
        if (!Number.isFinite(level) || !Number.isFinite(copies)) continue;
        clean[id] = {
          level: Math.max(1, Math.min(MAX_CARD_LEVEL, Math.round(level))),
          copies: Math.max(0, Math.min(1_000_000, Math.round(copies))),
        };
      }
      await repo.saveCardProgress(userId!, clean);
      const coins = Number(input.coins);
      if (Number.isFinite(coins)) {
        const profile = await loadProfileState(repo, userId!);
        profile.coins = Math.max(0, Math.floor(coins));
        await persistProfileState(repo, userId!, profile);
      }
      json(res, 200, { ok: true });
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
      const profile = await loadProfileState(repo, userId!);
      if (profile.coins < price) {
        throw new HttpError(400, 'not_enough_coins', 'Недостаточно монет');
      }
      profile.coins -= price;
      const entry = profile.cards[cardId];
      if (entry) entry.copies += 3;
      await persistProfileState(repo, userId!, profile);
      await repo.saveShopLotPurchase(userId!, day, slot);
      json(res, 200, {
        ok: true,
        cardId,
        profile: await repo.getProfile(userId!),
        cardProgress: profile.cards,
        coins: profile.coins,
      });
    },
    { auth: true }
  );

  router.add(
    'POST',
    '/api/shop/claim',
    async ({ res, userId }) => {
      const day = moscowDay(config.now());
      const cards = dailyOffer(userId!, day);
      if (await repo.getShopClaim(userId!, day)) {
        throw new HttpError(409, 'already_claimed', 'Сегодняшние карты уже получены');
      }
      const profile = await loadProfileState(repo, userId!);
      for (const id of cards) {
        const entry = profile.cards[id];
        if (entry) entry.copies += 2;
      }
      await persistProfileState(repo, userId!, profile);
      await repo.saveShopClaim(userId!, day, cards, config.now());
      json(res, 200, {
        cards,
        profile: await repo.getProfile(userId!),
        cardProgress: await repo.getCardProgress(userId!),
        resetAt: nextMoscowMidnight(config.now()),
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
      const chestId = Number(params.id);
      if (!Number.isInteger(chestId) || chestId <= 0) {
        throw new HttpError(400, 'invalid_chest', 'Некорректный сундук');
      }
      json(res, 200, await openChest(repo, userId!, chestId, config.now()));
    },
    { auth: true }
  );

  // ------------------------------------------------------------ public

  router.add('GET', '/api/users/:id', async ({ res, params, userId }) => {
    const id = Number(params.id);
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
      const matches = await Promise.all(
        rows.map(async (row) => {
          const opponentId = row.opponentId as number | null;
          return { ...row, opponent: opponentId ? await publicUser(repo, opponentId) : null };
        })
      );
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

  // ------------------------------------------------------- bot results

  router.add(
    'POST',
    '/api/match/bot-result',
    async ({ res, body, userId }) => {
      const input = (body ?? {}) as Record<string, unknown>;
      const winner = input.winner === 'blue' || input.winner === 'red' || input.winner === 'draw' ? input.winner : null;
      if (!winner) throw new HttpError(400, 'invalid_result', 'Некорректный результат');

      const difficulty = input.difficulty === 'tactician' ? 'tactician' : 'normal';
      const blueCrowns = Math.max(0, Math.min(3, Number(input.blueCrowns) || 0));
      const redCrowns = Math.max(0, Math.min(3, Number(input.redCrowns) || 0));
      const duration = Math.max(0, Math.min(600, Number(input.duration) || 0));

      const deck = (await repo.getMainDeck(userId!))?.cards ?? [];
      const { reward } = await settleBotMatch(repo, userId!, {
        winner,
        difficulty,
        blueCrowns,
        activeDeck: deck,
      });

      const matchId = await repo.createMatch({
        mode: 'bot',
        ranked: true,
        blueId: userId!,
        redId: null,
        redBotLevel: null,
        now: config.now(),
      });
      await repo.finishMatch(matchId, { winner, blueCrowns, redCrowns, duration, now: config.now() });

      let chest = null;
      if (winner === 'blue') {
        try {
          chest = await maybeDropChest(repo, config, userId!);
        } catch (error) {
          // A chest must never break the battle result.
          console.error('[arena] chest drop failed', error);
        }
      }

      json(res, 200, {
        matchId,
        trophyDelta: reward.trophyDelta,
        coins: reward.coins,
        streakBonus: reward.streakBonus,
        arenaChanged: reward.arenaChanged,
        cards: reward.cards,
        chest: chest ? publicChest(chest) : null,
        profile: await repo.getProfile(userId!),
        cardProgress: await repo.getCardProgress(userId!),
      });
    },
    { auth: true }
  );

  router.add('GET', '/api/health', async ({ res }) => {
    try {
      await repo.ping();
      json(res, 200, {
        ok: true,
        cards: 23,
        persistence: config.databaseUrl ? 'postgres' : 'sqlite',
        db: 'ok',
        now: config.now(),
      });
    } catch {
      // The process is healthy even if the database is briefly unreachable:
      // returning 503 here would make hosting health checks restart a live service.
      json(res, 200, {
        ok: true,
        cards: 23,
        persistence: config.databaseUrl ? 'postgres' : 'sqlite',
        db: 'unavailable',
        now: config.now(),
      });
    }
  });
}


