import * as THREE from '/vendor/three/three.module.min.js';
import {BLOOM_LAYER} from './optics.js';
import {createGarlandSpectrum} from './garland-spectrum.js';

const tau = Math.PI * 2;
const goldenAngle = 2.39996323;

function makeGarland(tree, radiusAt, baseY, treeHeight, compact) {
  const points = [];
  for (let index = 0; index <= 440; index++) {
    const height = index / 440;
    const angle = height * tau * 6.5;
    const radius = radiusAt(height) + .19;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, baseY + treeHeight * height, Math.sin(angle) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, compact ? 335 : 550, .014, 4),
    new THREE.MeshBasicMaterial({color:0xf1faff}));
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, compact ? 335 : 550, .052, 5),
    new THREE.MeshBasicMaterial({color:0x94dbff, transparent:true, opacity:.17, depthWrite:false, blending:THREE.AdditiveBlending}));
  const secondCurve = new THREE.CatmullRomCurve3(points.map(point=>point.clone().setY(point.y+.082)));
  const thread = new THREE.Mesh(new THREE.TubeGeometry(secondCurve,390,.007,3),
    new THREE.MeshBasicMaterial({color:0xffdc96,transparent:true,opacity:.72,depthWrite:false,blending:THREE.AdditiveBlending}));
  const garland = new THREE.Group();
  const spectrum = createGarlandSpectrum(curve, compact);
  garland.add(core, glow, thread, spectrum.mesh);
  core.layers.enable(BLOOM_LAYER);
  thread.layers.enable(BLOOM_LAYER);
  tree.add(garland);
  return {garland, spectrum};
}

function makeGround(tree, texture) {
  const light = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 13.8), new THREE.MeshBasicMaterial({
    map:texture, color:0xffb559, transparent:true, opacity:.80, depthWrite:false, blending:THREE.AdditiveBlending,
  }));
  light.rotation.x = -Math.PI / 2;
  light.position.y = .012;
  tree.add(light);
  const rings = [];
  for (const [radius, width, opacity] of [[2.94,.023,.60],[3.20,.018,.36],[3.65,.025,.46],[3.89,.009,.26]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius, radius + width, 112), new THREE.MeshBasicMaterial({
      color:0xffce81, side:THREE.DoubleSide, opacity, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .018;
    tree.add(ring);
    if (radius===3.65) ring.layers.enable(BLOOM_LAYER);
    rings.push({ring,opacity});
  }
  const ripple = new THREE.Mesh(new THREE.RingGeometry(.988,1,128),new THREE.MeshBasicMaterial({
    color:0xffde9e, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  }));
  ripple.rotation.x = -Math.PI/2;
  ripple.position.y = .03;
  ripple.layers.enable(BLOOM_LAYER);
  tree.add(ripple);
  return {light,rings,ripple};
}

function wrappingPaper() {
  const canvas=document.createElement('canvas');
  canvas.width=128;
  canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,128,512);
  for(let pattern=0;pattern<4;pattern++){
    ctx.save();
    ctx.translate(0,pattern*128);
    ctx.beginPath();
    ctx.rect(0,0,128,128);
    ctx.clip();
    for(let y=0;y<128;y+=16){
      for(let x=0;x<128;x+=16){
        if (pattern===3 && ((x+y)/16)%2===0) continue;
        ctx.fillStyle=['#b4b4b4','#c5c5c5','#d0d0d0','#c6c6c6'][pattern];
        if(pattern===0){
          ctx.beginPath();
          ctx.moveTo(x-8,y+16);
          ctx.lineTo(x+8,y);
          ctx.lineTo(x+12,y);
          ctx.lineTo(x-4,y+16);
          ctx.fill();
        } else if(pattern===1){
          ctx.beginPath();
          ctx.arc(x+8,y+8,2.2,0,tau);
          ctx.fill();
        } else if(pattern===2){
          ctx.fillRect(x+7,y+3,2,10);
          ctx.fillRect(x+3,y+7,10,2);
          ctx.fillRect(x+5,y+5,6,6);
        } else ctx.fillRect(x,y,16,16);
      }
    }
    ctx.restore();
  }
  // Fine woven fibres, baked once into the four paper designs.
  for (let y=0; y<512; y+=3) {
    ctx.fillStyle = y%2 ? '#65462418' : '#fff8e73a';
    ctx.fillRect(0, y, 128, 1);
  }
  for (let x=0; x<128; x+=4) {
    ctx.fillStyle = '#66442a13';
    ctx.fillRect(x, 0, 1, 512);
  }
  const paper=new THREE.CanvasTexture(canvas);
  paper.colorSpace=THREE.SRGBColorSpace;
  paper.anisotropy=4;
  return paper;
}

function makeGifts(tree, count, texture) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.setAttribute('wrapStyle',new THREE.InstancedBufferAttribute(
    Float32Array.from({length:count},(_,index)=>index%4),1,
  ));
  const wrapColors = [0xb52d48,0x267fab,0x7651a5,0x17806c,0xb66c20];
  const wrap=new THREE.MeshStandardMaterial({roughness:.48,metalness:.08,map:wrappingPaper()});
  wrap.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float wrapStyle; varying float paperStyle;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\npaperStyle = wrapStyle;',
    );
    shader.fragmentShader='varying float paperStyle;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 atlas = vec2(vMapUv.x, (mix(.018,.982,vMapUv.y)+paperStyle)*.25);
      diffuseColor *= texture2D(map,atlas);
    `);
  };
  const body = new THREE.InstancedMesh(box, wrap, count);
  const ribbon = new THREE.MeshStandardMaterial({color:0xffdc94, metalness:.56, roughness:.23,
    emissive:0x492404, emissiveIntensity:.23});
  const ribbons = new THREE.InstancedMesh(box, ribbon, count * 2);
  const bows = new THREE.InstancedMesh(new THREE.TorusGeometry(.11,.022,5,11),ribbon,count*2);
  const lids = new THREE.InstancedMesh(box,new THREE.MeshStandardMaterial({roughness:.48,metalness:.25}),count);
  const reflections = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1), new THREE.MeshBasicMaterial({
    map:texture, transparent:true, opacity:.52, depthWrite:false, blending:THREE.AdditiveBlending,
  }), count);
  for (const mesh of [body, ribbons, bows, lids, reflections]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tree.add(mesh);
  }
  for (let index = 0; index < count; index++) {
    const color = new THREE.Color(wrapColors[index % wrapColors.length]);
    body.setColorAt(index, color);
    lids.setColorAt(index,color.clone().multiplyScalar(1.25));
    reflections.setColorAt(index, color.clone().lerp(new THREE.Color(0xffc16f),.22));
  }
  return {body, ribbons, bows, lids, reflections, count};
}

export function createDecorations(tree, compact, radiusAt, baseY, treeHeight, glowTexture, garlandPoints) {
  const {garland, spectrum} = makeGarland(tree, radiusAt, baseY, treeHeight, compact);
  garland.add(garlandPoints);
  const garlandMirror = new THREE.Mesh(garland.children[1].geometry,new THREE.MeshBasicMaterial({
    color:0x94cbe2, transparent:true, opacity:.12, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.FrontSide,
  }));
  garlandMirror.scale.y=-.16;
  garlandMirror.layers.enable(BLOOM_LAYER);
  tree.add(garlandMirror);
  const ground = makeGround(tree, glowTexture);
  const gifts = makeGifts(tree, compact ? 23 : 34, glowTexture);
  const ballCount = compact ? 39 : 63;
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshPhysicalMaterial({metalness:.37, roughness:.22, clearcoat:.85, emissive:0x301220, emissiveIntensity:.45}), ballCount);
  balls.frustumCulled = false;
  balls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tree.add(balls);
  const starShape=new THREE.Shape();
  for(let i=0;i<10;i++){
    const angle=Math.PI/2+i*Math.PI/5, radius=i%2 ? .43 : 1;
    const x=Math.cos(angle)*radius, y=Math.sin(angle)*radius;
    if(i===0) starShape.moveTo(x,y);
    else starShape.lineTo(x,y);
  }
  const starCount=compact?13:22;
  const stars=new THREE.InstancedMesh(new THREE.ShapeGeometry(starShape),
    new THREE.MeshBasicMaterial({color:0xffd58e,side:THREE.DoubleSide}),starCount);
  stars.frustumCulled=false;
  stars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stars.layers.enable(BLOOM_LAYER);
  tree.add(stars);
  for (let index = 0; index < ballCount; index++) {
    balls.setColorAt(index, new THREE.Color([0xea2d42,0xffbc4a,0x369fee][index % 3]));
  }

  const pickable = [gifts.body, gifts.lids, balls];
  // Fixed broad-phase bounds contain the entire scatter and rebound range.
  // Each mesh still tests the current geometry of its individual instances.
  for (const mesh of pickable) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.5, 0), 14);
  const hits = [];
  const makeOrnaments = (mesh, reach, lid) => Array.from({length: mesh.count}, (_, index) => {
    const color = new THREE.Color();
    mesh.getColorAt(index, color);
    return {mesh, lid, index, color, reach, radius: 0, shine: 0,
      displacement: new THREE.Vector3(), goal: new THREE.Vector3()};
  });
  const giftMotion = makeOrnaments(gifts.body, .49, gifts.lids);
  const ballMotion = makeOrnaments(balls, .35);
  const ornaments = [...giftMotion, ...ballMotion];
  const pearl = new THREE.Color(0xffecbe), tint = new THREE.Color();
  const projection = new THREE.Matrix4(), clip = new THREE.Vector4();
  const toView = new THREE.Matrix4(), toTree = new THREE.Matrix4(), view = new THREE.Vector3();
  const crown = {center:new THREE.Vector3(), halfWidth:.76, halfHeight:.76};

  function prepareSightlines(camera, top) {
    toView.multiplyMatrices(camera.matrixWorldInverse, tree.matrixWorld);
    toTree.copy(toView).invert();
    crown.center.copy(top).applyMatrix4(toView);
  }
  // Project an ornament onto each card's depth plane. Route it *behind* the card
  // along the line of sight, easing through a wide margin without a lateral jump.
  function avoid(position, radius, cards) {
    view.copy(position).applyMatrix4(toView);
    if (view.z >= -.1) return;
    let stretch = 1;
    for (let i=-1; i<cards.length; i++) {
      const {center,halfWidth,halfHeight} = i < 0 ? crown : cards[i];
      const ratio = center.z/view.z;
      const behind = (center.z - radius*1.35 - .20)/view.z;
      if (behind <= 1) continue;
      const dx = Math.abs(view.x*ratio-center.x)-halfWidth;
      const dy = Math.abs(view.y*ratio-center.y)-halfHeight;
      const margin = Math.max(dx,dy) - radius;
      const weight = 1-THREE.MathUtils.smoothstep(margin, 0, 1.42);
      stretch = Math.max(stretch,1+(behind-1)*weight);
    }
    if (stretch>1) position.copy(view.multiplyScalar(stretch)).applyMatrix4(toTree);
  }

  function nearStroke(camera, rect, x0, y0, x1, y1, pad) {
    // Test the swept fingertip against the rendered instances, including small balls between input samples.
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(tree.matrixWorld);
    const focal = rect.height * camera.projectionMatrix.elements[5] * .5;
    const dx = x1 - x0, dy = y1 - y0, lengthSq = dx * dx + dy * dy;
    const pathWeight = Math.min(20, Math.sqrt(lengthSq));
    let nearest = null, best = Infinity;
    for (const item of ornaments) {
      const m = item.mesh.instanceMatrix.array, i = item.index * 16;
      clip.set(m[i + 12], m[i + 13], m[i + 14], 1).applyMatrix4(projection);
      if (clip.w <= 0 || Math.abs(clip.z) > clip.w) continue;
      const x = rect.left + (.5 + .5 * clip.x / clip.w) * rect.width - x0;
      const y = rect.top + (.5 - .5 * clip.y / clip.w) * rect.height - y0;
      const along = lengthSq ? THREE.MathUtils.clamp((x * dx + y * dy) / lengthSq, 0, 1) : 0;
      const miss = Math.max(0, Math.hypot(x - dx * along, y - dy * along) - item.radius * focal / clip.w);
      const score = miss + (1 - along) * pathWeight + clip.w * .04;
      if (miss <= pad && score < best) {
        best = score;
        nearest = item;
      }
    }
    return nearest;
  }

  function settleTouches(delta, canTouch) {
    // The displacement follows a fading target, so a brush yields smoothly and does not rebound.
    const blend = 1 - Math.exp(-6.3 * delta);
    const decay = Math.exp(-2.25 * delta);
    for (const item of ornaments) {
      const {displacement, goal} = item;
      if (canTouch) goal.multiplyScalar(decay);
      else goal.set(0, 0, 0);
      displacement.lerp(goal, blend);
      if (item.shine > 0) {
        item.shine = canTouch ? Math.max(0, item.shine - 2.3 * delta) : 0;
        if (item.lid) continue; // Gift highlights also account for the closest coil below.
        tint.copy(item.color).lerp(pearl, item.shine * item.shine * .57);
        item.mesh.setColorAt(item.index, tint);
        item.mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  const transform = new THREE.Object3D();
  const ribbonTransform = new THREE.Matrix4();
  const bowTransform = new THREE.Object3D();
  const lidOffset = new THREE.Matrix4().makeTranslation(0,.43,0).scale(new THREE.Vector3(1.055,.13,1.055));
  const ribbonScaleA = new THREE.Vector3(.17, 1.025, 1.025);
  const ribbonScaleB = new THREE.Vector3(1.025, 1.025, .17);
  const frost = new THREE.Color(0x9bdeff);
  function shadeParcel(item, position, progress) {
    // Invert the helix to find the nearest turn without scanning the tube.
    const turns = 6.5;
    const angle = (Math.atan2(position.z, position.x) + garland.rotation.y) / tau;
    const loop = Math.round((position.y - baseY) / treeHeight * turns - angle);
    const h = THREE.MathUtils.clamp((angle + loop) / turns, 0, 1);
    const radius = (radiusAt(h) + .19) * garland.scale.x;
    const dy = position.y - baseY - h * treeHeight;
    const dr = Math.hypot(position.x,position.z) - radius;
    const spill = Math.exp(-1.45*(dy*dy + dr*dr)) * (.55 + .45*progress);
    tint.copy(item.color).multiplyScalar(1 + spill*.40).lerp(frost,spill*.16)
      .lerp(pearl,item.shine * item.shine * .57);
    item.mesh.setColorAt(item.index, tint);
    item.lid.setColorAt(item.index, tint.multiplyScalar(1.25));
  }
  function drawGifts(time, amount, cards) {
    for (let index = 0; index < gifts.count; index++) {
      const phase = index * goldenAngle;
      const direction = index%2===0 ? -1 : 1;
      const angle = phase+direction*Math.sin(time*(.24+index%6*.047)+phase)*.94;
      const size = .24 + (index % 7) * .068;
      const height = size * (.72 + index % 3 * .15);
      giftMotion[index].radius = size * .68;
      const homeRadius = 1.42 + (index % 6) * .39;
      const orbitRadius = (compact ? 3.25 : 4.6) + (index % 7) * .54;
      const progress = THREE.MathUtils.smoothstep(amount,index%5*.033,.78+index%5*.051);
      const arc = Math.sin(Math.PI*progress)*(.7+index%4*.24);
      const drift = Math.sin(time*(.53+index%7*.067)+phase);
      const x = THREE.MathUtils.lerp(Math.cos(phase)*homeRadius,Math.cos(angle)*(orbitRadius+.42*drift),progress) + Math.sin(phase)*arc*.76;
      const z = THREE.MathUtils.lerp(Math.sin(phase)*homeRadius,Math.sin(angle)*orbitRadius*(.68+index%5*.14),progress) - Math.cos(phase)*arc*.76;
      const lift = (.8+(index*11%19)*.39+drift*.48)*progress+arc;
      const offset = giftMotion[index].displacement;
      transform.position.set(x, height*.5 + .025 + lift, z).addScaledVector(offset, progress);
      if (progress > 0) avoid(transform.position, size, cards);
      shadeParcel(giftMotion[index], transform.position, progress);
      const spin = time*(.23+index%8*.071) + .18*Math.sin(time*.77+phase);
      transform.rotation.set(progress * (Math.sin(spin+phase)*1.8 + offset.z * .5),
        phase + progress * (direction * Math.sin(spin*.84)*2.9 + offset.x * .58),
        progress * (Math.cos(spin*1.13+phase)*1.75 - offset.x * .72));
      transform.scale.set(size * 1.13, height, size * .92);
      transform.updateMatrix();
      gifts.body.setMatrixAt(index, transform.matrix);
      gifts.lids.setMatrixAt(index,ribbonTransform.copy(transform.matrix).multiply(lidOffset));
      gifts.ribbons.setMatrixAt(index * 2, ribbonTransform.copy(transform.matrix).scale(ribbonScaleA));
      gifts.ribbons.setMatrixAt(index * 2 + 1, ribbonTransform.copy(transform.matrix).scale(ribbonScaleB));
      for(let half=0;half<2;half++){
        const side=half===0?-1:1;
        bowTransform.position.set(side*.104,.593,0);
        bowTransform.rotation.set(-.23,0,side*.41);
        bowTransform.scale.set(1.04,.63,.9);
        bowTransform.updateMatrix();
        gifts.bows.setMatrixAt(index*2+half,ribbonTransform.copy(transform.matrix).multiply(bowTransform.matrix));
      }
      transform.position.set(x, .007, z);
      transform.scale.set(size*3.8, size*5.2, 1);
      transform.rotation.set(-Math.PI/2, 0, phase);
      transform.updateMatrix();
      gifts.reflections.setMatrixAt(index, transform.matrix);
    }
    for(const mesh of [gifts.body,gifts.lids,gifts.bows,gifts.ribbons,gifts.reflections]) mesh.instanceMatrix.needsUpdate=true;
    gifts.body.instanceColor.needsUpdate = gifts.lids.instanceColor.needsUpdate = true;
    gifts.reflections.material.opacity = .62 * (1 - amount);
  }

  let ballOrbit = 0;
  return {
    ribbon:garland, ripple:ground.ripple,
    drawSpectrum: spectrum.draw,
    nearStroke,
    pick(ray) {
      hits.length = 0;
      ray.intersectObjects(pickable, false, hits);
      const hit = hits[0];
      return hit && {
        distance: hit.distance,
        ornament: (hit.object === balls ? ballMotion : giftMotion)[hit.instanceId],
      };
    },
    brush(ornament, direction, strength = 1) {
      ornament.goal.copy(direction).multiplyScalar(ornament.reach * strength);
      ornament.shine = Math.min(1, strength);
    },
    draw(time, amount, flash, relight, settled, delta, canTouch, camera, cards, top, relightAge) {
      prepareSightlines(camera, top);
      settleTouches(delta, canTouch);
      garland.rotation.y = amount * (.39 + .20 * Math.sin(time * .38));
      garland.scale.x = garland.scale.z = 1 + amount * .12;
      garland.children[1].material.opacity = .16+.04*Math.sin(time*1.85)+flash*.2;
      garlandMirror.rotation.y=garland.rotation.y;
      garlandMirror.scale.x = garlandMirror.scale.z = garland.scale.x;
      garlandMirror.material.opacity=.046+.038*settled+relight*.045;
      ground.light.material.opacity = Math.min(.95,.40 + .27*settled + flash*.51+relight*.42);
      const ringTime = THREE.MathUtils.clamp((relightAge-.14)/1.62,0,1);
      ground.ripple.visible = ringTime > 0 && ringTime < 1;
      ground.ripple.scale.setScalar(2.9 + 3.6 * (1 - (1-ringTime)**2));
      ground.ripple.material.opacity = .72*Math.sin(Math.PI*ringTime)*(1-ringTime)**1.4;
      ground.rings.forEach(({ring,opacity},index)=>{
        ring.material.opacity = opacity*(.49+.51*settled)+relight*(.34-index*.037);
      });
      drawGifts(time, amount, cards);
      // Keep orbital time local to the open tree. Freeze the shortest return arc during gathering.
      if (canTouch) {
        ballOrbit += delta * .18;
        if (ballOrbit > Math.PI) ballOrbit -= Math.PI * 2;
      } else if (amount === 0) ballOrbit = 0;
      for (let index = 0; index < ballCount; index++) {
        const height = .05 + (index * 23 % ballCount) / ballCount * .88;
        const angle = index * goldenAngle - ballOrbit * amount;
        const radius = radiusAt(height) + .12 + amount * (.75 + index % 6 * .32);
        const lift = amount * (.45 * Math.sin(time * .9 + index) + (index % 5 - 2) * .31);
        transform.position.set(Math.cos(angle) * radius, baseY + treeHeight * height + lift, Math.sin(angle) * radius)
          .addScaledVector(ballMotion[index].displacement, amount);
        transform.rotation.set(0,0,0);
        ballMotion[index].radius = .08 + index % 5 * .016;
        avoid(transform.position, ballMotion[index].radius, cards);
        transform.scale.setScalar(ballMotion[index].radius);
        transform.updateMatrix();
        balls.setMatrixAt(index, transform.matrix);
      }
      balls.instanceMatrix.needsUpdate = true;
      for(let index=0;index<starCount;index++){
        const phase=index*goldenAngle;
        const progress=THREE.MathUtils.smoothstep(amount,.04+index%4*.035,.87+index%4*.036);
        const height=.13+(index*13%starCount)/starCount*.8;
        const angle=phase+progress*.84*Math.sin(time*(.21+index%4*.08)+phase);
        const radius=radiusAt(height)+.22+progress*(.7+index%7*.43);
        transform.position.set(Math.cos(angle)*radius,baseY+treeHeight*height+progress*Math.sin(phase+time*.46)*1.3,Math.sin(angle)*radius);
        transform.rotation.set(progress*Math.sin(time*.62+phase),angle,time*(.34+index%6*.06)+phase);
        transform.scale.setScalar(.045+index%5*.015+progress*.042);
        transform.updateMatrix();
        stars.setMatrixAt(index,transform.matrix);
      }
      stars.instanceMatrix.needsUpdate=true;
    },
  };
}
