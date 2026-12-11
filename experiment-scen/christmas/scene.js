import * as THREE from '/vendor/three/three.module.min.js';
import {createPhotos} from './photos.js';
import {createDecorations} from './decorations.js';
import {createParticleLayers} from './particles.js';
import {createOptics} from './optics.js';
import {createStar} from './star.js';
import {silence} from './music.js';
import {createFireworks} from './fireworks.js';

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

export function createScene(stage, backdrop, {onClick, sampleMusic, autoRotate, reduced}) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'default'});
  renderer.setClearColor(0x000000,0);
  const compact=matchMedia('(pointer: coarse)').matches || innerWidth<700;
  const fireworks = createFireworks(compact, backdrop.horizon);
  const optics=createOptics(renderer, fireworks.group);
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
  const photos=createPhotos(scene, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  tree.add(...scatterFields,star.model);
  scene.add(tree,...snow,new THREE.HemisphereLight(0xd5edff,0x8e739c,2));
  const light=new THREE.PointLight(0xffe2c1,60,19);
  light.position.set(1.2,4.4,4.7);
  const keyLight = new THREE.DirectionalLight(0xffe3af, 1.7);
  keyLight.position.set(-4.5, 8, 6);
  scene.add(light, keyLight);
  stage.appendChild(renderer.domElement);

  let zoom=1,yaw=0,elevation=0,target=0,amount=0,time=0,previousTime,selected=-1;
  let zoomGoal=1,yawGoal=0,elevationGoal=0,spin=0,lastDrag=0,starTurn=0;
  let backdropTime=-1, burstAge=3;
  let gathering=false, relightAge=2;
  let frameRequest=0, frameAverage=0, qualityClock=0, density=1;
  let hovering=-1, hoverTime=-Infinity;
  let mouseInside=false, lastOrnament=null;
  const pointerPosition=new THREE.Vector2();
  const mousePoint = new THREE.Vector2();
  const mouseTravel = new THREE.Vector2();
  const brushDirection = new THREE.Vector3();
  const inverseTree = new THREE.Quaternion();
  const ray = new THREE.Raycaster();
  // The persistent spiral, rather than the scattered cloud, defines the click area in both states.
  const treeArea = new THREE.Mesh(new THREE.CylinderGeometry(.65, radiusAt(0) + .72, treeHeight + 1.6, 32));
  treeArea.position.y = (treeHeight + 1.6) / 2;
  treeArea.updateMatrixWorld();
  const treeHits = [];
  const pointers=new Map();
  let moved=false;
  const resize=()=>{
    const rect=stage.getBoundingClientRect();
    // Keep finer detail on high-density displays without an unbounded GPU buffer.
    const area=Math.max(1,rect.width*rect.height);
    const pixelRatio=Math.max(1,Math.min(devicePixelRatio||1,compact?2.4:3,Math.sqrt((compact?2_400_000:6_000_000)/area)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(rect.width,rect.height,false);
    camera.aspect=rect.width/Math.max(1,rect.height);
    camera.fov=camera.aspect<.85?52:40;
    camera.updateProjectionMatrix();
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
      points.geometry.setDrawRange(0,Math.round(points.geometry.attributes.position.count*density));
    }
  }

  function draw(stamp) {
    const delta=previousTime===undefined?0:Math.min(.1,(stamp-previousTime)/1000);
    previousTime=stamp;
    adjustDensity(delta);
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
        starTurn += delta * .115;
        spin = 0;
      } else if (!pointers.size && Math.abs(spin) > .002) {
        const coast = Math.exp(-6.2 * delta);
        yawGoal += spin * (1 - coast) / 6.2;
        spin *= coast;
      }
      yaw = THREE.MathUtils.damp(yaw, yawGoal, !turning && pointers.size ? 22 : 13, delta);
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
    const canTouch = fullyOpen && !reduced.matches;
    tree.rotation.y=yaw;
    star.draw(time, settled, flash, relight, starTurn, rhythm.playing ? rhythm.pulse : 0);
    light.intensity=60+flash*55+relight*20;
    const narrow=camera.aspect<.85;
    const distance=(narrow?16.8:17.8)/zoom;
    camera.position.set(0,5.65+elevation,distance);
    camera.lookAt(0,narrow?4.86:4.22,0);
    camera.updateMatrixWorld();
    decorations.draw(time, flow, flash, relight, settled, delta, canTouch);
    decorations.drawSpectrum(time, delta, rhythm, fullyOpen);
    photos.draw(camera, time, yaw, flow, selected, hovering, delta, reduced.matches);
    const hadFireworks = fireworks.group.visible;
    fireworks.update(delta, fullyOpen, rhythm, selected >= 0);
    const skyDim = THREE.MathUtils.damp(dust.material.uniforms.skyDim.value, fireworks.group.visible ? .55 : 0, 3.8, delta);
    dust.material.uniforms.skyDim.value = haze.material.uniforms.skyDim.value = skyDim;
    if(backdropTime<0 || stamp-backdropTime>33 || hadFireworks !== fireworks.group.visible){
      backdrop.draw(time, flash, true, rhythm, fireworks.group.visible ? fireworks.bursts : null);
      backdropTime=stamp;
    }
    optics.render(scene, camera, time, rhythm);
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
  function updateHover(stamp, canTouch) {
    const movedMouse = mouseTravel.lengthSq() > .25;
    if (!mouseInside || pointers.size || (!movedMouse && stamp - hoverTime < 84)) return;
    const hit = pick();
    hovering = hit?.index ?? -1;
    stage.toggleAttribute('data-action', hovering >= 0 || (!hit && (selected >= 0 || hitsTree())));
    const ornament = canTouch ? hit?.ornament : null;
    if (ornament !== lastOrnament) {
      lastOrnament = null;
      if (ornament && movedMouse) {
        brushDirection.set(mouseTravel.x, -mouseTravel.y, 0).normalize()
          .applyQuaternion(camera.quaternion).applyQuaternion(inverseTree.copy(tree.quaternion).invert());
        decorations.brush(ornament, brushDirection);
        lastOrnament = ornament;
      }
    }
    mouseTravel.set(0, 0);
    hoverTime = stamp;
  }
  const gap=()=>{
    const [first,second]=pointers.values();
    return Math.hypot(first.x-second.x,first.y-second.y);
  };
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0 || pointers.size>=2) return;
    spin = 0;
    mouseTravel.set(0, 0);
    if(!pointers.size) moved=false;
    else {
      moved = true;
      stage.setAttribute('data-dragging', '');
    }
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY, startX:event.clientX, startY:event.clientY, stamp:event.timeStamp});
  });
  function positionPointer(event){
    const rect=stage.getBoundingClientRect();
    pointerPosition.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
  }
  stage.addEventListener('pointerleave',()=>{
    mouseInside=false;
    hovering=-1;
    lastOrnament = null;
    mouseTravel.set(0, 0);
    stage.removeAttribute('data-action');
  });
  stage.addEventListener('pointermove',event=>{
    if (event.pointerType === 'mouse') {
      if (!pointers.size && event.buttons === 0) {
        mouseTravel.x += mouseInside ? event.clientX - mousePoint.x : event.movementX || 0;
        mouseTravel.y += mouseInside ? event.clientY - mousePoint.y : event.movementY || 0;
      }
      mousePoint.set(event.clientX, event.clientY);
      mouseInside = true;
      positionPointer(event);
    }
    const pointer=pointers.get(event.pointerId);
    if(!pointer) return;
    const oldGap=pointers.size===2?gap():0;
    const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
    pointer.x=event.clientX;
    pointer.y=event.clientY;
    if (pointers.size === 2) {
      if (oldGap > 0) updateZoom(gap() / oldGap);
      spin = 0;
    } else if (moved || Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) > 6) {
      const wasMoving = moved;
      moved = true;
      if (autoRotate()) {
        pointer.stamp = event.timeStamp;
        return;
      }
      const turn = (wasMoving ? dx : pointer.x - pointer.startX) * .0085;
      const lift = wasMoving ? dy : pointer.y - pointer.startY;
      const elapsed = THREE.MathUtils.clamp((event.timeStamp - pointer.stamp) / 1000, .008, .08);
      lastDrag = event.timeStamp;
      stage.setAttribute('data-dragging', '');
      yawGoal += turn;
      elevationGoal = THREE.MathUtils.clamp(elevationGoal - lift * .023, -2, 3);
      const impliedSpin = THREE.MathUtils.clamp(turn / elapsed, -4.2, 4.2);
      spin = THREE.MathUtils.lerp(spin, impliedSpin, .50);
    }
    pointer.stamp = event.timeStamp;
  });
  stage.addEventListener('pointerup',event=>{
    const pointer = pointers.get(event.pointerId);
    if (!pointer || !pointers.delete(event.pointerId) || pointers.size) return;
    stage.removeAttribute('data-dragging');
    if (event.timeStamp - lastDrag > 95) spin = 0;
    if (moved || Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 6) return;
    positionPointer(event);
    const hit = pick();
    if (hit?.index !== undefined) onClick(hit.index);
    else if (!hit) onClick(-1, hitsTree());
  });
  function cancelPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    spin = 0;
    if (!pointers.size) stage.removeAttribute('data-dragging');
  }
  stage.addEventListener('lostpointercapture', cancelPointer);
  stage.addEventListener('pointercancel', cancelPointer);
  stage.addEventListener('wheel',event=>{
    event.preventDefault();
    updateZoom(Math.exp(-event.deltaY*.001));
  },{passive:false});
  function syncVisibility() {
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest=0;
    previousTime=undefined;
    if (!document.hidden) frameRequest=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',syncVisibility);
  syncVisibility();
  return {
    photoCount:photos.count,
    photoName:photos.name,
    rotate(horizontal, vertical) {
      if (autoRotate()) return;
      spin = 0;
      yawGoal += horizontal * .21;
      elevationGoal = THREE.MathUtils.clamp(elevationGoal + vertical * .38, -2, 3);
    },
    setState(expanded, index) {
      if(expanded && target===0) {
        burstAge=0;
        relightAge=2;
        gathering=false;
      } else if(!expanded && target===1) gathering=amount>.08;
      target = expanded ? 1 : 0;
      selected = index;
    },
  };
}
