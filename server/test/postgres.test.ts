import test from 'node:test';
import assert from 'node:assert/strict';
import { newDb } from 'pg-mem';
import type { Pool } from 'pg';
import { loadConfig } from '../src/config';
import { createApp, type AppHandle } from '../src/app';
import { PostgresStore, requiresSsl } from '../src/postgres';
import { CARD_ORDER } from '../../src/game/constants';
import type { CardId } from '../../src/game/types';
import { utcDay } from '../src/telemetry';
import { claimDailyChest, maybeDropChest, openChest } from '../src/chests';
import { settleRankedMatch } from '../../src/game/progression';

const mem = newDb();
const adapter = mem.adapters.createPg();
const pool = new adapter.Pool({}) as unknown as Pool;

const config = loadConfig({
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  authSecret: 'pg-test',
  rateLimitEnabled: false,
  emailVerificationEnabled: false,
  matchWindowMs: 500,
  queueTickMs: 40,
  inviteTtlMs: 5000,
  reconnectGraceMs: 400,
});

let app: AppHandle;
let store: PostgresStore;
let base = '';
let seq = 0;

test.before(async () => {
  store = new PostgresStore('postgres://memory/arena', pool);
  await store.init();
  app = await createApp(config, store);
  const port = await app.listen();
  base = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await app.close();
});

async function api(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function register(nick?: string): Promise<{ token: string; user: any; profile: any; decks: any[]; cards: any }> {
  seq += 1;
  const result = await api('POST', '/api/auth/register', {
    email: `pg${seq}@arena.test`,
    nick: nick ?? `ПГ${seq}`,
    password: 'secret123',
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body;
}

test('PostgreSQL: TLS включается для Supabase и sslmode=require', () => {
  assert.equal(
    requiresSsl('postgresql://u:p@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true', {}),
    true
  );
  assert.equal(requiresSsl('postgresql://u:p@db.abcdefgh.supabase.co:5432/postgres', {}), true);
  assert.equal(requiresSsl('postgresql://u:p@example.com:5432/arena?sslmode=require', {}), true);
  assert.equal(requiresSsl('postgresql://u:p@localhost:5432/arena', {}), false);
  assert.equal(requiresSsl('postgresql://u:p@x.supabase.com:5432/postgres', { PGSSL: 'disable' }), false);
  assert.equal(requiresSsl('postgresql://u:p@localhost/arena', { PGSSL: 'require' }), true);
});

test('PostgreSQL: регистрация создаёт профиль, колоду и карты', async () => {
  const player = await register();
  assert.ok(player.user.id > 0);
  assert.equal(player.decks.length, 1);
  assert.equal(player.decks[0].isMain, true);
  assert.equal(Object.keys(player.cards).length, CARD_ORDER.length);
  assert.equal(player.cards[CARD_ORDER[0]].level, 1);

  const me = await api('GET', '/api/me', undefined, player.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.id, player.user.id);

  const again = await api('POST', '/api/auth/register', {
    email: `pg${seq}@arena.test`,
    nick: 'Дубль',
    password: 'secret123',
  });
  assert.equal(again.status, 409);
});

test('PostgreSQL: колоды, мейн-слот и публичный профиль', async () => {
  const player = await register();
  const cards = CARD_ORDER.slice(0, 8) as CardId[];
  const saved = await api('PUT', '/api/decks/1', { name: 'Тест', cards }, player.token);
  assert.equal(saved.status, 200);

  const main = await api('POST', '/api/decks/1/main', {}, player.token);
  assert.equal(main.status, 200);
  assert.equal(main.body.mainDeck.slot, 1);

  const publicProfile = await api('GET', `/api/users/${player.user.id}`);
  assert.equal(publicProfile.status, 200);
  assert.equal(publicProfile.body.mainDeck.slot, 1);
  assert.deepEqual(publicProfile.body.mainDeck.cards, cards);
});

test('PostgreSQL: друзья и история', async () => {
  const a = await register();
  const b = await register();

  const request = await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  assert.equal(request.status, 200);
  assert.equal(request.body.autoAccepted, false);

  const incoming = await api('GET', '/api/friends', undefined, b.token);
  assert.equal(incoming.body.incoming.length, 1);

  const accept = await api('POST', `/api/friends/${incoming.body.incoming[0].friendshipId}/accept`, {}, b.token);
  assert.equal(accept.status, 200);

  const friends = await api('GET', '/api/friends', undefined, a.token);
  assert.equal(friends.body.friends.length, 1);
  assert.equal(friends.body.friends[0].userId, b.user.id);

  const history = await api('GET', '/api/history', undefined, a.token);
  assert.equal(history.status, 200);
  assert.equal(history.body.matches.length, 0);
});

test('PostgreSQL: награды за бой сохраняются атомарно', async () => {
  const player = await register();
  const reward = await store.mutateProfile(player.user.id, (state) =>
    settleRankedMatch(state, 'blue', 'tactician', 3, CARD_ORDER.slice(0, 8))
  );
  assert.ok(reward.trophyDelta > 0);
  assert.equal(reward.cards.length, 3);

  const me = await api('GET', '/api/me', undefined, player.token);
  assert.ok(me.body.profile.trophies > 0);
  const copies = Object.values(me.body.cards as Record<string, { copies: number }>).reduce(
    (sum, card) => sum + card.copies,
    0
  );
  assert.ok(copies >= 3);

  const legacy = await api(
    'POST',
    '/api/match/bot-result',
    { winner: 'blue', difficulty: 'tactician', blueCrowns: 3, redCrowns: 0, duration: 90 },
    player.token
  );
  assert.equal(legacy.status, 404, 'client-reported bot result endpoint must be gone');
});

test('PostgreSQL: лидерборд и место игрока', async () => {
  const player = await register();
  await store.mutateProfile(player.user.id, (state) => {
    state.trophies = 40;
    state.bestTrophies = 40;
    state.wins = 2;
  });

  const board = await api('GET', '/api/leaderboard?limit=100', undefined, player.token);
  assert.equal(board.status, 200);
  assert.ok(board.body.entries.length > 0);
  assert.equal(board.body.entries[0].rank, 1);
  for (let i = 1; i < board.body.entries.length; i += 1) {
    assert.ok(board.body.entries[i - 1].trophies >= board.body.entries[i].trophies, 'кубки по убыванию');
  }
  const mine = board.body.entries.find((entry: { userId: number }) => entry.userId === player.user.id);
  assert.ok(mine, 'игрок должен попасть в топ-100');
  assert.equal(board.body.me.userId, player.user.id);
  assert.equal(board.body.me.rank, mine.rank);

  const anon = await api('GET', '/api/leaderboard');
  assert.equal(anon.status, 200);
  assert.equal(anon.body.me, null);
});

test('PostgreSQL: телеметрия карт пишется и агрегируется', async () => {
  const store = new PostgresStore('postgres://memory/arena', pool);
  const now = Date.now();
  const day = utcDay(now);
  const cardId = CARD_ORDER[0] as CardId;
  const row = {
    cardId,
    day,
    mode: 'ranked' as const,
    matches: 1,
    wins: 1,
    losses: 0,
    draws: 0,
    plays: 4,
    elixir: 12,
    crowns: 2,
    opponentCrowns: 1,
  };
  await store.recordCardTelemetry([row], { day, mode: 'ranked', matches: 1, sideDecks: 2 }, now);

  const report = await store.getCardTelemetryReport({ mode: 'ranked', days: 1, now });
  assert.equal(report.sample.matches, 1);
  assert.equal(report.sample.sideDecks, 2);
  assert.equal(report.cards.length, CARD_ORDER.length);
  const entry = report.cards.find((card) => card.cardId === cardId)!;
  assert.equal(entry.matches, 1);
  assert.equal(entry.wins, 1);
  assert.equal(entry.winRate, 100);
  assert.equal(entry.useRate, 50);
  assert.equal(entry.crownShare, 66.7);
  assert.equal(entry.avgPlays, 4);
  assert.equal(entry.avgElixir, 12);

  // The upsert must accumulate, not overwrite.
  await store.recordCardTelemetry([row], { day, mode: 'ranked', matches: 1, sideDecks: 2 }, now);
  const again = await store.getCardTelemetryReport({ mode: 'ranked', days: 1, now });
  const second = again.cards.find((card) => card.cardId === cardId)!;
  assert.equal(again.sample.matches, 2);
  assert.equal(second.matches, 2);
  assert.equal(second.wins, 2);
  assert.equal(second.avgPlays, 4);
});


test('PostgreSQL: сундуки создаются, открываются и бонус дня идемпотентен', async () => {
  const player = await register();
  const deterministic = { ...config, rng: () => 0 };
  const dropped = await maybeDropChest(store, deterministic, player.user.id);
  assert.ok(dropped, 'при rng=0 сундук должен выпасть');
  assert.equal((await store.listChests(player.user.id)).length, 1);

  const opened = await openChest(store, player.user.id, dropped.id, config.now());
  assert.ok(opened.rewards.coins > 0);
  assert.ok(opened.rewards.cards.length >= 1);
  await assert.rejects(
    () => openChest(store, player.user.id, dropped.id, config.now()),
    /уже открыт/
  );

  const daily = await claimDailyChest(store, deterministic, player.user.id);
  assert.equal(daily.tier, 'common');
  await assert.rejects(
    () => claimDailyChest(store, deterministic, player.user.id),
    /уже открыт сегодня/
  );
});


test('PostgreSQL: магазин сундуков списывает монеты и запоминает покупку', async () => {
  const player = await register();
  await store.mutateProfile(player.user.id, (state) => {
    state.coins = 5000;
  });
  const shop = await api('GET', '/api/shop', undefined, player.token);
  assert.equal(shop.status, 200, JSON.stringify(shop.body));
  assert.equal(shop.body.chestOffers.length, 3);

  const buy = await api('POST', '/api/chests/shop/buy', { tier: 'rare' }, player.token);
  assert.equal(buy.status, 200, JSON.stringify(buy.body));
  assert.equal(buy.body.chest.tier, 'rare');
  assert.equal(buy.body.coins, 4250);

  const again = await api('POST', '/api/chests/shop/buy', { tier: 'rare' }, player.token);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'chest_already_bought_today');
});
