/* Gated entrance sequence.
   Phase "gate": the visitor sees a HUD gate and clicks 进入站点 (or presses a
   key). Phase "run": a long readout plays. Phase "ready": the sequence waits
   for one more confirmation, so the whole thing is never rushed past.
   Everything is skippable, and reduced-motion visitors go straight in. */
(function () {
  const root = document.documentElement;
  const overlay = document.getElementById('boot');
  if (!overlay || !root.classList.contains('booting')) {
    root.classList.add('ready');
    return;
  }

  const log = document.getElementById('boot-log');
  const bar = document.getElementById('boot-bar');
  const status = document.getElementById('boot-status');
  const pct = document.getElementById('boot-pct');
  const gate = document.getElementById('boot-enter');
  const skipHint = document.getElementById('boot-skip');

  const steps = [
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

  let phase = 'gate';
  let index = 0;
  let finished = false;
  let timer = 0;
  let readyAt = 0;

  function paint(progress) {
    const value = Math.max(0, Math.min(100, Math.round(progress)));
    bar.style.width = value + '%';
    pct.textContent = String(value).padStart(3, '0');
  }

  function setPhase(next) {
    phase = next;
    overlay.dataset.phase = next;
    skipHint.hidden = next === 'gate' || next === 'ready';
  }

  function step() {
    if (finished) return;
    if (index >= steps.length) {
      finishSequence();
      return;
    }
    const [line, result] = steps[index];
    const item = document.createElement('li');
    const num = document.createElement('b');
    num.textContent = String(index + 1).padStart(2, '0');
    const marker = document.createElement('i');
    marker.textContent = '>';
    const text = document.createElement('span');
    text.textContent = line;
    const done = document.createElement('span');
    done.textContent = result;
    item.append(num, marker, text, done);
    log.append(item);
    while (log.children.length > 6) log.firstElementChild.remove();
    status.textContent = line.toUpperCase();
    index += 1;
    paint((index / steps.length) * 100);
    timer = window.setTimeout(step, 320 + Math.random() * 200);
  }

  function finishSequence() {
    if (finished) return;
    setPhase('ready');
    status.textContent = 'LINK ESTABLISHED';
    paint(100);
    readyAt = Date.now();
    // Give the last frame a beat to land, then open the doors on its own.
    timer = window.setTimeout(reveal, 1100);
  }

  function reveal() {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    paint(100);
    overlay.classList.add('boot--out');
    root.classList.remove('booting');
    root.classList.add('ready');
    try {
      window.sessionStorage.setItem('signal:boot', '1');
    } catch (error) {
      /* storage may be blocked; the sequence is cosmetic either way */
    }
    window.setTimeout(() => overlay.remove(), 1400);
    document.dispatchEvent(new CustomEvent('signal:ready'));
  }

  function startRun() {
    if (phase !== 'gate') return;
    setPhase('run');
    gate.blur();
    index = 0;
    step();
  }

  function skip() {
    if (finished) return;
    window.clearTimeout(timer);
    if (phase === 'gate') {
      // Skipping the gate still means entering, so run a short burst first.
      setPhase('run');
      index = Math.max(0, steps.length - 3);
      paint(68);
    }
    reveal();
  }

  gate.addEventListener('click', (event) => {
    event.stopPropagation();
    startRun();
  });
  overlay.addEventListener('click', () => {
    if (phase === 'run') skip();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      skip();
      return;
    }
    if (event.key === ' ' && phase === 'gate') {
      event.preventDefault();
      startRun();
      return;
    }
    if (phase === 'run' && Date.now() - readyAt > 0) skip();
    else if (phase === 'gate') startRun();
  });

  // On any real signal from the visitor we start; nothing plays on its own.
  setPhase('gate');
  paint(0);
  document.dispatchEvent(new CustomEvent('signal:gate'));
  gate.focus({ preventScroll: true });
})();
