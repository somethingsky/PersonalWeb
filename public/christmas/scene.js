import * as THREE from './vendor/three.module.min.js';
import {createPhotos} from './photos.js';
import {createDecorations} from './decorations.js';

const tau = 2 * Math.PI;
const color = value => new THREE.Color(value);
const radiusAt = height => 3.35 * Math.pow(1 - height, 1.06) + .07;
const baseY = .35;
const treeHeight = 7.8;

function particleField(positions, spread, colors, sizes, phases) {
  const geometry = new THREE.BufferGeometry();
  function attribute(name, array, size) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(array,size));
  }
  attribute('position',positions,3);
  attribute('destination',spread,3);
  attribute('tint',colors,3);
  attribute('diameter',sizes,1);
  attribute('phase',phases,1);
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0}, morph:{value:0}, pixels:{value:1}, fall:{value:0}, haze:{value:0}},
    vertexShader:`
      attribute vec3 destination;
      attribute vec3 tint;
      attribute float diameter;
      attribute float phase;
      uniform float time, morph, pixels, fall, haze;
      varying vec3 hue;
      varying float glow;
      void main() {
        vec3 p = mix(position,destination,morph);
        p += morph * vec3(sin(time*.7+phase),cos(time*.61+phase),sin(time*.55+phase))*.19;
        if (fall > .5) {
          p.y = mod(p.y - time*(.45+.12*sin(phase)),13.) - .4;
          p.x += .16*sin(time+phase);
        }
        vec4 mv = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(diameter * pixels * 19. / -mv.z, 1., 44.);
        glow = .73+.27*sin(time*(1.2+diameter*.1)+phase);
        glow *= mix(1., .077+.14*morph, haze);
        hue = tint;
      }`,
    fragmentShader:`
      varying vec3 hue;
      varying float glow;
      void main() {
        float r = length(gl_PointCoord-.5)*2.;
        float core = exp(-12.*r*r);
        float halo = exp(-3.8*r*r)*(1.-smoothstep(.7,1.,r));
        gl_FragColor = vec4(hue,glow * (.83*core+.34*halo));
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry,material);
  points.frustumCulled = false;
  return points;
}

function createParticles(compact) {
  const positions=[], destinations=[], colors=[], sizes=[], phases=[];
  let seed=45194;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const needles=['#2265ac','#4ba7dc','#7bddf9','#a9edff','#f1d2a1'].map(color);
  const ornaments=['#ff4b67','#ffca71','#58deff','#a59dff','#81ffbf','#fff'].map(color);
  function add(x,y,z,tint,size,dispersion) {
    const angle=random()*tau;
    const radius=(1+4*Math.sqrt(random()))*dispersion;
    positions.push(x,y,z);
    destinations.push(x*.65+Math.cos(angle)*radius,y+(random()-.5)*4*dispersion,z*.65+Math.sin(angle)*radius);
    colors.push(tint.r,tint.g,tint.b);
    sizes.push(size);
    phases.push(random()*tau);
  }
  const count=compact?6200:12400;
  for(let index=0;index<count;index++){
    const level=index%17;
    const height=(level+random()*.82)/17;
    const branch=index%13;
    const angle=branch*tau/13+level*2.4+(random()-.5)*(.20+.67*random());
    const radius=radiusAt(height)*Math.pow(random(),.48);
    const tint=needles[Math.floor(Math.pow(random(),1.6)*needles.length)];
    add(Math.cos(angle)*radius,baseY+treeHeight*height-.24*radius/3.35,Math.sin(angle)*radius,tint,1.3+random()*2.5,1);
  }
  for(let index=0;index<(compact?410:760);index++){
    const height=random()*.97, angle=random()*tau, radius=radiusAt(height)+.14;
    add(Math.cos(angle)*radius,baseY+treeHeight*height,Math.sin(angle)*radius,ornaments[index%ornaments.length],3.2+random()*7,.58);
  }
  return particleField(positions,destinations,colors,sizes,phases);
}

function createHalo(compact) {
  const positions=[], spread=[], colors=[], sizes=[], phases=[];
  const palette=[color('#298aff'),color('#7cf8ff'),color('#cdc5ff'),color('#ffc98b')];
  for (let index=0;index<(compact?390:860);index++) {
    const phase=index*2.39996;
    const height=Math.random();
    const ring=radiusAt(height)+Math.random()*.45;
    const radius=2+Math.pow(Math.random(),.55)*(compact?4:6);
    positions.push(Math.cos(phase)*ring,.27+height*treeHeight,Math.sin(phase)*ring);
    spread.push(Math.cos(phase)*radius,.12+height*9.5,Math.sin(phase)*radius*.72);
    const tint=palette[index%palette.length];
    colors.push(tint.r,tint.g,tint.b);
    sizes.push(9+Math.random()*22);
    phases.push(phase%tau);
  }
  const halo=particleField(positions,spread,colors,sizes,phases);
  halo.material.uniforms.haze.value=1;
  return halo;
}

function createSnow(compact) {
  const positions=[], colors=[], sizes=[], phases=[];
  const tint=color('#b5e4ff');
  for(let i=0;i<(compact?190:460);i++){
    positions.push((Math.random()-.5)*28,Math.random()*13,(Math.random()-.5)*17);
    colors.push(tint.r,tint.g,tint.b);
    sizes.push(1+Math.pow(Math.random(),3)*5);
    phases.push(Math.random()*tau);
  }
  const snow=particleField(positions,positions,colors,sizes,phases);
  snow.material.uniforms.fall.value=1;
  return snow;
}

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
  return model;
}

export function createScene(stage, backdrop, onClick) {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(40,1,.1,60);
  const compact=matchMedia('(pointer: coarse)').matches || innerWidth<700;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const tree=new THREE.Group();
  const particles=createParticles(compact), halo=createHalo(compact), snow=createSnow(compact), star=createStar();
  const fields=[particles,halo,snow];
  const decorations=createDecorations(tree, compact, radiusAt, baseY, treeHeight, glowTexture());
  const photos=createPhotos(scene);
  tree.add(particles,halo,star);
  scene.add(tree,snow,new THREE.HemisphereLight(0xd5edff,0x8e739c,2));
  const light=new THREE.PointLight(0xffe2c1,60,19);
  light.position.set(1.2,4.4,4.7);
  scene.add(light);
  stage.appendChild(renderer.domElement);

  let zoom=1,yaw=0,elevation=0,target=0,amount=0,time=0,previousTime=0,selected=-1;
  let backdropTime=-1;
  const pointerPosition=new THREE.Vector2();
  const pointers=new Map();
  let moved=false;
  const resize=()=>{
    const rect=stage.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(devicePixelRatio,compact?1.35:1.7));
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
    const delta=Math.min(.05,(stamp-previousTime)/1000);
    previousTime=stamp;
    if(!reduced.matches) time+=delta;
    amount=reduced.matches?target:THREE.MathUtils.damp(amount,target,target?4.4:3.8,delta);
    particles.material.uniforms.morph.value=amount;
    halo.material.uniforms.morph.value=amount;
    for(const points of fields) points.material.uniforms.time.value=time;
    tree.rotation.y=yaw+time*.11;
    star.rotation.y=-tree.rotation.y;
    const narrow=camera.aspect<.85;
    const distance=(narrow?16.8:17.8)/zoom;
    camera.position.set(0,5.65+elevation,distance);
    camera.lookAt(0,narrow?4.86:4.22,0);
    camera.updateMatrixWorld();
    decorations.draw(time, amount);
    photos.draw(camera, time, yaw, amount, selected, delta, reduced.matches);
    if(backdropTime<0 || time-backdropTime>.036){
      backdrop.draw(time);
      backdropTime=time;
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
  stage.addEventListener('pointermove',event=>{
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
    const rect=stage.getBoundingClientRect();
    pointerPosition.set(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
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
      target = expanded ? 1 : 0;
      selected = index;
    },
  };
}
