import {strict as assert} from 'node:assert';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {startAt,normalize,incomplete} from '../public/portal/markets.js';
import {sortedItems,excerpt,topic} from '../public/portal/feed.js';
import {safeLink,plainExcerpt,fmtDate} from '../public/portal/ui.js';

test('range boundaries use trading days and clamp the previous month correctly',()=>{
  const dates=['2024-02-27','2024-02-28','2024-02-29','2024-03-01','2024-03-04','2024-03-15','2024-03-31'];
  assert.equal(startAt(dates,'5d'),2);
  assert.equal(startAt(dates,'1m'),2);
  assert.equal(startAt(dates,'all'),0);
  assert.equal(startAt(dates.slice(0,2),'5d'),0);
  assert.equal(startAt([],'all'),0);
  assert.equal(incomplete(dates,'1y'),true);
  assert.equal(incomplete(dates,'5d'),false);
  assert.equal(incomplete(dates,'all'),false);
  for (const [key,first] of [['1y',1],['6m',2],['3m',3],['1m',4]]) {
    assert.equal(startAt(['2024-12-31','2025-01-07','2025-07-07','2025-10-07','2025-12-07','2026-01-07'],key),first);
  }
});

test('comparison rebases every series to the first common close, excluding holidays and missing points',()=>{
  const record=values=>({history:values.map((value,i)=>({date:'2026-01-0'+(i+1),value}))});
  const prices=[record([100,120,0,110,130,142,155,164,170]),record([null,50,56,null,47,48,49,50,55])];
  const {dates,lines}=normalize(prices,'all');
  assert.equal(dates.length,6);
  assert.equal(dates[0],'2026-01-02');
  assert.equal(dates[1],'2026-01-05');
  assert.equal(lines[0][0],0);
  assert.equal(lines[1][0],0);
  assert.ok(Math.abs(lines[0].at(-1)-100*(170/120-1))<1e-8);
  assert.ok(Math.abs(lines[1].at(-1)-10)<1e-8);
  const short=normalize(prices,'5d');
  assert.equal(short.dates[0],'2026-01-05');
  assert.equal(short.lines[1][0],0);
  assert.deepEqual(normalize([record([1]),record([null,2])],'all'),{dates:[],lines:[[],[]]});
});

test('project sorting preserves official rank, AI priority and missing values',()=>{
  const repos=[
    {title:'front/ui',rank:1,stars:130,week_text:'1,315 stars this week',pushed_at:'2026-12-01'},
    {title:'group/agent',rank:2,stars:312,week_stars:98,ai_related:true,pushed_at:'2026-12-08'},
    {title:'org/notes',rank:3,description:'Taking notes'},
  ];
  const order=sort=>sortedItems(repos,{sort},true).map(p=>p.rank);
  assert.deepEqual(order('smart'),[2,1,3]);
  assert.deepEqual(order('week'),[1,2,3]);
  assert.deepEqual(order('stars'),[2,1,3]);
  assert.deepEqual(order('date'),[2,1,3]);
  assert.deepEqual(order('rank'),[1,2,3]);
  assert.deepEqual(repos.map(topic),['前端','AI Agent','效率工具']);
  assert.deepEqual(sortedItems(repos,{category:'AI Agent'},true),[repos[1]]);
  assert.deepEqual(sortedItems(repos,{category:'其他'},true),[]);
  const feed=[{description:'OpenAI'},{description:'Hugging Face'}];
  assert.deepEqual(sortedItems(feed,{source:'Hugging Face'},false),[feed[1]]);
});

test('date and condensed text are readable without raw Markdown or duplicated titles',()=>{
  assert.equal(fmtDate('Fri, 11 Dec 2026 17:00:00 GMT'),'2026-12-12 01:00');
  assert.equal(fmtDate('2026-12-01'),'2026-12-01');
  assert.equal(fmtDate('invalid'),'');
  assert.equal(plainExcerpt('## 前言\n\n给 **开发者** 的 [工具](https://example.org/)。'),'给 开发者 的 工具。');
  assert.equal(excerpt({title:'标题',analysis:'标题\n\n## 第一节\n简要介绍。'}),'简要介绍。');
  assert.equal(excerpt({title:'x',teaser:'中文内容',analysis:'详情'}),'中文内容');
  assert.equal(excerpt({title:'x',display_title:'中文标题',teaser:'中文标题。',analysis:'基于 C# 的 `get_data`'}),'基于 C# 的 get_data');
  assert.ok(plainExcerpt('说明'.repeat(50),25).length<=26);
});

test('external links require an explicit public web protocol and no user information',()=>{
  for(const bad of ['file:///sample','data:text/plain,sample','//example.org','https://a:b@example.org/','javascript:void(0)']) {
    assert.equal(safeLink(bad),null);
  }
  assert.equal(safeLink('https://github.com/somethingsky'),'https://github.com/somethingsky');
});

test('the short welcome only runs on the first unlinked visit with motion enabled',()=>{
  const src=readFileSync(new URL('../public/portal/head.js',import.meta.url),'utf8');
  function check({visited=false,hash='',reduce=false,theme='dark'}={}) {
    const classes=new Set(['no-js']);
    const root={dataset:{},classList:{replace(a,b){classes.delete(a);classes.add(b);},add(k){classes.add(k);}}};
    const localStorage={getItem:k=>k==='signal:theme'?theme:visited?'1':null};
    vm.runInNewContext(src,{document:{documentElement:root},localStorage,sessionStorage:localStorage,
      location:{hash},matchMedia:()=>({matches:reduce}),window:{},setTimeout:()=>0});
    return [classes.has('booting'),root.dataset.theme];
  }
  assert.equal(check()[0],true);
  assert.equal(check({visited:true})[0],false);
  assert.equal(check({hash:'#lab'})[0],false);
  assert.equal(check({hash:'#news/example'})[0],false);
  assert.deepEqual(check({theme:'light',reduce:true}),[false,'light']);
});
