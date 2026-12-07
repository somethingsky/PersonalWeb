const labels={repos:['OPEN SOURCE','本周开源项目','GitHub 官方周趋势 · AI 相关优先'],news:['AI INTELLIGENCE','AI 资讯','来自 AI 研究与科技媒体'],markets:['MARKET PULSE','市场观察','全球关键指数 · 近三个月收盘数据']};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const markdownParser=typeof window.markdownit==='function'?window.markdownit({html:false,linkify:false,breaks:true}):null;
function markdown(text, cls) {
  const node = el('div', `markdown ${cls}`);
  if (!markdownParser || !window.DOMPurify) {
    node.textContent = text;
    return node;
  }
  const clean = window.DOMPurify.sanitize(markdownParser.render(text), {
    ALLOWED_TAGS: ['p','br','h1','h2','h3','h4','h5','h6','ul','ol','li','strong','em','s','blockquote','pre','code','a','hr','table','thead','tbody','tr','th','td'],
    ALLOWED_ATTR: ['href','title','start'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const link of clean.querySelectorAll('a[href]')) {
    const safe = safeLink(link.getAttribute('href'));
    if (!safe) {
      link.removeAttribute('href');
      continue;
    }
    link.href = safe;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  node.append(clean);
  return node;
}
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
const drawnCharts=new Set();
function safeLink(url){try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
function chart(item,small=false,cell=false){
 const points=(item.history||[]).filter(p=>Number.isFinite(p.value)&&Number.isFinite(p.time));
 if(points.length<2)return el('span',small?'spark-empty':'empty','历史数据暂不可用');
 // Two sparkline shapes, picked by the width the layout actually gives them:
 // the list view pairs two indices per row, so there each spark gets the
 // two-column cell (~220px on a desktop card); the detail view keeps a single
 // wide one (~280px). Matching the view box to the rendered width is what keeps
 // the series from being stretched — a view box wider than its box squashes the
 // line, a narrower one flattens it. The full chart stays 800×330.
 const sw = cell ? 220 : 280, sh = 64;
 const wrap=el('div',small?'spark':'chart'), graph=svg('svg',small?{viewBox:`0 0 ${sw} ${sh}`,preserveAspectRatio:'none',role:'img','aria-label':`${item.title} 近三个月收盘走势`}:{viewBox:'0 0 800 330',role:'img','aria-label':`${item.title} 近三个月收盘走势`});
 const values=points.map(p=>p.value), min=Math.min(...values),max=Math.max(...values),pad=(max-min)*.08||Math.max(max*.01,1),low=min-pad,high=max+pad;
 const left=small?2:85,right=small?sw-2:780,top=small?3:18,bottom=small?sh-3:270;
 const coords=points.map((p,i)=>[left+i*(right-left)/(points.length-1),bottom-(p.value-low)/(high-low)*(bottom-top)]);
 const fmt=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(!small){
  for(let i=0;i<=4;i++){const y=top+i*(bottom-top)/4,line=svg('line',{x1:left,y1:y,x2:right,y2:y,class:'chart-grid'}),label=svg('text',{x:left-10,y:y+4,'text-anchor':'end',class:'axis-label'});label.textContent=(high-i*(high-low)/4).toLocaleString('zh-CN',{maximumFractionDigits:0});graph.append(line,label)}
  for(let i=0;i<3;i++){const idx=Math.round(i*(points.length-1)/2),label=svg('text',{x:coords[idx][0],y:298,'text-anchor':i===0?'start':i===2?'end':'middle',class:'axis-label'});label.textContent=points[idx].date||new Date(points[idx].time*1000).toISOString().slice(0,10);graph.append(label)}
 }
 const line=coords.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
 const area=svg('path',{d:line+` L${right},${bottom} L${left},${bottom} Z`,class:'chart-area'}),stroke=svg('path',{d:line,class:'chart-line',pathLength:'1'});
 // Only the very first full chart plays the draw-in; later refreshes render instantly
 // so the line can never be caught mid-draw and look truncated.
 if(!small&&!drawnCharts.has(item.title)){
  drawnCharts.add(item.title);
  stroke.classList.add('is-drawing');area.classList.add('is-fading');
  window.setTimeout(()=>{stroke.classList.remove('is-drawing');area.classList.remove('is-fading')},2000);
 }
 graph.append(area,stroke);
 wrap.append(graph);
 if(!small){
  const guide=svg('line',{y1:top,y2:bottom,class:'chart-guide'}),dot=svg('circle',{r:4,class:'chart-dot'});graph.append(guide,dot);
  const info=el('div','chart-info');info.setAttribute('aria-live','polite');wrap.append(info);
  function select(i){i=Math.max(0,Math.min(points.length-1,i));const p=points[i],prev=points[i-1],change=prev&&prev.value?(p.value/prev.value-1)*100:null;guide.setAttribute('x1',coords[i][0]);guide.setAttribute('x2',coords[i][0]);dot.setAttribute('cx',coords[i][0]);dot.setAttribute('cy',coords[i][1]);info.textContent=`${p.date||new Date(p.time*1000).toISOString().slice(0,10)}  ·  收盘 ${fmt(p.value)}  ·  日涨跌 ${change===null?'暂无前一交易日':(change>=0?'+':'')+change.toFixed(2)+'%'}`;graph.dataset.index=i}
  graph.setAttribute('tabindex','0');graph.setAttribute('aria-label',`${item.title} 收盘走势，点击或使用左右方向键查看交易日数据`);
  function fromPointer(e){const rect=graph.getBoundingClientRect(),x=(e.clientX-rect.left)*800/rect.width;select(Math.round((x-left)/(right-left)*(points.length-1)))}
  graph.addEventListener('pointerdown',fromPointer);graph.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')fromPointer(e)});graph.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(Number(graph.dataset.index)+(e.key==='ArrowRight'?1:-1))}});select(points.length-1);
 }
 return wrap
}
function route(){const [section,encoded]=location.hash.slice(1).split('/');let id='';try{id=decodeURIComponent(encoded||'')}catch{}return{section,id}}
function itemLink(key,item){const a=el('a','item-title',item.title);a.href=`#${key}/${encodeURIComponent(item.url||item.title)}`;return a}
function itemRow(key,item,detail){const row=el('div',key==='markets'?'item market-row':'item');const left=el('div','item-left');if(key==='markets'){const title=el('div','market-name');const a=el('a','item-title',item.title);a.href=`#markets/${encodeURIComponent(item.title)}`;title.append(a);if(item.stale)title.append(el('span','stale-badge','缓存'));left.append(title,el('span','market-value',item.description||'—'))}else{left.append(itemLink(key,item));if(item.description)left.append(el('p','item-desc',item.description));if(detail&&item.analysis)left.append(markdown(item.analysis,'item-analysis'))}row.append(left);if(key==='markets')row.append(chart(item,true,!detail));if(item.meta)row.append(el('span','item-meta '+(item.change>0?'up':item.change<0?'down':''),item.meta));return row}
function itemPage(key,item,card){const back=el('a','back-link','返回列表');back.href='#'+key;card.append(back,el('p','eyebrow',labels[key][0]),el('h3','item-heading',item.title),el('p','sub',item.meta||''));if(key==='markets'){card.append(el('div','market-number',item.description||'—'),chart(item),el('p','footnote','数据来源：'+(item.source||'行情来源')+(item.as_of?' · 截至 '+item.as_of:'')+' · 日线收盘值，可能延迟；节假日无交易数据。'+(item.stale?' 本轮采集失败，此处为上次成功获取的数据。':'')))}else{card.append(el('p','lead',item.description||''));const title=el('p','analysis-label','AI 分析');card.append(title);if(item.analysis){card.append(markdown(item.analysis,'analysis-body'),el('p','footnote',`依据：${item.analysis_source||'来源材料'}${item.analysis_at?' · '+new Date(item.analysis_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):''}。AI 内容可能有误，请核对原文。`))}else card.append(el('p','empty',item.analysis_source?`${item.analysis_source}，暂无法生成完整分析。`:'分析尚未生成，后台将在后续更新中继续处理。'));if(key==='repos')card.append(el('p','footnote',`GitHub 官方周趋势排名：${item.rank||'—'} · ${item.language||'语言未标注'}`))}const url=safeLink(item.url);if(url){const original=el('a','source-link',key==='repos'?'前往 GitHub 查看项目':'查看原始来源');original.href=url;original.target='_blank';original.rel='noopener noreferrer';card.append(original)}}
function render(data){const root=document.querySelector('#dashboard');root.replaceChildren();const {section:key,id}=route(),keys=Object.keys(labels),detail=keys.includes(key);document.querySelector('#section-title').textContent=detail?labels[key][1]:'今天值得关注';document.querySelector('#updated').textContent=data.updated_at?'最近采集 '+new Date(data.updated_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'（北京时间）':'首次采集中，请稍后刷新';for(const k of detail?[key]:keys){const [en,title,sub]=labels[k],section=data.sections?.[k]||{},card=el('article','card '+k),items=section.items||[];const selected=id?items.find(x=>(x.url||x.title)===id||x.title===id):null;if(id&&detail){if(selected)itemPage(k,selected,card);else{const back=el('a','back-link','返回列表');back.href='#'+k;card.append(back,el('p','empty','这条内容不在当前快照中，请返回列表查看最新内容。'))}root.append(card);continue}const top=el('div','card-top');top.append(el('span','eyebrow',en));const link=el('a','view',detail?'返回总览':'查看全部');link.href=detail?'#home':'#'+k;top.append(link);card.append(top,el('h3','',title),el('p','sub',sub));if(section.error)card.append(el('p','status','采集异常，展示上次成功的数据 · '+(section.updated_at?new Date(section.updated_at).toLocaleString('zh-CN'):'暂无历史数据')));if(section.summary?.text)card.append(markdown(section.summary.text,'summary'));const list=el('div',k==='markets'?'items market-grid':'items');for(const item of items.slice(0,detail?30:k==='markets'?7:3)){list.append(itemRow(k,item,detail))}if(!items.length)list.append(el('p','empty','暂时没有数据，后台正在尝试采集。'));card.append(list);if(detail&&section.updated_at)card.append(el('p','footnote','本栏目更新时间：'+new Date(section.updated_at).toLocaleString('zh-CN')));root.append(card)}root.classList.toggle('detail',detail);decorateCards();}
/* Card spotlight.
   Bound once on the container with delegation instead of once per card per
   render, and the write is coalesced into one frame so a fast pointer cannot
   queue a style write per event. */
const dashboards=new WeakMap();
function decorateCards(){
  const root=document.querySelector('#dashboard');
  if(!root||dashboards.has(root))return;
  dashboards.set(root,true);
  let queued=0,pending=null;
  root.addEventListener('pointermove',event=>{
    if(!event.target.closest||!event.target.closest('.card'))return;
    pending=event;
    if(queued)return;
    queued=requestAnimationFrame(()=>{
      queued=0;
      const card=pending.target.closest('.card');
      if(!card)return;
      const rect=card.getBoundingClientRect();
      card.style.setProperty('--mx',((pending.clientX-rect.left)/rect.width*100).toFixed(1)+'%');
      card.style.setProperty('--my',((pending.clientY-rect.top)/rect.height*100).toFixed(1)+'%');
    });
  },{passive:true});
}
let current={sections:{}};
function heroStats(data){const sections=Object.values(data.sections||{});const signals=sections.reduce((total,section)=>total+(section.items||[]).length,0);const sectionNode=document.querySelector('[data-stat="sections"]');const signalNode=document.querySelector('[data-stat="signals"]');if(sectionNode&&sections.length)sectionNode.textContent=String(sections.length).padStart(2,'0');if(signalNode&&signals)countTo(signalNode,signals)}
function countTo(node,target){if(matchMedia('(prefers-reduced-motion: reduce)').matches){node.textContent=target;return}const start=performance.now(),from=0;function frame(now){const t=Math.min(1,(now-start)/1100),eased=1-Math.pow(1-t,3);node.textContent=String(Math.round(from+(target-from)*eased));if(t<1)requestAnimationFrame(frame)}requestAnimationFrame(frame)}
function refresh(){return fetch('/api/data').then(r=>{if(!r.ok)throw Error('unavailable');return r.json()}).then(d=>{const previous=JSON.stringify(current);current=d;if(previous!==JSON.stringify(d))render(d);heroStats(d);const panel=document.querySelector('#panel-updated');if(panel&&d.updated_at)panel.textContent='SYNC '+new Date(d.updated_at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}).catch(()=>{document.querySelector('#updated').textContent='无法连接数据服务，请稍后刷新'})}
function navigate(){render(current);if(Object.hasOwn(labels,route().section))document.querySelector('#briefing').scrollIntoView({behavior:'smooth',block:'start'});else if(location.hash==='#home')window.scrollTo({top:0,behavior:'smooth'})}
window.addEventListener('hashchange',navigate);document.addEventListener('click',event=>{const link=event.target.closest('a[href^="#"]');if(link&&link.hash===location.hash)navigate()});render(current);
const enteredLab = location.hash === '#lab';
refresh().finally(() => {
  if (enteredLab && location.hash === '#lab') {
    // The briefing above the lab changes height when the first snapshot arrives.
    document.querySelector('#lab').scrollIntoView({behavior:'instant',block:'start'});
  }
});
if(Object.hasOwn(labels,route().section))requestAnimationFrame(navigate);
setInterval(refresh,60000);

/* ------------------------------------------------------------------ HUD */

// Clock, scroll progress, sticky header state and active nav highlighting.
(function hud(){
  const time=document.querySelector('#clock-time'),header=document.querySelector('#site-header'),bar=document.querySelector('#scroll-progress-bar'),navLinks=[...document.querySelectorAll('nav a')];
  const ids=['home','repos','news','markets','lab'];
  function tick(){const now=new Date();const text=now.toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});if(time)time.textContent=text}
  function progress(){const scrolled=window.scrollY||0;const height=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);if(bar)bar.style.width=(Math.min(1,scrolled/height)*100).toFixed(2)+'%';if(header)header.classList.toggle('is-stuck',scrolled>10)}
  function active(){const section=route().section;let current=Object.hasOwn(labels,section)?section:'home';for(const id of ids){const node=document.getElementById(id);if(node&&node.getBoundingClientRect().top<=180)current=id}for(const link of navLinks)link.setAttribute('aria-current',String(link.hash==='#'+current))}
  tick();progress();active();
  setInterval(tick,1000);
  let queued=false;
  window.addEventListener('scroll',()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{progress();active();queued=false})},{passive:true});
  window.addEventListener('resize',()=>{progress();active()},{passive:true});
})();

// Reveal data cards and lab entries as they enter the viewport.
(function reveals(){
  const targets=[...document.querySelectorAll('.card, .demo-card, .method, .section-heading, .lab-intro')];
  targets.forEach(node=>node.classList.add('reveal'));
  if(!('IntersectionObserver' in window)){targets.forEach(node=>node.classList.add('is-in'));return}
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;entry.target.classList.add('is-in');observer.unobserve(entry.target)}},{rootMargin:'0px 0px -8% 0px',threshold:.08});
  targets.forEach(node=>observer.observe(node));
})();

// Fireflies that drift behind the content. Rendered once, CSS does the motion.
// The count scales with the viewport and with how capable the device looks, so
// a laptop with integrated graphics is not asked to composite thirty dots.
(function fireflies(){
  const layer=document.querySelector('#fireflies');
  if(!layer)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const tints=['#c6ff52','#3ceaff','#ffd166','#ff54b4','#8ef5ff','#a6ff8a'];

  // Rough capability signal. Screen size is deliberately not part of it: a phone
  // is not a weak device by definition, and treating it as one was what left the
  // mobile backdrop almost empty.
  const cores=navigator.hardwareConcurrency||4;
  const memory=navigator.deviceMemory||8;
  const lowPower=cores<=4||memory<=4;
  let built=0;

  function build(){
    layer.replaceChildren();
    if(reduce.matches)return;
    const area=window.innerWidth*window.innerHeight;
    // One dot per ~26k CSS pixels, so a phone still gets a visible field while a
    // desktop gets a generous one. Floored so the effect never disappears.
    const density=Math.round(area/26000);
    const count=Math.max(10,Math.min(lowPower?16:26,density));
    const frag=document.createDocumentFragment();
    // Mobile screens are dense and physically small, so the dots need to be
    // bigger to read at all.
    const sizeFloor=window.innerWidth<760?3.4:2.2;
    const sizeRange=window.innerWidth<760?2.6:3;
    for(let i=0;i<count;i++){
      const dot=document.createElement('span');
      dot.className='firefly';
      dot.style.setProperty('--size',(Math.random()*sizeRange+sizeFloor).toFixed(1)+'px');
      dot.style.setProperty('--tint',tints[i%tints.length]);
      dot.style.left=(Math.random()*100).toFixed(2)+'%';
      dot.style.top=(Math.random()*100).toFixed(2)+'%';
      dot.style.setProperty('--dur',(Math.random()*22+18).toFixed(1)+'s');
      dot.style.setProperty('--delay',(-Math.random()*30).toFixed(1)+'s');
      dot.style.setProperty('--peak',(Math.random()*.5+.35).toFixed(2));
      dot.style.setProperty('--dx1',(Math.random()*80-40).toFixed(0)+'px');
      dot.style.setProperty('--dy1',(-Math.random()*90-30).toFixed(0)+'px');
      dot.style.setProperty('--dx2',(Math.random()*100-50).toFixed(0)+'px');
      dot.style.setProperty('--dy2',(-Math.random()*160-70).toFixed(0)+'px');
      dot.style.setProperty('--dx3',(Math.random()*70-35).toFixed(0)+'px');
      dot.style.setProperty('--dy3',(-Math.random()*80-20).toFixed(0)+'px');
      frag.append(dot);
    }
    layer.append(frag);
    built=Date.now();
  }

  build();
  let timer=0;
  window.addEventListener('resize',()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>{if(Date.now()-built>2000)build()},600)},{passive:true});
  reduce.addEventListener('change',build);

  // Nothing in the backdrop needs to run while the tab is hidden.
  document.addEventListener('visibilitychange',()=>{
    layer.style.animationPlayState=document.hidden?'paused':'running';
    layer.querySelectorAll('.firefly').forEach(f=>{
      f.style.animationPlayState=document.hidden?'paused':'running';
    });
  });
})();

// A lightweight network animation, with a static frame for reduced-motion users.
/* Hero network canvas.
   Two things made this expensive: the loop never stopped when the hero left
   the viewport, and every node was drawn with a shadowBlur, which is a
   software blur per dot per frame. It now pauses off-screen and when the tab is
   hidden, and the soft glow comes from a pre-rendered sprite instead. */
(function heroCanvas(){
  const canvas=document.querySelector('#signal-canvas');
  if(!canvas)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const nodes=Array.from({length:44},(_,i)=>({angle:i*2.39996,ring:.16+(i%9)*.046,speed:.00008+(i%5)*.000014,size:i%7===0?2.4:1.2}));
  let frame=0,visible=true,paused=false,lastStamp=-1;

  // Pre-rendered glow dot, so drawing a node is one drawImage instead of a blur.
  const sprite=document.createElement('canvas');
  const spriteSize=32;
  sprite.width=sprite.height=spriteSize;
  const sctx=sprite.getContext('2d');
  const grad=sctx.createRadialGradient(spriteSize/2,spriteSize/2,0,spriteSize/2,spriteSize/2,spriteSize/2);
  grad.addColorStop(0,'rgba(120,240,255,1)');
  grad.addColorStop(.35,'rgba(60,234,255,.75)');
  grad.addColorStop(1,'rgba(60,234,255,0)');
  sctx.fillStyle=grad;
  sctx.fillRect(0,0,spriteSize,spriteSize);

  function draw(t){
    const box=canvas.getBoundingClientRect();
    const ratio=Math.min(devicePixelRatio||1,2);
    const w=box.width,h=box.height;
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);
      canvas.height=Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    const cx=w*.6,cy=h*.5,r=Math.min(w,h)*.86;
    const pts=nodes.map(n=>{
      const a=n.angle+(reduce.matches?0:t*n.speed),rr=r*n.ring;
      return{x:cx+Math.cos(a)*rr*1.35,y:cy+Math.sin(a)*rr*.72,size:n.size};
    });
    ctx.strokeStyle='rgba(60,234,255,.18)';
    ctx.lineWidth=.7;
    ctx.beginPath();
    for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){
      const a=pts[i],b=pts[j];
      if(Math.abs(a.x-b.x)>78||Math.abs(a.y-b.y)>78)continue;
      const d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d<78){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
    }
    ctx.stroke();
    for(const p of pts){
      const s=p.size*4;
      ctx.drawImage(sprite,p.x-s/2,p.y-s/2,s,s);
    }
  }

  function loop(t){
    if(t-lastStamp<33){ // cap at ~30fps: plenty for a slow drift, half the cost
      frame=requestAnimationFrame(loop);
      return;
    }
    lastStamp=t;
    draw(t);
    frame=requestAnimationFrame(loop);
  }

  function sync(){
    const shouldRun=visible&&!paused&&!reduce.matches;
    cancelAnimationFrame(frame);
    frame=0;
    if(shouldRun)frame=requestAnimationFrame(loop);
    else draw(0);
  }

  draw(0);
  if(!reduce.matches)frame=requestAnimationFrame(loop);

  new IntersectionObserver((entries)=>{
    for(const entry of entries)visible=entry.isIntersecting;
    sync();
  },{rootMargin:'120px'}).observe(canvas);

  document.addEventListener('visibilitychange',()=>{
    paused=document.hidden;
    sync();
  });

  reduce.addEventListener('change',sync);
  let resizeTimer=0;
  new ResizeObserver(()=>{
    window.clearTimeout(resizeTimer);
    resizeTimer=window.setTimeout(()=>{if(!frame)draw(0)},200);
  }).observe(canvas);
})();

// Mouse parallax on the hero panel, disabled for touch and reduced motion.
(function parallax(){
  const panel=document.querySelector('.hero-panel');
  if(!panel||matchMedia('(prefers-reduced-motion: reduce)').matches||!matchMedia('(hover:hover)').matches)return;
  const rings=[...panel.querySelectorAll('.panel-rings i')];
  let raf=0,tx=0,ty=0;
  window.addEventListener('pointermove',event=>{tx=(event.clientX/window.innerWidth-.5)*14;ty=(event.clientY/window.innerHeight-.5)*10;if(raf)return;raf=requestAnimationFrame(()=>{rings.forEach((ring,i)=>{const depth=(i+1)*.6;ring.style.translate=(tx*depth).toFixed(2)+'px '+(ty*depth).toFixed(2)+'px'});raf=0})},{passive:true});
})();
