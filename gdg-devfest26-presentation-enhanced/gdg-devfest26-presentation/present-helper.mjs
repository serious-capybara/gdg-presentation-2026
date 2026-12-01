// Lets the companion's Fullscreen button work. Chrome only enters fullscreen after a real key/click on the page;
// this helper talks to the presenter Chrome over its local DevTools port and supplies that key press (F15, unused by
// the deck) whenever the deck asks for fullscreen (window.__wantFs). Started by present.command; exits with Chrome.
const PORT = Number(process.env.CDP_PORT || 9229), DECK = 'http://localhost:8090';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastSeen = Date.now(), first = true;

async function attach() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const page = list.find(t => t.type === 'page' && t.url.startsWith(DECK));
  if (!page) return;
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); waiting.delete(m.id); };
  const call = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const key = async () => { for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'F15', code: 'F15', windowsVirtualKeyCode: 126 }); };
  console.log('attached to', page.url);
  while (ws.readyState === WebSocket.OPEN) {
    lastSeen = Date.now();
    if (first) { first = false; await call('Runtime.evaluate', { expression: 'window.__fs && window.__fs()' }); } // start in fullscreen
    const r = await call('Runtime.evaluate', { expression: 'window.__wantFs === 1 && !document.fullscreenElement', returnByValue: true });
    if (r?.result?.value === true) await key();
    await sleep(400);
  }
}

for (;;) {
  try { await attach(); } catch {}
  if (Date.now() - lastSeen > 15000) { console.log('presenter Chrome closed; helper exiting'); process.exit(0); }
  await sleep(1000);
}
