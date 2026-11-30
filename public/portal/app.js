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
function safeLink(url){try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
function chart(item,small=false){
 const points=(item.history||[]).filter(p=>Number.isFinite(p.value)&&Number.isFinite(p.time));
 if(points.length<2)return el('span',small?'spark-empty':'empty','历史数据暂不可用');
 const wrap=el('div',small?'spark':'chart'), graph=svg('svg',{viewBox:small?'0 0 180 48':'0 0 800 330',role:'img','aria-label':`${item.title} 近三个月收盘走势`});
 const values=points.map(p=>p.value), min=Math.min(...values),max=Math.max(...values),pad=(max-min)*.08||Math.max(max*.01,1),low=min-pad,high=max+pad;
 const left=small?2:85,right=small?178:780,top=small?3:18,bottom=small?45:270;
 const coords=points.map((p,i)=>[left+i*(right-left)/(points.length-1),bottom-(p.value-low)/(high-low)*(bottom-top)]);
 const fmt=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(!small){
  for(let i=0;i<=4;i++){const y=top+i*(bottom-top)/4,line=svg('line',{x1:left,y1:y,x2:right,y2:y,class:'chart-grid'}),label=svg('text',{x:left-10,y:y+4,'text-anchor':'end',class:'axis-label'});label.textContent=(high-i*(high-low)/4).toLocaleString('zh-CN',{maximumFractionDigits:0});graph.append(line,label)}
  for(let i=0;i<3;i++){const idx=Math.round(i*(points.length-1)/2),label=svg('text',{x:coords[idx][0],y:298,'text-anchor':i===0?'start':i===2?'end':'middle',class:'axis-label'});label.textContent=points[idx].date||new Date(points[idx].time*1000).toISOString().slice(0,10);graph.append(label)}
 }
 const line=coords.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
 graph.append(svg('path',{d:line+` L${right},${bottom} L${left},${bottom} Z`,class:'chart-area'}),svg('path',{d:line,class:'chart-line'}));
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
function itemRow(key,item,detail){const row=el('div',key==='markets'?'item market-row':'item');const left=el('div','item-left');if(key==='markets'){const a=el('a','item-title',item.title);a.href=`#markets/${encodeURIComponent(item.title)}`;left.append(a)}else left.append(itemLink(key,item));if(item.description)left.append(el('p','item-desc',item.description));if(detail&&item.analysis)left.append(markdown(item.analysis,'item-analysis'));row.append(left);if(key==='markets')row.append(chart(item,true));if(item.meta)row.append(el('span','item-meta '+(item.change>0?'up':item.change<0?'down':''),item.meta));return row}
function itemPage(key,item,card){const back=el('a','back-link','返回列表');back.href='#'+key;card.append(back,el('p','eyebrow',labels[key][0]),el('h3','item-heading',item.title),el('p','sub',item.meta||''));if(key==='markets'){card.append(el('div','market-number',item.description||'—'),chart(item),el('p','footnote','数据来源：'+(item.source||'行情来源')+' · 日线收盘值，可能延迟；节假日无交易数据。'))}else{card.append(el('p','lead',item.description||''));const title=el('p','analysis-label','AI 分析');card.append(title);if(item.analysis){card.append(markdown(item.analysis,'analysis-body'),el('p','footnote',`依据：${item.analysis_source||'来源材料'}${item.analysis_at?' · '+new Date(item.analysis_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):''}。AI 内容可能有误，请核对原文。`))}else card.append(el('p','empty',item.analysis_source?`${item.analysis_source}，暂无法生成完整分析。`:'分析尚未生成，后台将在后续更新中继续处理。'));if(key==='repos')card.append(el('p','footnote',`GitHub 官方周趋势排名：${item.rank||'—'} · ${item.language||'语言未标注'}`))}const url=safeLink(item.url);if(url){const original=el('a','source-link',key==='repos'?'前往 GitHub 查看项目':'查看原始来源');original.href=url;original.target='_blank';original.rel='noopener noreferrer';card.append(original)}}
function render(data){const root=document.querySelector('#dashboard');root.replaceChildren();const {section:key,id}=route(),keys=Object.keys(labels),detail=keys.includes(key);document.querySelector('#section-title').textContent=detail?labels[key][1]:'今天值得关注';document.querySelector('#updated').textContent=data.updated_at?'最近采集 '+new Date(data.updated_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'（北京时间）':'首次采集中，请稍后刷新';for(const k of detail?[key]:keys){const [en,title,sub]=labels[k],section=data.sections?.[k]||{},card=el('article','card '+k),items=section.items||[];const selected=id?items.find(x=>(x.url||x.title)===id||x.title===id):null;if(id&&detail){if(selected)itemPage(k,selected,card);else{const back=el('a','back-link','返回列表');back.href='#'+k;card.append(back,el('p','empty','这条内容不在当前快照中，请返回列表查看最新内容。'))}root.append(card);continue}const top=el('div','card-top');top.append(el('span','eyebrow',en));const link=el('a','view',detail?'返回总览':'查看全部');link.href=detail?'#home':'#'+k;top.append(link);card.append(top,el('h3','',title),el('p','sub',sub));if(section.error)card.append(el('p','status','采集异常，展示上次成功的数据 · '+(section.updated_at?new Date(section.updated_at).toLocaleString('zh-CN'):'暂无历史数据')));if(section.summary?.text)card.append(markdown(section.summary.text,'summary'));const list=el('div','items');for(const item of items.slice(0,detail?30:k==='markets'?7:3)){list.append(itemRow(k,item,detail))}if(!items.length)list.append(el('p','empty','暂时没有数据，后台正在尝试采集。'));card.append(list);if(detail&&section.updated_at)card.append(el('p','footnote','本栏目更新时间：'+new Date(section.updated_at).toLocaleString('zh-CN')));root.append(card)}root.classList.toggle('detail',detail)}
let current={sections:{}};function refresh(){return fetch('/api/data').then(r=>{if(!r.ok)throw Error('unavailable');return r.json()}).then(d=>{current=d;render(d)}).catch(()=>{document.querySelector('#updated').textContent='无法连接数据服务，请稍后刷新'})}function navigate(){render(current);if(Object.hasOwn(labels,route().section))document.querySelector('#briefing').scrollIntoView({behavior:'smooth',block:'start'});else if(location.hash==='#home')window.scrollTo({top:0,behavior:'smooth'})}window.addEventListener('hashchange',navigate);document.addEventListener('click',event=>{const link=event.target.closest('a[href^="#"]');if(link&&link.hash===location.hash)navigate()});render(current);
const enteredLab = location.hash === '#lab';
refresh().finally(() => {
  if (enteredLab && location.hash === '#lab') {
    // The briefing above the lab changes height when the first snapshot arrives.
    document.querySelector('#lab').scrollIntoView({behavior:'instant',block:'start'});
  }
});
if(Object.hasOwn(labels,route().section))requestAnimationFrame(navigate);
setInterval(refresh,60000);

// A lightweight network animation, with a static frame for reduced-motion users.
const canvas=document.querySelector('#signal-canvas');if(canvas){const ctx=canvas.getContext('2d'),reduce=matchMedia('(prefers-reduced-motion: reduce)'),nodes=Array.from({length:46},(_,i)=>({angle:i*2.39996,ring:.18+(i%8)*.048,speed:.00008+(i%5)*.000012,size:i%7===0?2.4:1.3}));let frame=0;function draw(t){const box=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2),w=box.width,h=box.height;if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);const cx=w*.63,cy=h*.5,r=Math.min(w,h)*.83;const pts=nodes.map(n=>{const a=n.angle+(reduce.matches?0:t*n.speed),rr=r*n.ring;return{x:cx+Math.cos(a)*rr*1.35,y:cy+Math.sin(a)*rr*.72,size:n.size}});ctx.strokeStyle='rgba(154,223,187,.12)';ctx.lineWidth=.7;for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const a=pts[i],b=pts[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d<76){ctx.globalAlpha=(1-d/76)*.65;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}}ctx.globalAlpha=1;for(const p of pts){ctx.fillStyle='rgba(187,250,204,.85)';ctx.shadowColor='#91efae';ctx.shadowBlur=9;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}ctx.shadowBlur=0;if(!reduce.matches)frame=requestAnimationFrame(draw)}draw(0);reduce.addEventListener('change',()=>{cancelAnimationFrame(frame);draw(0)})}
