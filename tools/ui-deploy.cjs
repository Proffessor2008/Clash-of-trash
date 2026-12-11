const fs = require('node:fs');
const path = require('node:path');

const CDP = 'http://127.0.0.1:9223';
const APP = 'http://127.0.0.1:8788/';
const OUT = path.resolve('.shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const NEW_CARDS = ['Бастион', 'Ремонтник', 'Тень', 'Гаубица', 'Речной зверь', 'Искра'];
const DECK = ['bulwark', 'medic', 'stalker', 'mortar', 'leviathan', 'imp', 'frost', 'orb'];
const SPOTS = {
  'Бастион': [0.3, 0.7],
  'Ремонтник': [0.42, 0.78],
  'Тень': [0.58, 0.72],
  'Гаубица': [0.7, 0.8],
  'Речной зверь': [0.5, 0.66],
  'Искра': [0.66, 0.68],
};

async function pageTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(CDP + '/json/list')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('no CDP page');
}

async function main() {
  const target = await pageTarget();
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
  const waitFor = async (expression, timeoutMs = 12000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return true;
      await sleep(200);
    }
    return false;
  };
  const clickAt = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(50);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const rectOf = (text) => evaluate(`(() => {
    const needle = ${JSON.stringify(text)}.toUpperCase();
    const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').replace(/\\s+/g, ' ').toUpperCase().includes(needle));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  const capture = async (name, clip) => {
    const shot = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, 'base64'));
    console.log('saved', name);
  };
  const canvasRect = () => evaluate("(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()");

  await send('Page.navigate', { url: APP });
  await sleep(1000);
  await evaluate(`localStorage.setItem('reactor_arena_deck_blue_v2', ${JSON.stringify(JSON.stringify(DECK))}); true`);
  await send('Page.navigate', { url: APP });
  await sleep(1200);
  await waitFor("document.body.innerText.includes('В БОЙ')");
  const battleBtn = await rectOf('В БОЙ');
  await clickAt(battleBtn.x, battleBtn.y);
  await sleep(2200);

  const canvas = await canvasRect();
  const deployed = new Set();

  for (let tick = 0; tick < 26 && deployed.size < 4; tick++) {
    for (const name of NEW_CARDS) {
      if (deployed.has(name)) continue;
      const card = await rectOf(name);
      if (!card) continue;
      const spot = SPOTS[name];
      await clickAt(card.x, card.y);
      await sleep(120);
      await clickAt(canvas.left + canvas.width * spot[0], canvas.top + canvas.height * spot[1]);
      await sleep(280);
      deployed.add(name);
      console.log('deployed', name);
      await sleep(500);
      break;
    }
    await sleep(900);
  }

  await sleep(600);
  await capture('units-medic.png');
  await capture('units-zoom.png', { x: 6, y: 380, width: 418, height: 300, scale: 2.6 });
  console.log('deployed set:', [...deployed].join(', '));
  ws.close();
}

main().catch((error) => { console.error('DEPLOY FAILED', error); process.exit(1); });
