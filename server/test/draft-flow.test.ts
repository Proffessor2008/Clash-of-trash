import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { loadConfig } from '../src/config';
import { createApp, type AppHandle } from '../src/app';

const config = loadConfig({
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  authSecret: 'draft-test',
  rateLimitEnabled: false,
  emailVerificationEnabled: false,
  matchWindowMs: 800,
  queueTickMs: 40,
  inviteTtlMs: 8000,
  reconnectGraceMs: 600,
  rng: () => 0.1,
});

let app: AppHandle;
let base = '';
let wsBase = '';
let seq = 0;

test.before(async () => {
  app = await createApp(config);
  const port = await app.listen();
  base = 'http://127.0.0.1:' + port;
  wsBase = 'ws://127.0.0.1:' + port + '/ws';
});

test.after(async () => {
  await app.close();
});

async function api(method: string, path: string, body?: unknown, token?: string): Promise<any> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = 'Bearer ' + token;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function register(): Promise<any> {
  seq += 1;
  const result = await api('POST', '/api/auth/register', {
    email: 'draft' + seq + '@arena.test',
    nick: 'Драфт' + seq,
    password: 'secret123',
  });
  assert.equal(result.user.id > 0, true);
  return result;
}

class Client {
  public readonly ws: WebSocket;
  public messages: any[] = [];
  private waiters: Array<{ type: string; resolve: (msg: any) => void; timer: NodeJS.Timeout }> = [];

  constructor(ticket: string) {
    this.ws = new WebSocket(wsBase + '?ticket=' + encodeURIComponent(ticket));
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      const index = this.waiters.findIndex((waiter) => waiter.type === msg.t);
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
        return;
      }
      this.messages.push(msg);
    });
  }

  public open(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  public static async connect(token: string): Promise<Client> {
    const response = await fetch(base + '/api/ws-ticket', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({ role: 'game' }),
    });
    if (!response.ok) throw new Error('ws ticket failed: ' + response.status);
    const { ticket } = (await response.json()) as { ticket: string };
    const client = new Client(ticket);
    await client.open();
    return client;
  }

  public send(message: unknown): void {
    this.ws.send(JSON.stringify(message));
  }

  public next(type: string, timeoutMs = 5000): Promise<any> {
    const existing = this.messages.find((msg) => msg.t === type);
    if (existing) {
      this.messages.splice(this.messages.indexOf(existing), 1);
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = this.waiters.findIndex((waiter) => waiter.timer === timer);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new Error('timeout waiting for ' + type));
      }, timeoutMs);
      this.waiters.push({ type, resolve, timer });
    });
  }

  public close(): void {
    this.ws.close();
  }
}

test('Hub: приглашение в Мегавыбор запускает драфт и бой', async () => {
  const a = await register();
  const b = await register();
  await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  const incoming = await api('GET', '/api/friends', undefined, b.token);
  await api('POST', '/api/friends/' + incoming.incoming[0].friendshipId + '/accept', {}, b.token);

  const ca = await Client.connect(a.token);
  const cb = await Client.connect(b.token);
  await Promise.all([ca.next('hello'), cb.next('hello')]);

  ca.send({ t: 'battle.invite', toUserId: b.user.id, friendlyMode: 'megadraft' });
  const invite = await cb.next('battle.invite');
  assert.equal(invite.friendlyMode, 'megadraft');
  cb.send({ t: 'battle.accept', inviteId: invite.inviteId });

  let [stateA, stateB] = await Promise.all([ca.next('draft.state'), cb.next('draft.state')]);
  assert.equal(stateA.mode, 'megadraft');
  assert.equal(stateA.pool.length, 30);

  for (let turn = 0; turn < 16; turn += 1) {
    const side = stateA.turn;
    const actor = side === stateA.yourSide ? ca : cb;
    const actorState = side === stateA.yourSide ? stateA : stateB;
    const card = actorState.pool.find((entry: any) => entry.owner === null);
    assert.ok(card);
    actor.send({ t: 'draft.pick', draftId: stateA.draftId, cardId: card.id });
    [stateA, stateB] = await Promise.all([ca.next('draft.state'), cb.next('draft.state')]);
  }

  assert.equal(stateA.yourPicks.length, 8);
  assert.equal(stateB.yourPicks.length, 8);
  const [startA, startB] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  assert.equal(startA.mode, 'friendly');
  assert.equal(startA.friendlyMode, 'megadraft');
  assert.equal(startA.matchId, startB.matchId);

  ca.close();
  cb.close();
});


test('Hub: обычный драфт даёт обоим выбирать параллельно и запускает бой', async () => {
  const a = await register();
  const b = await register();
  await api('POST', '/api/friends/request', { userId: b.user.id }, a.token);
  const incoming = await api('GET', '/api/friends', undefined, b.token);
  await api('POST', '/api/friends/' + incoming.incoming[0].friendshipId + '/accept', {}, b.token);

  const ca = await Client.connect(a.token);
  const cb = await Client.connect(b.token);
  await Promise.all([ca.next('hello'), cb.next('hello')]);

  ca.send({ t: 'battle.invite', toUserId: b.user.id, friendlyMode: 'draft' });
  const invite = await cb.next('battle.invite');
  cb.send({ t: 'battle.accept', inviteId: invite.inviteId });

  let [stateA, stateB] = await Promise.all([ca.next('draft.state'), cb.next('draft.state')]);
  assert.equal(stateA.mode, 'draft');
  assert.ok(stateA.offer);
  assert.ok(stateB.offer, 'второй игрок тоже выбирает сразу');

  for (let round = 0; round < 4; round += 1) {
    ca.send({ t: 'draft.pick', draftId: stateA.draftId, cardId: stateA.offer![0] });
    cb.send({ t: 'draft.pick', draftId: stateA.draftId, cardId: stateB.offer![0] });
    await ca.next('draft.state');
    stateA = await ca.next('draft.state');
    await cb.next('draft.state');
    stateB = await cb.next('draft.state');
  }

  assert.equal(stateA.yourPicks.length, 4);
  assert.equal(stateB.yourPicks.length, 4);
  const [startA] = await Promise.all([ca.next('match.start'), cb.next('match.start')]);
  assert.equal(startA.mode, 'friendly');
  assert.equal(startA.friendlyMode, 'draft');

  ca.close();
  cb.close();
});
