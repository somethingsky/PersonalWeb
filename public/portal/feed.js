import {el, box, link, button, select, titleBlock, sectionHead, sectionInfo, fmtDate, published, plainExcerpt, markdown, backLink, reader, safeLink} from './ui.js';

const categories = ['全部','AI Agent','大模型','开发工具','前端','效率工具','其他'];
const languages = new Map(Object.entries({
  Python:'#62b1ed',TypeScript:'#448ee0',JavaScript:'#f1d262',Rust:'#e59368',
  Go:'#46c4c5',Java:'#ed9453',C:'#8da2b6','C++':'#f46aab',Vue:'#41c58f',Ruby:'#e86764',Swift:'#f6995a',
}));
const number = new Intl.NumberFormat('zh-CN');
const count = n => Number.isFinite(n) ? number.format(n) : '—';
const corp = 'https://github.com/';
const preferences = new Map();
export const itemID = item => item.url || item.title;

export function topic(item) {
  if (item.category) return item.category;
  const text = [item.title, item.description, ...(item.topics || [])].join(' ');
  if (/\bagents?\b|智能体|\bmcp\b/i.test(text)) return 'AI Agent';
  if (/\b(react|vue|angular|ui|css|frontend|front-end|svelte|html)\b/i.test(text)) return '前端';
  if (/\b(llms?|generative|multimodal|diffusion|transformers?|gpt|model|inference)\b|大模型/i.test(text)) return '大模型';
  if (/\b(productivity|notes?|documents?|workflow|automation|tasks?|calendar)\b|效率/i.test(text)) return '效率工具';
  if (/\b(devtools|developers?|sdk|editor|api|cli|compiler|framework|code|tool|server|terminal|database)\b/i.test(text)) return '开发工具';
  return '其他';
}

function week(item) {
  if (Number.isFinite(item.week_stars)) return item.week_stars;
  const n = (item.week_text || item.meta || '').replaceAll(',','').match(/(\d+)\s*stars?/i);
  return n ? Number(n[1]) : null;
}

function author(item) {
  const name = item.title.split('/')[0];
  const mark = el('span','author',name.charAt(0).toUpperCase());
  mark.setAttribute('aria-hidden','true');
  if (/^[\w-]{1,64}$/.test(name)) {
    const image = el('img');
    image.alt = '';
    image.loading='lazy';
    image.referrerPolicy='no-referrer';
    image.width = image.height = 40;
    image.addEventListener('error',()=>image.remove(),{once:true});
    image.src = 'https://avatars.githubusercontent.com/' + name + '?s=80';
    mark.append(image);
  }
  return mark;
}

export function excerpt(item, max=106) {
  const title=item.display_title || item.title;
  for (const raw of [item.teaser,item.analysis,item.excerpt]) {
    if (!raw) continue;
    const text=raw.trim();
    const clean = item.title && text.startsWith(item.title+'\n') ? text.slice(item.title.length) : text;
    const snippet = plainExcerpt(clean, max);
    if (snippet && snippet.replace(/[。.!！]$/,'')!==title) return snippet;
  }
  return '';
}

function fields(item, compact=false) {
  const info=el('div','repo-meta');
  if (item.language) {
    const lang=el('span','lang',item.language);
    lang.style.setProperty('--lang',languages.get(item.language) || 'var(--cyan)');
    info.append(lang);
  }
  const delta = week(item);
  if (delta != null) info.append(el('span','stars-week','本周 +' + count(delta) + ' ★'));
  if (Number.isFinite(item.stars)) info.append(el('span','', '★ ' + count(item.stars)));
  if (!compact) {
    if (Number.isFinite(item.forks)) info.append(el('span','', 'Fork ' + count(item.forks)));
    if (item.license) info.append(el('span','',item.license));
    if (item.pushed_at) info.append(el('span','',fmtDate(item.pushed_at,false) + ' 更新'));
  }
  return info;
}

function repoCard(item, route, compact) {
  const card = el('article','entry repo-card');
  const title = link(item.title,route,'item-title');
  const heading = box('div','entry-head', author(item), box('h3','',title),
    item.rank && el('span','rank','#' + String(item.rank).padStart(2,'0')));
  if (item.rank) heading.lastChild.title = 'GitHub 官方周趋势排名';
  const text = excerpt(item,compact ? 80 : 133) || plainExcerpt(item.description,118);
  card.append(heading,el('p','snippet',text || '暂无简介'),fields(item,compact));
  if (!compact) {
    const tags = [...new Set([topic(item), ...(item.ai_related ? ['AI'] : []), ...(item.topics || [])])];
    card.append(box('div','tags',...tags.slice(0,4).map(t => el('span','tag',t))));
    const footer = el('div','entry-foot');
    footer.append(link(item.analysis ? '阅读分析 →' : '查看项目 →',route,'more'));
    if (safeLink(item.url)) footer.append(link('GitHub ↗', item.url, 'external'));
    card.append(footer);
  }
  return card;
}

function newsCard(item, route, compact) {
  const card = el('article','entry news-card');
  const top = box('div','entry-head',
    el('span','source',item.description),published(item.meta));
  card.append(top,box('h3','',link(item.display_title || item.title,route,'item-title')));
  const text = excerpt(item,compact ? 82 : 130);
  if (text) card.append(el('p','snippet',text));
  if (!compact) {
    const state = ['来源 RSS 摘要','原文节选'].includes(item.analysis_source) ? '查看摘要 →' : item.analysis ? '阅读分析 →' : item.analysis_source ? '查看来源 →' : '查看详情 →';
    card.append(box('div','entry-foot',
      el('span','tag',item.topic || (item.analysis ? 'AI 解读' : '来源速览')),link(state, route,'more')));
  }
  return card;
}

export function feed(key, section, {compact=false, prefix='#'+key, archiveDate}={}) {
  const repos = key === 'repos';
  const name = repos ? '本周开源项目' : 'AI 资讯';
  const caption = repos ? 'OPEN SOURCE' : 'AI NEWS';
  const items = section.items || [];
  const container = el('section', (compact ? 'panel feed compact ' : 'feed ') + key);
  if (compact) container.append(sectionHead(caption, name, prefix));
  else {
    container.append(box('div','section-head', titleBlock(caption, archiveDate ? archiveDate + (repos?' 周榜':' 资讯') : name),
      link(archiveDate ? '← 历史归档' : '历史归档 ↗', '#archive/' + key, 'more')));
    container.append(sectionInfo(section));
  }
  if (compact && section.error) container.append(sectionInfo(section));
  if (!items.length) {
    container.append(el('p','empty','暂无可展示的内容，采集完成后会在这里显示。'));
    return container;
  }
  const state = preferences.get(prefix) || {category:'全部', sort:'smart', source:'全部', limit:12};
  if (!compact) preferences.set(prefix,state);
  const entries = el('div','entry-list');
  const summary = el('span','result-count');
  summary.setAttribute('aria-live','polite');
  const update = () => {
    const rows = sortedItems(items,compact ? {} : state,repos);
    const href = item => prefix + '/' + encodeURIComponent(itemID(item));
    const show = compact ? 3 : state.limit;
    entries.replaceChildren(...rows.slice(0,show).map(item =>
      (repos ? repoCard : newsCard)(item, href(item), compact)));
    if (!rows.length) entries.append(el('p','empty','当前筛选下没有内容，请切换分类。'));
    if (!compact && rows.length > show) entries.append(button('继续加载 · 剩余 ' + (rows.length - show) + ' 条','action load-more',() => {
      state.limit += 12;
      update();
      entries.children[show]?.querySelector('a')?.focus({preventScroll:true});
    }));
    summary.textContent = '共 ' + rows.length + (repos ? ' 项' : ' 条');
  };
  if (!compact) {
    const tools = el('div','filters');
    if (repos) {
      const chips = el('div','chips');
      for (const cat of categories) {
        const chip=button(cat,'chip',() => {
          state.category = cat;
          state.limit = 12;
          for (const c of chips.children) c.setAttribute('aria-pressed',String(c === chip));
          update();
        });
        chip.setAttribute('aria-pressed',String(state.category === cat));
        chips.append(chip);
      }
      container.append(chips);
      tools.append(select('项目排序',[
        ['smart','AI 项目优先'],['rank','官方周榜排名'],['week','本周新增 Star'],
        ['stars','总 Star'],['date','最近更新'],
      ],state.sort, v => {state.sort=v;update();}));
    } else {
      const sources = ['全部', ...new Set(items.map(i=>i.description).filter(Boolean))];
      if (!sources.includes(state.source)) state.source='全部';
      tools.append(select('资讯来源',sources.map(s=>[s,s==='全部'?'全部来源':s]),state.source,v=>{
        state.source=v;state.limit=12;update();
      }));
    }
    tools.append(summary);
    container.append(tools);
  }
  container.append(entries);
  update();
  if (compact) container.append(link(repos?'浏览全部开源项目 →':'浏览全部 AI 资讯 →',prefix,'feed-bottom'));
  return container;
}

export function sortedItems(items, state, repos) {
  if (!repos) return items.filter(i=>!state.source || state.source==='全部' || i.description===state.source);
  const filtered = items.filter(i=>!state.category || state.category==='全部' || topic(i)===state.category);
  const value = item => {
    switch(state.sort) {
      case 'rank': return -(item.rank ?? Infinity);
      case 'stars': return item.stars ?? -1;
      case 'date': return Date.parse(item.pushed_at) || 0;
      case 'week': return week(item) ?? -1;
      default: return Number(Boolean(item.ai_related));
    }
  };
  return filtered.sort((a,b)=>value(b)-value(a) || (a.rank || 0)-(b.rank || 0));
}

export function detail(key, section, item, prefix) {
  const repos=key==='repos';
  const article=el('article','reader panel');
  const pref=preferences.get(prefix) || {};
  let list=sortedItems(section.items, pref, repos);
  if (!list.includes(item)) list=section.items;
  const index=list.indexOf(item);
  const title=item.display_title || item.title;
  article.append(backLink(prefix),titleBlock(repos?'OPEN SOURCE':item.description, title));
  if (repos) {
    const tags=box('div','tags',el('span','tag',topic(item)));
    if (item.rank) tags.append(el('span','tag','GitHub 周榜 #' + item.rank));
    article.append(tags,fields(item),el('p','lead',item.description));
    if (item.teaser) article.append(box('div','repo-reason',el('strong','','一句话理解'),el('p','',item.teaser)));
  } else {
    article.append(published(item.meta));
    if (item.display_title && item.display_title!==item.title) article.append(el('p','lead',item.title));
  }
  if (safeLink(item.url)) article.append(link(repos?'前往 GitHub ↗':'查看原文 ↗',item.url,'source-link'));
  if (item.analysis) {
    const partial = ['来源 RSS 摘要','原文节选'].includes(item.analysis_source);
    if (!repos && !partial && item.teaser && !item.analysis.startsWith(item.teaser)) article.append(el('p','lead',item.teaser));
    article.append(el('p','analysis-label',partial?'来源摘要 · AI 编译':'AI 分析'),reader(markdown(item.analysis,'analysis-body')));
    article.append(el('p','footnote','依据' + (item.analysis_source || '来源材料') +
      (item.analysis_at ? ' · ' + fmtDate(item.analysis_at) : '') +
      '。由 AI 整理，请以原文为准。'));
  } else {
    if (item.excerpt) article.append(el('p','lead',plainExcerpt(item.excerpt,300)));
    article.append(el('p','footnote', (item.analysis_source || '暂未生成分析') + '，可通过上方链接查看原始内容。'));
  }
  const adjacent=el('div','adjacent');
  for (const step of [-1,1]) {
    const neighbor=list[index+step];
    if (!neighbor) continue;
    const a=link(step<0?'← 上一篇':'下一篇 →', prefix+'/'+encodeURIComponent(itemID(neighbor)), step<0?'prev':'next');
    a.dataset.adjacent='1';
    a.append(el('strong','',neighbor.display_title || neighbor.title));
    adjacent.append(a);
  }
  article.append(adjacent,backLink(prefix));
  return article;
}
