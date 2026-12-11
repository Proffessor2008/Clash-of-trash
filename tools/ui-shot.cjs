const fs = require('node:fs');
const path = require('node:path');

const CDP = 'http://127.0.0.1:9223';
const APP = 'http://127.0.0.1:8788/';
const OUT = path.resolve('.shots');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pageTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(CDP + '/json/list');
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('no CDP page target');
}

async function main() {
  const target = await pageTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 1, mobile: false });

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return result.result ? result.result.value : undefined;
  };
  const waitFor = async (expression, timeoutMs = 12000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return true;
      await sleep(200);
    }
    return false;
  };
  const clickText = async (text) =>
    evaluate(`(() => {
      const needle = ${JSON.stringify(text)}.toUpperCase();
      const buttons = [...document.querySelectorAll('button')];
      const b = buttons.find((el) => (el.textContent || '').replace(/\\s+/g, ' ').toUpperCase().includes(needle));
      if (b) { b.click(); return true; }
      return false;
    })()`);
  const capture = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
    console.log('saved', name);
  };

  // 1. Battle screen
  await send('Page.navigate', { url: APP });
  await sleep(1500);
  await waitFor("document.body.innerText.includes('В БОЙ')");
  const clickedBattle = await clickText('В БОЙ');
  console.log('click battle:', clickedBattle);
  await sleep(5000);
  await capture('battle.png');

  // 2. Online auth modal
  await send('Page.navigate', { url: APP });
  await sleep(2000);
  console.log('click online:', await clickText('Онлайн'));
  await sleep(1200);
  await capture('online-auth.png');

  // 3. Logged-in lobby
  const credentials = { email: 'shot@arena.test', nick: 'Скриншот', password: 'secret123' };
  let response = await fetch(APP + 'api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  let session = await response.json();
  if (!session.token) {
    response = await fetch(APP + 'api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: credentials.email, password: credentials.password }),
    });
    session = await response.json();
  }
  if (!session.token) throw new Error('auth failed: ' + JSON.stringify(session));
  await evaluate(
    `localStorage.setItem('reactor_arena_session_v1', ${JSON.stringify(
      JSON.stringify({ token: session.token, userId: session.user.id, nick: session.user.nick, tag: session.user.tag })
    )}); true`
  );
  await send('Page.navigate', { url: APP });
  await sleep(2000);
  console.log('click online (restored):', await clickText('Онлайн'));
  await sleep(1800);
  await capture('online-lobby.png');

  ws.close();
}

main().catch((error) => {
  console.error('SHOT FAILED', error);
  process.exit(1);
});
