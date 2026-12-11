const APP = 'http://127.0.0.1:8789/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return r.result ? r.result.value : undefined; };
  return { ws, send, evaluate };
}

async function main() {
  const page = await connect(9225);
  await page.send('Page.enable');
  await page.send('Page.navigate', { url: APP });
  await sleep(1500);
  const click = async (x, y) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const buttons = await page.evaluate(`[...document.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { t: (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30), x: Math.round(r.left+r.width/2), y: Math.round(r.top+r.height/2), w: Math.round(r.width), h: Math.round(r.height) }; })`);
  console.log('menu buttons:', JSON.stringify(buttons.filter((b) => b.t.includes('Онлайн') || b.t.includes('БОЙ'))));

  const online = buttons.find((b) => b.t.includes('Онлайн'));
  await click(online.x, online.y);
  await sleep(1500);
  const modalButtons = await page.evaluate(`[...document.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { t: (b.textContent||'').replace(/\\s+/g,' ').trim().slice(0,30), x: Math.round(r.left+r.width/2), y: Math.round(r.top+r.height/2) }; })`);
  console.log('modal buttons:', JSON.stringify(modalButtons));
  console.log('text head:', (await page.evaluate('document.body.innerText')).split('\n').slice(0, 6).join(' | '));
  page.ws.close();
}
main().catch((e) => { console.error('DIAG', e); process.exit(1); });
