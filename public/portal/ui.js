const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const markdownParser=typeof globalThis.markdownit==='function'?globalThis.markdownit({html:false,linkify:false,breaks:true}):null;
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

export {el, markdown, svg, safeLink};

export function box(tag, cls, ...nodes) {
  const b = el(tag, cls);
  b.append(...nodes.filter(n => n != null));
  return b;
}

export function button(label, cls, onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

// Navigation within SIGNAL uses hash routes. All links from feeds are absolute.
export function link(label, href, cls = '') {
  const a = el('a', cls, label);
  const local = href && (href.startsWith('#') || /^\/[a-z]/.test(href));
  const url = local ? href : safeLink(href);
  if (!url) return el('span', cls, label);
  a.href = url;
  if (!local) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

export function backLink(href, label = '返回列表') {
  const a = link('← ' + label, href, 'back-link');
  a.dataset.back = '1';
  return a;
}

export function titleBlock(eyebrow, title, sub, level = 1) {
  return box('div', 'title-block', el('p','eyebrow',eyebrow),el('h' + level,'',title),
    sub && el('p', 'sub', sub));
}

export function sectionHead(eyebrow, title, href, label='查看全部') {
  return box('div','section-head',titleBlock(eyebrow,title,null,2),
    href && link(label + ' ↗',href,'more'));
}

export function select(label, options, value, onChange) {
  const select = el('select','control');
  select.setAttribute('aria-label', label);
  for (const [id, text] of options) select.add(new Option(text, id, false, id === value));
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

export function fmtDate(raw, withTime=true) {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const t = new Date(raw);
  if (!Number.isFinite(+t)) return '';
  const iso = new Date(+t + 8 * 3600000).toISOString();
  return iso.slice(0,10) + (withTime ? ' ' + iso.slice(11,16) : '');
}

export function published(raw) {
  const date = el('time','published');
  if (fmtDate(raw)) {
    const hours = Math.floor((Date.now() - Date.parse(raw)) / 3600000);
    date.dateTime = new Date(raw).toISOString();
    date.title = fmtDate(raw) + ' 北京时间';
    date.textContent = hours < 0 || hours >= 24 ? fmtDate(raw) : hours === 0 ? '1 小时内' : hours + ' 小时前';
  }
  return date;
}

export function plainExcerpt(raw, length=104) {
  if (!raw) return '';
  const text = raw.replace(/^\s*#{1,6} .*$/gm,'').replace(/```[^]*?```/g,'')
    .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/__([^_]+)__/g,'$1').replace(/[*`]+|^>\s*/gm,'')
    .replace(/^\s*[-•]\s+/gm,'').replace(/\s+/g,' ').trim();
  if (text.length <= length) return text;
  const short = text.slice(0,length);
  const end = short.lastIndexOf('。');
  return end >= length * .55 ? short.slice(0,end + 1) : short + '…';
}

export function notice(message) {
  const node = document.querySelector('#status');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => { node.hidden = true; }, 3200);
}

export function sectionInfo(section) {
  const parts = [];
  if (section.error) parts.push('暂时无法更新，显示上次成功采集的内容');
  if (section.updated_at) parts.push('采集于 ' + fmtDate(section.updated_at) + ' 北京时间');
  if (section.interval_hours) parts.push('每 ' + section.interval_hours + ' 小时采集');
  return el('p', section.error ? 'warning' : 'sub', parts.join(' · '));
}

// All API reads have a timeout, including archive lookup from old shared URLs.
export async function readJSON(url, signal) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, {once:true});
  try {
    const response = await fetch(url,{signal:controller.signal});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const value = await response.json();
    if (response.headers.has('X-Signal-Offline')) value.offline = true;
    return value;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort',cancel);
  }
}

export function reader(content, title='本页目录') {
  const toc = el('details','toc');
  const list = el('ol','');
  for (const heading of content.querySelectorAll('h1,h2,h3,h4')) {
    heading.tabIndex = -1;
    const jump = button(heading.textContent,'',() => {
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    });
    list.append(box('li','',jump));
  }
  if (list.children.length > 1) toc.append(el('summary','',title + ' · ' + list.children.length), list);
  for (const pre of content.querySelectorAll('pre')) {
    const wrap = el('div','code-wrap');
    const copy = button('复制代码','copy', async () => {
      try {
        await navigator.clipboard.writeText(pre.textContent);
        copy.textContent = '已复制';
        setTimeout(() => {copy.textContent='复制代码';}, 1800);
      } catch {
        const range=document.createRange();
        range.selectNodeContents(pre);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        notice('代码已选中，请手动复制');
      }
    });
    pre.replaceWith(wrap);
    wrap.append(copy,pre);
  }
  return box('div','article-body',toc.childNodes.length ? toc : null,content);
}
