/* Entrance sequence. Runs only when head.js marked the document as booting,
   so repeat visits and reduced-motion users go straight to the page. */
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

  const steps = [
    ['> establishing uplink', 'LINK OK'],
    ['> mounting github trending', 'SYNCED'],
    ['> fetching ai feeds', '3 SOURCES'],
    ['> resolving market indices', '7 TICKERS'],
    ['> compiling signal index', 'READY'],
  ];

  let index = 0;
  let finished = false;
  let timer = 0;

  function paint(progress) {
    const value = Math.max(0, Math.min(100, Math.round(progress)));
    bar.style.width = value + '%';
    pct.textContent = String(value).padStart(3, '0');
  }

  function step() {
    if (finished) return;
    if (index >= steps.length) {
      status.textContent = 'SIGNAL ONLINE';
      paint(100);
      window.setTimeout(finish, 320);
      return;
    }
    const item = document.createElement('li');
    const label = document.createElement('b');
    label.textContent = String(index + 1).padStart(2, '0');
    const text = document.createElement('span');
    text.textContent = steps[index][0];
    const result = document.createElement('span');
    result.textContent = steps[index][1];
    item.append(label, text, result);
    log.append(item);
    while (log.children.length > 4) log.firstElementChild.remove();
    status.textContent = steps[index][0].replace('> ', '').toUpperCase();
    index += 1;
    paint((index / steps.length) * 88 + 8);
    timer = window.setTimeout(step, 300 + Math.random() * 130);
  }

  function finish() {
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
      /* storage can be unavailable in private modes; the sequence is cosmetic */
    }
    window.setTimeout(() => {
      overlay.remove();
    }, 820);
    document.dispatchEvent(new CustomEvent('signal:ready'));
  }

  function skip() {
    if (finished) return;
    index = steps.length;
    paint(100);
    finish();
  }

  writeBootClock();
  overlay.addEventListener('click', skip, { passive: true });
  document.addEventListener('keydown', skip, { once: true });
  window.setTimeout(step, 240);
  // Never hold a visitor hostage: hard cap of 3.4s.
  window.setTimeout(skip, 3400);

  function writeBootClock() {
    const tag = overlay.querySelector('.boot-tag');
    if (!tag) return;
    const now = new Date();
    tag.textContent = 'SIGNAL CORE / ' + String(now.getFullYear()) + '.' + String(now.getMonth() + 1).padStart(2, '0') + '.' + String(now.getDate()).padStart(2, '0');
  }
})();
