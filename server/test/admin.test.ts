import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config';
import { createApp, type AppHandle } from '../src/app';

const config = loadConfig({
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  authSecret: 'admin-test-secret',
  adminSecret: 'top-secret-admin-key',
  rateLimitEnabled: false,
  emailVerificationEnabled: false,
});

let app: AppHandle;
let base = '';

async function call(
  method: string,
  path: string,
  body?: unknown,
  adminKey?: string,
  token?: string
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (adminKey !== undefined) headers['x-admin-key'] = adminKey;
  if (token) headers.authorization = 'Bearer ' + token;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test.before(async () => {
  app = await createApp(config);
  base = 'http://127.0.0.1:' + (await app.listen());
});

test.after(async () => {
  await app.close();
});

test('admin API protects routes, edits players, bans and browses tables safely', async () => {
  const reg = await call('POST', '/api/auth/register', {
    email: 'adminplayer@arena.test',
    nick: 'AdminTarget',
    password: 'secret123',
  });
  assert.equal(reg.status, 201);
  const userId = reg.body.user.id as number;
  const token = reg.body.token as string;

  assert.equal((await call('GET', '/api/admin/stats')).status, 401);
  assert.equal((await call('GET', '/api/admin/stats', undefined, 'wrong-key')).status, 401);

  const stats = await call('GET', '/api/admin/stats', undefined, 'top-secret-admin-key');
  assert.equal(stats.status, 200);
  assert.equal(stats.body.totalPlayers, 1);
  assert.equal(stats.body.newPlayers24h, 1);
  assert.equal(typeof stats.body.activeBattles, 'number');
  assert.equal(typeof stats.body.onlineSockets, 'number');

  const byEmail = await call(
    'GET',
    '/api/admin/players?q=adminplayer%40arena.test',
    undefined,
    'top-secret-admin-key'
  );
  assert.equal(byEmail.status, 200);
  assert.equal(byEmail.body.total, 1);
  assert.equal(byEmail.body.players[0].id, userId);
  assert.equal(byEmail.body.players[0].emailVerified, true);
  assert.equal(byEmail.body.players[0].banned, false);
  assert.equal(byEmail.body.players[0].pass_hash, undefined);

  const injection = await call(
    'GET',
    '/api/admin/players?q=' + encodeURIComponent("' OR 1=1 --"),
    undefined,
    'top-secret-admin-key'
  );
  assert.equal(injection.status, 200);
  assert.equal(injection.body.total, 0);

  const updated = await call(
    'PATCH',
    '/api/admin/players/' + userId,
    { coins: 12345, trophies: 777, emailVerified: false },
    'top-secret-admin-key'
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.body.player.coins, 12345);
  assert.equal(updated.body.player.trophies, 777);
  assert.equal(updated.body.player.emailVerified, false);

  const badBan = await call(
    'PATCH',
    '/api/admin/players/' + userId,
    { banned: true },
    'top-secret-admin-key'
  );
  assert.equal(badBan.status, 400);
  assert.equal(badBan.body.error.code, 'ban_reason_required');

  const banned = await call(
    'PATCH',
    '/api/admin/players/' + userId,
    { banned: true, banReason: 'Нарушение правил' },
    'top-secret-admin-key'
  );
  assert.equal(banned.status, 200);
  assert.equal(banned.body.player.banned, true);
  assert.equal(banned.body.player.banReason, 'Нарушение правил');

  const loginBanned = await call('POST', '/api/auth/login', {
    email: 'adminplayer@arena.test',
    password: 'secret123',
  });
  assert.equal(loginBanned.status, 403);
  assert.equal(loginBanned.body.error.code, 'account_banned');
  const meOldToken = await call('GET', '/api/me', undefined, undefined, token);
  assert.equal(meOldToken.status, 401, 'старый токен отозван при бане');

  const unbanned = await call(
    'PATCH',
    '/api/admin/players/' + userId,
    { banned: false },
    'top-secret-admin-key'
  );
  assert.equal(unbanned.status, 200);
  assert.equal(unbanned.body.player.banned, false);
  const login = await call('POST', '/api/auth/login', {
    email: 'adminplayer@arena.test',
    password: 'secret123',
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);

  const tables = await call('GET', '/api/admin/tables', undefined, 'top-secret-admin-key');
  assert.equal(tables.status, 200);
  const usersTable = tables.body.tables.find((entry: { name: string }) => entry.name === 'users');
  assert.ok(usersTable);
  assert.ok(!usersTable.columns.includes('pass_hash'));
  assert.ok(!usersTable.columns.includes('verify_code_hash'));

  const rows = await call('GET', '/api/admin/tables/users', undefined, 'top-secret-admin-key');
  assert.equal(rows.status, 200);
  assert.equal(rows.body.rows.length, 1);
  assert.equal(rows.body.rows[0].id, userId);
  assert.equal(rows.body.rows[0].pass_hash, undefined);
  assert.equal(rows.body.rows[0].verify_code_hash, undefined);

  assert.equal(
    (await call('GET', '/api/admin/tables/not_a_table', undefined, 'top-secret-admin-key')).status,
    404
  );
  assert.equal(
    (
      await call(
        'PATCH',
        '/api/admin/players/' + userId,
        { unknown: 1 },
        'top-secret-admin-key'
      )
    ).status,
    400
  );
});
