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
  const MODE_GLYPH = { 'sequence': '↻', 'repeat-one': '↺' };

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

  // Hover-to-open must only apply to precise pointers. On touch screens the
  // synthetic pointerenter fires before the tap, which used to open the panel
  // and then close it again on the click, making the button feel dead.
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
    modeBtn.textContent = MODE_GLYPH[mode];
    modeBtn.setAttribute('aria-label', '切换播放模式：' + MODE_LABEL[mode]);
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

  // Tapping the docked tab is a plain toggle. A tap that already opened the
  // panel through hover emulation is ignored instead of closing it again.
  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    if (toggledBySameGesture()) return;
    if (isExpanded()) contract();
    else expand();
  });
  collapse.addEventListener('click', (event) => {
    event.stopPropagation();
    contract();
  });

  // Hover behaviour is desktop-only, so a tap can never fight with it.
  // A hover that already opened the panel must not be undone by the click that
  // belongs to the same gesture, which is what broke the tab on touch screens.
  let hoverOpenedAt = 0;
  panel.addEventListener('pointerenter', (event) => {
    if (!hoverOpen.matches) return;
    if (isExpanded()) return;
    hoverOpenedAt = Date.now();
    expand();
  });
  panel.addEventListener('pointerleave', () => {
    if (!hoverOpen.matches) return;
    if (document.activeElement && panel.contains(document.activeElement)) return;
    if (isExpanded()) contract();
  });
  panel.addEventListener('focusin', () => {
    if (!isExpanded()) {
      hoverOpenedAt = Date.now();
      expand();
    }
  });

  function toggledBySameGesture() {
    return Date.now() - hoverOpenedAt < 450;
  }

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
