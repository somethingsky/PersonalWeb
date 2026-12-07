// Screenshot helper over CDP. Usage:
//   node tests/ui/shot.js <url> <out.png> [width] [height] [--wait=ms] [--full]
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const argUrl = process.argv[2];
const outPath = process.argv[3];
const width = Number(process.argv[4] || 1440);
const height = Number(process.argv[5] || 900);
const rest = process.argv.slice(6);
const full = rest.includes('--full');
const waitArg = Number((rest.find((a) => a.startsWith('--wait=')) || '--wait=4000').slice(7));
const mobile = rest.includes('--mobile');
const port = 9400 + (process.pid % 60);
const profile = path.join(os.tmpdir(), 'shot-' + process.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, 'about:blank',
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
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); }
    }, 25000);
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: mobile ? 2 : 1, mobile,
  });
  await send('Page.navigate', { url: argUrl });
  await sleep(1400);
  await send('Runtime.evaluate', {
    expression: "try{sessionStorage.setItem('signal:boot','1')}catch(e){}",
  });
  await send('Page.reload', { ignoreCache: true });
  await sleep(waitArg);

  // A hash navigation can leave the page scrolled; captureBeyondViewport then
  // composites from that offset and pads the top of the image with empty space.
  // Pinning scroll to the top first is what keeps the capture aligned.
  await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
  await sleep(400);

  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('ok ' + outPath + ' ' + fs.statSync(outPath).size + ' bytes');

  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
