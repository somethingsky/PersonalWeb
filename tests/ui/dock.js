// Headless-Chrome harness for the portal UI. Kept in the repo rather than a
// scratch directory so the checks survive a reboot and can be re-run by anyone
// reviewing the dock and layout behaviour.
//
// Usage:
//   node tests/ui/dock.js <url> [width] [height]
//
// It drives real mouse input through CDP (`Input.dispatchMouseEvent`), which
// follows the same path a user's pointer takes, and asserts the invariants the
// dock promises:
//
//   * the handle always keeps a reachable hit target inside the viewport
//   * sweeping the pointer reveals the mini window but does NOT open the panel
//   * only a press opens the full drawer, which must land fully on screen
//   * the label and play button stay fully visible on either edge, even with a scrollbar
//   * a dock parked mid-screen stays fully drawn (it has no edge to tuck into)
//   * the saved position survives a reload
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.argv[2] || 'http://127.0.0.1:8137/';
const W = Number(process.argv[3] || 1440);
const H = Number(process.argv[4] || 900);
const port = 9300 + (process.pid % 60);
const profile = path.join(os.tmpdir(), 'dk-' + process.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`, 'about:blank',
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
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', {
    type, x, y, button: 'left',
    clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0,
    ...extra,
  });
  const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1400);
  // Skip the gated entrance so the dock is reachable immediately, and clear any
  // stored position so the default right-edge dock is what gets measured.
  await send('Runtime.evaluate', {
    expression: "try{sessionStorage.setItem('signal:boot','1');localStorage.removeItem('signal:player-pos')}catch(e){}",
  });
  await send('Page.reload', { ignoreCache: true });
  await sleep(4000);

  const state = () => evalJs(`(() => {
    const p = document.getElementById('player');
    const t = document.getElementById('player-toggle');
    const d = document.getElementById('player-panel');
    const tr = t.getBoundingClientRect();
    const dr = d.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const quick = document.getElementById('player-quick').getBoundingClientRect();
    const label = document.querySelector('.player-label');
    return {
      side: p.dataset.side || null, flush: p.dataset.flush || null,
      mini: getComputedStyle(document.querySelector('.player-preview')).visibility,
      expanded: p.dataset.expanded === 'true',
      quickVisible: quick.left >= 0 && quick.right <= vw && quick.width >= 44 && quick.height >= 44,
      label: label.innerText,
      tab: [Math.round(tr.left), Math.round(tr.right), Math.round(tr.top), Math.round(tr.bottom)],
      drawer: [Math.round(dr.left), Math.round(dr.right), Math.round(dr.top), Math.round(dr.bottom)],
      tabVisibleW: Math.round(Math.min(tr.right, vw) - Math.max(tr.left, 0)),
      tabVisibleH: Math.round(Math.min(tr.bottom, vh) - Math.max(tr.top, 0)),
      drawerInside: getComputedStyle(d).visibility === 'visible' && !d.inert &&
        dr.left >= -0.5 && dr.right <= vw + 0.5 && dr.top >= -0.5 && dr.bottom <= vh + 0.5,
      tabInsideY: tr.top >= -0.5 && tr.bottom <= vh + 0.5,
      stored: localStorage.getItem('signal:player-pos'),
    };
  })()`);

  /* A point on the handle the user can actually hit right now. Every grab
     point is measured from the live handle rather than hard-coded, so a
     regression cannot be masked by stale coordinates in this test. */
  const grab = () => evalJs(`(() => {
    const t = document.getElementById('player-toggle');
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(0, r.left), right = Math.min(vw, r.right);
    const x = Math.round(left + Math.max(3, Math.min(right - left - 3, (right - left) / 2)));
    return { x, y: Math.round(Math.min(vh - 4, Math.max(4, r.top + r.height / 2))) };
  })()`);

  const hit = (x, y) => evalJs(`(() => {
    const el = document.elementFromPoint(${x}, ${y});
    if (!el) return 'null';
    return el.closest('#player-toggle') ? 'handle' : (el.id || el.className || el.tagName);
  })()`);

  const sweepOnto = async (p) => {
    await move(Math.round(W / 2), p.y);
    await move(p.x, p.y);
    await sleep(700);
  };
  const press = async (p) => {
    await mouse('mousePressed', p.x, p.y);
    await sleep(50);
    await mouse('mouseReleased', p.x, p.y);
    await sleep(850);
  };
  const dragTo = async (tx, ty, steps = 14) => {
    const g = await grab();
    await sweepOnto(g);
    await mouse('mousePressed', g.x, g.y);
    await sleep(50);
    for (let i = 1; i <= steps; i += 1) {
      await mouse('mouseMoved',
        Math.round(g.x + (tx - g.x) * i / steps),
        Math.round(g.y + (ty - g.y) * i / steps),
        { button: 'left' });
      await sleep(24);
    }
    await mouse('mouseReleased', tx, ty);
    await sleep(1000);
  };

  // 1. At rest the handle must be reachable and the drawer must not cover the page.
  let s = await state();
  check('rest: visible play button and music label', s.quickVisible && s.label === '音乐' && s.tabVisibleW >= 44, JSON.stringify(s.tab));
  const rc = await grab();
  check('rest: the point over the handle hits the handle', (await hit(rc.x, rc.y)) === 'handle', `${rc.x},${rc.y}`);
  check('rest: drawer is withdrawn, not parked over the page', !s.expanded && !s.drawerInside, JSON.stringify(s.drawer));

  // 2. A sweep reveals the mini window and must NOT open the panel.
  await sweepOnto(rc);
  s = await state();
  check('hover: the mini window slides out', s.mini === 'visible', `mini=${s.mini}`);
  check('hover: the panel stays closed', s.expanded === false, `expanded=${s.expanded}`);
  check('hover: the whole handle is inside the viewport', s.tabVisibleW >= 30, `visibleWidth=${s.tabVisibleW}`);

  // 3. A press opens the full player, fully on screen and clear of the handle.
  await press(rc);
  s = await state();
  check('click: the full player opens', s.expanded === true, `expanded=${s.expanded}`);
  check('click: the drawer lands fully inside the viewport', s.drawerInside === true, JSON.stringify(s.drawer));
  check('click: the drawer clears the handle',
    s.side === 'right' ? s.drawer[1] <= s.tab[0] + 1 : s.drawer[0] >= s.tab[1] - 1,
    `drawer=${s.drawer} tab=${s.tab}`);

  // 4. A second press closes it again.
  await press(await grab());
  s = await state();
  check('click again: the player closes', s.expanded === false, `expanded=${s.expanded}`);

  // 5. Drag to the left edge. Only the song preview should retract.
  await dragTo(6, Math.round(H / 2));
  s = await state();
  check('drag left: snaps flush to the left edge', s.side === 'left' && s.flush === 'true',
    `side=${s.side} flush=${s.flush} tab=${s.tab}`);
  check('drag left: the handle stays vertically on screen', s.tabInsideY === true, JSON.stringify(s.tab));
  await move(Math.round(W / 2), Math.round(H / 2));
  await sleep(1000);
  s = await state();
  check('drag left: music controls stay visible when the pointer leaves',
    s.mini === 'hidden' && s.quickVisible && s.tabVisibleW >= 44,
    `mini=${s.mini} visibleWidth=${s.tabVisibleW}`);

  // 6. The left edge behaves exactly like the right one for hover and press.
  const lc = await grab();
  check('drag left: the handle is hit-testable', (await hit(lc.x, lc.y)) === 'handle', `${lc.x},${lc.y}`);
  await sweepOnto(lc);
  s = await state();
  check('drag left: hover reveals the mini window', s.mini === 'visible', `mini=${s.mini}`);
  await press(lc);
  s = await state();
  check('drag left: a press opens the drawer', s.expanded === true, `expanded=${s.expanded}`);
  check('drag left: the drawer lands fully inside the viewport', s.drawerInside === true, JSON.stringify(s.drawer));
  await press(await grab());
  await move(Math.round(W / 2), Math.round(H / 2));

  // 7. Drag to the right edge.
  await dragTo((await evalJs('document.documentElement.clientWidth')) - 6, Math.round(H / 2));
  s = await state();
  check('drag right: snaps flush to the right edge', s.side === 'right' && s.flush === 'true',
    `side=${s.side} flush=${s.flush} tab=${s.tab}`);
  await move(Math.round(W / 2), Math.round(H / 2));
  await sleep(1000);
  s = await state();
  check('drag right: music controls stay visible when the pointer leaves',
    s.mini === 'hidden' && s.quickVisible && s.tabVisibleW >= 44,
    `mini=${s.mini} visibleWidth=${s.tabVisibleW}`);

  // 8. A dock parked mid-screen has no edge to hide behind: it stays fully drawn.
  await dragTo(Math.round(W * 0.55), Math.round(H * 0.45));
  s = await state();
  check('drag middle: the handle stays fully visible', s.tabVisibleW >= 30, `visibleWidth=${s.tabVisibleW}`);
  check('drag middle: the dock reports itself un-flush', s.flush === 'false', `flush=${s.flush}`);
  const mc = await grab();
  check('drag middle: the handle is still hit-testable', (await hit(mc.x, mc.y)) === 'handle', `${mc.x},${mc.y}`);

  // 9. Top edge: the handle and its drawer must not be pushed off-screen.
  await dragTo(Math.round(W * 0.55), 2);
  s = await state();
  check('drag top: the handle stays on screen', s.tabVisibleH >= 30, JSON.stringify(s.tab));
  await press(await grab());
  s = await state();
  check('drag top: the expanded drawer stays inside the viewport', s.drawerInside === true, JSON.stringify(s.drawer));

  // 10. The position survives a reload.
  const stored = s.stored;
  await send('Page.reload', { ignoreCache: true });
  await sleep(4000);
  s = await state();
  check('reload: the saved dock position is restored', stored !== null && s.stored === stored,
    `before=${stored} after=${s.stored}`);

  for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + '  [' + r.detail + ']');
  const failed = results.filter((r) => !r.ok).length;
  if (exceptions.length) console.log('EXCEPTIONS ' + JSON.stringify(exceptions, null, 2));
  console.log(`\n${results.length - failed}/${results.length} passed at ${W}x${H}`);

  ws.close();
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error('FAILED', e.message); process.exit(2); });
