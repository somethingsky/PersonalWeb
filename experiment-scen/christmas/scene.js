import {skyWriting} from './dedication.js';
import {flight} from './flight.js';
import * as THREE from '/vendor/three/three.module.min.js';
import {createPhotos} from './photos.js';
import {createDecorations} from './decorations.js';
import {createParticleLayers} from './particles.js';
import {createOptics} from './optics.js';
import {createStar} from './star.js';
import {silence} from './music.js';
import {createFireworks} from './fireworks.js';
import {createMeteors} from './meteors.js';
import {bindGestures} from './gestures.js';

const radiusAt = height => 3.35 * Math.pow(1 - height, 1.06) + .07;
const baseY = .35;
const treeHeight = 7.8;

function glowTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,1,64,64,64);
  gradient.addColorStop(0,'rgba(255,255,255,.8)');
  gradient.addColorStop(.26,'rgba(255,255,255,.2)');
  gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(canvas);
}

export function createScene(stage, backdrop, {onClick, sampleMusic, autoRotate, reduced, starCue, advanceOpening}) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'default'});
  renderer.setClearColor(0x000000,0);
  const compact=matchMedia('(pointer: coarse)').matches || innerWidth<700;
  const fireworks = createFireworks(compact, backdrop.horizon);
  const meteors = createMeteors(compact);
  const optics=createOptics(renderer, fireworks.group, meteors.field, compact);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(40,1,.1,60);
  const tree=new THREE.Group();
  const {tree:foliage, lights, dust, haze, snow, garland}=createParticleLayers(compact,radiusAt,baseY,treeHeight);
  const scatterFields=[foliage,lights,dust,haze];
  const fields=[...scatterFields,garland,...snow];
  const adaptiveFields=[foliage,dust,haze];
  const glow=glowTexture();
  const star=createStar(glow);
  const decorations=createDecorations(tree, compact, radiusAt, baseY, treeHeight, glow, garland);
  // Reuse the live light positions in a compressed, rippling ice reflection.
  const ice=new THREE.Points(lights.geometry,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{clock:{value:0},opacity:{value:0}},
    vertexShader:`
      uniform float clock;
      attribute vec3 tint;
      varying vec3 shade;
      void main(){
        vec3 p=position;
        p.x+=.052*sin(p.y*43.+clock*1.8);
        p.y=-.18*p.y;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(280./max(1.,-eye.z),4.,36.);
        shade=tint*(.75+.25*sin(clock*1.7+position.y*17.));
      }`,
    fragmentShader:`
      uniform float opacity;
      varying vec3 shade;
      void main(){
        vec2 q=(gl_PointCoord-.5)*vec2(2.,6.);
        gl_FragColor=vec4(shade,opacity*exp(-dot(q,q)*2.));
      }`
  }));
  ice.frustumCulled=false;
  scene.add(ice);
  const photos=createPhotos(scene, Math.min(8, renderer.capabilities.getMaxAnisotropy()), compact);
  tree.add(...scatterFields,star.model);
  scene.add(tree,...snow,new THREE.HemisphereLight(0xd5edff,0x8e739c,2));
  const light=new THREE.PointLight(0xffe2c1,60,19);
  light.position.set(1.2,4.4,4.7);
  const keyLight = new THREE.DirectionalLight(0xffe3af, 1.7);
  keyLight.position.set(-4.5, 8, 6);
  scene.add(light, keyLight);
  stage.appendChild(renderer.domElement);

  let zoom=1,yaw=0,elevation=0,target=0,amount=0,time=0,previousTime,selected=-1;
  let cameraDistance = 17.8;
  let zoomGoal=1,yawGoal=0,elevationGoal=0,spin=0,lastDrag=0;
  let backdropTime=-1, burstAge=3;
  let gathering=false, relightAge=4;
  let frameRequest=0, frameAverage=0, qualityClock=0, density=1;
  let hovering=-1, hoverTime=-Infinity;
  let pressedPhoto = -1;
  let mouseInside=false, lastOrnament=null;
  const pointerPosition=new THREE.Vector2();
  const mousePoint = new THREE.Vector2();
  const topPoint = new THREE.Vector3();
  let viewHeight = 1;
  const mouseTravel = new THREE.Vector2();
  const brushDirection = new THREE.Vector3();
  const inverseTree = new THREE.Quaternion();
  const ray = new THREE.Raycaster();
  // The persistent spiral, rather than the scattered cloud, defines the click area in both states.
  const treeArea = new THREE.Mesh(new THREE.CylinderGeometry(.65, radiusAt(0) + .72, treeHeight + 1.6, 32));
  treeArea.position.y = (treeHeight + 1.6) / 2;
  treeArea.updateMatrixWorld();
  const treeHits = [];
  const photoProbe = new THREE.Vector2();
  const fingerOffsets = [[1,0], [-1,0], [0,1], [0,-1], [.71,.71], [-.71,.71], [.71,-.71], [-.71,-.71]];
  const resize=()=>{
    const rect=stage.getBoundingClientRect();
    // Keep finer detail on high-density displays without an unbounded GPU buffer.
    const area=Math.max(1,rect.width*rect.height);
    viewHeight = Math.max(1, rect.height);
    const pixelRatio=Math.max(1,Math.min(devicePixelRatio||1,compact?2.4:3,Math.sqrt((compact?2_400_000:6_000_000)/area)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(rect.width,rect.height,false);
    camera.aspect=Math.max(1,rect.width)/Math.max(1,rect.height);
    camera.fov=camera.aspect<.85?52:40;
    camera.updateProjectionMatrix();
    // Leave room for the base ring in tall portrait viewports, before applying user zoom.
    cameraDistance = camera.aspect < .85
      ? Math.max(16.8, 4.12 * camera.projectionMatrix.elements[0])
      : 17.8;
    optics.resize(rect.width,rect.height,compact || camera.aspect<.85);
    for(const points of fields) points.material.uniforms.pixels.value=renderer.getPixelRatio();
    backdrop.resize();
    fireworks.resize(Math.max(1, rect.width), Math.max(1, rect.height));
    backdropTime=-1;
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  function adjustDensity(delta) {
    if (delta <= 0 || reduced.matches) return;
    frameAverage = frameAverage ? THREE.MathUtils.lerp(frameAverage,delta,.035) : delta;
    qualityClock += delta;
    if (qualityClock < 2) return;
    qualityClock = 0;
    const next=THREE.MathUtils.clamp(density+(frameAverage>.044 ? -.12 : frameAverage<.024 ? .08 : 0),.64,1);
    if (next === density) return;
    density=next;
    for (const points of adaptiveFields) {
      const weight = compact ? (points === foliage ? .75 : 1.2) : 1;
      const fraction = 1 - (1 - density) * weight;
      points.geometry.setDrawRange(0,Math.round(points.geometry.attributes.position.count*fraction));
    }
  }

  let opening=null;
  let dedicationName='', firstShow=0;
  function writeSky(label) {
    if(!document.querySelector('.sky-writing')) skyWriting(label);
  }
  let waiting=Boolean(document.querySelector('#arrival'));
  function draw(stamp) {
    if (waiting) return;
    const delta=previousTime===undefined?0:Math.min(.1,(stamp-previousTime)/1000);
    previousTime=stamp;
    adjustDensity(delta);
    if (!opening) advanceOpening?.(delta);
    const turning = autoRotate();
    if (reduced.matches) {
      yaw = yawGoal;
      elevation = elevationGoal;
      zoom = zoomGoal;
      spin = 0;
    } else {
      time += delta;
      if (turning) {
        yawGoal += delta * .19;
        spin = 0;
      } else if (!gestures.active && Math.abs(spin) > .002) {
        const coast = Math.exp(-6.2 * delta);
        yawGoal += spin * (1 - coast) / 6.2;
        spin *= coast;
      }
      yaw = THREE.MathUtils.damp(yaw, yawGoal, !turning && gestures.active ? 22 : 13, delta);
      elevation = THREE.MathUtils.damp(elevation, elevationGoal, 13, delta);
      zoom = THREE.MathUtils.damp(zoom, zoomGoal, 14, delta);
    }
    const direction=Math.sign(target-amount);
    const duration=target?1.52:1.85;
    amount=reduced.matches?target:amount+direction*Math.min(Math.abs(target-amount),delta/duration);
    if (gathering && amount<.08) {
      relightAge=0;
      gathering=false;
    }
    burstAge+=delta;
    relightAge+=delta;
    const flash=reduced.matches?0:Math.sin(Math.min(1,burstAge/.68)*Math.PI)*Math.exp(-burstAge*2.2);
    const relight=reduced.matches?0:Math.sin(Math.min(1,relightAge/.82)*Math.PI)*Math.exp(-relightAge*1.4);
    const settled=1-THREE.MathUtils.smoothstep(amount,0,.36);
    const spread=THREE.MathUtils.clamp(camera.aspect/.98,.44,1.72)/Math.sqrt(zoom);
    const rhythm = reduced.matches ? silence : sampleMusic(delta);
    for(const points of scatterFields) {
      points.material.uniforms.morph.value=amount;
      points.material.uniforms.flash.value=flash;
      points.material.uniforms.viewportSpread.value=spread;
      points.material.uniforms.relight.value=relight;
    }
    garland.material.uniforms.relight.value=relight;
    garland.material.uniforms.musicPulse.value = rhythm.pulse;
    for(const points of fields) points.material.uniforms.time.value=time;
    const flow=THREE.MathUtils.smoothstep(amount,0,1);
    const fullyOpen = target === 1 && amount === 1;
    const canTouch = fullyOpen && selected < 0 && !reduced.matches;
    tree.rotation.y=yaw;
    star.draw(time, settled, flash, relight, yaw, rhythm.playing ? rhythm.pulse : 0,
      delta, turning && !gathering, reduced.matches ? 4 : relightAge);
    light.intensity=60+flash*55+relight*20;
    const narrow=camera.aspect<.85;
    const distance=cameraDistance/zoom;
    camera.position.set(0,5.65+elevation,distance);
    camera.lookAt(0,narrow?4.86:4.22,0);
    camera.updateMatrixWorld();
    tree.updateWorldMatrix(true, false);
    gestures.advance(delta);
    meteors.update(delta, camera.aspect, renderer.getPixelRatio(), reduced.matches);
    photos.draw(camera, time, yaw, flow, selected, pressedPhoto >= 0 ? pressedPhoto : hovering, delta, reduced.matches);
    decorations.draw(time, flow, flash, relight, settled, delta, canTouch, camera, photos.sightlines, star.model.position, reduced.matches ? 4 : relightAge);
    decorations.drawSpectrum(time, delta, rhythm, fullyOpen);
    const hadFireworks = fireworks.group.visible;
    fireworks.update(delta, fullyOpen, rhythm, selected >= 0, opening?.ceremony);
    if(firstShow>0 && fullyOpen && rhythm.playing && selected<0){
      firstShow-=delta;
      if(firstShow<=0) writeSky('圣诞快乐');
    }
    const skyDim = THREE.MathUtils.damp(dust.material.uniforms.skyDim.value, fireworks.group.visible ? .55 : 0, 3.8, delta);
    dust.material.uniforms.skyDim.value = haze.material.uniforms.skyDim.value = skyDim;
    const backdropInterval = compact ? (density < .80 ? 50 : 40) : 33;
    if(backdropTime<0 || stamp-backdropTime>backdropInterval || hadFireworks !== fireworks.group.visible){
      backdrop.draw(time, flash, true, rhythm, fireworks.group.visible ? fireworks.bursts : null);
      backdropTime=stamp;
    }
    if (opening) {
      if (opening(delta,camera,distance,narrow)) opening=null;
      camera.updateMatrixWorld();
    }
    ice.rotation.y=yaw;
    ice.material.uniforms.clock.value=time;
    ice.material.uniforms.opacity.value=.26*settled*(opening?THREE.MathUtils.smoothstep(opening.ceremony,15,17.6):1);
    optics.render(scene, camera, time, rhythm, photos.focus);
    updateHover(stamp, canTouch);
    frameRequest=requestAnimationFrame(draw);
  }

  const updateZoom = factor => { zoomGoal = THREE.MathUtils.clamp(zoomGoal * factor, .75, 1.48); };
  function pick() {
    ray.setFromCamera(pointerPosition, camera);
    const photo = photos.pick(ray);
    const ornament = decorations.pick(ray);
    return photo && (!ornament || photo.distance < ornament.distance) ? photo : ornament;
  }
  function hitsTree() {
    treeHits.length = 0;
    ray.intersectObject(treeArea, false, treeHits);
    return treeHits.length > 0;
  }
  function brush(ornament, dx, dy, strength = 1) {
    brushDirection.set(dx, -dy, 0).normalize()
      .applyQuaternion(camera.quaternion).applyQuaternion(inverseTree.copy(tree.quaternion).invert());
    decorations.brush(ornament, brushDirection, strength);
  }
  function updateHover(stamp, canTouch) {
    const movedMouse = mouseTravel.lengthSq() > .25;
    if (!mouseInside || gestures.active || (!movedMouse && stamp - hoverTime < 84)) return;
    const hit = pick();
    hovering = hit?.index ?? -1;
    stage.toggleAttribute('data-action', hovering >= 0 || (!hit && (selected >= 0 || hitsTree())));
    const ornament = canTouch ? hit?.ornament : null;
    if (ornament !== lastOrnament) {
      lastOrnament = null;
      if (ornament && movedMouse) {
        brush(ornament, mouseTravel.x, mouseTravel.y);
        lastOrnament = ornament;
      }
    }
    mouseTravel.set(0, 0);
    hoverTime = stamp;
  }
  function positionPointer(x, y, rect) {
    pointerPosition.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
  }
  function targetAt(contact, rect) {
    positionPointer(contact.x, contact.y, rect);
    const hit = pick();
    if (hit) return hit;
    const nearTree = hitsTree();
    if (contact.touch) {
      // Only widen a photo hit after a direct test of all visible targets.
      let photo;
      for (const [x,y] of fingerOffsets) {
        photoProbe.set(pointerPosition.x + x * 2 * contact.radius / rect.width,
          pointerPosition.y + y * 2 * contact.radius / rect.height);
        ray.setFromCamera(photoProbe, camera);
        const candidate = photos.pick(ray);
        if (candidate && (!photo || candidate.distance < photo.distance)) photo = candidate;
      }
      if (photo) return photo;
    }
    return {nearTree};
  }
  stage.addEventListener('pointerleave',()=>{
    mouseInside=false;
    hovering=-1;
    lastOrnament = null;
    mouseTravel.set(0, 0);
    stage.removeAttribute('data-action');
  });
  stage.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    if (!gestures.active && event.buttons === 0) {
      mouseTravel.x += mouseInside ? event.clientX - mousePoint.x : event.movementX || 0;
      mouseTravel.y += mouseInside ? event.clientY - mousePoint.y : event.movementY || 0;
    }
    mousePoint.set(event.clientX, event.clientY);
    mouseInside = true;
    positionPointer(event.clientX, event.clientY, stage.getBoundingClientRect());
  });
  const canBrush = () => target === 1 && amount === 1 && selected < 0 && !reduced.matches;
  function nearStar(contact, rect) {
    if (selected >= 0 || reduced.matches) return false;
    topPoint.copy(star.model.position).applyMatrix4(camera.matrixWorldInverse);
    const radius = Math.max(contact.touch ? 24 : 15, .79 * viewHeight * camera.projectionMatrix.elements[5] / (-2 * topPoint.z));
    topPoint.applyMatrix4(camera.projectionMatrix);
    const x = rect.left + (1+topPoint.x)*rect.width/2;
    const y = rect.top + (1-topPoint.y)*rect.height/2;
    return Math.hypot(contact.x-x,contact.y-y) <= radius;
  }
  stage.addEventListener('contextmenu', event => {
    if (nearStar({x:event.clientX,y:event.clientY,touch:true}, stage.getBoundingClientRect())) event.preventDefault();
  });
  const gestures = bindGestures(stage, {
    hold() {
      if (selected < 0 && !reduced.matches) {
        meteors.start();
        if(dedicationName) writeSky(dedicationName);
      }
    },
    begin(contact) {
      spin = 0;
      mouseTravel.set(0, 0);
      const rect = stage.getBoundingClientRect();
      if (nearStar(contact,rect)) return {mode:'orbit', rect, star:true, hit:{nearTree:true}};
      if (selected >= 0) return {mode: 'photo', rect, hit: targetAt(contact, rect), index: selected, axis: ''};
      if (!contact.touch) return {mode: 'orbit', rect};
      mouseInside = false;
      hovering = -1;
      lastOrnament = null;
      stage.removeAttribute('data-action');
      const hit = targetAt(contact, rect);
      pressedPhoto = hit.index ?? -1;
      if (canBrush() && hit.index === undefined) {
        const {x,y,radius} = contact;
        const ornament = hit.ornament ?? decorations.nearStroke(camera, rect, x, y, x, y, radius);
        if (ornament || autoRotate()) return {mode: 'brush', rect, hit, first: ornament, last: null};
      }
      return {mode: 'orbit', rect, hit};
    },
    tap(contact) {
      const hit = contact.action.hit ?? targetAt(contact, contact.action.rect);
      if (hit.index !== undefined) onClick(hit.index);
      else if (!hit.ornament) onClick(-1, hit.nearTree);
    },
    drag(contact, dx, dy, elapsed) {
      const {action, x, y} = contact;
      const {rect} = action;
      pressedPhoto = -1;
      if (action.mode === 'photo') {
        if (action.index !== selected) return;
        const sx = x - contact.startX, sy = y - contact.startY;
        if (!action.axis) {
          if (Math.abs(sx) > Math.abs(sy) * 1.2) action.axis = 'x';
          else if (Math.abs(sy) > Math.abs(sx) * 1.2) action.axis = 'y';
        }
        photos.slide(action.axis === 'x' ? sx / rect.width : 0, action.axis === 'y' ? Math.max(0, sy) / rect.height : 0);
        return;
      }
      if (action.mode === 'brush') {
        if (canBrush()) {
          const ornament = action.first ?? decorations.nearStroke(camera, rect, x-dx, y-dy, x, y, contact.radius);
          if (ornament && ornament !== action.last) {
            const speed = Math.hypot(dx, dy) / elapsed;
            brush(ornament, dx, dy, THREE.MathUtils.clamp(.65 + speed * .00085, .7, 1.35));
          }
          action.first = null;
          action.last = ornament;
        }
        return;
      }
      if (autoRotate()) return;
      const turn = dx * (contact.touch ? 3.5 / Math.max(320, Math.min(rect.width, rect.height)) : .0085);
      const lift = dy * (contact.touch ? 8 / Math.max(360, rect.height) : .023);
      lastDrag = contact.stamp;
      yawGoal += turn;
      elevationGoal = THREE.MathUtils.clamp(elevationGoal - lift, -2, 3);
      const impliedSpin = THREE.MathUtils.clamp(turn / elapsed, -4.2, 4.2);
      spin = THREE.MathUtils.damp(spin, impliedSpin, 25, elapsed);
    },
    end(contact, cancelled) {
      pressedPhoto = -1;
      if (cancelled || contact.stamp - lastDrag > 95) spin = 0;
      const {mode, index, axis, rect} = contact.action;
      if (mode !== 'photo' || index !== selected) return;
      photos.slide(0, 0);
      if (cancelled || !contact.dragged) return;
      const dx = contact.x - contact.startX, dy = contact.y - contact.startY;
      if (axis === 'x' && Math.abs(dx) >= THREE.MathUtils.clamp(rect.width * .12, 36, 74)) {
        onClick((selected - Math.sign(dx) + photos.count) % photos.count);
      } else if (axis === 'y' && dy >= THREE.MathUtils.clamp(rect.height * .11, 58, 108)) onClick(-1);
    },
    beginPinch() {
      spin = 0;
      return {index: selected, zoom: selected >= 0 ? photos.zoom : zoomGoal};
    },
    pinch(anchor, scale) {
      if (selected !== anchor.index) return;
      if (selected >= 0) photos.setZoom(anchor.zoom * scale);
      else zoomGoal = THREE.MathUtils.clamp(anchor.zoom * scale, .75, 1.48);
    },
  });
  stage.addEventListener('wheel',event=>{
    event.preventDefault();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewHeight : 1;
    const factor = Math.exp(-event.deltaY * units * .0013);
    if (selected >= 0) photos.setZoom(photos.zoom * factor);
    else updateZoom(factor);
  },{passive:false});
  function syncVisibility() {
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest=0;
    previousTime=undefined;
    if (document.hidden) gestures.cancel();
    else frameRequest=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',syncVisibility);
  syncVisibility();
  return {
    begin(pictures,onFinish) {
      dedicationName=document.querySelector('#salutation bdi').textContent.replace(/，$/,'');
      firstShow=3.1;
      photos.personalize(pictures);
      opening=flight({tree,decorations,star,fields,snow,garland,photos,glow,optics,reduced,stage,onFinish,starCue});
      waiting=false;
      syncVisibility();
    },
    photoCount:photos.count,
    photoName:photos.name,
    zoomPhoto(factor) { if (selected >= 0) photos.setZoom(photos.zoom * factor); },
    rotate(horizontal, vertical) {
      if (autoRotate()) return;
      spin = 0;
      yawGoal += horizontal * .21;
      elevationGoal = THREE.MathUtils.clamp(elevationGoal + vertical * .38, -2, 3);
    },
    setState(expanded, index) {
      if(expanded && target===0) {
        burstAge=0;
        relightAge=4;
        gathering=false;
      } else if(!expanded && target===1) gathering=amount>.08;
      target = expanded ? 1 : 0;
      selected = index;
    },
  };
}
