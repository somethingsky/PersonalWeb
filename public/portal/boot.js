/* Gated entrance sequence.
   The visitor sees a HUD gate and clicks 进入站点 (or presses a key); a long
   readout then plays and the site is wiped in. Built defensively: every step
   is guarded, the gate listens through delegation plus a direct handler, and a
   watchdog opens the site if anything goes wrong, so a broken intro can never
   trap someone outside. */
(function () {
  var root = document.documentElement;

  function release() {
    // Single place that always gets the visitor past the overlay.
    root.classList.remove('booting');
    root.classList.add('ready');
    try {
      window.sessionStorage.setItem('signal:boot', '1');
    } catch (error) {
      /* storage may be refused; the sequence is cosmetic either way */
    }
  }

  var overlay = document.getElementById('boot');
  if (!overlay || !root.classList.contains('booting')) {
    release();
    return;
  }

  // Watchdog: however the scripts behaved, the page opens within 26s.
  var watchdog = window.setTimeout(function () {
    var el = document.getElementById('boot');
    if (el) el.remove();
    release();
    document.dispatchEvent(new CustomEvent('signal:ready'));
  }, 26000);

  var el = {
    log: document.getElementById('boot-log'),
    bar: document.getElementById('boot-bar'),
    status: document.getElementById('boot-status'),
    pct: document.getElementById('boot-pct'),
    gate: document.getElementById('boot-enter'),
    skip: document.getElementById('boot-skip'),
  };

  var steps = [
    ['establishing uplink', 'LINK OK'],
    ['reading session cache', 'EMPTY'],
    ['mounting github trending', 'SYNCED'],
    ['fetching ai research feeds', '3 SOURCES'],
    ['resolving market indices', '7 TICKERS'],
    ['indexing open source signals', '15 ITEMS'],
    ['compiling ai briefings', '36 MODELS'],
    ['calibrating signal mesh', 'STABLE'],
    ['arming firefly field', '32 NODES'],
    ['handing over control', 'READY'],
  ];

  var phase = 'gate';
  var index = 0;
  var finished = false;
  var timer = 0;

  function paint(progress) {
    var value = Math.max(0, Math.min(100, Math.round(progress)));
    if (el.bar) el.bar.style.width = value + '%';
    if (el.pct) el.pct.textContent = ('00' + value).slice(-3);
  }

  function setPhase(next) {
    phase = next;
    overlay.setAttribute('data-phase', next);
    if (el.skip) el.skip.hidden = next !== 'run';
  }

  function step() {
    if (finished) return;
    if (index >= steps.length) {
      finishSequence();
      return;
    }
    var row = steps[index];
    try {
      var item = document.createElement('li');
      var num = document.createElement('b');
      num.textContent = ('0' + (index + 1)).slice(-2);
      var marker = document.createElement('i');
      marker.textContent = '>';
      var text = document.createElement('span');
      text.textContent = row[0];
      var done = document.createElement('span');
      done.textContent = row[1];
      item.append(num, marker, text, done);
      el.log.append(item);
      while (el.log.children.length > 6) el.log.firstElementChild.remove();
    } catch (error) {
      /* the readout is decoration; keep the sequence moving regardless */
    }
    if (el.status) el.status.textContent = String(row[0]).toUpperCase();
    index += 1;
    paint((index / steps.length) * 100);
    timer = window.setTimeout(step, 320 + Math.random() * 200);
  }

  function finishSequence() {
    if (finished) return;
    setPhase('ready');
    if (el.status) el.status.textContent = 'LINK ESTABLISHED';
    paint(100);
    timer = window.setTimeout(reveal, 1100);
  }

  function reveal() {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    window.clearTimeout(watchdog);
    paint(100);
    try {
      overlay.classList.add('boot--out');
    } catch (error) {
      /* fall through to removal below */
    }
    release();
    window.setTimeout(function () {
      var node = document.getElementById('boot');
      if (node) node.remove();
    }, 1400);
    document.dispatchEvent(new CustomEvent('signal:ready'));
  }

  function startRun() {
    if (phase !== 'gate' || finished) return;
    setPhase('run');
    if (el.gate && el.gate.blur) el.gate.blur();
    index = 0;
    step();
  }

  function skip() {
    if (finished) return;
    window.clearTimeout(timer);
    if (phase === 'gate') {
      setPhase('run');
      index = steps.length - 2;
      paint(78);
    }
    reveal();
  }

  // --- Gate input -------------------------------------------------------
  // Delegated on the document so the handler survives re-rendering, plus a
  // direct handler on the button for the common case.
  function inGate(target) {
    return target && target.closest && target.closest('#boot-enter');
  }

  document.addEventListener('pointerdown', function (event) {
    if (inGate(event.target)) startRun();
  }, true);

  document.addEventListener('click', function (event) {
    if (inGate(event.target)) startRun();
  }, true);

  if (el.gate) {
    el.gate.addEventListener('click', function (event) {
      event.preventDefault();
      startRun();
    });
  }

  overlay.addEventListener('click', function (event) {
    if (phase === 'run') skip();
  });

  document.addEventListener('keydown', function (event) {
    if (finished) return;
    if (event.key === 'Escape') {
      skip();
      return;
    }
    if (phase === 'gate') {
      event.preventDefault();
      startRun();
    } else if (phase === 'run') {
      skip();
    }
  });

  setPhase('gate');
  paint(0);
  try {
    el.gate.focus({ preventScroll: true });
  } catch (error) {
    /* focus is a nicety; the delegated handlers do not need it */
  }
  document.dispatchEvent(new CustomEvent('signal:gate'));
})();
