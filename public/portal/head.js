// Resolve the theme and first visit before the first paint.
(() => {
  const root = document.documentElement;
  root.classList.replace('no-js', 'js');
  try {
    const theme = localStorage.getItem('signal:theme');
    if (theme === 'light') root.dataset.theme = theme;
    if (localStorage.getItem('signal:welcome') || sessionStorage.getItem('signal:boot')) return;
  } catch { /* Privacy mode. */ }
  if (location.hash || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('booting');
  // An asset failure must never strand the visitor behind the intro.
  window.bootWatchdog = setTimeout(() => root.classList.remove('booting'), 3200);
})();
