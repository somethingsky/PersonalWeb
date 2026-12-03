/* Runs synchronously from <head> so the boot overlay is painted before the
   body renders. The entrance is shown once per browsing session: repeat
   visits and refreshes go straight to the site, which also keeps the heaviest
   part of the page out of the way on reload. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');

  var reduce = false;
  try {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    reduce = false;
  }

  var seen = false;
  try {
    seen = window.sessionStorage.getItem('signal:boot') === '1';
  } catch (error) {
    seen = false;
  }

  if (!reduce && !seen) root.classList.add('booting');
})();
