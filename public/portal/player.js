/* One audio element for the entire portal, including client-side navigation. */
(() => {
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

  const $ = id => document.getElementById('player-' + id);
  const panel = document.getElementById('player');
  const audio = $('audio');
  if (!panel || !audio) return;
  const toggle = $('toggle'), drawer = $('panel'), list = $('list');
  const seek = $('seek'), volume = $('volume'), auto = $('auto');
  const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)');
  const root = document.documentElement;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  function read(key, session = false) {
    try { return (session ? sessionStorage : localStorage).getItem('signal:player-' + key); }
    catch { return null; }
  }
  function save(key, value, session = false) {
    try { (session ? sessionStorage : localStorage).setItem('signal:player-' + key, value); }
    catch { /* Storage is optional in private browsing. */ }
  }

  let tracks = [], index = 0;
  let request = 0, wantsPlayback = false, automatic = false;
  let resumeOnReturn = false, mediaTrack;
  const enabled = read('auto') !== 'off';
  // A pause survives a reload in this tab. The switch applies to future visits.
  let pending = enabled && read('paused', true) !== '1' ? 'page' : null;
  auto.setAttribute('aria-checked', String(enabled));

  function format(seconds) {
    const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
  }

  function updateTime() {
    const ready = Number.isFinite(audio.duration) && audio.duration > 0;
    const elapsed = ready ? audio.currentTime : 0;
    seek.disabled = !ready;
    seek.max = ready ? audio.duration : 1;
    seek.value = elapsed;
    seek.setAttribute('aria-valuetext', format(elapsed) + ' / ' + format(audio.duration));
    panel.style.setProperty('--played', (elapsed / seek.max * 100).toFixed(2) + '%');
    $('elapsed').textContent = format(elapsed);
    $('duration').textContent = format(audio.duration);
  }

  function paintTrack() {
    const track = tracks[index];
    $('title').textContent = $('current').textContent = track.title;
    $('artist').textContent = track.artist;
    $('number').textContent = String(index + 1).padStart(2, '0') + ' / ' + String(tracks.length).padStart(2, '0');
    panel.style.setProperty('--track', track.tint);
    panel.classList.toggle('has-cover', Boolean(track.cover));
    panel.style.setProperty('--cover', track.cover ? 'url("' + track.cover + '")' : 'none');
    for (const [i, row] of Array.from(list.children).entries()) {
      row.firstChild.setAttribute('aria-current', String(i === index));
    }
    updateTime();
  }

  const labels = {idle:'主页音乐', blocked:'点击播放音乐', denied:'声音受限', playing:'正在播放', loading:'正在缓冲', paused:'已暂停', error:'播放失败'};
  const notices = {error:'音频加载失败，请重试或换一首', denied:'请先在浏览器中允许此网站播放声音'};
  function state(name) {
    if (!tracks.length) return;
    panel.dataset.state = name;
    const active = name === 'playing' || name === 'loading';
    const action = active ? '暂停' : name === 'error' ? '重试' : '播放';
    $('state').textContent = audio.muted && active ? '已静音' : labels[name];
    toggle.setAttribute('aria-description', $('state').textContent + ' · ' + tracks[index].title);
    for (const button of [$('quick'), $('play')]) {
      button.title = action + ' · ' + tracks[index].title;
      button.setAttribute('aria-label', action + (button === $('quick') ? '音乐' : ''));
    }
    $('notice').textContent = notices[name] || '';
  }

  function source(track) {
    if (audio.getAttribute('src') !== track.file || audio.error) audio.src = track.file;
  }

  // Keep a late rejection from an old track from cancelling a newer play or pause.
  async function play(target = index, reason = 'manual') {
    if (!tracks.length) return;
    const id = ++request;
    pending = null;
    if (reason !== 'continue') automatic = reason !== 'manual';
    if (!wantsPlayback && reason === 'manual' && audio.muted) setMuted(false);
    wantsPlayback = true;
    index = (target + tracks.length) % tracks.length;
    source(tracks[index]);
    finishFade();
    if (automatic && reason !== 'continue' && !audio.muted && !volume.parentElement.hidden) {
      // Set the gain before play(), but start the ramp only after buffering.
      fading = true;
      audio.volume = level / 100 * .12;
    }
    paintTrack();
    state('loading');
    try {
      await audio.play();
      // Already playing the selected track? There may be no new playing event.
      if (id === request && !audio.paused && audio.readyState >= 3 && panel.dataset.state !== 'playing') state('playing');
    } catch (error) {
      if (id !== request) return;
      finishFade();
      wantsPlayback = false;
      if (error.name === 'NotAllowedError') {
        if (reason === 'page') pending = 'gesture';
        state(reason === 'manual' ? 'denied' : 'blocked');
      } else {
        state(error.name === 'AbortError' ? 'paused' : 'error');
      }
    }
  }

  function pause() {
    ++request;
    wantsPlayback = false;
    pending = null;
    audio.pause();
    finishFade();
    save('paused', '1', true);
    state('paused');
  }

  function tryAuto() {
    if (tracks.length && pending === 'page' && !document.hidden && !root.classList.contains('booting')) {
      play(index, 'page');
    }
  }

  // Limit the fallback to one trusted activation. Exclude form fields,
  // outgoing links, selected text and the controls with their own actions.
  document.addEventListener('signal:ready', () => {
    layout(); // Finishing the intro restores the document scrollbar.
    tryAuto();
  });
  document.addEventListener('visibilitychange', tryAuto);
  document.addEventListener('click', event => {
    if (!pending || !event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || document.hidden || root.classList.contains('booting')) return;
    const target = event.target;
    if (target.closest('#player, dialog, input, textarea, select, [contenteditable], #open-search, #replay, #install, a:not([href^="#"])')) return;
    if (window.getSelection()?.isCollapsed === false) return;
    play(index, 'gesture');
  });
  auto.addEventListener('click', () => {
    const on = auto.getAttribute('aria-checked') !== 'true';
    auto.setAttribute('aria-checked', String(on));
    save('auto', on ? 'on' : 'off');
    pending = null;
    if (on && !wantsPlayback) {
      setMuted(false);
      play(index, 'gesture');
    }
    if (!on && automatic && wantsPlayback) pause();
    if (!on && ['blocked','denied'].includes(panel.dataset.state)) state('idle');
  });

  audio.addEventListener('playing', () => {
    if (audio.paused) return;
    fadeIn();
    wantsPlayback = true;
    pending = null;
    save('paused', '0', true);
    save('track', tracks[index].file, true);
    state('playing');
    // "playing" also fires after every brief network stall. Updating the
    // system artwork each time can start more downloads on a slow connection.
    if ('mediaSession' in navigator && window.MediaMetadata && mediaTrack !== tracks[index]) {
      const {title, artist, cover} = tracks[index];
      navigator.mediaSession.metadata = new MediaMetadata({
        title, artist, album:'SIGNAL · 主页音乐',
        artwork: [cover ? {src:cover} : {src:'/icon-192.png', sizes:'192x192', type:'image/png'}],
      });
      mediaTrack = tracks[index];
    }
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused && wantsPlayback) state('loading');
  });
  audio.addEventListener('pause', () => {
    if (!audio.paused || audio.ended || audio.error || !wantsPlayback) return;
    finishFade();
    wantsPlayback = false;
    state('paused');
  });
  audio.addEventListener('ended', () => {
    if (wantsPlayback && !audio.loop) play(index + 1, 'continue');
  });
  audio.addEventListener('error', () => {
    if (!audio.error) return;
    finishFade();
    ++request;
    wantsPlayback = false;
    pending = null;
    state('error');
  });
  for (const event of ['loadedmetadata', 'timeupdate', 'durationchange']) audio.addEventListener(event, updateTime);
  seek.addEventListener('input', () => {
    if (!seek.disabled) audio.currentTime = Number(seek.value);
    updateTime();
  });

  function setMode(single) {
    audio.loop = single;
    panel.dataset.mode = single ? 'repeat-one' : 'sequence';
    $('mode').title = single ? '单曲循环' : '顺序播放';
    $('mode').setAttribute('aria-pressed', String(single));
  }
  setMode(read('mode') === 'repeat-one');
  $('mode').addEventListener('click', () => {
    setMode(!audio.loop);
    save('mode', panel.dataset.mode);
  });

  let level = clamp(Number(read('volume')) || 28, 1, 100);
  let fading = false, fadeTimer;
  function finishFade() {
    if (!fading) return;
    clearInterval(fadeTimer);
    fadeTimer = null;
    fading = false;
    audio.volume = level / 100;
  }
  function fadeIn() {
    if (!fading || fadeTimer) return;
    const start = performance.now();
    fadeTimer = setInterval(() => {
      const t = (performance.now() - start) / 850;
      if (t >= 1) finishFade();
      else audio.volume = level / 100 * (.12 + .88 * t * (2 - t));
    }, 40);
  }
  function volumeUI() {
    if (fading) return;
    const silent = audio.muted || !audio.volume;
    $('mute').setAttribute('aria-pressed', String(silent));
    $('mute').title = silent ? '取消静音' : '静音';
    volume.value = silent ? 0 : Math.round(audio.volume * 100);
    volume.style.setProperty('--level', volume.value + '%');
    volume.setAttribute('aria-valuetext', volume.value + '%');
    if (wantsPlayback) $('state').textContent = silent ? '已静音' : labels[panel.dataset.state];
  }
  function setMuted(muted) {
    if (audio.muted === muted) return;
    audio.muted = muted;
    save('muted', muted ? '1' : '0');
    if (muted) pending = null;
  }
  // Some devices reserve volume for hardware controls.
  try { audio.volume = level / 100; } catch {}
  volume.parentElement.hidden = Math.abs(audio.volume - level / 100) > .001;
  if (read('muted') === '1') {
    audio.muted = true;
    pending = null;
  }
  volumeUI();
  volume.addEventListener('input', () => {
    finishFade();
    setMuted(Number(volume.value) === 0);
    if (!audio.muted) {
      level = Number(volume.value);
      audio.volume = level / 100;
    }
    volumeUI();
  });
  volume.addEventListener('change', () => save('volume', level));
  $('mute').addEventListener('click', () => {
    setMuted(!audio.muted);
    finishFade();
    volumeUI();
  });
  audio.addEventListener('volumechange', volumeUI);

  const togglePlay = () => wantsPlayback ? pause() : play();
  const next = () => play(index + 1);
  function previous() {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      if (audio.paused) play();
    } else play(index - 1);
  }
  for (const button of [$('quick'), $('play')]) button.addEventListener('click', togglePlay);
  for (const button of [$('skip'), $('next')]) button.addEventListener('click', next);
  $('prev').addEventListener('click', previous);
  if ('mediaSession' in navigator) {
    for (const [action, fn] of Object.entries({play: () => play(), pause, previoustrack: previous, nexttrack: next})) {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch {}
    }
  }

  function expand(open) {
    panel.dataset.expanded = String(open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '收起音乐播放器' : '展开音乐播放器');
    drawer.inert = !open;
    if (open) {
      if (!wantsPlayback && !audio.error) {
        audio.preload = 'metadata';
        source(tracks[index]);
      }
      drawer.scrollTop = 0;
      layout();
    }
  }
  $('collapse').addEventListener('click', () => {
    expand(false);
    toggle.focus({preventScroll:true});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || drawer.inert || document.querySelector('dialog[open]')) return;
    const focused = panel.contains(document.activeElement);
    expand(false);
    if (focused) toggle.focus({preventScroll:true});
  });
  document.addEventListener('click', event => {
    if (!drawer.inert && !panel.contains(event.target)) expand(false);
  }, true);
  panel.addEventListener('focusout', event => {
    if (event.relatedTarget && !panel.contains(event.relatedTarget)) expand(false);
  });

  // Keep the whole rail inside the content viewport (innerWidth includes
  // desktop scrollbars). Only the drawer needs room to expand vertically.
  const strip = panel.querySelector('.player-strip');
  let anchor = {x:1, y:.5};
  let drag = null, suppressClick = false;
  try {
    const saved = JSON.parse(read('pos'));
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
      // Older versions stored pixel coordinates.
      anchor = saved.relative ? saved : {
        x: saved.x < 40 ? 0 : saved.x > root.clientWidth - 40 ? 1 : saved.x / root.clientWidth,
        y: saved.y / root.clientHeight,
      };
    }
  } catch {}

  function layout() {
    if (panel.hidden) return;
    if (phone.matches) {
      panel.classList.remove('is-placed', 'is-dragging');
      panel.style.removeProperty('left');
      panel.style.removeProperty('top');
      for (const key of ['dock','side','flush']) delete panel.dataset[key];
      drag = null;
      return;
    }
    const width = root.clientWidth, height = root.clientHeight;
    const w = strip.offsetWidth, h = strip.offsetHeight;
    const x = Math.round(clamp(anchor.x * width - w / 2, 0, width - w));
    const y = Math.round(clamp(anchor.y * height - h / 2, 0, height - h));
    const top = clamp(y + (h - drawer.offsetHeight) / 2, 8, height - drawer.offsetHeight - 8);
    panel.dataset.side = x + w / 2 <= width / 2 ? 'left' : 'right';
    panel.dataset.flush = String(x === 0 || x + w === width);
    panel.dataset.dock = 'edge';
    panel.classList.add('is-placed');
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
    panel.style.setProperty('--drawer-y', Math.round(top - y) + 'px');
  }

  toggle.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (phone.matches || event.button !== 0 || !event.isPrimary) return;
    const rect = strip.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY,
      cx:rect.left + rect.width / 2, cy:rect.top + rect.height / 2, moved:false};
    toggle.setPointerCapture(event.pointerId);
  });
  toggle.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    panel.classList.add('is-dragging');
    anchor.x = clamp((drag.cx + dx) / root.clientWidth, 0, 1);
    anchor.y = clamp((drag.cy + dy) / root.clientHeight, 0, 1);
    layout();
  });
  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    if (!moved) return;
    suppressClick = true;
    panel.classList.remove('is-dragging');
    if (anchor.x * root.clientWidth <= 72) anchor.x = 0;
    if ((1 - anchor.x) * root.clientWidth <= 72) anchor.x = 1;
    layout();
    save('pos', JSON.stringify({...anchor, relative:true}));
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) toggle.addEventListener(type, finishDrag);
  toggle.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) {
      if (drawer.inert && pending && event.isTrusted) play(index, 'gesture');
      expand(drawer.inert);
    }
    suppressClick = false;
  });
  window.addEventListener('resize', layout);
  phone.addEventListener('change', layout);
  const observer = new ResizeObserver(layout);
  for (const element of [root, strip, drawer]) observer.observe(element);

  // The soundtrack is a private mount. A repository-only preview has no
  // player, and a partial mount should never produce dead playlist entries.
  async function available(track) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(track.file, {method:'HEAD', cache:'no-store', signal:controller.signal});
      return res.ok && !res.headers.get('Content-Type')?.includes('text/html');
    } catch { return false; }
    finally { clearTimeout(timeout); }
  }
  let probing = false;
  async function init() {
    if (probing || tracks.length || navigator.onLine === false) return;
    probing = true;
    const results = await Promise.all(TRACKS.map(available));
    probing = false;
    tracks = TRACKS.filter((_, i) => results[i]);
    if (!tracks.length) return;
    const savedTrack = read('track', true);
    index = Math.max(0, tracks.findIndex(track => track.file === savedTrack));
    tracks.forEach((track, i) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = track.title;
      button.dataset.index = String(i + 1).padStart(2, '0');
      button.addEventListener('click', () => {
        if (i === index && wantsPlayback) audio.currentTime = 0;
        play(i);
      });
      row.append(button);
      list.append(row);
    });
    paintTrack();
    state('idle');
    panel.hidden = false;
    layout();
    tryAuto();
  }
  init();
  window.addEventListener('online', init);
  window.addEventListener('pagehide', () => {
    resumeOnReturn = wantsPlayback;
    pending = null;
    wantsPlayback = false;
    ++request;
    audio.pause();
    finishFade();
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted || !tracks.length) return;
    state('paused');
    if (resumeOnReturn) {
      pending = 'page';
      tryAuto();
    }
  });
})();
