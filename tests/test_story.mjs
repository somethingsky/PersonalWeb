import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const js=readFileSync(new URL('../experiment-scen/confession-web/assets/js/app.js',import.meta.url),'utf8');

function gestures() {
  const handlers={}, calls=[];
  const window={visualViewport:{scale:1}, addEventListener:(type,fn)=>handlers[type]=fn};
  const document={readyState:'loading', addEventListener(){}, querySelector:()=>null};
  // Bind only the app's actual event handlers. Replace downstream animations
  // inside this test VM so assertions can distinguish chapters from slides.
  const bind=`current=4;
    Story.step = delta => calls.push(['story',delta]);
    Gallery.step = delta => calls.push(['lightbox',delta]);
    go = chapter => calls.push(['chapter',chapter]);
    bind();`;
  runInNewContext(js.replace("if (d.readyState === 'loading')",bind+"\n  if (d.readyState === 'loading')"),
    {window,document,calls});
  const point=(clientX,clientY)=>({clientX,clientY});
  function swipe(area,dx,dy=1,cancel=false,multi=false) {
    const target={closest:sel=>sel==='.scene.active .scene-pad'?area!=='controls':sel===area};
    handlers.touchstart({touches:[point(160,420)],target});
    let prevented=false;
    const end=point(160+dx,420+dy);
    handlers.touchmove({touches:multi?[end,point(155,436)]:[end],cancelable:true,
                        preventDefault(){prevented=true;}});
    if(cancel) handlers.touchcancel({});
    handlers.touchend({touches:[],changedTouches:[end]});
    return prevented;
  }
  return {calls,swipe,window,document};
}

test('story image and lightbox swipes change photos, swipes elsewhere change chapters',()=>{
  const {calls,swipe,document}=gestures();
  assert.equal(swipe('.story-frame',-70),true);
  swipe('.story-frame',85);
  swipe('background',-115);
  swipe('background',80);
  document.querySelector=selector=>selector==='dialog[open]';
  swipe('background',90);
  swipe('#lightbox[open]',-75);
  assert.deepEqual(structuredClone(calls),[['story',1],['story',-1],['chapter',5],['chapter',3],['lightbox',1]]);
});

test('story ignores native scrolling, controls, short swipes, cancellations, pinch and zoomed view',()=>{
  const {calls,swipe,window}=gestures();
  assert.equal(swipe('background',53,84),false);
  assert.equal(swipe('controls',80),false);
  swipe('.story-frame',30);
  swipe('background',100,0,true);
  assert.equal(swipe('.story-frame',85,0,false,true),false);
  window.visualViewport.scale=1.6;
  assert.equal(swipe('background',-110),false);
  assert.deepEqual(calls,[]);
});
