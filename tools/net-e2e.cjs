const assert = require('node:assert/strict');
const { createApp } = require('../server/dist/server/src/app');
const { loadConfig } = require('../server/dist/server/src/config');
const { ArenaApi } = require('../.sim-build/net/api');
const { ArenaSocket } = require('../.sim-build/net/socket');
const { syncEngineFromState, hudFromState, resultFromEnd } = require('../.sim-build/net/remoteMatch');
const { GameEngine } = require('../.sim-build/game/engine');
const { CARDS } = require('../.sim-build/game/constants');

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
  key: (i) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function register(api, n) {
  const session = await api.register({ email: `e2e${n}@arena.test`, nick: `E2E${n}`, password: 'secret123' });
  api.setToken(session.token);
  return session;
}

function collector(socket) {
  const messages = [];
  socket.onMessage((msg) => messages.push(msg));
  return {
    messages,
    async wait(type, predicate = () => true, timeout = 8000) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const index = messages.findIndex((msg) => msg.t === type && predicate(msg));
        if (index >= 0) return messages.splice(index, 1)[0];
        await sleep(20);
      }
      throw new Error('timeout waiting for ' + type + '; got ' + messages.map((m) => m.t).join(','));
    },
  };
}

async function main() {
  const config = loadConfig({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    authSecret: 'e2e-secret',
    matchWindowMs: 1200,
    queueTickMs: 40,
    reconnectGraceMs: 500,
  });
  const app = await createApp(config);
  const port = await app.listen();
  const base = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  const apiA = new ArenaApi(base);
  const apiB = new ArenaApi(base);
  const a = await register(apiA, 1);
  const b = await register(apiB, 2);
  console.log('PASS register + session', a.user.nick, a.user.tag);

  const request = await apiA.requestFriend(b.user.id);
  assert.equal(request.status, undefined);
  const friendsB = await apiB.friends();
  await apiB.acceptFriend(friendsB.incoming[0].friendshipId);
  const friendsA = await apiA.friends();
  assert.equal(friendsA.friends.length, 1);
  console.log('PASS friends request + accept');

  const bot = await apiA.reportBotResult({
    winner: 'blue',
    difficulty: 'tactician',
    blueCrowns: 3,
    redCrowns: 0,
    duration: 95,
  });
  assert.ok(bot.trophyDelta > 0, 'bot win must award trophies');
  assert.equal(bot.cards.length, 3);
  const refreshed = await apiA.me();
  assert.ok(refreshed.profile.trophies > 0);
  console.log('PASS bot rewards via client API, trophies', refreshed.profile.trophies, 'cards', bot.cards.length);

  const socketA = new ArenaSocket(wsUrl);
  const socketB = new ArenaSocket(wsUrl);
  const collectA = collector(socketA);
  const collectB = collector(socketB);
  await socketA.connect(a.token);
  await socketB.connect(b.token);
  await collectA.wait('hello');
  await collectB.wait('hello');

  const presence = await collectA.wait('presence.update');
  assert.equal(presence.userId, b.user.id);
  console.log('PASS presence event');

  socketA.send({ t: 'queue.join' });
  socketB.send({ t: 'queue.join' });
  const startA = await collectA.wait('match.start');
  const startB = await collectB.wait('match.start');
  assert.equal(startA.matchId, startB.matchId);
  assert.notEqual(startA.side, startB.side);
  console.log('PASS matchmaking', startA.mode, startA.side, 'vs', startB.side);

  const engine = new GameEngine(() => {}, undefined, { audio: null });
  const state = await collectA.wait('match.state', (msg) => msg.matchId === startA.matchId);
  syncEngineFromState(engine, state, startA.side);
  assert.equal(engine.towers.length, 6);
  const baseHud = engine.getSnapshot();
  const hud = hudFromState(state, startA.side, baseHud, null, null);
  assert.equal(hud.mode, 'online');
  assert.equal(hud.blue.hand.length, 4);
  assert.ok(hud.blue.citadelHp > 0);
  console.log('PASS snapshot -> engine/HUD sync, hand:', hud.blue.hand.join(','));

  const mine = startA.side === 'blue' ? state.blue : state.red;
  const slot = mine.hand.findIndex((card) => CARDS[card].cost <= mine.energy);
  assert.ok(slot >= 0, 'expected an affordable card');
  socketA.send({ t: 'match.input', action: 'play', slot, x: 270, y: mine === state.blue ? 520 : 300 });

  const played = await collectA.wait(
    'match.state',
    (msg) => msg.units.some((unit) => unit.tm === startA.side),
    8000
  );
  syncEngineFromState(engine, played, startA.side);
  assert.ok(engine.units.some((unit) => unit.team === startA.side));
  assert.ok(engine.isPocketUnlocked(startA.side, 'left') === false);
  console.log('PASS server accepted input, synced units:', engine.units.length);

  const hudAfter = hudFromState(played, startA.side, baseHud, hud, null);
  assert.ok(hudAfter.blue.energy <= hud.blue.energy);
  console.log('PASS HUD energy after play:', hud.blue.energy, '->', hudAfter.blue.energy);

  socketA.close();
  const end = await collectB.wait('match.end', () => true, 8000);
  assert.equal(end.byForfeit, true);
  const result = resultFromEnd(end, startB.side);
  assert.equal(result.winner, startB.side);
  assert.ok(end.blueStats && end.redStats);
  console.log('PASS match.end + result, trophy delta', end.trophyDelta);

  socketB.close();
  await app.close();
  console.log('\nE2E OK');
}

main().catch(async (error) => {
  console.error('E2E FAILED:', error);
  process.exit(1);
});
