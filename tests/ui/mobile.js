// Phone-layout checks for the portal. The deskptop dock and the phone bar are
// deliberately different designs, so the same page must be correct in both:
//
//   * on a phone the player is a full-width bottom bar, positioned by CSS only
//   * resizing from desktop to phone drops every inline dock coordinate, and
//     resizing back restores the saved dock
//   * the market list shows one index per row on a phone and two per row on a
//     desktop card (two sparklines would each be ~90px otherwise)
//
// Usage: node tests/ui/mobile.js <url>
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.argv[2] || 'http://127.0.0.1:8137/';
const port = 9200 + (process.pid % 60);
const profile = path.join(os.tmpdir(), 'dm-' + process.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--window-size=1440,900', 'about:blank',
  ], { stdio: 'ignore' });

  let target = null;
  for (let i = 0; i < 60 && !target; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch (e) { /* not up yet */ }
    if (!target) await sleep(250);
  }
  if (!target) throw new Error('no page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const exceptions = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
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
    }, 20000);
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
  await sleep(1400);
  await send('Runtime.evaluate', { expression: "try{sessionStorage.setItem('signal:boot','1')}catch(e){}" });
  await send('Page.reload', { ignoreCache: true });
  await sleep(4000);

  /* The player's own state, plus a horizontal-overflow probe: a bar that is
     wider than the viewport is the classic symptom of a stale inline left. */
  const playerProbe = () => evalJs(`(() => {
    const p = document.getElementById('player');
    const d = document.getElementById('player-panel');
    const pr = p.getBoundingClientRect();
    const dr = d.getBoundingClientRect();
    const vw = window.innerWidth;
    return {
      vw,
      placed: p.classList.contains('is-placed'),
      dock: p.dataset.dock || null,
      side: p.dataset.side || null,
      inlineLeft: p.style.left || '',
      inlineTop: p.style.top || '',
      inlineFlex: p.style.flexDirection || '',
      collapsedWidth: p.offsetWidth,
      left: Math.round(pr.left), right: Math.round(pr.right),
      top: Math.round(pr.top), bottom: Math.round(pr.bottom),
      fitsWidth: pr.left >= -0.5 && pr.right <= vw + 0.5,
      drawerVisible: getComputedStyle(d).visibility === 'visible',
      pageOverflowX: document.documentElement.scrollWidth > vw + 1,
    };
  })()`);

  const marketProbe = () => evalJs(`(() => {
    const list = document.querySelector('.market-grid');
    if (!list) return { missing: true };
    const rows = [...list.querySelectorAll('.market-row')];
    const first = rows[0] ? rows[0].getBoundingClientRect() : null;
    const second = rows[1] ? rows[1].getBoundingClientRect() : null;
    return {
      rows: rows.length,
      perRow: first && second ? (Math.abs(first.top - second.top) < 4 ? 2 : 1) : 1,
      sparkWidth: rows[0] ? Math.round(rows[0].querySelector('.spark').getBoundingClientRect().width) : 0,
      gap: first && second ? Math.round(Math.abs(first.left - second.left)) : 0,
    };
  })()`);

  // --- Desktop baseline -----------------------------------------------------
  await evalJs("location.hash='#markets'");
  await sleep(900);
  const deskMarkets = await marketProbe();
  check('desktop: markets pairs two indices per row', deskMarkets.perRow === 2, JSON.stringify(deskMarkets));
  check('desktop: sparklines get a readable width', deskMarkets.sparkWidth >= 120, `sparkWidth=${deskMarkets.sparkWidth}`);

  let s = await playerProbe();
  check('desktop: the player is a docked tab', s.dock === 'edge' && s.placed === true, `dock=${s.dock} placed=${s.placed}`);

  // --- Resize to a phone ----------------------------------------------------
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  await sleep(1200);
  s = await playerProbe();
  check('phone: the dock drops its edge placement', s.dock === null && s.placed === false, `dock=${s.dock} placed=${s.placed}`);
  check('phone: no stale inline coordinates remain',
    s.inlineLeft === '' && s.inlineTop === '' && s.inlineFlex === '',
    `left="${s.inlineLeft}" top="${s.inlineTop}" flex="${s.inlineFlex}"`);
  check('phone: the bar spans the viewport', s.fitsWidth === true && s.left <= 1 && s.right >= s.vw - 1,
    `l=${s.left} r=${s.right} vw=${s.vw}`);
  check('phone: the bar sits on the bottom edge', s.bottom >= 895, `bottom=${s.bottom}`);
  check('phone: the page gains no horizontal scrollbar', s.pageOverflowX === false, `overflowX=${s.pageOverflowX}`);

  const phoneMarkets = await marketProbe();
  check('phone: markets drops to one index per row', phoneMarkets.perRow === 1, JSON.stringify(phoneMarkets));
  check('phone: sparkline still has a usable width', phoneMarkets.sparkWidth >= 70, `sparkWidth=${phoneMarkets.sparkWidth}`);

  // The drawer opens on a press on a phone too, and must stay on screen.
  const tap = await evalJs(`(() => {
    const t = document.getElementById('player-toggle');
    const r = t.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  const tapAt = async (p) => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await sleep(60);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await sleep(800);
  };
  await tapAt(tap);
  const open = await evalJs(`(() => {
    const p = document.getElementById('player');
    const d = document.getElementById('player-panel');
    const dr = d.getBoundingClientRect();
    return { expanded: p.dataset.expanded === 'true',
      inside: dr.left >= -0.5 && dr.right <= window.innerWidth + 0.5,
      drawerHeight: Math.round(dr.height) };
  })()`);
  check('phone: a press opens the player', open.expanded === true, `expanded=${open.expanded}`);
  check('phone: the open drawer stays on screen', open.inside === true, JSON.stringify(open));
  check('phone: the open drawer does not cover the whole screen', open.drawerHeight <= 900 * 0.45, `height=${open.drawerHeight}`);
  // The tab is the bar's header, so it moves up when the drawer expands; the
  // close tap has to be measured again rather than reusing the first point.
  const tapAgain = await evalJs(`(() => {
    const t = document.getElementById('player-toggle');
    const r = t.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  await tapAt(tapAgain);
  const closed = await evalJs(`(() => {
    const p = document.getElementById('player');
    return { expanded: p.dataset.expanded === 'true' };
  })()`);
  check('phone: a second press closes the player', closed.expanded === false, `expanded=${closed.expanded}`);

  // --- Back to desktop ------------------------------------------------------
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  s = await playerProbe();
  check('desktop again: the dock comes back', s.dock === 'edge' && s.placed === true, `dock=${s.dock} placed=${s.placed}`);
  check('desktop again: the tab is flush with an edge', s.right >= s.vw - 1 || s.left <= 1, `l=${s.left} r=${s.right} vw=${s.vw}`);
  check('desktop again: the drawer is withdrawn', s.drawerVisible === false, `visible=${s.drawerVisible}`);

  for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + '  [' + r.detail + ']');
  const failed = results.filter((r) => !r.ok).length;
  if (exceptions.length) console.log('EXCEPTIONS ' + JSON.stringify(exceptions, null, 2));
  console.log(`\n${results.length - failed}/${results.length} passed`);

  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(2); });
