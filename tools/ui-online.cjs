const fs = require('node:fs');
const path = require('node:path');

const APP = 'http://127.0.0.1:8789/';
const OUT = path.resolve('.shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(port) {
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
    if (!target) await sleep(250);
  }
  if (!target) throw new Error('no page on ' + port);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 1, mobile: false });

  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return res.result ? res.result.value : undefined;
  };
  return {
    ws,
    send,
    evaluate,
    waitFor: async (expression, timeoutMs = 15000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return true;
        await sleep(200);
      }
      return false;
    },
    clickAt: async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await sleep(50);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    rectOf: (text) => evaluate(`(() => {
      const needle = ${JSON.stringify(text)}.toUpperCase();
      const matches = [...document.querySelectorAll('button')].filter((b) =>
        (b.textContent || '').replace(/\\s+/g, ' ').toUpperCase().includes(needle)
      );
      const visible = matches.find((b) => {
        const r = b.getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return el && (el === b || b.contains(el));
      });
      const el = visible || matches[0];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`),
    text: () => evaluate('document.body.innerText'),
    capture: async (name, clip) => {
      const shot = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
      console.log('saved', name);
    },
  };
}

async function register(email, nick) {
  let res = await fetch(APP + 'api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, nick, password: 'secret123' }),
  });
  let session = await res.json();
  if (!session.token) {
    res = await fetch(APP + 'api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'secret123' }),
    });
    session = await res.json();
  }
  if (!session.token) throw new Error('auth failed ' + JSON.stringify(session));
  return session;
}

async function enterBattle(page, session) {
  await page.send('Page.navigate', { url: APP });
  await sleep(900);
  const stored = JSON.stringify({ token: session.token, userId: session.user.id, nick: session.user.nick, tag: session.user.tag });
  await page.evaluate(`localStorage.setItem('reactor_arena_session_v1', ${JSON.stringify(stored)}); true`);
  await page.send('Page.navigate', { url: APP });
  await sleep(1200);
  await page.waitFor("document.body.innerText.includes('В БОЙ')");
  const online = await page.rectOf('Онлайн');
  await page.clickAt(online.x, online.y);
  await page.waitFor("document.body.innerText.includes('ОНЛАЙН')");
  await page.waitFor("document.body.innerText.includes('Выйти')");
  await sleep(2000);
  const queue = await page.rectOf('В БОЙ');
  await page.clickAt(queue.x, queue.y);
  await sleep(900);
  const searching = (await page.text()).includes('Поиск');
  console.log(session.user.nick, 'searching:', searching);
  const started = await page.waitFor(
    "document.body.innerText.includes('Цитадель') && !document.body.innerText.includes('ОНЛАЙН')",
    25000
  );
  console.log(session.user.nick, 'battle started:', started);
  return started;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const [a1, a2] = await Promise.all([connect(9225), connect(9226)]);
  const stamp = Date.now();
  const [u1, u2] = await Promise.all([
    register('duel' + stamp + 'a@arena.test', 'Дуэлянт'),
    register('duel' + stamp + 'b@arena.test', 'Соперник'),
  ]);

  await Promise.all([enterBattle(a1, u1), enterBattle(a2, u2)]);
  await sleep(3500);

  console.log('--- page A ---');
  console.log((await a1.text()).split('\n').slice(0, 8).join(' | '));
  console.log('--- page B ---');
  console.log((await a2.text()).split('\n').slice(0, 8).join(' | '));

  await a1.capture('duel-a.png');
  await a2.capture('duel-b.png');

  // Deploy a card in A and verify B sees a new unit
  const canvasA = await a1.evaluate("(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()");
  const cardA = await a1.rectOf('Страж') || await a1.rectOf('Бастион') || await a1.rectOf('Стрелок');
  if (cardA && canvasA) {
    await a1.clickAt(cardA.x, cardA.y);
    await sleep(250);
    await a1.clickAt(canvasA.left + canvasA.width * 0.5, canvasA.top + canvasA.height * 0.72);
    console.log('deployed in A');
    await sleep(1500);
    await a2.capture('duel-b-after-deploy.png');
  } else {
    console.log('no card found in A');
  }

  a1.ws.close();
  a2.ws.close();
}

main().catch((error) => { console.error('DUEL FAILED', error); process.exit(1); });
