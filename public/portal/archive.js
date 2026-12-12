import {el,box,link,readJSON,reader,markdown,backLink,titleBlock,plainExcerpt,fmtDate,select} from './ui.js';
import {feed,itemID,excerpt} from './feed.js';
import {works,notes} from './studio.js';

const names={news:'资讯日报',repos:'开源周榜',week:'AI 周报',month:'AI 月报'};
const localDestinations=[
  {title:'关于我 · somethingsky',href:'#about',description:'个人介绍与更新记录'},
  {title:'网页实验室',href:'#lab',description:'互动故事与三维场景'},
  {title:'指数对比',href:'#compare',description:'市场观察 · 归一化走势'},
  {title:'历史归档',href:'#archive',description:'按日期浏览资讯和周榜'},
  {title:'AI 简报',href:'#report',description:'阅读本期选读'},
  {title:'GitHub 开源周榜',href:'#repos',description:'热门开源项目与 AI 解读',keywords:'trending'},
  {title:'AI 资讯',href:'#news',description:'按来源查看新闻'},
  {title:'市场观察',href:'#markets',description:'收盘点位、涨跌分布与走势'},
  {title:'创作手记',href:'#journal',description:'网页实验室与站点开发记录'},
  {title:'AI 周报',href:'#archive/week',description:'每周回顾'},
  {title:'AI 月报',href:'#archive/month',description:'每月回顾'},
  ...works.map(w=>({title:w.title,href:'/'+w.slug+'/',description:w.summary,keywords:w.tags.join(' ')})),
  ...notes.map(n=>({title:n.title,href:'#journal/'+n.slug,description:n.excerpt,keywords:n.body})),
];

export async function lookup(key, id, signal) {
  try {
    const old=await readJSON('/api/lookup?'+new URLSearchParams({key,url:id}),signal);
    const item=old.section?.items?.find(i=>itemID(i)===id);
    return item ? {...old,item} : null;
  } catch {return null;}
}

function result(dest) {
  const a=link('',dest.href,'search-row');
  a.append(el('strong','',dest.title),el('span','sub',dest.description));
  return a;
}

export async function searchPage(host,query,data,signal) {
  const text=query.trim().toLowerCase();
  const seen=new Set();
  const found=el('div','search-list');
  const status=el('p','sub',text?'正在检索…':'常用入口');
  host.replaceChildren(status,found);
  function add(item) {
    const key=item.id || item.href;
    if (seen.has(key)) return;
    seen.add(key);
    found.append(result(item));
  }
  if (!text) {
    for (const dest of localDestinations.slice(0,7)) add(dest);
    return;
  }
  function matches(...values) {return values.some(v=>String(v || '').toLowerCase().includes(text));}
  for (const dest of localDestinations) {
    if (matches(dest.title,dest.description,dest.keywords)) add(dest);
  }
  for (const [key,section] of Object.entries(data.sections)) {
    for (const item of section.items || []) {
      if (!matches(item.title,item.display_title,item.description,item.meta,item.teaser,item.analysis,item.language,item.topics,item.topic,item.excerpt,item.url,item.license)) continue;
      const id=key==='markets'?item.title:itemID(item);
      const caption=key==='markets'?'市场观察 · '+item.description:key==='news'?'AI 资讯 · '+item.description:'GitHub 周榜 · '+(item.language || '开源项目');
      add({id,title:item.display_title || item.title,href:'#'+key+'/'+encodeURIComponent(id),description:caption});
    }
  }
  const news=data.sections.news;
  if (matches(news?.briefing?.text,news?.briefing?.headline)) add({id:'@report/news/'+fmtDate(news.updated_at,false),
    title:'本期 AI 简报',href:'#report',description:news.briefing.headline || ''});
  let complete=true;
  try {
    const response=await readJSON('/api/search?q='+encodeURIComponent(text),signal);
    if (signal.aborted) return;
    for(const item of response.results) {
      if (seen.has(item.url)) continue;
      const href=item.report ? (item.key==='news'?'#report/news/':'#archive/'+item.key+'/')+item.date :
        '#archive/'+item.key+'/'+item.date+'/'+encodeURIComponent(item.url);
      add({id:item.url, title:item.title,href,
        description:item.date+' · '+names[item.key]+' · '+item.description});
    }
  } catch {complete=false;}
  status.textContent=(seen.size?'找到 '+seen.size+' 条结果':'未找到相关内容，试试更短的关键词')+
    (complete?'':' · 历史检索暂不可用');
}

export async function archivePage(kind,day,entry,signal,itemView) {
  const key=Object.hasOwn(names,kind)?kind:'news';
  if (day && key!=='news' && key!=='repos') return reportPage({},key,day,signal);
  if (day) {
    const section=await readJSON('/api/archive/'+key+'/'+encodeURIComponent(day),signal);
    const prefix='#archive/'+key+'/'+day;
    if (entry) {
      const item=section.items.find(i=>itemID(i)===entry);
      if (item) return itemView(key,section,item,prefix,signal);
    }
    const root=feed(key,section,{archiveDate:day,prefix});
    if (key==='news') root.querySelector('.section-head').after(link('阅读当日简报 →','#report/news/'+day,'source-link'));
    return root;
  }
  const archive=await readJSON('/api/archive',signal);
  const wrap=box('section','archive',titleBlock('ARCHIVE','历史归档','按北京时间的采集日期归档。收录范围从本站留存的第一份快照开始。'));
  const tabs=el('div','chips');
  for(const [id,label] of Object.entries(names)) {
    const tab=link(label,'#archive/'+id,'chip');
    if (key===id) tab.setAttribute('aria-current','page');
    tabs.append(tab);
  }
  wrap.append(tabs);
  const snapshots=archive[key] || [];
  if (!snapshots.length) {
    wrap.append(el('p','empty','还没有留存的'+names[key]+'，下次完成采集后会在这里显示。'));
    return wrap;
  }
  const group=el('div','snapshots');
  const months=[...new Set(snapshots.map(s=>s.date.slice(0,key==='week' || key==='month'?4:7)))];
  function show(part) {
    group.replaceChildren();
    for(const snap of snapshots.filter(s=>s.date.startsWith(part))) {
      const url='#archive/'+key+'/'+snap.date;
      const label=key==='repos'?' 个项目':' 条资讯';
      const a=link('',url,'snapshot panel');
      a.append(el('span','mono',snap.date),el('span','',snap.count+label),el('b','more','↗'));
      group.append(a);
    }
  }
  wrap.append(select('归档时间',[['','全部日期'],...months.map(m=>[m,m])],'',show),group);
  show('');
  return wrap;
}

export async function reportPage(news,kind='news',date='',signal) {
  const period=kind==='week'||kind==='month';
  if (date && !period) news=await readJSON('/api/archive/news/'+encodeURIComponent(date),signal);
  const report=period?await readJSON('/api/archive/'+kind+'/'+encodeURIComponent(date),signal):news.briefing || {};
  const title=period?names[kind]:'AI 简报';
  const day=date || fmtDate(news.updated_at,false);
  const items=news.items || [];
  const article=box('article','reader panel',backLink(date?'#archive/'+kind:'#home',date?'历史归档':'首页'),
    titleBlock(title+' · '+(day || '待更新'),report.headline || (report.generated ? title : '本期选读')));
  if (period) article.append(el('p','sub','统计区间 '+report.start+' 至 '+report.end+' · 去重后 '+report.count+' 条资讯'));
  if (report.generated && report.text) {
    article.append(reader(markdown(report.text,'report-body')),
      el('p','footnote','由 AI 基于 '+report.samples+' 篇来源材料整理，事件时间请以原文为准。'));
  } else {
    article.append(el('p','sub','本期综合解读尚未生成，可以先阅读已经收录的文章。'));
  }
  const links=el('div','journal-list');
  const picks=period ? report.picks : (report.picks || []).map(url=>items.find(i=>i.url===url)).filter(Boolean);
  for (const item of picks?.length ? picks : items.slice(0,3)) {
    const when=period ? item.date : date;
    const a=link('',(when?'#archive/news/'+when:'#news')+'/'+encodeURIComponent(item.url),'journal-link');
    const text=excerpt(item,110) || item.description || item.source;
    a.append(box('div','',el('h3','',item.display_title || item.title),el('p','sub',text)),el('span','more','↗'));
    links.append(a);
  }
  article.append(links,link('历期回顾 →','#archive/'+kind,'source-link'),link('全部资讯 →','#news','source-link'));
  return article;
}
