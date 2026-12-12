// Run with puppeteer-core and Chrome, against a portal with its soundtrack mounted:
// node tests/ui/player.cjs [URL]. Without a URL a read-only local server is used.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const {createInterface} = require('node:readline');
const puppeteer = require('puppeteer-core');

const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const errors = [];
let server, url = process.argv[2];

async function launch(allow) {
  // Different fresh profiles model a new visitor and a browser that allows sound.
  const policy = allow ? 'no-user-gesture-required' : 'document-user-activation-required';
  return puppeteer.launch({
    executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true, ignoreDefaultArgs:['--hide-scrollbars'],
    args:['--no-proxy-server','--mute-audio','--autoplay-policy='+policy],
  });
}

async function visit(browser, mobile=false, hash='#home', prepare) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const timeout = server ? 12000 : 40000;
  page.setDefaultTimeout(timeout);
  page.on('pageerror', error => errors.push(error.message));
  if (prepare) await prepare(page);
  await page.setViewport(mobile ? {width:390,height:844,isMobile:true,hasTouch:true} : {width:1366,height:820});
  // A Runtime.evaluate call with userGesture:true would change what this test measures.
  const session = await page.createCDPSession();
  async function read() {
    const {result} = await session.send('Runtime.evaluate', {returnByValue:true, userGesture:false,
      expression:`(() => {
        const p = document.querySelector('#player'), a = document.querySelector('#player-audio');
        const q = document.querySelector('#player-quick').getBoundingClientRect();
        return {state:p.dataset.state, expanded:p.dataset.expanded==='true',
          paused:a.paused, muted:a.muted, volume:a.volume, loop:a.loop,
          file:a.getAttribute('src'), position:a.currentTime, duration:a.duration,
          quickVisible:q.width>=44 && q.height>=44 && q.left>=0 && q.right<=document.documentElement.clientWidth,
          autoplay:document.querySelector('#player-auto').getAttribute('aria-checked'),
          count:document.querySelectorAll('#player-list li').length, hidden:p.hidden,
          boot:document.documentElement.classList.contains('booting')};
      })()`});
    return result.value;
  }
  async function until(predicate,label) {
    const start=Date.now();
    let value;
    do {
      value=await read();
      if (predicate(value)) return value;
      await wait(80);
    } while (Date.now()-start<timeout);
    throw Error(label+' '+JSON.stringify(value));
  }
  const click = id => mobile ? page.tap(id) : page.click(id);
  const playing = (file='') => until(s=>s.state==='playing' && !s.paused &&
    s.position>.12 && s.file?.includes(file) && !s.muted,'No audio progress');
  const ready = () => until(s=>!s.hidden && !s.boot && s.count===3,'Missing audio mount');
  await page.goto(new URL(hash || '/',url).href,{waitUntil:'domcontentloaded'});
  return {page,read,until,click,playing,ready,close:()=>context.close()};
}

async function firstVisit(browser) {
  const {page,read,until,click,playing,ready,close}=await visit(browser,false,'');
  await ready();
  const first=await until(s=>s.state==='blocked','Expected a fresh browser to require activation');
  assert.ok(first.paused && first.quickVisible);
  await page.mouse.wheel({deltaY:160});
  await click('#open-search');
  await page.waitForSelector('#search[open]');
  await page.keyboard.type('test');
  await click('#search [data-close]');
  // Wait for the native dialog to release its backdrop before navigating.
  await page.waitForFunction(() => {
    const a=document.querySelector('nav a[href="#about"]');
    const rect=a.getBoundingClientRect();
    return !document.querySelector('dialog[open]') && document.elementFromPoint(rect.x+8,rect.y+8)===a;
  });
  assert.ok((await read()).paused,'search, typing and scrolling should stay silent');
  await click('nav a[href="#about"]');
  await page.waitForSelector('#page .about');
  const a=await playing('lighting-moment');
  assert.ok(a.volume>0 && a.volume<=.28);
  await until(s=>s.volume===.28,'Automatic volume did not settle');
  await click('nav a[href="#lab"]');
  await until(s=>s.position>a.position && s.file===a.file,'Music interrupted by client-side navigation');
  await click('#player-quick');
  await click('nav a[href="#home"]');
  await page.reload({waitUntil:'domcontentloaded'});
  assert.ok((await ready()).paused);
  await click('#hero-heading');
  await wait(300);
  assert.ok((await read()).paused,'Manual pause must survive refresh and later clicks');
  await click('#player-quick');
  assert.equal((await playing()).expanded,false);
  await click('#player-toggle');
  await wait(300);
  await click('#player-list li:nth-child(2) button');
  await playing('something-just-like-this');
  await click('#player-next');
  await playing('sinos-de-natal');
  await click('#player-prev');
  await playing('something-just-like-this');
  await click('#player-list li:nth-child(2) button');
  await playing('something-just-like-this');
  await click('#player-seek');
  const seeked=await until(s=>s.position>s.duration*.35,'Seek failed');
  assert.ok(seeked.position<seeked.duration*.65);
  await click('#player-volume');
  assert.ok(Math.abs((await read()).volume-.5)<.04);
  await click('#player-mode');
  assert.ok((await read()).loop);
  await click('#player-mute');
  assert.ok((await read()).muted);
  await click('#player-mute');
  await click('#player-mode');
  await page.evaluate(()=>{const a=document.getElementById('player-audio'); a.currentTime=a.duration-.28;});
  await playing('sinos-de-natal');
  await page.keyboard.press('Escape');
  assert.equal((await read()).expanded,false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'player-toggle');
  await close();
  console.log('PASS blocked autoplay, first click, pause, navigation, playlist, seek, volume, loop, advance, keyboard');
}

async function touch(browser) {
  const {page,until,click,playing,ready,close}=await visit(browser,true);
  await ready();
  await until(s=>s.state==='blocked' && s.quickVisible,'Touch playback not armed');
  await click('#player-quick');
  assert.equal((await playing()).expanded,false);
  await click('#player-skip');
  await playing('something-just-like-this');
  await click('#player-toggle');
  await wait(320);
  await click('#player-list li:last-child button');
  await playing('sinos-de-natal');
  await click('#player-toggle');
  await wait(330);
  for (let i=0;i<3;i++) {
    await click('#player-quick');
    await until(s=>s.paused && s.state==='paused' && !s.expanded,'Single tap did not pause');
    await click('#player-quick');
    await playing();
  }
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await until(s=>s.quickVisible,'Landscape quick play unreachable');
  await click('#player-toggle');
  await wait(340);
  assert.ok(await page.$eval('#player',el=> {
    const r=el.getBoundingClientRect();
    return r.height<innerHeight && r.top>=0 && r.bottom<=innerHeight+1 && !el.dataset.dock;
  }));
  await close();
  console.log('PASS real touch events, 3 pause/resume cycles, next, list selection, landscape');
}

async function permitted(browser) {
  const {page,read,click,playing,ready,close} = await visit(browser);
  await ready();
  const a=await playing();
  assert.ok(a.quickVisible && !a.expanded && a.volume>0);
  await page.waitForFunction(()=>document.getElementById('player-audio').volume===.28);
  await click('#player-toggle');
  await wait(320);
  await click('#player-auto');
  assert.ok((await read()).paused);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal((await ready()).autoplay,'false');
  await click('nav a[href="#about"]');
  await wait(350);
  assert.ok((await read()).paused,'Opt-out was ignored');
  await click('#player-toggle');
  await wait(320);
  await click('#player-auto');
  await playing();
  await close();
  console.log('PASS permitted audible autoplay without a click, persistent opt-out, opt-in');
}

async function slowFirstTrack(browser) {
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const {page,playing,until,close} = await visit(browser,false,'#home',async p=>{
    await p.setRequestInterception(true);
    p.on('request',async req=>{
      if (req.method()==='GET' && req.url().endsWith('.mp3')) await hold;
      await req.continue().catch(()=>{});
    });
  });
  await until(s=>s.state==='loading' && !s.paused,'Expected a pending track');
  await page.waitForSelector('.lab.preview');
  await wait(3800);
  assert.equal(await page.evaluate(async()=>!!await navigator.serviceWorker.getRegistration()),false);
  assert.equal(await page.$$eval('.lab.preview img',images=>images.length),0);
  release();
  await playing();
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
  await page.evaluate(()=>document.querySelector('.lab.preview').scrollIntoView({behavior:'instant'}));
  await page.waitForFunction(()=>{
    const covers=[...document.querySelectorAll('.lab.preview img')];
    return covers.length===4 && covers.every(img=>img.naturalWidth);
  });
  assert.equal(await page.evaluate(()=>navigator.mediaSession.metadata.artwork[0].sizes),'192x192');
  await close();
  console.log('PASS waiting for audio before offline install, compact artwork and lazy lab previews');
}

async function run() {
  if (!url) {
    server = spawn(process.env.PYTHON || 'python',['-B','-c',
      "from http.server import ThreadingHTTPServer; from app.main import Handler; s=ThreadingHTTPServer(('127.0.0.1',0),Handler); print(s.server_port,flush=True); s.serve_forever()"],
      {cwd:path.resolve(__dirname,'../..'),windowsHide:true,stdio:['ignore','pipe','ignore']});
    const output=createInterface({input:server.stdout});
    const [port]=await once(output,'line');
    output.close();
    url='http://127.0.0.1:'+Number(port)+'/';
  }
  for (const allow of [false,true]) {
    const browser=await launch(allow);
    try {
      if (allow) {
        await permitted(browser);
        if (server) await slowFirstTrack(browser);
      }
      else { await firstVisit(browser); await touch(browser); }
    } finally { await browser.close(); }
  }
  assert.deepEqual(errors,[]);
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server?.kill());
