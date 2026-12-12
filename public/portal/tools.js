import {el,box,svg,link,button,fmtDate,plainExcerpt} from './ui.js';

function mascot() {
  const figure=svg('svg',{viewBox:'0 0 112 100','aria-hidden':'true',class:'satellite'});
  const body=svg('g',{stroke:'#80f3ff','stroke-width':'2',fill:'#14516c'});
  body.append(
    svg('path',{d:'M49 21 Q22 4 22 16 L24 40 M63 21 Q90 4 90 16 L88 40'}),
    svg('path',{d:'M13 57 C13 29 29 17 56 17 C83 17 99 29 99 57 C99 80 81 89 56 89 C31 89 13 80 13 57Z',fill:'#cbf9ff'}),
    svg('rect',{x:5,y:44,width:12,height:24,rx:6}),
    svg('rect',{x:95,y:44,width:12,height:24,rx:6}),
    svg('rect',{x:20,y:32,width:72,height:47,rx:21,fill:'#0d203a'}),
    svg('path',{d:'M54 17L63 7'}),
    svg('circle',{cx:64,cy:7,r:5,fill:'#c6ff72',stroke:'none'}));
  const eyes=svg('g',{class:'eyes',fill:'#72ebff'});
  for(const x of [39,73]) eyes.append(svg('rect',{x:x-5,y:43,width:10,height:17,rx:5}));
  const gaze=svg('g',{class:'gaze'});
  gaze.append(eyes,svg('path',{d:'M51 62 Q56 68 61 62',stroke:'#c6ff72','stroke-width':3,'stroke-linecap':'round',fill:'none'}));
  figure.append(body,gaze);
  return figure;
}

function guide(snapshot) {
  const icon=mascot();
  const help=button('','guide-toggle',show);
  help.setAttribute('aria-label','打开小信助手');
  help.setAttribute('title','小信 · 今日推荐');
  help.setAttribute('aria-haspopup','dialog');
  help.append(icon);
  document.querySelector('.byline .live').replaceWith(help);
  const dialog=el('dialog','guide');
  dialog.setAttribute('aria-label','小信 · 站内向导');
  document.body.append(dialog);
  const eyes=icon.querySelector('.gaze');
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  document.addEventListener('pointermove',e=>{
    if (reduce.matches || help.closest('[hidden]') || e.pointerType!=='mouse') return;
    const rect=icon.getBoundingClientRect();
    if(rect.bottom<=0) return;
    const dx=Math.tanh((e.clientX-rect.left-rect.width*.5)/140)*6;
    const dy=Math.tanh((e.clientY-rect.top-rect.height*.5)/120)*5;
    eyes.setAttribute('transform','translate('+dx+' '+dy+')');
  },{passive:true});
  function show() {
    const data=snapshot().sections;
    const hour=new Date().getHours();
    const greeting=hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好';
    const close=button('×','tool',()=>dialog.close());
    close.setAttribute('aria-label','关闭小信助手');
    const head=box('div','dialog-head',mascot(),el('h2','',greeting+'，我是小信。'),close);
    const items=(data.news?.items || []).filter(i=>i.analysis);
    const list=items.length ? items : (data.repos?.items || []);
    const day=Math.floor((Date.now()+8*3600000)/86400000);
    const pick=list[day%list.length];
    dialog.replaceChildren(head,el('p','','可以从今天的资讯读起，也可以去实验室里许个愿。'));
    if (pick) {
      const a=link('','#'+(items.length?'news':'repos')+'/'+encodeURIComponent(pick.url),'search-row');
      a.append(el('span','eyebrow','今天推荐阅读'),el('strong','',pick.display_title || pick.title),
        el('span','sub',plainExcerpt(pick.teaser || pick.analysis || pick.description,86)));
      dialog.append(a);
    }
    const tips=[['开源周榜','看 GitHub 趋势和上手方式','#repos'],['AI 简报','用一分钟读完本期要点','#report'],
      ['市场观察','对比七个指数的涨跌','#markets'],['网页实验室','点亮星空，翻一封信','#lab']];
    for(const [label,desc,url] of tips) {
      const a=link('',url,'guide-link');
      a.append(el('strong','',label),el('span','',desc),el('span','','↗'));
      dialog.append(a);
    }
    dialog.showModal();
  }
}

// A first install downloads a second copy of the offline shell. Leave the
// connection free for the first track, including an initial tap to start it.
function installOffline() {
  const audio=document.getElementById('player-audio');
  const deadline=performance.now()+20000;
  function hasBuffer() {
    const ranges=audio.buffered, now=audio.currentTime;
    for (let i=0;i<ranges.length;i++) {
      if (ranges.start(i)<=now && ranges.end(i)>=Math.min(now+12,audio.duration)-.1) return true;
    }
    return false;
  }
  function check() {
    if (audio && !audio.paused && !audio.error && performance.now()<deadline && !hasBuffer()) {
      setTimeout(check,750);
      return;
    }
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(err=>console.warn('离线缓存不可用',err));
  }
  setTimeout(check,3000);
}

export function setupTools(snapshot,searchPage) {
  const $=id=>document.getElementById(id);
  const root=document.documentElement;
  guide(snapshot);
  function theme() {
    const light=root.dataset.theme==='light';
    $('theme').setAttribute('aria-label',light?'切换到深色主题':'切换到浅色主题');
    document.querySelector('meta[name="theme-color"]').content=light?'#f3f8fe':'#060c16';
    document.dispatchEvent(new Event('signal:theme'));
  }
  $('theme').addEventListener('click',()=>{
    root.dataset.theme=root.dataset.theme==='light'?'dark':'light';
    try {localStorage.setItem('signal:theme',root.dataset.theme);} catch {}
    theme();
  });
  theme();
  $('replay').addEventListener('click',()=>document.dispatchEvent(new Event('signal:replay')));
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('[data-close]')?.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{
      if(e.target.closest('a')) dialog.close();
      if (e.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    });
  }
  const modal=$('search'),query=$('query'),results=$('results');
  let timer,request;
  function cancel() {
    clearTimeout(timer);
    request?.abort();
  }
  function run() {
    request=new AbortController();
    searchPage(results,query.value,snapshot(),request.signal);
  }
  function open() {
    if (document.querySelector('dialog[open]')||root.classList.contains('booting')) return;
    query.value='';
    modal.showModal();
    query.focus();
    run();
  }
  $('open-search').addEventListener('click',open);
  document.addEventListener('keydown',e=>{
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k') {e.preventDefault();open();}
  });
  query.addEventListener('input',e=>{
    cancel();
    results.replaceChildren();
    if (!e.isComposing) timer=setTimeout(run,180);
  });
  query.addEventListener('compositionend',()=>{cancel();run();});
  query.addEventListener('keydown',e=>{
    if(e.isComposing) return;
    if(e.key==='Enter') results.querySelector('a')?.click();
    if(e.key==='ArrowDown') {e.preventDefault();results.querySelector('a')?.focus();}
  });
  results.addEventListener('keydown',e=>{
    if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    (e.key==='ArrowUp'?e.target.previousElementSibling || query:e.target.nextElementSibling)?.focus();
  });
  modal.addEventListener('close',cancel);

  let installEvent;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;});
  addEventListener('appinstalled',()=>{$('install').hidden=true;});
  $('install').hidden=matchMedia('(display-mode: standalone)').matches || Boolean(navigator.standalone);
  $('install').addEventListener('click',async()=>{
    if (!installEvent) return $('install-guide').showModal();
    try {await installEvent.prompt();} finally {installEvent=null;}
  });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    installOffline();
  }
}
