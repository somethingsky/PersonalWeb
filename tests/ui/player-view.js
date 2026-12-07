// Opens the player and crops a screenshot around it, so the mode icon, the
// button colours and the open drawer can be inspected visually.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.argv[2] || 'http://127.0.0.1:8137/';
const outPath = process.argv[3];
const port = 9600 + (process.pid % 40);
const profile = path.join(os.tmpdir(), 'pv-' + process.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--window-size=1440,900', 'about:blank',
  ], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 60 && !target; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch (e) { /* not up */ }
    if (!target) await sleep(250);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 25000);
  });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval failed');
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1400);
  await send('Runtime.evaluate', {
    expression: "try{sessionStorage.setItem('signal:boot','1');localStorage.removeItem('signal:player-pos')}catch(e){}",
  });
  await send('Page.reload', { ignoreCache: true });
  await sleep(4200);

  // Open the player via a real press on the handle, then keep the pointer on it
  // so the mini window stays out.
  const g = await evalJs(`(() => {
    const t = document.getElementById('player-toggle');
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    return { x: Math.round(Math.min(r.right, vw) - 8), y: Math.round(r.top + r.height / 2) };
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(g.x - 300), y: g.y, button: 'none' });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: g.x, y: g.y, button: 'none' });
  await sleep(700);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: g.x, y: g.y, button: 'left', clickCount: 1 });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: g.x, y: g.y, button: 'left', clickCount: 1 });
  await sleep(900);

  const info = await evalJs(`(() => {
    const p = document.getElementById('player');
    const mode = document.getElementById('player-mode');
    const icon = mode.querySelector('svg path');
    const dr = document.getElementById('player-panel').getBoundingClientRect();
    return { expanded: p.dataset.expanded, mode: p.dataset.mode,
      iconPresent: Boolean(icon), iconD: icon ? icon.getAttribute('d').slice(0, 40) : null,
      drawer: [Math.round(dr.left), Math.round(dr.top), Math.round(dr.right), Math.round(dr.bottom)] };
  })()`);
  console.log(JSON.stringify(info));

  // Crop tightly around the drawer so the icon renders large in the image.
  const clip = {
    x: Math.max(0, info.drawer[0] - 10),
    y: Math.max(0, info.drawer[1] - 10),
    width: Math.min(1440 - Math.max(0, info.drawer[0] - 10), (info.drawer[2] - info.drawer[0]) + 20),
    height: Math.min(900 - Math.max(0, info.drawer[1] - 10), (info.drawer[3] - info.drawer[1]) + 20),
  };
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 2 } });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('ok ' + outPath + ' ' + fs.statSync(outPath).size + ' bytes');

  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
