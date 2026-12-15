import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { loadConfig } from '../src/config';
import { createApp, type AppHandle } from '../src/app';
import type { CardId } from '../../src/game/types';
import { CARDS as CARD_DEFS, CARD_ORDER, DEFAULT_BLUE_DECK } from '../../src/game/constants';
import { maybeDropChest } from '../src/chests';

const CARDS: CardId[] = [
  'bulwark', 'archer', 'medic', 'stalker', 'mortar', 'fighter', 'frost', 'orb',
];

const config = loadConfig({
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  authSecret: 'test-secret',
  rateLimitEnabled: false,
  emailVerificationEnabled: false,
  matchWindowMs: 900,
  queueTickMs: 40,
  inviteTtlMs: 8000,
  reconnectGraceMs: 700,
  rng: () => 0.1,
});

let app: AppHandle;
let base = '';
let wsBase = '';
let seq = 0;

test.before(async () => {
  app = await createApp(config);
  const port = await app.listen();
  base = `http://127.0.0.1:${port}`;
  wsBase = `ws://127.0.0.1:${port}/ws`;
});

test.after(async () => {
  await app.close();
});

interface ApiResult {
  status: number;
  body: any;
}

async function api(method: string, path: string, body?: unknown, token?: string): Promise<ApiResult> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function register(nick?: string): Promise<{ token: string; user: any; profile: any; decks: any[] }> {
  seq += 1;
  const email = `player${seq}@arena.test`;
  const result = await api('POST', '/api/auth/register', {
    email,
    nick: nick ?? `Боец${seq}`,
    password: 'secret123',
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body;
}

class TestClient {
  public readonly ws: WebSocket;
  public readonly messages: any[] = [];
  private readonly waiters: Array<{ type: string; resolve: (msg: any) => void; timer: NodeJS.Timeout }> = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      const index = this.waiters.findIndex((waiter) => waiter.type === msg.t);
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
        return;
      }
      this.messages.push(msg);
      if (this.messages.length > 240) this.messages.splice(0, this.messages.length - 240);
    });
  }

  public static async open(token: string): Promise<TestClient> {
    const ticketResponse = await fetch(base + '/api/ws-ticket', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ role: 'game' }),
    });
    if (!ticketResponse.ok) throw new Error(`ws ticket failed: ${ticketResponse.status}`);
    const ticket = ((await ticketResponse.json()) as { ticket: string }).ticket;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${wsBase}?ticket=${encodeURIComponent(ticket)}`);
      ws.once('open', () => resolve(new TestClient(ws)));
      ws.once('error', reject);
    });
  }

  public send(message: unknown): void {
    this.ws.send(JSON.stringify(message));
  }

  public next(type: string, timeoutMs = 4000): Promise<any> {
    const existing = this.messages.find((msg) => msg.t === type);
    if (existing) {
      this.messages.splice(this.messages.indexOf(existing), 1);
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = this.waiters.findIndex((waiter) => waiter.timer === timer);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new Error(`timeout waiting for ${type}; got ${this.messages.map((m) => m.t).join(',')}`));
      }, timeoutMs);
      this.waiters.push({ type, resolve, timer });
    });
  }

  public async nextWhere(type: string, predicate: (msg: any) => boolean, timeoutMs = 6000): Promise<any> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const index = this.messages.findIndex((msg) => msg.t === type && predicate(msg));
      if (index >= 0) return this.messages.splice(index, 1)[0];
      await sleep(20);
    }
    throw new Error(`timeout waiting for ${type}; got ${this.messages.slice(-8).map((m) => m.t).join(',')}`);
  }

  public close(): void {
    this.ws.close();
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

test('регистрация, вход и профиль', async () => {
  const session = await register('Тестер');
  assert.ok(session.token);
  assert.equal(session.user.nick, 'Тестер');
  assert.match(session.user.tag, /^[A-Z0-9]{6}$/);
  assert.equal(session.decks.length, 1);

  const me = await api('GET', '/api/me', undefined, session.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.id, session.user.id);

  const health = await api('GET', '/api/health');
  assert.equal(health.body.persistence, 'sqlite');

  const login = await api('POST', '/api/auth/login', {
    email: `player${seq}@arena.test`,
    password: 'secret123',
  });
  assert.equal(login.status, 200);

  const badLogin = await api('POST', '/api/auth/login', {
    email: `player${seq}@arena.test`,
    password: 'wrong-pass',
  });
  assert.equal(badLogin.status, 401);

  const patched = await api('PATCH', '/api/me', { nick: 'НовыйНик', avatar: '{"c":"cyan"}' }, session.token);
  assert.equal(patched.status, 200);
  assert.equal(patched.body.user.nick, 'НовыйНик');

  const unauthorized = await api('GET', '/api/me');
  assert.equal(unauthorized.status, 401);
});

test('колоды: сохранение, валидация и мейн-слот', async () => {
  const session = await register();
  const saved = await api('PUT', '/api/decks/1', { name: 'Пуш', cards: CARDS }, session.token);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.deck.cards, CARDS);

  const invalid = await api('PUT', '/api/decks/2', { cards: CARDS.slice(0, 7) }, session.token);
  assert.equal(invalid.status, 400);

  const main = await api('POST', '/api/decks/1/main', {}, session.token);
  assert.equal(main.status, 200);
  assert.equal(main.body.mainDeck.slot, 1);

  const profile = await api('GET', '/api/users/' + session.user.id);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.mainDeck.slot, 1);
});

test('друзья: заявка, принятие и список', async () => {
  const a = await register();
  const b = await register();

  const request = await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  assert.equal(request.status, 200);
  assert.equal(request.body.autoAccepted, false);

  const incoming = await api('GET', '/api/friends', undefined, b.token);
  assert.equal(incoming.body.incoming.length, 1);
  assert.equal(incoming.body.incoming[0].userId, a.user.id);

  const accept = await api('POST', `/api/friends/${incoming.body.incoming[0].friendshipId}/accept`, {}, b.token);
  assert.equal(accept.status, 200);

  const listA = await api('GET', '/api/friends', undefined, a.token);
  assert.equal(listA.body.friends.length, 1);
  assert.equal(listA.body.friends[0].userId, b.user.id);
  assert.equal(listA.body.friends[0].presence, 'offline');
});

test('очередь: два игрока получают реальный бой', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });

  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  assert.equal(startA.mode, 'ranked');
  assert.equal(startA.ranked, true);
  assert.equal(startB.ranked, true);
  assert.equal(startA.matchId, startB.matchId);
  assert.notEqual(startA.side, startB.side);
  assert.equal(startA.opponent.id, b.user.id);
  assert.equal(startB.opponent.id, a.user.id);

  ca.close();
  cb.close();
});

test('2v2: четыре игрока проходят pairing → filling → бой', async () => {
  const players = await Promise.all([register(), register(), register(), register()]);
  const clients = await Promise.all(players.map((player) => TestClient.open(player.token)));
  await Promise.all(clients.map((client) => client.next('hello')));

  clients[0].send({ t: 'duo.queue.join' });
  const soloStatus = await clients[0].nextWhere(
    'duo.queue.status',
    (msg) => msg.found === 1 && msg.phase === 'pairing'
  );
  assert.equal(soloStatus.found, 1);
  assert.match(soloStatus.message, /1\/4/);

  clients[1].send({ t: 'duo.queue.join' });
  const foundTwo = await Promise.all(
    clients.slice(0, 2).map((client) =>
      client.nextWhere('duo.queue.status', (msg) => msg.found === 2 && msg.phase === 'filling')
    )
  );
  assert.equal(foundTwo[0].message, 'Найдено 2/4 игроков');

  clients[2].send({ t: 'duo.queue.join' });
  const foundThree = await Promise.all(
    clients.slice(0, 3).map((client) =>
      client.nextWhere('duo.queue.status', (msg) => msg.found === 3 && msg.phase === 'filling')
    )
  );
  assert.equal(foundThree[0].message, 'Найдено 3/4 игроков');

  clients[3].send({ t: 'duo.queue.join' });
  const starts = await Promise.all(clients.map((client) => client.next('match.start', 8000)));
  for (const start of starts) {
    assert.equal(start.mode, '2v2');
    assert.equal(start.ranked, false);
    assert.equal(start.seat !== undefined, true);
  }
  const sides = starts.map((start) => start.side);
  assert.equal(sides.filter((side) => side === 'blue').length, 2);
  assert.equal(sides.filter((side) => side === 'red').length, 2);

  const state = await clients[0].next('match.state', 5000);
  assert.ok(state.blue2, 'blue ally seat is present');
  assert.ok(state.red2, 'red ally seat is present');
  assert.equal(state.towers.length, 6);

  for (const client of clients) client.close();
});

test('2v2: третий игрок становится напарником, четвёртое место — бот', async () => {
  const players = await Promise.all([register(), register(), register()]);
  const clients = await Promise.all(players.map((player) => TestClient.open(player.token)));
  await Promise.all(clients.map((client) => client.next('hello')));

  clients[0].send({ t: 'duo.queue.join' });
  await clients[0].nextWhere('duo.queue.status', (msg) => msg.found === 1);
  clients[1].send({ t: 'duo.queue.join' });
  await Promise.all(
    clients.slice(0, 2).map((client) => client.nextWhere('duo.queue.status', (msg) => msg.found === 2))
  );
  clients[2].send({ t: 'duo.queue.join' });
  await Promise.all(
    clients.map((client) => client.nextWhere('duo.queue.status', (msg) => msg.found === 3))
  );

  const starts = await Promise.all(clients.map((client) => client.next('match.start', 5000)));
  const sides = starts.map((start) => start.side);
  assert.equal(sides.filter((side) => side === 'blue').length, 2);
  assert.equal(sides.filter((side) => side === 'red').length, 1);
  const third = starts[2];
  assert.equal(third.seat, 1);
  assert.equal(third.side, 'blue');
  const state = await clients[0].next('match.state', 5000);
  assert.ok(state.blue2);
  assert.ok(state.red2);

  for (const client of clients) client.close();
});

test('2v2: двое человек + два бота после окна добора', async () => {
  const players = await Promise.all([register(), register()]);
  const clients = await Promise.all(players.map((player) => TestClient.open(player.token)));
  await Promise.all(clients.map((client) => client.next('hello')));

  clients[0].send({ t: 'duo.queue.join' });
  await clients[0].nextWhere('duo.queue.status', (msg) => msg.found === 1);
  clients[1].send({ t: 'duo.queue.join' });
  await Promise.all(
    clients.map((client) => client.nextWhere('duo.queue.status', (msg) => msg.found === 2))
  );

  const starts = await Promise.all(clients.map((client) => client.next('match.start', 5000)));
  for (const start of starts) {
    assert.equal(start.mode, '2v2');
    assert.equal(start.teammate, null);
    assert.equal((start.opponents ?? []).length, 1);
  }
  const state = await clients[0].next('match.state', 5000);
  assert.ok(state.blue2);
  assert.ok(state.red2);

  for (const client of clients) client.close();
});

test('очередь: одинокий игрок получает бота со случайной сложностью', async () => {
  const solo = await register();
  const client = await TestClient.open(solo.token);
  await client.next('hello');
  client.send({ t: 'queue.join' });

  const start = await client.next('match.start', 5000);
  assert.equal(start.mode, 'bot');
  assert.equal(start.ranked, true);
  assert.equal(start.opponent, null);
  assert.ok(['normal', 'tactician'].includes(start.difficulty));

  client.close();
});

test('очередь: живой соперник важнее бота при большой разнице кубков', async () => {
  const a = await register();
  const b = await register();
  // A fresh account and an experienced one must still meet in PvP: the trophy
  // window decides who is the best opponent, never whether a human gets a bot.
  await app.store.saveProfileState(a.user.id, {
    coins: 0,
    trophies: 0,
    bestTrophies: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
  });
  await app.store.saveProfileState(b.user.id, {
    coins: 0,
    trophies: 4000,
    bestTrophies: 4000,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
  });

  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });

  const [startA, startB] = await Promise.all([ca.next('match.start', 5000), cb.next('match.start', 5000)]);
  assert.equal(startA.mode, 'ranked', 'живой соперник должен дать PvP-матч, а не бота');
  assert.equal(startB.mode, 'ranked');
  assert.equal(startA.matchId, startB.matchId);
  assert.equal(startA.opponent.id, b.user.id);

  ca.close();
  cb.close();
});

test('очередь: queue.poll во время создания PvP не подменяет бой ботом', async () => {
  const a = await register();
  const b = await register();
  const store = app.store as any;
  const original = Object.getPrototypeOf(store).createMatch;
  const gate = { release: null as null | (() => void), delayed: true };
  // Hold the ranked match creation so both clients poll while the matchmaker
  // has already claimed them but has not sent match.start yet.
  store.createMatch = async (input: { mode: string }) => {
    if (gate.delayed && input.mode === 'ranked') {
      gate.delayed = false;
      await new Promise<void>((resolve) => {
        gate.release = resolve;
      });
    }
    return original.call(store, input);
  };

  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  try {
    await ca.next('hello');
    await cb.next('hello');
    ca.send({ t: 'queue.join' });
    cb.send({ t: 'queue.join' });

    const deadline = Date.now() + 3000;
    while (!gate.release && Date.now() < deadline) await sleep(10);
    assert.ok(gate.release, 'создание PvP-матча должно было начаться');

    ca.send({ t: 'queue.poll' });
    cb.send({ t: 'queue.poll' });
    await sleep(120);
    gate.release?.();

    const [startA, startB] = await Promise.all([ca.next('match.start', 5000), cb.next('match.start', 5000)]);
    assert.equal(startA.mode, 'ranked');
    assert.equal(startB.mode, 'ranked');
    assert.equal(startA.matchId, startB.matchId);
    await ca.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);
    await cb.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

    // A poll must never produce a second (bot) match for the same player.
    await sleep(150);
    assert.equal(ca.messages.filter((msg) => msg.t === 'match.start').length, 0);
    assert.equal(cb.messages.filter((msg) => msg.t === 'match.start').length, 0);
  } finally {
    delete store.createMatch;
    ca.close();
    cb.close();
  }
});

test('очередь: закрытие второго сокета не отменяет поиск', async () => {
  const a = await register();
  const b = await register();
  const searching = await TestClient.open(a.token);
  const lobby = await TestClient.open(a.token);
  const opponent = await TestClient.open(b.token);
  await searching.next('hello');
  await lobby.next('hello');
  await opponent.next('hello');

  searching.send({ t: 'queue.join' });
  await sleep(120);
  // A background/lobby socket going away must not silently drop the search
  // that the active socket owns.
  lobby.close();
  await sleep(120);
  opponent.send({ t: 'queue.join' });

  const [startA, startB] = await Promise.all([searching.next('match.start', 5000), opponent.next('match.start', 5000)]);
  assert.equal(startA.mode, 'ranked');
  assert.equal(startB.mode, 'ranked');
  assert.equal(startA.matchId, startB.matchId);

  searching.close();
  opponent.close();
});

test('дружеский бой: приглашение, принятие и отсутствие рейтинга', async () => {
  const a = await register();
  const b = await register();
  await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  const incoming = await api('GET', '/api/friends', undefined, b.token);
  await api('POST', `/api/friends/${incoming.body.incoming[0].friendshipId}/accept`, {}, b.token);

  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');
  await sleep(100);

  ca.send({ t: 'battle.invite', toUserId: b.user.id });
  const invite = await cb.next('battle.invite');
  assert.equal(invite.from.id, a.user.id);

  cb.send({ t: 'battle.accept', inviteId: invite.inviteId });
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  assert.equal(startA.mode, 'friendly');
  assert.equal(startA.ranked, false);
  assert.equal(startB.ranked, false);
  assert.equal(startA.matchId, startB.matchId);

  ca.close();
  cb.close();
});

test('присутствие: друг видит вход и выход из сети', async () => {
  const a = await register();
  const b = await register();
  await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  const incoming = await api('GET', '/api/friends', undefined, b.token);
  await api('POST', `/api/friends/${incoming.body.incoming[0].friendshipId}/accept`, {}, b.token);

  const ca = await TestClient.open(a.token);
  await ca.next('hello');
  const cb = await TestClient.open(b.token);
  await cb.next('hello');

  const online = await ca.next('presence.update');
  assert.equal(online.userId, b.user.id);
  assert.ok(['online', 'in_battle'].includes(online.status));

  cb.close();
  const offline = await ca.next('presence.update');
  assert.equal(offline.userId, b.user.id);
  assert.equal(offline.status, 'offline');

  ca.close();
});

test('PvP: сервер считает бой и рассылает состояние', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });

  const [startA] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  const state = await ca.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);
  assert.equal(state.towers.length, 6);
  assert.equal(state.phase, 'playing');
  assert.ok(state.timeLeft > 0 && state.timeLeft <= 180);
  assert.ok(state.units.length >= 0);
  assert.ok(typeof state.blue.energy === 'number');
  assert.equal(state.blue.hand.length, 4);

  const side = startA.side;
  const mine = side === 'blue' ? state.blue : state.red;
  const hand = mine.hand as CardId[];
  const affordable: Array<{ card: CardId; index: number }> = hand
    .map((card, index) => ({ card, index }))
    .filter((entry) => CARD_DEFS[entry.card].cost <= mine.energy);
  assert.ok(affordable.length > 0, 'должна быть доступная карта');
  const chosen: { card: CardId; index: number } =
    affordable.find((entry) => CARD_DEFS[entry.card].role !== 'spell') ?? affordable[0];

  ca.send({
    t: 'match.input',
    action: 'play',
    slot: chosen.index,
    x: 270,
    y: side === 'blue' ? 520 : 300,
  });

  const after = await ca.nextWhere('match.state', (msg) => {
    const own = side === 'blue' ? msg.blue : msg.red;
    return own.energy < mine.energy - 0.5;
  });
  const own = side === 'blue' ? after.blue : after.red;
  assert.ok(own.energy < mine.energy, 'энергия должна списаться на сервере');
  if (CARD_DEFS[chosen.card].role !== 'spell') {
    assert.ok(
      after.units.some((unit: { tm: string }) => unit.tm === side),
      'сыгранная карта должна появиться на поле'
    );
  }

  ca.close();
  cb.close();
});

test('PvP: боевые эмодзи и фразы доходят сопернику без эха отправителю', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  await ca.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);
  await cb.nextWhere('match.state', (msg) => msg.matchId === startB.matchId);

  // Invalid ids are ignored by the server and do not consume the cooldown.
  ca.send({ t: 'match.emote', kind: 'emote', id: 'not-a-real-emote' });
  ca.send({ t: 'match.emote', kind: 'emote', id: 'victory' });
  const emote = await cb.next('match.emote');
  assert.equal(emote.kind, 'emote');
  assert.equal(emote.id, 'victory');
  assert.equal(emote.team, startA.side);
  assert.equal(emote.seat, 0);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(
    ca.messages.filter((msg) => msg.t === 'match.emote').length,
    0,
    'отправитель не должен получать эхо своего эмодзи'
  );

  // A quick phrase travels back to the other player.
  cb.send({ t: 'match.emote', kind: 'phrase', id: 'phrase_gg' });
  const phrase = await ca.next('match.emote');
  assert.equal(phrase.kind, 'phrase');
  assert.equal(phrase.id, 'phrase_gg');
  assert.equal(phrase.team, startB.side);

  ca.close();
  cb.close();
});

test('PvP: дисконнект засчитывает поражение', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  await cb.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  ca.close();

  const end = await cb.next('match.end', 8000);
  assert.equal(end.matchId, startA.matchId);
  assert.equal(end.byForfeit, true);
  assert.equal(end.winner, startB.side);
  assert.equal(end.ranked, true);
  assert.ok(end.trophyDelta > 0, 'победа в PvP должна давать кубки');
  assert.equal((end.cards ?? []).length, 3, 'победа в PvP должна давать три карты');
  assert.ok(end.profile.trophies > 0);

  cb.close();
});

test('дружеский бой: сервер симулирует, но рейтинг не меняется', async () => {
  const a = await register();
  const b = await register();
  await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  const incoming = await api('GET', '/api/friends', undefined, b.token);
  await api('POST', `/api/friends/${incoming.body.incoming[0].friendshipId}/accept`, {}, b.token);

  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');
  await sleep(80);

  ca.send({ t: 'battle.invite', toUserId: b.user.id });
  const invite = await cb.next('battle.invite');
  cb.send({ t: 'battle.accept', inviteId: invite.inviteId });

  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  assert.equal(startA.ranked, false);
  assert.equal(startB.ranked, false);
  await ca.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  ca.close();

  const end = await cb.next('match.end', 8000);
  assert.equal(end.ranked, false);
  assert.equal(end.trophyDelta, 0);
  assert.equal((end.cards ?? []).length, 0);
  assert.equal(end.byForfeit, true);

  cb.close();
});

test('серверный бот-матч: бой симулируется и поражение сохраняется', async () => {
  const player = await register();
  const client = await TestClient.open(player.token);
  await client.next('hello');
  client.send({ t: 'queue.join' });

  const start = await client.next('match.start', 5000);
  assert.equal(start.mode, 'bot');
  assert.equal(start.ranked, true);
  assert.equal(start.opponent, null);

  const state = await client.nextWhere('match.state', (msg) => msg.matchId === start.matchId, 4000);
  assert.equal(state.towers.length, 6);
  assert.equal(state.blue.hand.length, 4);

  const legacy = await api(
    'POST',
    '/api/match/bot-result',
    { winner: 'blue', difficulty: 'tactician', blueCrowns: 3, redCrowns: 0, duration: 90 },
    player.token
  );
  assert.equal(legacy.status, 404, 'клиент не может сам сообщить результат боя с ботом');

  client.send({ t: 'match.input', action: 'forfeit' });
  const end = await client.next('match.end', 5000);
  assert.equal(end.matchId, start.matchId);
  assert.equal(end.byForfeit, true);
  assert.equal(end.winner, 'red');

  const after = await api('GET', '/api/me', undefined, player.token);
  assert.ok(after.body.profile.trophies >= 0, 'кубки не уходят в минус');
  assert.equal(after.body.profile.losses, 1);

  const history = await api('GET', '/api/history', undefined, player.token);
  const botMatch = history.body.matches.find((match: { mode: string }) => match.mode === 'bot');
  assert.ok(botMatch);
  assert.equal(botMatch.mySide, 'blue');
  assert.equal(botMatch.winner, 'red');
  client.close();
});

test('лидерборд: кубки, места и текущий игрок', async () => {
  const player = await register();
  await app.store.mutateProfile(player.user.id, (state) => {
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

test('PvP: реконнект сохраняет место в бою', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  await cb.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  ca.close();

  const away = await cb.next('match.opponent_disconnected', 4000);
  assert.equal(away.matchId, startA.matchId);
  assert.ok(away.secondsLeft > 0);

  const ca2 = await TestClient.open(a.token);
  const resume = await ca2.next('match.resume', 4000);
  assert.equal(resume.matchId, startA.matchId);
  assert.equal(resume.side, startA.side);

  const back = await cb.next('match.opponent_reconnected', 4000);
  assert.equal(back.matchId, startA.matchId);

  const state = await ca2.nextWhere('match.state', (msg) => msg.matchId === startA.matchId, 4000);
  assert.ok(Array.isArray(state.towers) && state.towers.length === 6);

  ca2.close();
  cb.close();
});

test('PvP: истечение grace-периода засчитывает поражение', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  await cb.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  ca.close();
  await cb.next('match.opponent_disconnected', 4000);

  const end = await cb.next('match.end', 5000);
  assert.equal(end.byForfeit, true);
  assert.equal(end.winner, startB.side);

  cb.close();
});

test('телеметрия карт: серверный PvP-матч попадает в агрегаты', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  await cb.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  ca.close();
  const end = await cb.next('match.end', 8000);
  assert.equal(end.matchId, startA.matchId);
  assert.equal(end.winner, startB.side);

  const report = await api('GET', '/api/balance/cards?mode=ranked&days=1');
  assert.equal(report.status, 200, JSON.stringify(report.body));
  assert.equal(report.body.mode, 'ranked');
  assert.ok(report.body.sample.matches >= 1, 'должен быть хотя бы один матч');
  assert.equal(report.body.sample.sideDecks, report.body.sample.matches * 2);
  assert.equal(report.body.cards.length, CARD_ORDER.length);

  const byId = new Map<string, any>(report.body.cards.map((row: any) => [row.cardId, row]));
  for (const cardId of DEFAULT_BLUE_DECK) {
    const row = byId.get(cardId);
    assert.ok(row, 'нет строки телеметрии для ' + cardId);
    assert.ok(row.matches >= 1, 'карта не попала в выборку: ' + cardId);
    assert.equal(row.matches, row.wins + row.losses + row.draws);
    assert.ok(row.useRate > 0 && row.useRate <= 100, 'use rate вне диапазона: ' + row.useRate);
    assert.ok(
      row.winRate === null || (row.winRate >= 0 && row.winRate <= 100),
      'win rate вне диапазона: ' + row.winRate
    );
  }
  cb.close();
});
test('PvP: звуковые события боя приходят обоим игрокам', async () => {
  const a = await register();
  const b = await register();
  const ca = await TestClient.open(a.token);
  const cb = await TestClient.open(b.token);
  await ca.next('hello');
  await cb.next('hello');

  ca.send({ t: 'queue.join' });
  cb.send({ t: 'queue.join' });
  const [startA] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  const state = await ca.nextWhere('match.state', (msg) => msg.matchId === startA.matchId);

  const mine = startA.side === 'blue' ? state.blue : state.red;
  const slot = mine.hand.findIndex(
    (card: CardId) => CARD_DEFS[card].cost <= mine.energy && CARD_DEFS[card].role !== 'spell'
  );
  assert.ok(slot >= 0, 'должна быть доступная карта');
  ca.send({
    t: 'match.input',
    action: 'play',
    slot,
    x: 300,
    y: startA.side === 'blue' ? 520 : 320,
  });

  const isDeployCue = (msg: any): boolean =>
    msg.t === 'match.state' &&
    (msg.events ?? []).some((event: any) => event.k === 's' && event.cue?.id === 'deploy');

  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (ca.messages.some(isDeployCue) && cb.messages.some(isDeployCue)) break;
    await sleep(20);
  }
  assert.ok(ca.messages.some(isDeployCue), 'игрок, сыгравший карту, должен получить звук деплоя');
  assert.ok(cb.messages.some(isDeployCue), 'соперник тоже должен слышать деплой');

  ca.close();
  cb.close();
});


test('сундуки: четыре слота пусты, бонус дня открывается один раз', async () => {
  const me = await register();
  const before = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(before.status, 200, JSON.stringify(before.body));
  assert.equal(before.body.slots.length, 4);
  assert.ok(before.body.slots.every((slot: any) => slot === null));
  assert.equal(before.body.dailyBonus.available, true);

  const daily = await api('POST', '/api/chests/daily/claim', {}, me.token);
  assert.equal(daily.status, 200, JSON.stringify(daily.body));
  assert.equal(daily.body.tier, 'common');
  assert.equal(daily.body.source, 'daily');
  assert.ok(daily.body.rewards.coins > 0);
  assert.ok(daily.body.rewards.cards.length >= 1);
  assert.ok(daily.body.profile.coins >= daily.body.rewards.coins);

  const again = await api('POST', '/api/chests/daily/claim', {}, me.token);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'daily_chest_claimed');

  const shop = await api('GET', '/api/shop', undefined, me.token);
  assert.equal(shop.status, 200, JSON.stringify(shop.body));
  assert.equal(shop.body.dailyChest.available, false);
});

test('сундуки: победа в рейтинге может дать сундук, открытие выдаёт награды один раз', async () => {
  const me = await register();
  const chest = await maybeDropChest(app.store, config, me.user.id);
  assert.ok(chest, 'при rng=0.1 и первой победе сундук должен выпасть');

  const afterWin = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(afterWin.status, 200, JSON.stringify(afterWin.body));
  assert.equal(afterWin.body.winsToday, 1);
  const filled = afterWin.body.slots.filter((slot: any) => slot !== null);
  assert.equal(filled.length, 1);
  assert.equal(filled[0].tier, chest.tier);

  const opened = await api('POST', `/api/chests/${filled[0].id}/open`, {}, me.token);
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  assert.ok(opened.body.rewards.coins > 0);
  assert.ok(opened.body.rewards.cards.length >= 1);
  assert.equal(opened.body.chest.id, filled[0].id);

  const again = await api('POST', `/api/chests/${filled[0].id}/open`, {}, me.token);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'chest_already_opened');

  const afterOpen = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(afterOpen.body.slots.filter((slot: any) => slot !== null).length, 0);
});

test('сундуки: после четырёх побед новые не выпадают, даже если слоты свободны', async () => {
  const me = await register();
  for (let index = 0; index < 5; index += 1) {
    await maybeDropChest(app.store, config, me.user.id);
  }

  const chests = await api('GET', '/api/chests', undefined, me.token);
  const filled = chests.body.slots.filter((slot: any) => slot !== null);
  assert.equal(chests.body.winsToday, 4);
  assert.equal(filled.length, 4, 'четыре слота должны быть заполнены, пятый сундук не создаётся');

  // Освобождаем один слот: пятая победа уже была, поэтому новый сундук не падает.
  const first = filled[0];
  const opened = await api('POST', `/api/chests/${first.id}/open`, {}, me.token);
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  const afterOpen = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(afterOpen.body.slots.filter((slot: any) => slot !== null).length, 3);

  const sixth = await maybeDropChest(app.store, config, me.user.id);
  assert.equal(sixth, null, 'после четырёх побед сундук не падает даже при свободном слоте');
  const afterSixth = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(afterSixth.body.winsToday, 5);
});


test('сундуки: магазин продаёт три тира за монеты и ограничивает покупки', async () => {
  const me = await register();
  await app.store.mutateProfile(me.user.id, (state) => {
    state.coins = 5000;
  });

  const shop = await api('GET', '/api/shop', undefined, me.token);
  assert.equal(shop.status, 200, JSON.stringify(shop.body));
  assert.equal(shop.body.freeChestSlots, 4);
  assert.equal(shop.body.chestOffers.length, 3);
  assert.deepEqual(
    shop.body.chestOffers.map((offer: any) => offer.tier),
    ['common', 'rare', 'epic']
  );
  assert.equal(shop.body.chestOffers[0].price, 300);

  const buy = await api('POST', '/api/chests/shop/buy', { tier: 'common' }, me.token);
  assert.equal(buy.status, 200, JSON.stringify(buy.body));
  assert.equal(buy.body.chest.source, 'shop');
  assert.equal(buy.body.chest.tier, 'common');
  assert.equal(buy.body.coins, 4700);
  assert.equal(buy.body.freeChestSlots, 3);

  const again = await api('POST', '/api/chests/shop/buy', { tier: 'common' }, me.token);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'chest_already_bought_today');

  const rare = await api('POST', '/api/chests/shop/buy', { tier: 'rare' }, me.token);
  assert.equal(rare.status, 200, JSON.stringify(rare.body));
  assert.equal(rare.body.chest.tier, 'rare');

  const epic = await api('POST', '/api/chests/shop/buy', { tier: 'epic' }, me.token);
  assert.equal(epic.status, 200, JSON.stringify(epic.body));
  assert.equal(epic.body.chest.tier, 'epic');
  assert.equal(epic.body.freeChestSlots, 1);

  const chests = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(chests.body.slots.filter((slot: any) => slot !== null).length, 3);
  assert.ok(chests.body.slots.some((slot: any) => slot?.source === 'shop'));

  const broke = await register();
  const noMoney = await api('POST', '/api/chests/shop/buy', { tier: 'common' }, broke.token);
  assert.equal(noMoney.status, 400);
  assert.equal(noMoney.body.error.code, 'not_enough_coins');
});

test('безопасность: prototype-колода и прямая запись прогресса отклоняются', async () => {
  const player = await register();
  const badDeck = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString'];
  const deck = await api('PUT', '/api/decks/0', { name: 'bad', cards: badDeck }, player.token);
  assert.equal(deck.status, 400);

  const legacy = await api('PUT', '/api/cards', { cards: {}, coins: 1_000_000 }, player.token);
  assert.equal(legacy.status, 404);

  const upgrade = await api('POST', `/api/cards/${CARD_ORDER[0]}/upgrade`, {}, player.token);
  assert.equal(upgrade.status, 409, 'без копий апгрейд невозможен');
});

test('апгрейд карты: сервер списывает копии и монеты, старые эндпоинты закрыты', async () => {
  const player = await register();
  const cardId = CARD_ORDER[0];
  await app.store.mutateProfile(player.user.id, (state) => {
    state.coins = 1000;
    state.cards[cardId].copies = 10;
  });
  const upgraded = await api('POST', `/api/cards/${cardId}/upgrade`, {}, player.token);
  assert.equal(upgraded.status, 200, JSON.stringify(upgraded.body));
  assert.equal(upgraded.body.cards[cardId].level, 2);
  assert.ok(upgraded.body.profile.coins < 1000, 'монеты должны быть списаны');

  const legacy = await api(
    'PUT',
    '/api/cards',
    { cards: { [cardId]: { level: 10, copies: 1_000_000 } }, coins: 9_999_999 },
    player.token
  );
  assert.equal(legacy.status, 404);
  const me = await api('GET', '/api/me', undefined, player.token);
  assert.equal(me.body.cards[cardId].level, 2);
  assert.ok(me.body.profile.coins < 1000);
});

test('HTTP: битый JSON и некорректный percent-encoding не роняют процесс', async () => {
  const brokenJson = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal(brokenJson.status, 400);
  await brokenJson.text();

  const brokenUri = await fetch(base + '/api/users/%E0%A4%A');
  assert.equal(brokenUri.status, 400);
  await brokenUri.text();

  const health = await api('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.db, 'ok');
});

test('WS: долгоживущий токен в query больше не принимается', async () => {
  const player = await register();
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}?token=${encodeURIComponent(player.token)}`);
    const timer = setTimeout(() => reject(new Error('ws response timeout')), 3000);
    ws.once('open', () => {
      clearTimeout(timer);
      ws.close();
      reject(new Error('token query was accepted'));
    });
    ws.once('unexpected-response', (_request, response) => {
      clearTimeout(timer);
      assert.equal(response.statusCode, 401);
      response.resume();
      resolve();
    });
    ws.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
});

test('сессии: logout отзывает все токены пользователя', async () => {
  const player = await register();
  const me = await api('GET', '/api/me', undefined, player.token);
  assert.equal(me.status, 200);
  const fresh = me.body.token as string;

  const logout = await api('POST', '/api/auth/logout', {}, fresh);
  assert.equal(logout.status, 200);

  const after = await api('GET', '/api/me', undefined, fresh);
  assert.equal(after.status, 401);
  const old = await api('GET', '/api/me', undefined, player.token);
  assert.equal(old.status, 401);
});

test('сундуки: параллельная покупка не даёт бесплатный сундук', async () => {
  const me = await register();
  await app.store.mutateProfile(me.user.id, (state) => {
    state.coins = 1000;
  });
  const [first, second] = await Promise.all([
    api('POST', '/api/chests/shop/buy', { tier: 'common' }, me.token),
    api('POST', '/api/chests/shop/buy', { tier: 'common' }, me.token),
  ]);
  assert.equal([first.status, second.status].filter((status) => status === 200).length, 1);
  assert.equal([first.status, second.status].filter((status) => status === 409).length, 1);

  const after = await api('GET', '/api/me', undefined, me.token);
  assert.equal(after.body.profile.coins, 700);
  const chests = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(chests.body.slots.filter((slot: any) => slot !== null).length, 1);
});

test('сундуки: параллельное открытие награждает ровно один раз', async () => {
  const me = await register();
  const chest = await maybeDropChest(app.store, config, me.user.id);
  assert.ok(chest);
  const [first, second] = await Promise.all([
    api('POST', `/api/chests/${chest.id}/open`, {}, me.token),
    api('POST', `/api/chests/${chest.id}/open`, {}, me.token),
  ]);
  assert.equal([first.status, second.status].filter((status) => status === 200).length, 1);
  assert.equal([first.status, second.status].filter((status) => status === 409).length, 1);
  const after = await api('GET', '/api/chests', undefined, me.token);
  assert.equal(after.body.slots.filter((slot: any) => slot !== null).length, 0);
});
