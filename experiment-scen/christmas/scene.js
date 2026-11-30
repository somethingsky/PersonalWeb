import * as THREE from '/vendor/three/three.module.min.js';
import {createPhotos} from './photos.js';
import {createDecorations} from './decorations.js';
import {createParticleLayers} from './particles.js';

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

function createStar() {
  const outline=new THREE.Shape();
  for(let index=0;index<10;index++){
    const angle=Math.PI/2+index*Math.PI/5;
    const radius=index%2 ? .24 : .53;
    if(index===0) outline.moveTo(Math.cos(angle)*radius,Math.sin(angle)*radius);
    else outline.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius);
  }
  const model=new THREE.Mesh(new THREE.ShapeGeometry(outline),new THREE.MeshBasicMaterial({color:0xffe9bb,side:THREE.DoubleSide}));
  model.position.y=8.62;
  const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),color:0xffc880,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  glow.scale.setScalar(2.3);
  model.add(glow);
  return {model, glow};
}

export function createScene(stage, backdrop, onClick) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(40,1,.1,60);
  const compact=matchMedia('(pointer: coarse)').matches || innerWidth<700;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const tree=new THREE.Group();
  const {tree:foliage, dust, haze, snow}=createParticleLayers(compact,radiusAt,baseY,treeHeight);
  const fields=[foliage,dust,haze,...snow];
  const star=createStar();
  const decorations=createDecorations(tree, compact, radiusAt, baseY, treeHeight, glowTexture());
  const photos=createPhotos(scene, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  tree.add(foliage,dust,haze,star.model);
  scene.add(tree,...snow,new THREE.HemisphereLight(0xd5edff,0x8e739c,2));
  const light=new THREE.PointLight(0xffe2c1,60,19);
  light.position.set(1.2,4.4,4.7);
  scene.add(light);
  stage.appendChild(renderer.domElement);

  let zoom=1,yaw=0,elevation=0,target=0,amount=0,time=0,previousTime=0,selected=-1;
  let backdropTime=-1, burstAge=3;
  let hovering=-1;
  let mouseInside=false;
  const pointerPosition=new THREE.Vector2();
  const pointers=new Map();
  let moved=false;
  const resize=()=>{
    const rect=stage.getBoundingClientRect();
    // Keep finer detail on high-density displays without an unbounded GPU buffer.
    const area=Math.max(1,rect.width*rect.height);
    const pixelRatio=Math.max(1,Math.min(devicePixelRatio||1,3,Math.sqrt(6_000_000/area)));
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(rect.width,rect.height,false);
    camera.aspect=rect.width/Math.max(1,rect.height);
    camera.fov=camera.aspect<.85?52:40;
    camera.updateProjectionMatrix();
    for(const points of fields) points.material.uniforms.pixels.value=renderer.getPixelRatio();
    backdrop.resize();
    backdropTime=-1;
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  function draw(stamp) {
    const delta=Math.min(.1,(stamp-previousTime)/1000);
    previousTime=stamp;
    if(!reduced.matches) time+=delta;
    const direction=Math.sign(target-amount);
    amount=reduced.matches?target:amount+direction*Math.min(Math.abs(target-amount),delta/(target?1.36:1.6));
    burstAge+=delta;
    const flash=reduced.matches?0:Math.sin(Math.min(1,burstAge/.68)*Math.PI)*Math.exp(-burstAge*2.2);
    for(const points of [foliage,dust,haze]) {
      points.material.uniforms.morph.value=amount;
      points.material.uniforms.flash.value=flash;
    }
    for(const points of fields) points.material.uniforms.time.value=time;
    const flow=THREE.MathUtils.smoothstep(amount,0,1);
    tree.rotation.y=yaw+time*.11;
    star.model.rotation.y=-tree.rotation.y+.11*Math.sin(time*.92);
    star.model.scale.setScalar(1+.039*Math.sin(time*1.7)+flash*.17);
    star.glow.scale.setScalar(2.35+.48*Math.sin(time*1.32)+flash);
    light.intensity=60+flash*55;
    const narrow=camera.aspect<.85;
    const distance=(narrow?16.8:17.8)/zoom;
    camera.position.set(0,5.65+elevation,distance);
    camera.lookAt(0,narrow?4.86:4.22,0);
    camera.updateMatrixWorld();
    decorations.draw(time, flow, flash);
    photos.draw(camera, time, yaw, flow, selected, hovering, delta, reduced.matches);
    if(mouseInside && !pointers.size) {
      hovering=photos.pick(pointerPosition,camera);
      stage.style.cursor=hovering>=0?'pointer':'';
    }
    if(backdropTime<0 || stamp-backdropTime>33){
      backdrop.draw(time,flash);
      backdropTime=stamp;
    }
    renderer.render(scene,camera);

    requestAnimationFrame(draw);
  }

  const updateZoom=factor=>{zoom=THREE.MathUtils.clamp(zoom*factor,.75,1.48)};
  const gap=()=>{
    const [first,second]=pointers.values();
    return Math.hypot(first.x-second.x,first.y-second.y);
  };
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0 || pointers.size>=2) return;
    if(!pointers.size) moved=false;
    else moved=true;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY});
  });
  function positionPointer(event){
    const rect=stage.getBoundingClientRect();
    pointerPosition.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
  }
  stage.addEventListener('pointerleave',()=>{
    mouseInside=false;
    hovering=-1;
    stage.style.cursor='';
  });
  stage.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse') {
      mouseInside=true;
      positionPointer(event);
    }
    const pointer=pointers.get(event.pointerId);
    if(!pointer) return;
    const oldGap=pointers.size===2?gap():0;
    const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
    pointer.x=event.clientX;
    pointer.y=event.clientY;
    if(oldGap>0) updateZoom(gap()/oldGap);
    else if(moved || Math.hypot(pointer.x-pointer.startX,pointer.y-pointer.startY)>6){
      moved=true;
      yaw+=dx*.012;
      elevation=THREE.MathUtils.clamp(elevation-dy*.025,-2,3);
    }
  });
  stage.addEventListener('pointerup',event=>{
    if (!pointers.delete(event.pointerId) || pointers.size || moved) return;
    positionPointer(event);
    onClick(photos.pick(pointerPosition,camera));
  });
  stage.addEventListener('lostpointercapture',event=>pointers.delete(event.pointerId));
  stage.addEventListener('pointercancel',event=>pointers.delete(event.pointerId));
  stage.addEventListener('wheel',event=>{
    event.preventDefault();
    updateZoom(Math.exp(-event.deltaY*.001));
  },{passive:false});
  requestAnimationFrame(draw);
  return {
    photoCount:photos.count,
    photoName:photos.name,
    setState(expanded, index) {
      if(expanded && target===0) burstAge=0;
      target = expanded ? 1 : 0;
      selected = index;
    },
  };
}
