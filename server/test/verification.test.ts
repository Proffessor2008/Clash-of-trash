import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config';
import { createApp, type AppHandle } from '../src/app';
import { createServer } from 'node:http';
import type { Mailer } from '../src/mailer';
import { createNotisendMailer, describeMailProvider, getLastMailFailure, smtpHostFor } from '../src/mailer';

let now = 1_800_000_000_000;
const sent: Array<{ to: string; code: string }> = [];
const mailer: Mailer = {
  async sendVerificationCode(mail) {
    sent.push({ to: mail.to, code: mail.code });
  },
};

const config = loadConfig({
  port: 0,
  host: '127.0.0.1',
  dbPath: ':memory:',
  authSecret: 'verify-test',
  rateLimitEnabled: false,
  emailVerificationEnabled: true,
  now: () => now,
});

let app: AppHandle;
let base = '';

async function api(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = 'Bearer ' + token;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test.before(async () => {
  app = await createApp(config, undefined, { mailer });
  base = 'http://127.0.0.1:' + (await app.listen());
});

test.after(async () => {
  await app.close();
});

test('email verification: register, verify, login, resend and expiry', async () => {
  sent.length = 0;

  const reg = await api('POST', '/api/auth/register', {
    email: 'verify1@arena.test',
    nick: 'VerifyOne',
    password: 'secret123',
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.verificationRequired, true);
  assert.equal(reg.body.email, 'verify1@arena.test');
  assert.equal(reg.body.token, undefined);
  assert.equal(sent.length, 1);
  assert.match(sent[0].code, /^\d{6}$/);

  const blocked = await api('POST', '/api/auth/login', {
    email: 'verify1@arena.test',
    password: 'secret123',
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'email_not_verified');

  const wrongCode = sent[0].code === '111111' ? '222222' : '111111';
  const bad = await api('POST', '/api/auth/verify', { email: 'verify1@arena.test', code: wrongCode });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'invalid_code');

  const verified = await api('POST', '/api/auth/verify', {
    email: 'verify1@arena.test',
    code: sent[0].code,
  });
  assert.equal(verified.status, 200);
  assert.ok(verified.body.token);
  const me = await api('GET', '/api/me', undefined, verified.body.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.nick, 'VerifyOne');

  // A verified account must sign in and cannot mint a session through /verify.
  const replay = await api('POST', '/api/auth/verify', { email: 'verify1@arena.test', code: '000000' });
  assert.equal(replay.status, 409);
  assert.equal(replay.body.error.code, 'already_verified');

  const login = await api('POST', '/api/auth/login', {
    email: 'verify1@arena.test',
    password: 'secret123',
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
});

test('email verification: resend cooldown, replacement code and expiry', async () => {
  sent.length = 0;
  const reg = await api('POST', '/api/auth/register', {
    email: 'verify2@arena.test',
    nick: 'VerifyTwo',
    password: 'secret123',
  });
  assert.equal(reg.status, 201);
  const firstCode = sent[0].code;

  const tooSoon = await api('POST', '/api/auth/resend', { email: 'verify2@arena.test' });
  assert.equal(tooSoon.status, 429);
  assert.equal(tooSoon.body.error.code, 'resend_too_soon');

  now += 61_000;
  const resent = await api('POST', '/api/auth/resend', { email: 'verify2@arena.test' });
  assert.equal(resent.status, 200);
  assert.equal(sent.length, 2);
  const secondCode = sent[1].code;

  if (firstCode !== secondCode) {
    const stale = await api('POST', '/api/auth/verify', { email: 'verify2@arena.test', code: firstCode });
    assert.equal(stale.status, 400);
  }
  const ok = await api('POST', '/api/auth/verify', { email: 'verify2@arena.test', code: secondCode });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);

  sent.length = 0;
  const reg3 = await api('POST', '/api/auth/register', {
    email: 'verify3@arena.test',
    nick: 'VerifyThree',
    password: 'secret123',
  });
  assert.equal(reg3.status, 201);
  now += 16 * 60_000;
  const expired = await api('POST', '/api/auth/verify', { email: 'verify3@arena.test', code: sent[0].code });
  assert.equal(expired.status, 400);
  assert.equal(expired.body.error.code, 'code_expired');
});

test('mail host detection: gmail, yandex and mail.ru', () => {
  assert.equal(smtpHostFor('user@gmail.com'), 'smtp.gmail.com');
  assert.equal(smtpHostFor('user@yandex.ru'), 'smtp.yandex.ru');
  assert.equal(smtpHostFor('user@mail.ru'), 'smtp.mail.ru');
});

test('mail provider priority: NotiSend, then Brevo, then Yandex, then Gmail', () => {
  const cfg = loadConfig({
    yandexUser: 'a@yandex.ru',
    yandexPass: 'pass',
    gmailUser: 'b@gmail.com',
    gmailPass: 'pass',
    brevoApiKey: undefined,
    notisendApiKey: undefined,
  });
  assert.equal(describeMailProvider(cfg), 'yandex');
  assert.equal(
    describeMailProvider(loadConfig({ yandexUser: 'a@yandex.ru', yandexPass: 'pass', brevoApiKey: 'key', notisendApiKey: undefined })),
    'brevo'
  );
  assert.equal(
    describeMailProvider(loadConfig({ yandexUser: 'a@yandex.ru', yandexPass: 'pass', brevoApiKey: 'key', notisendApiKey: 'nkey' })),
    'notisend'
  );
  assert.equal(describeMailProvider(loadConfig({ yandexUser: undefined, yandexPass: undefined, gmailUser: undefined, gmailPass: undefined, brevoApiKey: undefined, notisendApiKey: undefined })), 'off');
});

test('NotiSend API request format and error reporting', async () => {
  let respond: { status: number; body: unknown } = { status: 201, body: { id: 1, status: 'queued' } };
  let captured: any = null;
  const server = createServer((req, res) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      captured = {
        method: req.method,
        url: req.url,
        auth: req.headers.authorization,
        body: JSON.parse(data),
      };
      res.writeHead(respond.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(respond.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const mailer = createNotisendMailer(
    'test-key',
    `http://127.0.0.1:${address.port}/v1`,
    'Trash Manal',
    'sender@test.ru'
  );
  try {
    await mailer.sendVerificationCode({ to: 'player@test.ru', code: '482910', nick: 'Игрок' });
    assert.equal(captured.method, 'POST');
    assert.equal(captured.url, '/v1/email/messages');
    assert.equal(captured.auth, 'Bearer test-key');
    assert.equal(captured.body.from_email, 'sender@test.ru');
    assert.equal(captured.body.from_name, 'Trash Manal');
    assert.equal(captured.body.to, 'player@test.ru');
    assert.match(captured.body.text, /482910/);
    assert.match(captured.body.html, /482910/);

    respond = { status: 402, body: { errors: [{ code: 402, detail: 'Insufficient funds' }] } };
    await assert.rejects(() =>
      mailer.sendVerificationCode({ to: 'player@test.ru', code: '482910', nick: 'Игрок' })
    );
    assert.equal(getLastMailFailure()?.provider, 'notisend');
    assert.equal(getLastMailFailure()?.code, 'NOTISEND_402');
  } finally {
    server.close();
  }
});

test('email verification: retry registration with the same password', async () => {
  sent.length = 0;
  const first = await api('POST', '/api/auth/register', {
    email: 'verify4@arena.test',
    nick: 'VerifyFour',
    password: 'secret123',
  });
  assert.equal(first.status, 201);
  const again = await api('POST', '/api/auth/register', {
    email: 'verify4@arena.test',
    nick: 'VerifyFour',
    password: 'secret123',
  });
  assert.equal(again.status, 201);
  assert.equal(again.body.verificationRequired, true);
  assert.equal(sent.length, 2);

  const wrongPassword = await api('POST', '/api/auth/register', {
    email: 'verify4@arena.test',
    nick: 'VerifyFour',
    password: 'wrong-password',
  });
  assert.equal(wrongPassword.status, 409);
});
