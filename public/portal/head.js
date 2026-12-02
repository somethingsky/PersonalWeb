/* Runs synchronously from <head> so the boot overlay is painted before the
   body renders. Kept tiny on purpose: it only decides whether this visit gets
   the entrance sequence. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = false;
  var seen = false;
  try {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    reduce = false;
  }
  try {
    seen = window.sessionStorage.getItem('signal:boot') === '1';
  } catch (error) {
    seen = false;
  }
  if (!reduce && !seen) root.classList.add('booting');
})();
