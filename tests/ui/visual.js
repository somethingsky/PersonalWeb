// Verifies the two animation/colour fixes from the first round of feedback:
//   1. the hero and signal-panel scanlines sweep down AND back up instead of
//      snapping to the top when they reach the bottom
//   2. the two hero buttons share one background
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

  // The entrance overlay is what carries the boot scanline, so it must be
  // visible: do NOT pre-set the boot flag here.
  await send('Page.reload', { ignoreCache: true });
  await sleep(1200);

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

  // The signal panel's decorative sweep must follow the same rule.
  await evalJs("try{sessionStorage.setItem('signal:boot','1')}catch(e){}");
  await send('Page.reload', { ignoreCache: true });
  await sleep(4200);
  const panelAnim = await evalJs(`(() => {
    const chromeEl = document.querySelector('.panel-chrome');
    if (!chromeEl) return { missing: true };
    const after = getComputedStyle(chromeEl, '::after');
    return { name: after.animationName, direction: after.animationDirection,
      iteration: after.animationIterationCount, height: after.height };
  })()`);
  check('signal panel scanline: dedicated keyframes', panelAnim.name === 'panel-scan-y', `name=${panelAnim.name}`);
  check('signal panel scanline: alternates too', panelAnim.direction === 'alternate', `direction=${panelAnim.direction}`);

  const panelTravel = await evalJs(`(async () => {
    const chromeEl = document.querySelector('.panel-chrome');
    const box = chromeEl.getBoundingClientRect();
    const band = box.height;
    // Read the pseudo-element's transform over time.
    const samples = [];
    for (let i = 0; i < 20; i += 1) {
      const t = getComputedStyle(chromeEl, '::after').transform;
      const m = /matrix\\(1, 0, 0, 1, 0, ([-\\.0-9e]+)\\)/.exec(t);
      samples.push(m ? Math.round(Number(m[1])) : null);
      await new Promise((res) => setTimeout(res, 260));
    }
    return { band: Math.round(band), samples };
  })()`);
  const nums = panelTravel.samples.filter((n) => n !== null);
  check('signal panel scanline: actually animates', nums.length >= 15 && new Set(nums).size > 5,
    `distinct=${new Set(nums).size} of ${nums.length}`);

  // Both hero buttons must share one background.
  const buttons = await evalJs(`(() => {
    const read = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { bgImage: cs.backgroundImage, bgColor: cs.backgroundColor };
    };
    return { primary: read('.btn--primary'), ghost: read('.btn--ghost') };
  })()`);
  check('hero buttons: primary and ghost share the same fill',
    buttons.primary && buttons.ghost && buttons.primary.bgImage === buttons.ghost.bgImage,
    `primary=${buttons.primary && buttons.primary.bgImage.slice(0, 70)} ghost=${buttons.ghost && buttons.ghost.bgImage.slice(0, 70)}`);

  // The headline must no longer carry the trailing ideographic full stop.
  const heading = await evalJs(`(() => {
    const h = document.querySelector('.hero-title');
    return { text: h ? h.textContent.replace(/\\s+/g, '') : null };
  })()`);
  check('headline: the trailing period is gone', heading.text && !heading.text.endsWith('。'), `text=${heading.text}`);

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
