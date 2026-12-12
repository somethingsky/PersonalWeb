// Run with Node, puppeteer-core and an installed Chrome. CHROME_PATH can override the executable.
// Without a URL this starts a temporary loopback server. A URL checks the deployed page.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createInterface} = require('node:readline');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const repo = path.resolve(__dirname, '../..');
let browser, server;

async function run() {
  let url = process.argv[2];
  if (!url) {
    server = spawn(process.env.PYTHON || 'python', ['-B', '-c',
      "from http.server import ThreadingHTTPServer; from app.main import Handler; s=ThreadingHTTPServer(('127.0.0.1',0),Handler); print(s.server_port,flush=True); s.serve_forever()"],
    {cwd: repo, windowsHide: true, stdio: ['ignore','pipe','inherit']});
    const output = createInterface({input: server.stdout});
    const [port] = await once(output, 'line');
    url = 'http://127.0.0.1:' + Number(port) + '/christmas/';
    output.close();
  }
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--no-proxy-server'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({width:390, height:844, deviceScaleFactor:1.5, isMobile:true, hasTouch:true});
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:true, maxTouchPoints:5});
  // Observe rendered Three.js objects only to locate moving portraits and measure their zoom.
  await page.evaluateOnNewDocument(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.sky = null;
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({detail}) => {
      if (!detail.isScene) return;
      detail.onBeforeRender = (_, scene, camera) => {
        if (camera.isPerspectiveCamera) window.rendered = {scene, camera};
        if (scene.children.some(o=>o.isPoints && o.geometry.attributes.lane)) window.sky=scene;
      };
    });
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.rendered && !document.querySelector('#stage').hasAttribute('aria-disabled'));
  const attachInspector = () => page.evaluate(async () => {
    const {Vector3,Raycaster} = await import('/vendor/three/three.module.min.js');
    const {scene,camera} = window.rendered;
    const photos = scene.children.filter(o => o.geometry?.parameters?.width === 1.44);
    const tree = scene.children.find(o => o.isGroup);
    const crown = tree.children.find(o=>o.isGroup && o.position.y>8);
    const meteors = sky.children.find(o=>o.isPoints);
    const rockets = sky.children.find(o=>o.isGroup);
    const ribbon = tree.children.find(o=>o.isGroup && o.children[0]?.geometry?.type==='TubeGeometry');
    window.testScene = () => {
      const top = crown.getWorldPosition(new Vector3()).project(camera);
      const face = crown.getWorldDirection(new Vector3());
      return {x:(top.x+1)*innerWidth/2,y:(1-top.y)*innerHeight/2,front:Math.abs(face.z),
        shower:meteors.visible,expanded:document.querySelector('#stage').getAttribute('aria-pressed')==='true',
        cue:!document.querySelector('#music-cue').hidden, rockets:rockets.visible,
        burst:rockets.children.some(o=>o.visible && o.material.uniforms.age.value>o.material.uniforms.rise.value),
        spectrum:ribbon.children[3].visible};
    };
    const obstacles = tree.children.filter(o => o.isInstancedMesh && (o.geometry.type==='SphereGeometry' || o.geometry.type==='BoxGeometry'));
    const ray = new Raycaster();
    window.findPhoto = () => {
      for (const [index, frame] of photos.entries()) {
        const p = frame.getWorldPosition(new Vector3()).project(camera);
        const x = (p.x+1)*innerWidth/2, y = (1-p.y)*innerHeight/2;
        if (x<30 || x>innerWidth-30 || y<180 || y>innerHeight-90) continue;
        ray.setFromCamera(p,camera);
        if (ray.intersectObjects([...photos,...obstacles],false)[0]?.object===frame) return {x,y,index};
      }
    };
    window.photoScale = index => photos[index].scale.x;
    window.centered = index => {
      const p = photos[index].getWorldPosition(new Vector3()).project(camera);
      return Math.abs(p.x)<.015 && Math.abs(p.y)<.015 && photos[index].scale.x>1;
    };
    window.photosResting = () => photos.every(photo=>photo.scale.x<.84);
    const audio = document.querySelector('#soundtrack');
    window.mediaChanges = [];
    for (const type of ['play','pause']) audio.addEventListener(type,()=>mediaChanges.push(type));
    window.touchLog = [];
    for (const type of ['pointerdown','pointerup','click']) {
      document.querySelector('#music').addEventListener(type, e=>touchLog.push([type,e.pointerType,e.detail,e.isTrusted]));
    }
  });
  await attachInspector();
  const point = (id,x,y) => ({id,x,y,radiusX:6,radiusY:6,force:.55});
  const touch = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const tap = async (x,y) => { await touch('touchStart',[point(1,x,y)]); await touch('touchEnd',[]); };
  const position = selector => page.$eval(selector, el=>{
    const r=el.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};
  });
  async function verifyToggle(action, label) {
    const before = await page.evaluate(()=>({paused:soundtrack.paused,count:mediaChanges.length}));
    await action();
    try {
      await page.waitForFunction(paused => soundtrack.paused !== paused && music.getAttribute('aria-pressed') === String(paused),
        {timeout:5000},before.paused);
      if (before.paused) {
        const time = await page.evaluate(()=>soundtrack.currentTime);
        await page.waitForFunction(start=>soundtrack.currentTime>start+.12,{timeout:12000},time);
      }
      await sleep(420);
      const after = await page.evaluate(()=>({paused:soundtrack.paused, events:mediaChanges.slice()}));
      assert.equal(after.paused,!before.paused);
      assert.deepEqual(after.events.slice(before.count), [before.paused?'play':'pause']);
      console.log('PASS '+label+' → '+after.events.at(-1));
    } catch (error) {
      console.error(label,await page.evaluate(()=>({recentInput:touchLog.slice(-5),mediaChanges,ready:soundtrack.readyState})));
      throw error;
    }
  }
  const button = await position('#music');
  const frame = async name => {
    if (process.env.SCENE_REVIEW) await page.screenshot({path:path.join(process.env.SCENE_REVIEW,name+'.jpg'),quality:90});
  };
  const state = () => page.evaluate(()=>testScene());
  await frame('phone-tree');
  await tap(195,424);
  await page.waitForFunction(()=>testScene().expanded && testScene().cue);
  await sleep(1900);
  const silent = await state();
  assert.ok(!silent.rockets && !silent.spectrum && silent.cue);
  await frame('phone-guide');
  console.log('PASS muted expansion shows the cue with no fireworks or spectrum');
  await verifyToggle(()=>tap(button.x,button.y),'ordinary touch with native compatibility click');
  await page.waitForFunction(()=>testScene().burst && testScene().spectrum && !testScene().cue);
  await sleep(340);
  await frame('phone-fireworks');
  const star = await state();
  await touch('touchStart',[point(1,star.x,star.y)]);
  await page.waitForFunction(()=>testScene().shower,{timeout:4500});
  await touch('touchEnd',[]);
  await sleep(675);
  await frame('phone-wish');
  assert.ok((await state()).expanded);
  console.log('PASS actual burst, spectrum and star hold without triggering gather');
  assert.ok(await page.evaluate(()=>touchLog.some(([type,,detail,trusted])=>type==='click'&&detail>0&&trusted)),
    'standard touch also delivered a trusted click');
  await verifyToggle(()=>tap(button.x,button.y),'ordinary single tap again');
  await page.waitForFunction(()=>!testScene().rockets && !testScene().spectrum && testScene().front>.99);
  await page.focus('#stage');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!testScene().expanded && !testScene().shower);
  const initialCount = await page.evaluate(()=>mediaChanges.length);
  await touch('touchStart',[point(1,button.x,button.y)]);
  await touch('touchMove',[point(1,button.x-58,button.y+48)]);
  await touch('touchEnd',[]);
  await touch('touchStart',[point(1,button.x,button.y)]);
  await touch('touchCancel',[]);
  await sleep(450);
  assert.ok(await page.evaluate(count=>soundtrack.paused&&mediaChanges.length===count,initialCount));
  console.log('PASS dragged-out and cancelled touches leave audio unchanged');
  for(let attempt=1;attempt<=8;attempt++) {
    await page.waitForFunction(()=>photosResting() && findPhoto());
    const photo = await page.evaluate(()=>findPhoto());
    await tap(photo.x,photo.y);
    await page.waitForFunction(()=>!document.querySelector('#photo-controls').hidden);
    await page.waitForFunction(i=>centered(i),{timeout:6000},photo.index);
    const size = await page.evaluate(i=>photoScale(i),photo.index);
    await touch('touchStart',[point(1,150,410),point(2,225,410)]);
    await touch('touchMove',[point(1,129,410),point(2,245,410)]);
    await touch('touchMove',[point(1,107,410),point(2,270,410)]);
    await touch('touchEnd',[]);
    await page.waitForFunction((i,base)=>photoScale(i)>base*1.18,{timeout:6000},photo.index,size);
    await touch('touchStart',[point(1,192,402)]);
    await touch('touchMove',[point(1,193,470)]);
    await touch('touchMove',[point(1,193,552)]);
    await touch('touchEnd',[]);
    assert.ok(await page.$eval('#photo-controls',el=>el.hidden));
    const p = await position('#music');
    await verifyToggle(()=>tap(p.x,p.y),'pinch / dismiss / one touch '+attempt);
  }
  await verifyToggle(()=>page.click('#music'),'mouse click');
  await page.focus('#music');
  await verifyToggle(()=>page.keyboard.press('Enter'),'keyboard Enter');
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await sleep(400);
  await frame('landscape');
  await page.setViewport({width:375,height:667,isMobile:true,hasTouch:true});
  await sleep(400);
  await frame('small-phone');
  await page.setViewport({width:1280,height:720,hasTouch:false,isMobile:false});
  await page.waitForFunction(()=>window.rendered && window.sky && innerWidth===1280);
  await attachInspector();
  await sleep(400);
  const desktopStar = await state();
  await page.mouse.move(desktopStar.x,desktopStar.y);
  await page.mouse.down();
  await page.waitForFunction(()=>testScene().shower,{timeout:4500});
  await page.mouse.up();
  await sleep(600);
  assert.ok(!(await state()).expanded);
  await frame('desktop');
  console.log('PASS desktop star hold and release preserves tree state');
  assert.deepEqual(errors,[]);
}

run().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
  try { if(browser) await browser.close(); } finally { if(server) server.kill(); }
});
