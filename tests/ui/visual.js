// Smoke-check the full boot replay, interactive globe and laboratory route.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.argv[2] || 'http://127.0.0.1:8137/';
const port = 9700 + (process.pid % 40);
const profile = path.join(os.tmpdir(), 'vb-' + process.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });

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
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1200);

  // Full replay is opt-in. The ordinary welcome now lasts under two seconds.
  await evalJs("document.getElementById('replay').click()");
  await sleep(500);

  const anim = await evalJs(`(() => {
    const scan = document.querySelector('.boot-scan');
    if (!scan) return { missing: true };
    const cs = getComputedStyle(scan);
    return {
      name: cs.animationName,
      duration: cs.animationDuration,
      direction: cs.animationDirection,
      iteration: cs.animationIterationCount,
      timing: cs.animationTimingFunction,
      heightPct: cs.height,
      container: scan.parentElement ? Math.round(scan.parentElement.getBoundingClientRect().height) : 0,
      band: Math.round(scan.getBoundingClientRect().height),
    };
  })()`);
  check('boot scanline: uses a dedicated keyframe', anim.name === 'boot-scan-y', `name=${anim.name}`);
  check('boot scanline: alternates (sweeps down then back up)', anim.direction === 'alternate', `direction=${anim.direction}`);
  check('boot scanline: loops forever', anim.iteration === 'infinite', `iteration=${anim.iteration}`);

  /* Measure the band's actual travel over one cycle. With the old keyframes the
     band moved 0.44 of the container and teleported back; the fix must move it
     a full container height and reverse instead of jumping. */
  const travel = await evalJs(`(async () => {
    const scan = document.querySelector('.boot-scan');
    if (!scan) return { missing: true };
    const box = scan.parentElement.getBoundingClientRect();
    const samples = [];
    const t0 = performance.now();
    for (let i = 0; i < 22; i += 1) {
      const r = scan.getBoundingClientRect();
      samples.push(Math.round(r.top - box.top));
      await new Promise((res) => setTimeout(res, 260));
    }
    return { container: Math.round(box.height), samples, elapsed: Math.round(performance.now() - t0) };
  })()`);
  const min = Math.min(...travel.samples);
  const max = Math.max(...travel.samples);
  // A single big jump between adjacent samples means it snapped back.
  let maxJump = 0;
  for (let i = 1; i < travel.samples.length; i += 1) {
    maxJump = Math.max(maxJump, Math.abs(travel.samples[i] - travel.samples[i - 1]));
  }
  check('boot scanline: travels across the whole overlay', max - min >= travel.container * 0.8,
    `travel=${max - min} of ${travel.container}`);
  check('boot scanline: no teleport back to the top', maxJump <= travel.container * 0.55,
    `largestStep=${maxJump} of ${travel.container}`);

  await evalJs("document.getElementById('boot-skip').click()");
  await sleep(650);
  const panel = await evalJs(`(() => {
    const canvas = document.querySelector('#signal-canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      size: [canvas.width,canvas.height,rect.width,rect.height],
      pins: [...document.querySelectorAll('#sky a')].map(a=>a.hash),
      welcome: document.documentElement.classList.contains('booting'),
      title: document.getElementById('hero-heading').textContent,
      actions: [...document.querySelectorAll('.hero-links a')].map(a=>a.hash),
    };
  })()`);
  check('skip dismisses the welcome', !panel.welcome, String(panel.welcome));
  check('hero scene is sized', panel.size.every(x=>x>0), panel.size.join(','));
  check('all four beacons exist', ['#repos','#news','#markets','#lab'].every(k=>panel.pins.includes(k)),panel.pins.join(','));
  check('personal headline and actions', panel.title.includes('探索技术') &&
    panel.actions.includes('#briefing') && panel.actions.includes('#lab'), panel.title);
  await evalJs("document.querySelector('.header nav a[href=\"#lab\"]').click()");
  await sleep(350);
  const lab = await evalJs(`(() => ({
    route:location.hash, heading:document.querySelector('#page h1')?.textContent,
    selected:document.querySelector('.header nav a[aria-current=page]')?.hash,
    works:document.querySelectorAll('#page .demo-card').length
  }))()`);
  check('lab is an independent page', lab.route==='#lab' && lab.selected==='#lab' &&
    lab.heading==='网页实验室' && lab.works===2,JSON.stringify(lab));

  for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + '  [' + r.detail + ']');
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);

  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(2); });
