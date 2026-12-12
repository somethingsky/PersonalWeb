// The readout is a presentation, not an indicator of network transfer speed.
(() => {
  const root = document.documentElement;
  const overlay = document.getElementById('boot');
  const find = id => document.getElementById('boot-' + id);
  const log = find('log');
  const skip = find('skip');
  const full = find('full');
  let data, timer, stopTimer, active = false, previous;
  const count = key => data?.sections?.[key]?.items?.length ?? '—';
  const steps = [
    ['SIGNAL', '科技观察'],
    ['本地时间', () => new Date().toLocaleTimeString('zh-CN', {hour12:false})],
    ['界面', () => root.dataset.theme === 'light' ? '日光' : '深空'],
    ['主导航', () => document.querySelectorAll('.header nav a').length + ' 个入口'],
    ['监测栏目', () => Object.keys(data?.sections || {}).length || '—'],
    ['GitHub 周趋势', () => count('repos') + ' 项'],
    ['AI 资讯', () => count('news') + ' 条'],
    ['市场观察', () => count('markets') + ' 个指数'],
    ['行情范围', 'A 股 / 港股 / 美股'],
    ['快照时间', () => data?.updated_at ? new Date(data.updated_at).toLocaleDateString('zh-CN') : '—'],
    ['球面信号', '粒子地球'],
    ['神经网络', '能量脉冲'],
    ['网页实验室', '互动作品'],
    ['一封写了很久的情书', '八段故事'],
    ['极光圣诞树', '冬夜相册'],
    ['创作手记', '幕后记录'],
    ['搜索', 'Ctrl / ⌘ + K'],
    ['配乐', () => document.querySelectorAll('#player-list li').length + ' 首'],
    ['作者', 'somethingsky'],
    ['欢迎来到 SIGNAL', 'READY'],
  ];
  function finish() {
    clearTimeout(timer);
    clearTimeout(stopTimer);
    clearTimeout(window.bootWatchdog);
    const restore = active;
    active = false;
    root.classList.remove('booting');
    root.classList.add('ready');
    for (const block of document.querySelectorAll('body > [inert][data-intro]')) {
      block.inert = false;
      delete block.dataset.intro;
    }
    try {
      sessionStorage.setItem('signal:boot', '1');
      localStorage.setItem('signal:welcome', '1');
    } catch {}
    if (restore && previous?.isConnected) previous.focus({preventScroll:true});
    document.dispatchEvent(new Event('signal:ready'));
  }
  function play(long) {
    if (!active) previous = document.activeElement;
    active = true;
    clearTimeout(timer);
    clearTimeout(stopTimer);
    clearTimeout(window.bootWatchdog);
    root.classList.add('booting');
    for (const block of document.querySelectorAll('body > :is(main,header,footer,aside)')) {
      if (!block.inert) {
        block.inert = true;
        block.dataset.intro = '';
      }
    }
    overlay.dataset.phase = 'run';
    overlay.dataset.mode = long ? 'full' : 'short';
    full.hidden = long;
    skip.focus({preventScroll:true});
    log.replaceChildren();
    const lines = long ? steps : [steps[0], steps[5], steps[6], steps[7], steps.at(-1)];
    let index = 0;
    const tick = () => {
      const [label, val] = lines[index++];
      const row = document.createElement('li');
      for (const [tag, value] of [['b',String(index).padStart(2,'0')],['i','›'],['span',label],['span',typeof val === 'function' ? val() : val]]) {
        const node = document.createElement(tag);
        node.textContent = value;
        row.append(node);
      }
      log.append(row);
      if (log.children.length > 6) log.firstChild.remove();
      const percent = Math.round(index * 100 / lines.length) + '%';
      find('bar').style.width = percent;
      find('pct').textContent = percent;
      find('status').textContent = long ? '完整开场' : 'SIGNAL';
      timer = setTimeout(index === lines.length ? finish : tick, long ? 940 : 365);
    };
    stopTimer = setTimeout(finish, long ? 22000 : 2600);
    tick();
  }
  document.addEventListener('signal:snapshot', e => { data = e.detail; });
  document.addEventListener('signal:replay', () => play(true));
  full.addEventListener('click', () => play(true));
  skip.addEventListener('click', finish);
  addEventListener('keydown', e => { if (active && e.key === 'Escape') finish(); });
  addEventListener('hashchange', () => { if (active) finish(); });
  if (root.classList.contains('booting')) play(false);
  else finish();
})();
