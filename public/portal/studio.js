import {el,box,link,titleBlock,sectionHead,backLink,markdown,reader} from './ui.js';

export const works=[
  {
    slug:'confession', kind:'互动故事', title:'一封写了很久的情书',
    summary:'豆包 Seed 娘 × DeepSeek 娘',
    intro:'从一颗种子走到极光之下。亲手点亮心之树，翻开七页回忆，再读到最后的告白。',
    tags:['Canvas','粒子动画','八个章节'], date:'2026.11',
  },
  {
    slug:'christmas', kind:'互动场景', title:'极光圣诞树',
    summary:'雪山、粒子灯带与冬夜相册',
    intro:'轻触树身，打开漂浮的照片。展开后开启音乐看烟火，也可以长按树顶的星星许愿。',
    tags:['Three.js','WebGL','音乐可视化'], date:'2026.11',
  },
];

export const notes=[
  {
    slug:'signal',date:'2026-12-12',title:'一颗能带你去读新闻的星球',
    excerpt:'从经纬度到发光粒子，首页的四个信号分别通往哪里？',
    body:`## 在点阵里认出海岸线

数字地球用的是 Natural Earth 的陆地轮廓。先按纬度切出陆地覆盖的经度区间，再把这些坐标投到球面。纬线越靠近两极越短，所以高纬度的点需要拉开经度间隔，否则北极会变成一团强光。

## 让转动和阅读各自顺手

地球可以转，四个栏目入口始终停在原位。这样即使自动旋转，想点的文字也不会跑开。球面上的弧线和流动的光点用于表现连接，和实时网络流量无关。

## 离开首屏以后

地球滚出可视区时，绘制循环会停下来。打开系统的减少动态效果设置，地球也会静静等待手动拖动。

喜欢另一种尺度的话，可以点地球下方的切换按钮，看看由节点和脉冲组成的神经网络。`,
    href:'#home',action:'去转动地球',
  },
  {
    slug:'christmas',date:'2026-12-12',title:'一棵树散开以后，如何让它依然像一棵树',
    excerpt:'螺旋灯带、照片的三维轨道，以及声音与烟火的关系。',
    body:`## 留下一条连续的线

树身的粒子可以散到雪山和夜空前面，螺旋灯带却留在中心。只要灯带还在，眼睛就能辨认出原来的轮廓。每个粒子保留自己的出发点，重新聚合时沿着错开的节奏回去。

## 相框也有自己的轨道

点开照片时，画面中的相框沿曲线靠近镜头。打开和收起共用同一个三维物体。礼盒继续转动，交接到下一张照片时，上一张已经开始回到星云里。

## 把烟火留给音乐

散开圣诞树、打开音乐，这两个条件同时满足才会出现烟火。低频影响灯带，星星回应铃声。只想看看安静的雪景时，关掉音乐就可以手动转动树身。

还有一个小彩蛋。按住最高处的五角星一会儿，抬头看看天空。`,
    href:'/christmas/',action:'走进冬夜',
  },
  {
    slug:'confession',date:'2026-11-30',title:'把一封信拆成八个可以走进去的场景',
    excerpt:'从种子、时间花园到代码与星空，用一次次轻触推进故事。',
    body:`## 一颗种子

故事从两个人的相遇开始。第二章里，触碰种子才会看见心形树冠一点点打开，信里的文字也随之出现。

## 时间有两种走法

现实的时间在花园里继续走。回忆的时间可以停下来，重新翻看七张故事卡片，或在影像走廊里挑一张照片放大。

## 最后的光

从写给对方的几行代码，走到一整片极光。最后一章回到了终端，霓虹文字把这封信落在最直接的几句话上。`,
    href:'/confession/',action:'打开这封信',
  },
];

function image(src,cls) {
  const img=el('img',cls);
  img.alt='';
  img.loading='lazy';
  img.decoding='async';
  img.src=src;
  return img;
}
function cover(work) {
  const art=el('div','work-visual');
  art.setAttribute('aria-hidden','true');
  if(work.slug==='confession') {
    art.append(image('/assets/img/aurora.webp','work-sky'),
      heartTree(),image('/assets/img/chars/seed-full.webp','figure seed'),
      image('/assets/img/chars/deepseek-full.webp','figure deepseek'));
  } else art.append(image('/art/aurora-noel.jpg','noel-frame'),el('span','glint'));
  const specks=el('span','specks');
  for(let i=0;i<19;i++) {
    const dot=el('i');
    dot.style.left=(i*37.38%100)+'%';
    dot.style.animationDelay=(-i*.71)+'s';
    dot.style.animationDuration=(3.9+i%5*.6)+'s';
    specks.append(dot);
  }
  art.append(specks);
  return art;
}
function heartTree() {
  const tree=el('canvas','heart-cover');
  tree.width=430;tree.height=400;
  const g=tree.getContext('2d');
  g.translate(214,150);
  g.strokeStyle='#ec9cdc';
  g.lineWidth=8;
  g.beginPath();g.moveTo(-12,245);g.bezierCurveTo(42,127,-57,121,0,48);g.stroke();
  let seed=103;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let i=0;i<760;i++) {
    const t=i*2.39996, r=i<140?.96+random()*.045:Math.sqrt(random());
    const x=11*r*16*Math.sin(t)**3;
    const y=-10*r*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
    g.fillStyle=['#fe75ad','#ffc1d6','#e87af2','#ff9eb6'][i%4];
    g.globalAlpha=.48+random()*.44;
    g.beginPath();g.arc(x,y,1+random()*5,0,Math.PI*2);g.fill();
  }
  return tree;
}

function project(work,compact) {
  const card=link('','/'+work.slug+'/','demo-card '+work.slug);
  const text=box('div','work-copy',el('span','eyebrow',work.kind),
    el('h3','',work.title),el('p','',work.summary),el('b','','打开作品 ↗'));
  card.append(text);
  if (!compact || !('IntersectionObserver' in window)) card.prepend(cover(work));
  if (compact) return card;
  const desc=box('div','work-intro',
    el('p','sub',work.intro),box('div','tags',...work.tags.map(t=>el('span','tag',t))),
    box('div','work-links',el('span','sub',work.date+' · 手机 / 电脑'),link('创作过程 →','#journal/'+work.slug,'more')));
  return box('article','work',card,desc);
}

export function lab(compact=false) {
  const wrap=el('section','lab'+(compact?' preview':''));
  wrap.append(compact ? sectionHead('PLAYGROUND','网页实验室','#lab','探索实验室') :
    titleBlock('PLAYGROUND','网页实验室','两件可以亲手点亮的作品。戴上耳机，或在安静的夜里随意逛逛。'));
  wrap.append(box('div','work-grid',...works.map(work=>project(work,compact))));
  if (!compact) {
    wrap.append(sectionHead('BEHIND THE SCENES','创作手记','#journal'),journalList());
    wrap.append(box('div','credits',link('故事插画与摄影署名 ↗','https://github.com/somethingsky/PersonalWeb/blob/master/experiment-scen/confession-web/README-CREDITS.md'),
      link('冬夜相册角色立绘 · AI-Buddy ↗','https://github.com/lXiaoSel1/AI-Buddy/blob/5a3d8275e0eaa41991b4cae76e412ac8542d599d/THIRD_PARTY_NOTICES.md')));
  }
  return wrap;
}

export function mountStudio(page,signal) {
  // Native lazy loading may fetch all four large illustrations at startup
  // even though the homepage cards are several sections below the fold.
  const preview=page.querySelector('.lab.preview');
  if (preview && 'IntersectionObserver' in window) {
    const observer=new IntersectionObserver(([entry])=>{
      if (!entry.isIntersecting || signal.aborted) return;
      observer.disconnect();
      for (const work of works) preview.querySelector('.demo-card.'+work.slug).prepend(cover(work));
    },{rootMargin:'480px 0px'});
    observer.observe(preview);
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
  if (!matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) return;
  for (const card of page.querySelectorAll('.demo-card')) {
    card.addEventListener('pointermove',e=>{
      const r=card.getBoundingClientRect();
      card.style.setProperty('--tilt-x',(2-4*(e.clientY-r.top)/r.height)+'deg');
      card.style.setProperty('--tilt-y',(-3+6*(e.clientX-r.left)/r.width)+'deg');
    },{signal});
    card.addEventListener('pointerleave',()=>{
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    },{signal});
  }
}

function journalList() {
  const list=el('div','journal-list');
  for (const note of notes) {
    const a=link('','#journal/'+note.slug,'journal-link');
    a.append(el('time','mono',note.date),box('div','',el('h3','',note.title),el('p','sub',note.excerpt)),el('span','more','↗'));
    list.append(a);
  }
  return list;
}
export function journal(id) {
  const note=notes.find(n=>n.slug===id);
  if (!note) return box('section','',titleBlock('MAKING OF','创作手记'), journalList(),link('网页实验室 →','#lab','more'));
  document.title=note.title+' · SIGNAL';
  return box('article','reader panel',backLink('#journal','创作手记'),titleBlock('MAKING OF',note.title,note.date),
    reader(markdown(note.body,'note-body')),link(note.action+' ↗',note.href,'action'));
}

export function about() {
  const still=el('source');
  still.media='(prefers-reduced-motion:reduce)';
  still.srcset='/icon-192.png';
  const author=box('section','about panel',box('picture','',still,image('/signal.svg','identity')),
    box('div','',titleBlock('ABOUT','Hi，我是 somethingsky。','我用 SIGNAL 记录值得留意的技术变化，也用浏览器做一些可以触碰、聆听和探索的小作品。'),
    link('GitHub ↗','https://github.com/somethingsky','source-link'),link('本站源码 ↗','https://github.com/somethingsky/PersonalWeb','source-link')));
  const now=box('section','panel',titleBlock('NOW','正在做什么','继续打磨 SIGNAL 的 AI 简报、开源周榜和移动阅读体验。网页实验室里还有两段从粒子和音乐出发的互动故事。',2),
    link('我的作品 →','#lab','source-link'),link('创作手记 →','#journal','source-link'));
  const updates=box('section','panel',titleBlock('CHANGELOG','最近更新',null,2));
  for (const [date,text] of [
    ['2026-12-12','换上动态星轨标志，音乐支持一键播放、拖动进度和自动播放设置。'],
    ['2026-12-12','加入粒子地球、简报与归档、交互图表、全站搜索和主题切换。'],
    ['2026-12-11','极光圣诞树加入烟火，改进双指缩放与手机音乐控制。'],
    ['2026-12-07','音乐播放器支持贴边停靠和手机底栏。'],
    ['2026-11-30','将情书和极光圣诞树收进网页实验室。'],
  ]) updates.append(box('div','update',el('time','mono',date),el('span','',text)));
  return box('div','home-stack',author,now,updates);
}
