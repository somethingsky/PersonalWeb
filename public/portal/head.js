/* Runs synchronously from <head> so the boot overlay is painted before the
   body renders. The entrance plays on every load; it never auto-starts and
   never auto-dismisses, so it is purely a presentation decision here. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = false;
  try {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    reduce = false;
  }
  // Reduced-motion visitors skip the whole sequence; everyone else sees it.
  if (!reduce) root.classList.add('booting');
})();
