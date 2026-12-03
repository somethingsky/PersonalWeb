/* Entrance sequence.
   The overlay is a waiting room: it holds until the visitor presses somewhere
   on it, then plays a slow readout (about 20 seconds) and wipes the site in.
   Nothing is timed from load, and nothing dismisses the overlay on its own —
   the only ways in are a press or a key. Every step is guarded so a failure
   can never leave someone stuck, and a 90 second ceiling exists purely as a
   last-resort escape hatch. */
(function () {
  var root = document.documentElement;

  function release() {
    root.classList.remove('booting');
    root.classList.add('ready');
    // The entrance is a one-per-session affair: reloads skip straight in.
    try {
      window.sessionStorage.setItem('signal:boot', '1');
    } catch (error) {
      /* storage can be refused; the sequence is cosmetic either way */
    }
  }

  var overlay = document.getElementById('boot');
  if (!overlay || !root.classList.contains('booting')) {
    release();
    document.dispatchEvent(new CustomEvent('signal:ready'));
    return;
  }

  var el = {
    log: document.getElementById('boot-log'),
    bar: document.getElementById('boot-bar'),
    status: document.getElementById('boot-status'),
    pct: document.getElementById('boot-pct'),
    hint: document.getElementById('boot-hint'),
  };

  // Slow on purpose: roughly 20 seconds of readout before the wipe.
  var steps = [
    ['handshake with signal core', 'OK'],
    ['verifying session token', 'VALID'],
    ['opening encrypted channel', 'AES-256'],
    ['probing intelligence relay', 'ONLINE'],
    ['mounting github weekly trending', 'SYNCED'],
    ['reading repository manifests', '15 REPOS'],
    ['fetching ai research feeds', '3 SOURCES'],
    ['parsing article payloads', '24 ITEMS'],
    ['compiling ai briefings', '36 MODELS'],
    ['resolving market index feeds', '7 TICKERS'],
    ['aligning trading sessions', 'CN / HK / US'],
    ['syncing open source signals', 'COMPLETE'],
    ['calibrating signal mesh', 'STABLE'],
    ['arming firefly field', '32 NODES'],
    ['loading soundtrack library', '3 TRACKS'],
    ['priming aurora curtains', 'READY'],
    ['warming interface modules', 'CACHED'],
    ['mapping navigation routes', '5 ROUTES'],
    ['validating read-only policy', 'ENFORCED'],
    ['handing control to operator', 'GRANTED'],
  ];

  var phase = 'idle';
  var index = 0;
  var finished = false;
  var timer = 0;
  var ceiling = 0;
  var MAX_ROWS = 8;
  var rowNodes = [];

  function paint(progress) {
    var value = Math.max(0, Math.min(100, Math.round(progress)));
    if (el.bar) el.bar.style.width = value + '%';
    if (el.pct) el.pct.textContent = ('00' + value).slice(-3);
  }

  function setPhase(next) {
    phase = next;
    overlay.setAttribute('data-phase', next);
  }

  function step() {
    if (finished) return;
    if (index >= steps.length) {
      finishSequence();
      return;
    }
    var row = steps[index];
    try {
      // Reuse a fixed pool of rows instead of creating and destroying list
      // items: appending and then trimming forced a reflow on every tick.
      var slot = index % MAX_ROWS;
      var item = rowNodes[slot];
      if (!item) {
        item = document.createElement('li');
        item.append(document.createElement('b'), document.createElement('i'),
                    document.createElement('span'), document.createElement('span'));
        rowNodes[slot] = item;
        el.log.append(item);
      }
      item.children[0].textContent = ('0' + (index + 1)).slice(-2);
      item.children[1].textContent = '>';
      item.children[2].textContent = row[0];
      item.children[3].textContent = row[1];
      // Keep the newest line last: reorder once the pool has wrapped.
      if (index >= MAX_ROWS) el.log.append(item);
    } catch (error) {
      /* the readout is decoration; keep the sequence moving regardless */
    }
    if (el.status) el.status.textContent = String(row[0]).toUpperCase();
    index += 1;
    paint((index / steps.length) * 100);
    // ~900ms per line → about 18 seconds for twenty steps, plus the wipe.
    timer = window.setTimeout(step, 820 + Math.random() * 180);
  }

  function finishSequence() {
    if (finished) return;
    setPhase('ready');
    if (el.status) el.status.textContent = 'LINK ESTABLISHED';
    paint(100);
    timer = window.setTimeout(reveal, 1400);
  }

  function reveal() {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    window.clearTimeout(ceiling);
    paint(100);
    try {
      overlay.classList.add('boot--out');
    } catch (error) {
      /* removal below still runs */
    }
    release();
    window.setTimeout(function () {
      var node = document.getElementById('boot');
      if (node) node.remove();
    }, 1500);
    document.dispatchEvent(new CustomEvent('signal:ready'));
  }

  function startRun() {
    if (phase !== 'idle' || finished) return;
    setPhase('run');
    index = 0;
    // Last-resort escape: if the tab is throttled or a step throws, still open.
    ceiling = window.setTimeout(reveal, 90000);
    step();
  }

  // --- Input ------------------------------------------------------------
  // A press anywhere on the overlay begins the sequence. Capture phase keeps
  // it working even if something overlays the content.
  function begin(event) {
    if (phase !== 'idle') return;
    if (event && event.preventDefault) event.preventDefault();
    startRun();
  }

  overlay.addEventListener('pointerdown', begin, true);
  overlay.addEventListener('click', begin, true);
  overlay.addEventListener('touchstart', begin, { capture: true, passive: true });

  document.addEventListener('keydown', function (event) {
    if (phase !== 'idle') return;
    if (event.key === 'Tab' || event.key === 'Shift') return;
    event.preventDefault();
    startRun();
  }, true);

  setPhase('idle');
  paint(0);
  if (el.hint) el.hint.hidden = false;
})();
