/* Floating soundtrack player.
   Panel hides against the right edge and slides out on hover, focus or click.
   Playback is opt-in: it only starts automatically after the visitor has stayed
   on the page for 30 seconds, and a real click always wins over that timer. */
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
  const AUTOSTART_MS = 30000;

  const panel = document.getElementById('player');
  const audio = document.getElementById('player-audio');
  if (!panel || !audio) return;

  const toggle = document.getElementById('player-toggle');
  const collapse = document.getElementById('player-collapse');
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

  let index = 0;
  let started = false;
  let autostartTimer = 0;
  let everExpanded = false;
  let lastVolume = 0.65;

  audio.volume = lastVolume;
  audio.loop = false;
  audio.preload = 'metadata';

  function format(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function paint(track) {
    titleNode.textContent = track.title;
    artistNode.textContent = track.artist;
    document.documentElement.style.setProperty('--player-tint', track.tint);
    art.style.backgroundImage = track.cover ? `url("${track.cover}")` : '';
    art.classList.toggle('has-cover', Boolean(track.cover));
    for (const item of listNode.children) {
      item.setAttribute('aria-current', String(Number(item.dataset.index) === index));
    }
  }

  function state(name) {
    panel.dataset.state = name;
    playBtn.textContent = name === 'playing' ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', name === 'playing' ? '暂停' : '播放');
    const expanded = panel.dataset.expanded === 'true';
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? '收起音乐播放器' : '展开音乐播放器');
  }

  function expand() {
    if (panel.dataset.expanded === 'true') return;
    panel.dataset.expanded = 'true';
    everExpanded = true;
    state(panel.dataset.state || 'idle');
  }

  function contract() {
    if (panel.dataset.expanded !== 'true') return;
    panel.dataset.expanded = 'false';
    state(panel.dataset.state || 'idle');
  }

  function load(target, andPlay) {
    index = (target + TRACKS.length) % TRACKS.length;
    const track = TRACKS[index];
    audio.src = track.file;
    paint(track);
    if (andPlay) play();
  }

  function play() {
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        // Autoplay can be refused; surface it instead of pretending it worked.
        state('blocked');
        artistNode.textContent = '浏览器阻止了自动播放，点击 ▶ 开始';
      });
    }
  }

  function stopAutostart() {
    window.clearTimeout(autostartTimer);
    autostartTimer = 0;
  }

  function begin() {
    if (started) return;
    started = true;
    stopAutostart();
    load(index, true);
    expand();
  }

  playlistBuild();
  function playlistBuild() {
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
      button.addEventListener('click', () => {
        stopAutostart();
        started = true;
        load(i, true);
        expand();
      });
      item.append(button);
      listNode.append(item);
    });
  }

  paint(TRACKS[0]);
  state('idle');

  // The soundtrack is not published with the code (third-party music). When the
  // host mounts do not contain it, hide the player instead of showing errors.
  let available = true;
  function verifySources() {
    return Promise.all(TRACKS.map((track) => fetch(track.file, { method: 'HEAD', cache: 'no-store' })
      .then((response) => response.ok)
      .catch(() => false))).then((results) => {
      available = results.some(Boolean);
      if (!available) {
        stopAutostart();
        panel.classList.add('is-unavailable');
        panel.hidden = true;
      }
      return available;
    });
  }

  audio.addEventListener('play', () => state('playing'));
  audio.addEventListener('pause', () => {
    if (audio.ended) return;
    state(audio.currentTime > 0 ? 'paused' : 'idle');
  });
  audio.addEventListener('ended', () => load(index + 1, true));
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
    state('blocked');
    artistNode.textContent = '音频加载失败，稍后再试或换一首';
  });

  playBtn.addEventListener('click', () => {
    stopAutostart();
    if (!started) {
      started = true;
      load(index, true);
      expand();
      return;
    }
    if (audio.paused) play();
    else audio.pause();
  });
  nextBtn.addEventListener('click', () => {
    stopAutostart();
    started = true;
    load(index + 1, true);
    expand();
  });
  prevBtn.addEventListener('click', () => {
    stopAutostart();
    started = true;
    // Restart the track first, like most players do.
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    load(index - 1, true);
    expand();
  });
  toggle.addEventListener('click', () => {
    if (panel.dataset.expanded === 'true') contract();
    else expand();
  });
  collapse.addEventListener('click', contract);
  panel.addEventListener('pointerenter', expand);
  panel.addEventListener('focusin', expand);
  panel.addEventListener('pointerleave', () => {
    // Keep it open while the pointer is over the panel or while paused mid-track.
    if (document.activeElement && panel.contains(document.activeElement)) return;
    contract();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') contract();
  });

  // Space toggles playback only when the visitor is not typing or tabbing.
  document.addEventListener('keydown', (event) => {
    if (event.key !== ' ' || event.target.closest('input, textarea, select')) return;
    if (!started) return;
    event.preventDefault();
    if (audio.paused) play();
    else audio.pause();
  });

  // Autostart: only after a genuine 30s dwell, never during the boot overlay,
  // and never for visitors who asked for reduced motion or save-data.
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection && navigator.connection.saveData === true;
  if (!reduce && !saveData) {
    autostartTimer = window.setTimeout(() => {
      autostartTimer = 0;
      if (started || document.hidden || !available) return;
      if (document.documentElement.classList.contains('booting')) return;
      started = true;
      load(index, true);
      expand();
      window.setTimeout(() => {
        if (panel.dataset.expanded === 'true' && !panel.matches(':hover')) contract();
      }, 6000);
    }, AUTOSTART_MS);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (!started && !autostartTimer && !reduce && !saveData && available) {
      autostartTimer = window.setTimeout(() => {
        autostartTimer = 0;
        if (started || !available) return;
        started = true;
        load(index, true);
      }, AUTOSTART_MS);
    }
  });

  verifySources();
  window.addEventListener('pagehide', () => audio.pause());
})();
