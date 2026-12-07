/* Floating soundtrack player.
   The panel docks to the edge of the viewport and slides open on hover, focus
   or tap. Playback starts on the first interaction anywhere on the page, which
   is the earliest moment a browser will allow audible media. */
(function () {
  const TRACKS = [
    {
      file: '/audio/lighting-moment.mp3',
      title: 'Lighting Moment',
      artist: 'KAI · 氛围版',
      cover: '',
      tint: '#3ceaff',
    },
    {
      file: '/audio/something-just-like-this.mp3',
      title: 'Something Just Like This',
      artist: 'The Chainsmokers & Coldplay',
      cover: '/audio/something-just-like-this.jpg',
      tint: '#c6ff52',
    },
    {
      file: '/audio/sinos-de-natal.mp3',
      title: 'Sinos De Natal',
      artist: 'MGD, MXZHPHXNK',
      cover: '/audio/sinos-de-natal.jpg',
      tint: '#ff54b4',
    },
  ];
  const MODES = ['sequence', 'repeat-one'];
  const MODE_LABEL = { 'sequence': '顺序播放', 'repeat-one': '单曲循环' };
  /* Real player glyphs, taken from Material Symbols Outlined (Apache-2.0):
     playlist_play for "play in order" — three stacked lines plus a play
     triangle, the mark every desktop player uses — and repeat_one for the
     single-track loop. The previous pair was ↻ mirrored onto ↺, which read as
     two variants of the same repeat symbol rather than two different modes.
     [playlist_play](https://fonts.google.com/icons?selected=Material+Symbols+Outlined:playlist_play)
     [repeat_one](https://fonts.google.com/icons?selected=Material+Symbols+Outlined:repeat_one) */
  const MODE_GLYPH = {
    'sequence': '<path d="M3 10h11v2H3zm0-4h11v2H3zm0 8h7v2H3zm13-1v8l6-4z"/>',
    'repeat-one': '<path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"/>',
  };

  const panel = document.getElementById('player');
  const audio = document.getElementById('player-audio');
  if (!panel || !audio) return;

  const toggle = document.getElementById('player-toggle');
  const collapse = document.getElementById('player-collapse');
  const modeBtn = document.getElementById('player-mode');
  const playBtn = document.getElementById('player-play');
  const prevBtn = document.getElementById('player-prev');
  const nextBtn = document.getElementById('player-next');
  const titleNode = document.getElementById('player-title');
  const artistNode = document.getElementById('player-artist');
  const art = document.getElementById('player-art');
  const listNode = document.getElementById('player-list');
  const barNode = document.getElementById('player-progress-bar');
  const elapsedNode = document.getElementById('player-elapsed');
  const durationNode = document.getElementById('player-duration');

  // Precise pointers get a docked tab; touch screens get the bottom bar, where
  // the panel would cover the page if it opened on its own.
  const hoverOpen = window.matchMedia('(hover: hover) and (pointer: fine)');

  let index = 0;
  let started = false;
  let available = true;
  let mode = 'sequence';
  let wantsPlayback = false;

  audio.volume = 0.65;
  audio.preload = 'metadata';

  function format(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function paintTrack(track) {
    titleNode.textContent = track.title;
    artistNode.textContent = track.artist;
    document.documentElement.style.setProperty('--player-tint', track.tint);
    art.style.backgroundImage = track.cover ? `url("${track.cover}")` : '';
    art.classList.toggle('has-cover', Boolean(track.cover));
    for (const item of listNode.children) {
      item.setAttribute('aria-current', String(Number(item.dataset.index) === index));
    }
  }

  function isExpanded() {
    return panel.dataset.expanded === 'true';
  }

  function syncState(name) {
    panel.dataset.state = name;
    playBtn.textContent = name === 'playing' ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', name === 'playing' ? '暂停' : '播放');
    toggle.setAttribute('aria-expanded', String(isExpanded()));
    toggle.setAttribute('aria-label', isExpanded() ? '收起音乐播放器' : '打开音乐播放器');
  }

  function expand() {
    if (isExpanded()) return;
    panel.dataset.expanded = 'true';
    syncState(panel.dataset.state || 'idle');
  }

  function contract() {
    if (!isExpanded()) return;
    panel.dataset.expanded = 'false';
    syncState(panel.dataset.state || 'idle');
  }

  function setMode(next) {
    mode = MODES.includes(next) ? next : 'sequence';
    panel.dataset.mode = mode;
    audio.loop = mode === 'repeat-one';
    // Nested <svg> so the shared 24×24 view box stays consistent while the
    // control keeps its compact 26px hit area.
    modeBtn.innerHTML = '<svg class="player-mode-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      MODE_GLYPH[mode] + '</svg>';
    modeBtn.setAttribute('aria-label', '切换播放模式：' + MODE_LABEL[mode] + '（当前' + MODE_LABEL[mode] + '）');
    modeBtn.setAttribute('title', MODE_LABEL[mode]);
    modeBtn.dataset.label = MODE_LABEL[mode];
    document.documentElement.style.setProperty('--player-mode', `"${MODE_LABEL[mode]}"`);
  }

  function toggleMode() {
    setMode(mode === 'sequence' ? 'repeat-one' : 'sequence');
    try {
      window.localStorage.setItem('signal:player-mode', mode);
    } catch (error) {
      /* private modes may refuse storage; the mode still works for this visit */
    }
  }

  function load(target, andPlay) {
    index = (target + TRACKS.length) % TRACKS.length;
    const track = TRACKS[index];
    audio.src = track.file;
    paintTrack(track);
    if (andPlay) play();
  }

  function play() {
    wantsPlayback = true;
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        wantsPlayback = false;
        syncState('blocked');
        artistNode.textContent = '浏览器阻止了自动播放，点击 ▶ 开始';
      });
    }
  }

  /* Only a press that reaches the page counts as the gesture that unlocks
     audio. Scrolls and mouse movement do not, and neither do our own buttons.
     The boot overlay is excluded: it has its own gate, and starting playback
     while a click is being dispatched can swallow that click. */
  function beginFromGesture() {
    if (started || !available) return;
    started = true;
    load(index, true);
  }

  function onFirstGesture(event) {
    if (!available) return;
    const target = event && event.target;
    if (target && target.closest) {
      if (target.closest('#player')) return;
      if (target.closest('#boot')) return;
    }
    beginFromGesture();
  }

  function buildList() {
    TRACKS.forEach((track, i) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.index = String(i);
      const name = document.createElement('span');
      name.className = 'player-list-title';
      name.textContent = track.title;
      const who = document.createElement('span');
      who.className = 'player-list-artist';
      who.textContent = track.artist;
      button.append(name, who);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        started = true;
        load(i, true);
        expand();
      });
      item.append(button);
      listNode.append(item);
    });
  }

  /* The soundtrack is not published with the code. When the host mounts do not
     contain it, hide the player rather than showing errors or a dead button. */
  function verifySources() {
    return Promise.all(TRACKS.map((track) => fetch(track.file, { method: 'HEAD', cache: 'no-store' })
      .then((response) => response.ok)
      .catch(() => false))).then((results) => {
      available = results.some(Boolean);
      if (!available) {
        panel.hidden = true;
        panel.classList.add('is-unavailable');
      }
      return available;
    });
  }

  buildList();
  paintTrack(TRACKS[0]);

  try {
    const saved = window.localStorage.getItem('signal:player-mode');
    if (saved) setMode(saved);
    else setMode('sequence');
  } catch (error) {
    setMode('sequence');
  }
  syncState('idle');

  audio.addEventListener('play', () => syncState('playing'));
  audio.addEventListener('pause', () => {
    if (audio.ended) return;
    syncState(audio.currentTime > 0 ? 'paused' : 'idle');
  });
  audio.addEventListener('ended', () => {
    // loop=true already restarts in repeat-one; this only handles the sequence.
    if (mode === 'repeat-one') return;
    load(index + 1, wantsPlayback);
  });
  audio.addEventListener('loadedmetadata', () => {
    durationNode.textContent = format(audio.duration);
  });
  audio.addEventListener('timeupdate', () => {
    const ratio = audio.duration ? audio.currentTime / audio.duration : 0;
    barNode.style.width = (ratio * 100).toFixed(2) + '%';
    elapsedNode.textContent = format(audio.currentTime);
  });
  audio.addEventListener('error', () => {
    if (!audio.src) return;
    syncState('blocked');
    artistNode.textContent = '音频加载失败，稍后再试或换一首';
  });

  playBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!started) {
      started = true;
      load(index, true);
      expand();
      return;
    }
    if (audio.paused) play();
    else {
      wantsPlayback = false;
      audio.pause();
    }
  });
  nextBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    started = true;
    load(index + 1, true);
    expand();
  });
  prevBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    started = true;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      if (audio.paused) play();
      return;
    }
    load(index - 1, true);
    expand();
  });
  modeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleMode();
  });

  // The panel opens on a press and closes on a press or on Escape. Sweeping a
  // pointer across the dock used to slide it out on its own, which opened the
  // player whenever someone merely moved toward the edge of the page.
  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    // On the docked edge a sweep is enough to show the mini window, but the
    // full panel still needs this press.
    if (isExpanded()) contract();
    else expand();
  });
  collapse.addEventListener('click', (event) => {
    event.stopPropagation();
    contract();
  });
  /* --- Dock, drag and edge snap ------------------------------------------
     The tab is the mini window. At rest it sits flush against a screen edge,
     tucked in so only an 18px nub shows; sweeping the pointer onto that nub
     slides the mini window out, and leaving tucks it back in. Only a press
     opens the full panel.

     `side` is the edge the handle hugs, and the drawer always grows away from
     that edge: hugging the right edge the drawer opens leftwards, hugging the
     left edge it opens rightwards. The drawer is never moved by retraction
     (that is a transform on the handle only), so the handle keeps its place.

     Geometry is expressed around the handle's CENTRE, because that is what the
     pointer follows while dragging. The container's box is derived from it —
     it is as tall as the taller of the handle and the drawer — and both the
     handle and the drawer are kept inside the viewport on every write. */
  const DRAG_THRESHOLD = 6;
  const SNAP = 72;             // how close to an edge counts as "snap here"
  const POSITION_KEY = 'signal:player-pos';
  const drawer = document.getElementById('player-panel');
  let drag = null;
  let suppressNextClick = false;
  let side = 'right';
  let dockX = 0;
  let dockY = 0;
  let placed = false;
  let sweepTimer = 0;

  function isPhone() {
    return window.matchMedia('(max-width: 760px)').matches;
  }

  function tabSize() {
    return {
      width: toggle.offsetWidth || 46,
      height: toggle.offsetHeight || 220,
    };
  }

  /* The drawer's height from its layout box: while it is shut the slide
     transform parks it off-screen, so a getBoundingClientRect measurement
     would come back clipped. */
  function drawerSize() {
    return {
      width: drawer.offsetWidth || 272,
      height: parseFloat(getComputedStyle(drawer).height) || drawer.offsetHeight || 220,
    };
  }

  function layoutHeight() {
    return Math.max(tabSize().height, drawerSize().height);
  }

  function clampRange(value, min, max) {
    // Bounds can cross when the viewport is smaller than the strip; folding
    // them first keeps the result sane instead of pinning it to an edge.
    if (min > max) {
      const mid = (min + max) / 2;
      min = mid;
      max = mid;
    }
    return Math.min(Math.max(value, min), max);
  }

  /* Centre coordinates are clamped so the whole strip stays on screen — not
     just the handle. Hugging the right edge the drawer hangs to the handle's
     left, so the centre cannot go further left than drawerW + tabW/2; hugging
     the left edge it hangs to the right, so the centre stops a drawerW short
     of the right edge. Vertically both sides use the strip's full height,
     because the container is as tall as the drawer, not the handle. */
  function horizontalBounds() {
    const tab = tabSize();
    const drawerW = drawerSize().width;
    const half = tab.width / 2;
    const left = half;
    const right = window.innerWidth - half;
    if (side === 'right') {
      return { min: Math.min(drawerW + half, right), max: right };
    }
    return { min: left, max: Math.max(left, right - drawerW) };
  }

  function verticalBounds() {
    const strip = layoutHeight();
    return { min: strip / 2, max: Math.max(strip / 2, window.innerHeight - strip / 2) };
  }

  /* Writes the dock position. dockX / dockY are the handle's CENTRE: the
     container is anchored from that point and the handle lands exactly under
     the pointer whatever its own size is.

     The two children are ordered inline — never through `flex-direction`,
     which would also mirror the drawer's slide — so the row always runs
     handle→drawer when the handle hugs the left edge and drawer→handle when it
     hugs the right one. The collapsed CSS transform then slides the drawer
     away from the handle in both cases, rather than over it. */
  function apply() {
    if (isPhone()) {
      clearPlacement();
      return;
    }
    const tab = tabSize();
    const drawerW = drawerSize().width;
    const strip = layoutHeight();

    // Which edge the handle hugs follows from where the handle IS, not from a
    // flag written on release: clamping against the previous side's band would
    // pin the handle inside it and make the middle of the screen uncrossable.
    side = sideFor(dockX);

    const hb = horizontalBounds();
    const vb = verticalBounds();
    const cx = clampRange(dockX, hb.min, hb.max);
    const cy = clampRange(dockY, vb.min, vb.max);
    dockX = cx;
    dockY = cy;

    placed = true;
    panel.classList.add('is-placed');
    panel.dataset.dock = 'edge';
    panel.dataset.side = side;

    const handleLeft = cx - tab.width / 2;
    const containerTop = cy - strip / 2;
    toggle.style.order = side === 'left' ? '1' : '2';
    drawer.style.order = side === 'left' ? '2' : '1';
    panel.style.flexDirection = 'row';
    panel.style.left = (side === 'right' ? Math.round(handleLeft) - drawerW : Math.round(handleLeft)) + 'px';
    panel.style.top = Math.round(containerTop) + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.transform = 'none';

    // A dock that has come to rest flush against an edge can tuck itself into
    // that edge and leave a nub; one parked in the middle of the screen has no
    // edge to tuck into, so it stays fully drawn instead of vanishing.
    panel.dataset.flush = String(
      side === 'right' ? cx >= hb.max - 0.5 : cx <= hb.min + 0.5
    );
  }

  /* Drops every desktop dock write so the phone layout (a full-width bottom
     bar) is positioned by CSS alone. Without this, resizing down from a
     desktop window would leave stale inline coordinates on the bar. */
  function clearPlacement() {
    placed = false;
    panel.classList.remove('is-placed', 'is-dragging');
    panel.style.left = '';
    panel.style.top = '';
    panel.style.right = '';
    panel.style.bottom = '';
    panel.style.flexDirection = '';
    panel.style.transform = '';
    toggle.style.order = '';
    drawer.style.order = '';
    delete panel.dataset.dock;
    delete panel.dataset.side;
    delete panel.dataset.flush;
    delete panel.dataset.mini;
  }

  function setMini(shown) {
    panel.dataset.mini = shown ? 'shown' : 'hidden';
  }

  function retract() {
    if (isPhone()) return;
    if (isExpanded()) contract();
    setMini(false);
  }

  function showMini() {
    if (isPhone()) return;
    window.clearTimeout(sweepTimer);
    setMini(true);
  }

  /* Tucks the mini window away after a grace period, unless the pointer has
     picked it back up or the full panel is open. */
  function scheduleRetract() {
    if (isPhone()) return;
    window.clearTimeout(sweepTimer);
    sweepTimer = window.setTimeout(() => {
      if (panel.matches(':hover') || isExpanded()) return;
      retract();
    }, 420);
  }

  /* Which edge the handle hugs, decided by where its centre sits. In the left
     half it hugs the left edge and the drawer opens rightwards; in the right
     half it hugs the right edge and the drawer opens leftwards. */
  function sideFor(centre) {
    return centre <= window.innerWidth / 2 ? 'left' : 'right';
  }

  /* Picks the edge the handle came to rest nearest and pulls it flush when it
     is within SNAP of that edge. The flush targets come from the same bounds
     `apply()` clamps to, so a snap can never push the drawer off-screen. */
  function snapToEdge() {
    side = sideFor(dockX);
    const hb = horizontalBounds();
    if (side === 'left' && dockX <= hb.min + SNAP) dockX = hb.min;
    if (side === 'right' && dockX >= hb.max - SNAP) dockX = hb.max;

    const vb = verticalBounds();
    if (dockY <= vb.min + SNAP) dockY = vb.min;
    else if (dockY >= vb.max - SNAP) dockY = vb.max;
  }

  function savePosition() {
    if (!placed) return;
    try {
      window.localStorage.setItem(POSITION_KEY, JSON.stringify({
        x: Math.round(dockX),
        y: Math.round(dockY),
        side,
      }));
    } catch (error) {
      /* storage can be refused; the dock still follows the pointer this visit */
    }
  }

  function restorePosition() {
    if (isPhone()) {
      clearPlacement();
      return;
    }
    const tab = tabSize();
    let saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(POSITION_KEY) || 'null');
    } catch (error) {
      saved = null;
    }
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      side = saved.side === 'left' ? 'left' : 'right';
      dockX = saved.x;
      dockY = saved.y;
    } else {
      // Default resting place: flush to the right edge, vertically centred.
      side = 'right';
      dockX = window.innerWidth - tab.width / 2;
      dockY = window.innerHeight / 2;
    }
    apply();
    setMini(false);
  }

  function onDragStart(event) {
    if (isPhone()) return;
    if (event.button !== undefined && event.button !== 0) return;
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: dockX,
      originY: dockY,
      moved: false,
    };
    try {
      toggle.setPointerCapture(event.pointerId);
    } catch (error) {
      /* capture is a nicety; pointermove still lands while the tab is held */
    }
  }

  function onDragMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      panel.classList.add('is-dragging');
      setMini(true);
    }
    // While the pointer is down the dock follows it without snapping or
    // flipping: both are decided on release so the layout cannot oscillate.
    // apply() clamps the centre against the current side's bounds, which is
    // what keeps the drawer on screen mid-drag too.
    dockX = drag.originX + dx;
    dockY = drag.originY + dy;
    apply();
    event.preventDefault();
  }

  function onDragEnd(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const moved = drag.moved;
    drag = null;
    panel.classList.remove('is-dragging');
    try {
      toggle.releasePointerCapture(event.pointerId);
    } catch (error) {
      /* already released by the pointer itself */
    }
    if (!moved) return;
    snapToEdge();
    apply();
    savePosition();
    setMini(true);
    scheduleRetract();
    // A drag that ends over the handle must not also fire the toggle click.
    suppressNextClick = true;
  }

  toggle.addEventListener('pointerdown', onDragStart);
  toggle.addEventListener('pointermove', onDragMove);
  toggle.addEventListener('pointerup', onDragEnd);
  toggle.addEventListener('pointercancel', onDragEnd);

  // Sweeping the pointer onto the nub brings the mini window out; leaving tucks
  // it away again. Hover never opens the full panel — that is a press only.
  toggle.addEventListener('pointerenter', (event) => {
    if (drag) return;
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    showMini();
  });
  toggle.addEventListener('pointerleave', () => {
    if (drag) return;
    scheduleRetract();
  });
  panel.addEventListener('pointerenter', (event) => {
    if (drag) return;
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    showMini();
  });
  panel.addEventListener('pointerleave', () => {
    if (drag) return;
    scheduleRetract();
  });

  window.addEventListener('resize', () => {
    if (isPhone()) {
      clearPlacement();
      return;
    }
    // Re-entering the desktop layout after a phone-sized window restores the
    // dock from storage; re-entering the phone layout drops every inline
    // coordinate so the bottom bar is positioned by CSS alone.
    if (!placed) restorePosition();
    else apply();
  });

  restorePosition();

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') contract();
  });

  // The first press anywhere on the page unlocks audio. Capture phase so it
  // fires before the target handles the click, and passive-friendly.
  const kick = ['pointerdown', 'keydown', 'touchstart'];
  function armFirstGesture() {
    for (const type of kick) {
      document.addEventListener(type, onFirstGesture, { capture: true, passive: true, once: false });
    }
  }
  function disarmFirstGesture() {
    for (const type of kick) {
      document.removeEventListener(type, onFirstGesture, { capture: true });
    }
  }
  armFirstGesture();

  audio.addEventListener('play', () => {
    if (!isExpanded() && !hoverOpen.matches) {
      // Opening the panel on a phone would cover the page; flash the tab instead.
      panel.classList.add('is-pinged');
      window.setTimeout(() => panel.classList.remove('is-pinged'), 2600);
    }
    disarmFirstGesture();
  });

  verifySources().then((ok) => {
    if (!ok) {
      disarmFirstGesture();
      return;
    }
    // The entrance may already be finished by the time the probe returns.
    startAfterGate();
  });

  // After the entrance finishes, give the page a quiet moment before the
  // soundtrack starts. The audio is only fetched once playback is wanted, so
  // this also leaves the narrow link free while the site is still painting.
  const START_DELAY = 10000;
  let startTimer = 0;

  function scheduleStart() {
    if (started || !available || startTimer) return;
    startTimer = window.setTimeout(() => {
      startTimer = 0;
      if (started || !available) return;
      started = true;
      load(index, true);
      disarmFirstGesture();
    }, START_DELAY);
  }

  function startAfterGate() {
    if (started || !available) return;
    if (!document.documentElement.classList.contains('ready')) return;
    scheduleStart();
  }
  document.addEventListener('signal:ready', startAfterGate);
  if (document.documentElement.classList.contains('ready')) startAfterGate();

  window.addEventListener('pagehide', () => {
    window.clearTimeout(startTimer);
    audio.pause();
  });
})();