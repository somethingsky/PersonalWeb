import './ambient.js';
import {el, box, link, button, titleBlock, fmtDate, notice, readJSON, sectionHead, plainExcerpt} from './ui.js';
import {feed,detail,itemID,excerpt} from './feed.js';
import {marketList,marketDetail} from './markets.js';
import {lab,about,journal,mountStudio} from './studio.js';
import {archivePage,searchPage,lookup,reportPage} from './archive.js';
import {setupTools} from './tools.js';

const page = document.querySelector('#page');
const main = document.querySelector('main');
const hero = document.querySelector('#hero');
const $ = id => document.getElementById(id);
const routes = {home:'首页',repos:'开源项目',news:'AI 资讯',markets:'市场观察',
  compare:'指数对比',briefing:'今日情报',lab:'网页实验室',about:'关于我',journal:'创作手记',archive:'历史归档',report:'AI 简报'};
let data = {sections:{}}, ready = false, offline = false, active, request, sky, loading;
let nextData = null;
const route = () => location.hash || '#home';
function decode(value) {
  try { return decodeURIComponent(value); } catch { return ''; }
}
function parts() {
  return route().slice(1).split('/').map(decode);
}
function heading(section, sub) {
  document.title = [sub,routes[section], 'SIGNAL · 科技观察'].filter(Boolean).join(' · ');
}

function stats() {
  const {repos,news,markets} = data.sections;
  const items = markets?.items?.filter(i=>Number.isFinite(i.change)) || [];
  const up=items.filter(i=>i.change>0).length;
  const down=items.filter(i=>i.change<0).length;
  const numbers = [
    ['repos','周榜',repos ? repos.items.length+' 项':'—'],
    ['news','资讯',news ? news.items.length+' 条':'—'],
    ['markets','市场',items.length ? up+' 涨 '+down+' 跌':'—'],
  ];
  $('hero-stats').replaceChildren(...numbers.map(([key,label,value])=>{
    const a=link('', '#'+key);
    a.append(el('span','',label),el('b','',value));
    a.title = '最近采集 ' + (fmtDate(data.sections[key]?.updated_at) || '暂无');
    return a;
  }));
}

function daily() {
  const section=data.sections.news || {};
  const list=section.items || [];
  const report=section.briefing;
  const date=fmtDate(section.updated_at,false);
  const recent = date === fmtDate(Date.now(),false);
  const title=report?.generated ? (recent?'今日 AI 简报':'最新 AI 简报') : 'AI 速览';
  const card=el('section','panel daily');
  const eyebrow=date ? date.replaceAll('-',' / ') : 'DAILY BRIEF';
  const intro=titleBlock(eyebrow,title,null,2);
  intro.append(link('阅读简报 ↗','#report','more'));
  const content=el('div','highlights');
  if (report?.headline) content.append(el('p','daily-headline',report.headline));
  const featured=(report?.picks || []).map(url=>list.find(i=>i.url===url)).filter(Boolean);
  const picks=featured.length ? featured : [...list].sort((a,b)=>Number(Boolean(b.analysis))-Number(Boolean(a.analysis))).slice(0,3);
  picks.forEach((item,i)=>{
    const a=link('','#news/'+encodeURIComponent(itemID(item)),'highlight');
    a.append(el('span','mono',String(i+1).padStart(2,'0')),
      el('span','',item.display_title || (item.analysis && excerpt(item,55)) || item.title),
      el('small','',item.description));
    content.append(a);
  });
  if (!picks.length) content.append(el('p','sub','简报正在等待本期资讯。'));
  card.append(intro,content);
  return card;
}

function home(signal) {
  const {repos={},news={},markets={}}=data.sections;
  stats();
  const first=daily();
  first.id='briefing';
  const group=box('div','twin',feed('repos',repos,{compact:true}),feed('news',news,{compact:true}));
  const method=el('details','method');
  method.append(el('summary','','关于数据和更新频率'),el('p','',
    '开源项目来自 GitHub 官方周趋势，默认优先显示 AI 相关项目。AI 解读依据项目 README、新闻正文或来源简介整理，详情标明资料类型。行情为各市场收盘数据，可能延迟。'));
  for (const key of ['repos','news','markets']) {
    const s=data.sections[key];
    method.append(el('p','',routes[key]+' · '+(fmtDate(s?.updated_at)||'尚未采集')+
      (s?.interval_hours?' · 每 '+s.interval_hours+' 小时采集一次':'')));
  }
  return box('div','home-stack',first,group,marketList(markets,true,signal),lab(true),method);
}

function itemView(key, section, item, prefix, signal) {
  heading(key,item.display_title || item.title);
  return key==='markets' ? marketDetail(item,signal) : detail(key, section, item, prefix);
}

async function view(signal) {
  const [key,id,day,entry]=parts();
  const feedKey=key==='compare'?'markets':key;
  const section=data.sections[feedKey] || {items:[]};
  if (['repos','news','markets'].includes(feedKey)) {
    if (!id) return feedKey==='markets' ? marketList(section,false,signal) : feed(key,section);
    const selected=(section.items || []).find(i=>itemID(i)===id || i.title===id);
    if (selected) return itemView(key,section,selected,'#'+key,signal);
    if (key!=='markets') {
      const old=await lookup(key,id,signal);
      if (old) return itemView(key,old.section,old.item,'#archive/'+key+'/'+old.date,signal);
    }
    return box('div','panel',el('p','empty','当前快照和归档中暂未找到此条目。'),link('返回列表','#'+key,'more'));
  }
  if (key==='lab') return lab(false);
  if (key==='about') return about();
  if (key==='journal') return journal(id);
  if (key==='archive') return archivePage(id,day,entry,signal,itemView);
  if (key==='report') return reportPage(data.sections.news || {},id,day,signal);
  if (['home','briefing','content'].includes(key)) return home(signal);
  return box('div','panel',titleBlock('404','未找到页面'),link('回到首页','#home','more'));
}

function selectNav(key) {
  const current=({briefing:'home',content:'home',compare:'markets',report:'news',
    archive:parts()[1]==='repos'?'repos':'news',journal:'lab'})[key] || key;
  for(const a of document.querySelectorAll('.header nav a')) {
    if (a.hash==='#'+current) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
}

function remember() {
  const state=history.state || {};
  if (active===route()) {
    history.replaceState({...state,y:window.scrollY},'');
  }
}
function restore(y) {
  if (Number.isFinite(y)) window.scrollTo({top:y,behavior:'instant'});
  else {
    const anchor=({briefing:'briefing',compare:'comparison'})[parts()[0]];
    const target=anchor && $(anchor);
    if (target) target.scrollIntoView({behavior:'instant',block:'start'});
    else window.scrollTo({top:0,behavior:'instant'});
  }
}

async function render(y) {
  request?.abort();
  request=new AbortController();
  const {signal}=request;
  const [key]=parts();
  active=route();
  selectNav(key);
  heading(key);
  hero.hidden=!['home','briefing','content'].includes(key);
  if (!hero.hidden && !sky) {
    sky=import('./globe.js').then(m=>m.initGlobe()).catch(()=>{
      $('hero-panel').classList.add('static');
      $('scene-tip').textContent='点击节点探索';
    });
  }
  if (!ready && !['lab','journal','about'].includes(key)) {
    page.replaceChildren(el('p','empty','正在读取最新内容…'));
    return;
  }
  page.setAttribute('aria-busy','true');
  try {
    const node=await view(signal);
    if (signal.aborted) return;
    page.replaceChildren(node);
    if (offline) page.prepend(box('div','warning',el('span','',data.updated_at?
      '处于离线状态，显示 '+fmtDate(data.updated_at)+' 的快照。':'数据服务暂不可用。'),
      button('重新连接','more',()=>refresh(true))));
    mountStudio(page,signal);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    page.replaceChildren(box('div','panel',el('p','empty','暂时无法读取此页。'),
      button('重试','action',()=>render(y)),link('回到首页','#home','source-link')));
  }
  if (signal.aborted) return;
  page.removeAttribute('aria-busy');
  main.focus({preventScroll:true});
  restore(y);
  requestAnimationFrame(()=>{
    if (!signal.aborted) progress();
  });
}

function navigate(hash, returning=false, adjacent=false) {
  if (returning && history.state?.depth) {
    history.go(-history.state.depth);
    return;
  }
  if (hash===active) {restore();return;}
  remember();
  const [previous,id,day,entry]=parts();
  const [next,nextID,nextDay,nextEntry]=hash.slice(1).split('/');
  const fromList = !id && (previous===next || ['home','briefing','compare','report','lab','journal'].includes(previous));
  const fromArchive = previous==='archive' && !entry &&
    ((next==='archive' && id===nextID && (!day || (day===nextDay && nextEntry))) || next==='report');
  const child=hash.includes('/') || ['report','compare'].includes(next);
  const depth=adjacent && history.state?.depth ? history.state.depth + 1 : (child && (fromList || fromArchive) ? 1 : 0);
  history.pushState({depth},'',hash);
  acceptNext();
  render();
}
document.addEventListener('click', e=>{
  const a=e.target.closest('a[href^="#"]');
  if (!a || !a.hash || e.button!==0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
  e.preventDefault();
  a.closest('dialog')?.close();
  if (a.classList.contains('skip-content')) {main.focus();return;}
  navigate(a.hash,!!a.dataset.back,!!a.dataset.adjacent);
});
history.scrollRestoration='manual';
function onRoute() {
  if (route()===active) return;
  acceptNext();
  render(history.state?.y);
}
window.addEventListener('popstate',onRoute);
window.addEventListener('hashchange',onRoute);
window.addEventListener('pagehide',remember);

function progress() {
  const scroll=window.scrollY, max=document.documentElement.scrollHeight-window.innerHeight;
  $('scroll-progress-bar').style.transform='scaleX('+Math.min(1,scroll/Math.max(1,max))+')';
  $('site-header').classList.toggle('is-stuck',scroll>10);
}
let queued=false;
window.addEventListener('scroll',()=>{
  if (!queued) {
    queued=true;
    requestAnimationFrame(()=>{queued=false;progress();});
  }
},{passive:true});
new ResizeObserver(([entry])=>{
  document.documentElement.style.setProperty('--header-h',entry.target.offsetHeight+'px');
  progress();
}).observe($('site-header'));
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,timeStyle:'medium'});
function tick() { if (!document.hidden) $('clock-time').textContent=clock.format(Date.now()); }
tick();
setInterval(tick,1000);

function acceptNext() {
  if (!nextData) return;
  data=nextData;
  nextData=null;
  offline=Boolean(data.offline);
  $('apply-update')?.remove();
  document.dispatchEvent(new CustomEvent('signal:snapshot',{detail:data}));
}
async function refresh(force=false) {
  if (loading) return;
  loading=true;
  try {
    const snapshot=await readJSON('/api/data');
    if (!snapshot?.sections) throw new Error('Invalid snapshot');
    if (ready && !force && JSON.stringify(snapshot)===JSON.stringify(data)) {
      nextData=null;
      $('apply-update')?.remove();
      return;
    }
    nextData=snapshot;
    if (ready && !force) {
      // Keep readers, filters, keyboard focus and chart zoom stable until navigation.
      if (!$('apply-update')) {
        const apply=button('内容有更新 · 刷新','action',()=>{
          const y=scrollY;
          acceptNext();
          render(y);
        });
        apply.id='apply-update';
        document.body.append(apply);
      }
      return;
    }
    acceptNext();
  } catch {
    if (ready && !force) return;
    offline=true;
  } finally {
    loading=false;
  }
  const first=!ready;
  ready=true;
  if (!first || !['lab','about','journal'].includes(parts()[0])) render(first?history.state?.y:scrollY);
}

setupTools(()=>data,searchPage);
render(history.state?.y);
refresh();
setInterval(()=>{if(!document.hidden) refresh();},60000);
window.addEventListener('online',()=>refresh(offline));
