import {el,box,button,svg,link,sectionHead,titleBlock,backLink,sectionInfo,safeLink} from './ui.js';

const n = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtPrice = v => n.format(v);
const fmtPct = v => Number.isFinite(v) ? (v>0?'+':'') + v.toFixed(2)+'%' : '—';
const trend = v => v>0?'up':v<0?'down':'flat';
const palette = ['#42d6f2','#f2bc5e','#e985ae','#a899ff','#39da9c','#f68b63','#99bfed'];
const daylight = ['#006aa2','#935400','#b9175c','#7254cd','#008654','#b53a1a','#394d91'];
const marketsUrl = title => '#markets/' + encodeURIComponent(title);
const ranges = [['5d','近5日'],['1m','1个月'],['3m','3个月'],['6m','6个月'],['1y','1年'],['all','全部']];
const priceHistory = item => (item.history || []).filter(p=>/^\d{4}-\d\d-\d\d$/.test(p.date) && Number.isFinite(p.value) && p.value>0);
const colorList = () => document.documentElement.dataset.theme==='light' ? daylight : palette;

function startDate(lastDay,range) {
  const end = new Date(lastDay+'T00:00:00Z');
  const day=end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth()-({'1m':1,'3m':3,'6m':6,'1y':12}[range] ?? 3));
  const last = new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0));
  end.setUTCDate(Math.min(day,last.getUTCDate()));
  return end.toISOString().slice(0,10);
}

export function startAt(dates, range) {
  if (range==='all' || !dates.length) return 0;
  if (range==='5d') return Math.max(0,dates.length-5);
  const iso=startDate(dates.at(-1),range);
  return Math.max(0,dates.findIndex(d=>d>=iso));
}

export function incomplete(dates,range) {
  if (!dates.length || range==='all') return false;
  if (range==='5d') return dates.length<5;
  return Date.parse(dates[0]) - Date.parse(startDate(dates.at(-1),range)) > 7*86400000;
}

// Use only dates on which every selected exchange supplied a close. This
// avoids fabricating zero returns on another exchange's holiday.
export function normalize(items, range) {
  const maps=items.map(i=>new Map(priceHistory(i).map(p=>[p.date,p.value])));
  const common=maps.length ? Array.from(maps[0].keys()).filter(d=>maps.every(m=>m.has(d))) : [];
  const dates=common.slice(startAt(common,range));
  return {dates, lines:maps.map(m=>dates.map(d=>(m.get(d)/m.get(dates[0])-1)*100))};
}

function spark(item) {
  const points=priceHistory(item).slice(-66);
  if (points.length<2) return el('span','spark-empty','暂无走势');
  const values=points.map(p=>p.value);
  const hi=Math.max(...values), lo=Math.min(...values);
  const path = values.map((v,i) => (i?'L':'M') + (i*208/(points.length-1)).toFixed(1)
    + ' ' + (hi===lo?24:44-40*(v-lo)/(hi-lo)).toFixed(1)).join(' ');
  const chart=svg('svg',{viewBox:'0 0 208 48', preserveAspectRatio:'none',class:'spark','aria-hidden':'true'});
  chart.append(svg('path',{d:path+' L208 48 H0 Z',fill:'currentColor',opacity:'.08'}),
    svg('path',{d:path,fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
  return chart;
}

function marketRow(item) {
  const row=link('',marketsUrl(item.title),'market-row');
  const date=item.as_of || item.history?.at(-1)?.date;
  const name=box('div','market-name', el('strong','',item.title), el('span','market-value',item.description || '—'));
  const meta=box('div','market-end',el('b','item-meta '+trend(item.change),fmtPct(item.change)),
    el('time','', (item.stale?'缓存 · ':'')+(date?.slice(5) || '待更新')));
  row.append(name,spark(item),meta);
  row.setAttribute('aria-label',item.title);
  row.setAttribute('aria-description',[(item.description || '暂无点位'),fmtPct(item.change),date || '待更新'].join(' · '));
  if (date) row.title = date + ' · ' + item.title + ' ' + item.description + ' ' + fmtPct(item.change);
  return row;
}

export function marketList(section, compact, lifetime) {
  const items=section.items || [];
  const wrap=el('section','markets'+(compact?' panel compact':''));
  wrap.append(compact ? sectionHead('MARKET PULSE','市场观察','#markets') :
    titleBlock('MARKET PULSE','市场观察','各指数在当地收盘后按交易日更新一次，涨跌幅按最近两个交易日的收盘点位计算。'));
  if (!compact || section.error) wrap.append(sectionInfo({...section,interval_hours:null}));
  if (!items.length) {
    wrap.append(el('p','empty','尚未收到有效的市场数据。'));
    return wrap;
  }
  const priced=items.filter(i=>Number.isFinite(i.change));
  if (priced.length) {
    const counts=[['上涨','up'],['平盘','flat'],['下跌','down']];
    const bar=el('div','breadth');
    for (const [name,dir] of counts) {
      const count=priced.filter(i=>trend(i.change)===dir).length;
      if (count) bar.append(el('span',dir,count+' '+name));
    }
    bar.append(el('span','last','收盘 · 日涨跌幅'));
    wrap.append(bar);
  }
  if (!compact) {
    const heat=el('div','heat');
    const max=Math.max(...priced.map(i=>Math.abs(i.change)),.01);
    for (const item of items) {
      const a=link('',marketsUrl(item.title), trend(item.change));
      a.style.setProperty('--strength', Math.round(6 + Math.abs(item.change || 0)/max*24)+'%');
      a.append(el('span','',item.title),el('b','',fmtPct(item.change)),el('small','',(item.stale?'缓存 ':'')+(item.as_of || '待更新')));
      heat.append(a);
    }
    wrap.append(heat);
  }
  wrap.append(box('div','market-grid',...items.map(marketRow)));
  if (compact) wrap.append(link('对比指数走势 →','#compare','feed-bottom'));
  else {
    wrap.append(el('p','footnote','折线展示近 66 个交易日的收盘走势。点击指数查看历史点位。行情可能延迟，仅用于信息展示。'));
    const valid=items.filter(i=>priceHistory(i).length>=2);
    if (valid.length>=2) wrap.append(comparison(valid,lifetime));
  }
  return wrap;
}

export function marketDetail(item, lifetime) {
  const wrap=el('article','panel market-detail');
  wrap.append(backLink('#markets'),titleBlock('MARKET PULSE',item.title));
  const top=box('div','price-head',el('strong','',item.description || '—'),
    el('b',trend(item.change),fmtPct(item.change)),el('span','sub', item.as_of ? item.as_of + ' 收盘' : '暂无报价'));
  wrap.append(top);
  if (item.stale) wrap.append(el('p','warning','本轮采集未返回新行情，已保留上次成功获取的收盘数据。'));
  if (priceHistory(item).length>=2) wrap.append(chartView([item],false,lifetime));
  else wrap.append(el('p','empty','暂无足够的历史点位。'));
  wrap.append(el('p','footnote','数据来自' + (item.source || '行情源') + '，按交易日收盘点位计算，可能延迟。休市日不补点。'));
  if (safeLink(item.url)) wrap.append(link('查看数据来源 ↗',item.url,'source-link'));
  wrap.append(link('对比指数走势 →','#compare','source-link'));
  return wrap;
}

function comparison(items,lifetime) {
  const root=box('section','panel compare',titleBlock('COMPARE','指数对比','以区间内首个共同交易日为基准，比较累计涨跌幅。仅计入所选指数均有收盘数据的日期。',2));
  root.id='comparison';
  const selected=new Set(items.filter(i=>['沪深300','恒生科技','纳斯达克100'].includes(i.title)));
  if (selected.size<2) items.slice(0,2).forEach(i=>selected.add(i));
  const actions=el('div','chips');
  const host=el('div','compare-body');
  let current;
  const options={range:'3m'};
  function update() {
    current?.abort();
    current=new AbortController();
    const indices=items.filter(i=>selected.has(i));
    for (const [i,b] of Array.from(actions.children).entries()) {
      b.setAttribute('aria-pressed',String(selected.has(items[i])));
      b.disabled=selected.size<=2 && selected.has(items[i]);
    }
    host.replaceChildren(chartView(indices,true,current.signal,options));
  }
  for (const item of items) {
    actions.append(button(item.title,'chip',()=>{
      if (selected.has(item)) selected.delete(item);
      else selected.add(item);
      update();
    }));
  }
  lifetime.addEventListener('abort',()=>current?.abort(),{once:true});
  update();
  root.append(actions,el('p','sub','至少选择两个指数。可先加入新指数，再移除原有选项。'),host);
  return root;
}

function chartView(items, compare, lifetime, options={range:'3m'}) {
  const root=el('div','chart-view');
  const controls=el('div','range-chips');
  const prices=el('div','quotes');
  const plot=el('div','price-chart');
  const caption=el('div','chart-caption');
  const availability=el('div','gestures');
  availability.hidden=true;
  plot.tabIndex=0;
  plot.setAttribute('aria-label',compare?'区间涨跌幅曲线，左右方向键逐日查看':'指数收盘走势，左右方向键逐日查看');
  const credits=link('TradingView Lightweight Charts™ · Copyright (с) 2025 TradingView, Inc.', 'https://www.tradingview.com/','attribution');
  root.append(controls,prices,plot,caption,availability,el('p','gestures','点按或长按滑动查看 · 横拖平移 · 双指或滚轮缩放'),credits);
  let period=options.range;
  let chart=null;
  let update=null;
  for (const [id,name] of ranges) {
    const b=button(name,'chip',()=>{
      period=options.range=id;
      for (const option of controls.children) option.setAttribute('aria-pressed',String(option===b));
      update?.(period);
    });
    b.setAttribute('aria-pressed',String(id===period));
    controls.append(b);
  }
  const load=async()=>{
    try {
      const library=await import('/vendor/lightweight-charts.js');
      if (lifetime.aborted) return;
      chart=drawChart(library,items,compare,{plot,prices,caption,availability});
      update=chart.update;
      update(period);
    } catch (err) {
      if (lifetime.aborted) return;
      chart?.destroy();
      plot.replaceChildren(el('p','empty','图表暂时无法加载。'),button('重试','action',()=>{
        plot.replaceChildren();
        load();
      }));
      console.error(err);
    }
  };
  load();
  lifetime.addEventListener('abort',()=>chart?.destroy(),{once:true});
  return root;
}

function drawChart(lib,items,compare,{plot,prices,caption,availability}) {
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const fmt = v => compare ? fmtPct(v) : fmtPrice(v);
  const iso = date => typeof date === 'string' ? date : [date.year,date.month,date.day].map(x=>String(x).padStart(2,'0')).join('-');
  const chart=lib.createChart(plot,{
    autoSize:true,
    layout:{background:{type:lib.ColorType.Solid,color:'transparent'},fontSize:13,
      fontFamily:'system-ui, sans-serif',textColor:css('--muted'),attributionLogo:false},
    localization:{locale:'zh-CN',priceFormatter:fmt,timeFormatter:iso},
    grid:{vertLines:{visible:false},horzLines:{color:css('--line')}},
    crosshair:{mode:lib.CrosshairMode.Magnet,vertLine:{labelBackgroundColor:'#205468'},horzLine:{labelBackgroundColor:'#205468'}},
    rightPriceScale:{borderVisible:false,scaleMargins:{top:.19,bottom:.18}},
    timeScale:{borderVisible:false,minBarSpacing:.05,fixLeftEdge:true,fixRightEdge:true,lockVisibleTimeRangeOnResize:true,
      tickMarkFormatter:(t,kind)=>kind===lib.TickMarkType.Year ? iso(t).slice(0,4) : iso(t).slice(5).replace('-','/'),timeVisible:false},
    handleScroll:{horzTouchDrag:true,vertTouchDrag:false,pressedMouseMove:true,mouseWheel:false},
    handleScale:{pinch:true,axisPressedMouseMove:true,mouseWheel:true},
    kineticScroll:{touch:true,mouse:true},
    trackingMode:{exitMode:lib.TrackingModeExitMode.OnNextTap},
  });
  const series = items.map((item,i)=>chart.addSeries(compare?lib.LineSeries:lib.AreaSeries,{
    priceLineVisible:false,lastValueVisible:false,lineWidth:2,
    lineColor:css('--cyan'),topColor:'rgba(51,195,222,.25)',bottomColor:'rgba(51,195,222,.01)',
    color:colorList()[i],crosshairMarkerRadius:4,
    priceFormat:{type:'custom',formatter:fmt,minMove:.01},
  }));
  const markers=compare ? null : lib.createSeriesMarkers(series[0],[]);
  const history=priceHistory(items[0]);
  let dates=[], lines=[], selected=-1, first=0, motion=0, raf=0, period, closed=false;
  const scale=chart.timeScale();
  const inspect=(pos, move=false)=>{
    if (!dates.length || !Number.isFinite(pos)) return;
    const index=Math.max(0,Math.min(dates.length-1,Math.round(pos)));
    if (move) chart.setCrosshairPosition(lines[0][index],dates[index],series[0]);
    if (index===selected) return;
    selected=index;
    const row=[el('time','',dates[index])];
    if (compare) {
      items.forEach((item,i)=>{
        const value=el('span','legend',item.title+' '+fmt(lines[i][index]));
        value.style.setProperty('--series',colorList()[i]);
        row.push(value);
      });
    } else {
      const change=index>0 ? (lines[0][index]/lines[0][index-1]-1)*100 : null;
      row.push(el('b','',fmt(lines[0][index])),el('span',trend(change),'日涨跌 '+fmtPct(change)));
    }
    prices.replaceChildren(...row);
  };
  const crosshair=e=>{if (e.point && e.logical!=null) inspect(e.logical);};
  chart.subscribeCrosshairMove(crosshair);
  chart.subscribeClick(e=>{if(e.logical!=null) inspect(e.logical,true);});
  const keyboard=e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key) || !dates.length) return;
    e.preventDefault();
    const next=Math.max(0,Math.min(dates.length-1,selected+(e.key==='ArrowRight'?1:-1)));
    const view=scale.getVisibleLogicalRange();
    if (view && (next<view.from || next>view.to)) {
      const offset=next-(next<view.from?view.from:view.to);
      scale.setVisibleLogicalRange({from:view.from+offset,to:view.to+offset});
    }
    inspect(next,true);
  };
  plot.addEventListener('keydown',keyboard);

  function showExtent() {
    if (closed || !dates.length || motion) return;
    const range=scale.getVisibleLogicalRange() || {from:first,to:dates.length-1};
    const lo=Math.max(0,Math.ceil(range.from-.001));
    const hi=Math.min(dates.length-1,Math.floor(range.to+.001));
    if (lo>hi) return;
    caption.replaceChildren(el('span','',dates[lo]+' 至 '+dates[hi]));
    if (compare) {
      caption.append(el('span','', '基准日 '+dates[0]));
      return;
    }
    let peak=lo, dip=lo;
    const line=lines[0];
    for(let i=lo+1;i<=hi;i++){
      if(line[i]>line[peak]) peak=i;
      if(line[i]<line[dip]) dip=i;
    }
    const extrema=[{time:dates[peak],position:'aboveBar',color:css('--up'),shape:'circle',size:.55}];
    if (peak!==dip) extrema.push({time:dates[dip],position:'belowBar',color:css('--down'),shape:'circle',size:.55});
    markers.setMarkers(extrema.sort((a,b)=>a.time.localeCompare(b.time)));
    caption.append(el('span','up','最高 '+fmt(line[peak])),el('span','down','最低 '+fmt(line[dip])));
  }
  function scheduleExtent() {
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(showExtent);
  }
  scale.subscribeVisibleLogicalRangeChange(scheduleExtent);
  function update(range) {
    const animate=period && !compare && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const before=animate && scale.getVisibleLogicalRange();
    const refresh=compare || !period;
    period=range;
    cancelAnimationFrame(motion);
    motion=0;
    if (refresh) {
      if (compare) ({dates,lines}=normalize(items,range));
      else {
        dates=history.map(p=>p.date);
        lines=[history.map(p=>p.value)];
      }
      series.forEach((s,i)=>s.setData(dates.map((time,j)=>({time,value:lines[i][j]}))));
    }
    first=compare ? 0 : startAt(dates,range);
    selected=-1;
    availability.hidden=!incomplete(dates,range);
    availability.textContent=availability.hidden ? '' : '可用历史不足所选时长，已展示现有'+(compare?'共同交易日':'收盘')+'数据。';
    if (dates.length<2) {
      prices.textContent='此区间共同交易日不足，请调整指数或时间范围。';
      caption.replaceChildren();
      return;
    }
    chart.clearCrosshairPosition();
    inspect(dates.length-1);
    const target={from:first,to:dates.length-1};
    if (before) {
      const start=performance.now();
      function frame(now) {
        const t=Math.min(1,Math.max(0,(now-start)/230));
        const f=1-(1-t)**3;
        scale.setVisibleLogicalRange({from:before.from+(target.from-before.from)*f,to:before.to+(target.to-before.to)*f});
        motion=t<1?requestAnimationFrame(frame):0;
        if(!motion) scheduleExtent();
      }
      motion=requestAnimationFrame(frame);
    } else {
      scale.setVisibleLogicalRange(target);
      scheduleExtent();
    }
  }
  function recolor() {
    chart.applyOptions({layout:{textColor:css('--muted')},grid:{horzLines:{color:css('--line')}}});
    series.forEach((s,i)=>s.applyOptions(compare ? {color:colorList()[i]} : {lineColor:css('--cyan')}));
    const last=selected;
    selected=-1;
    if (dates.length>1) inspect(last);
    scheduleExtent();
  }
  document.addEventListener('signal:theme',recolor);
  return {update,destroy(){
    if (closed) return;
    closed=true;
    plot.removeEventListener('keydown',keyboard);
    document.removeEventListener('signal:theme',recolor);
    cancelAnimationFrame(motion);
    cancelAnimationFrame(raf);
    chart.remove();
  }};
}
