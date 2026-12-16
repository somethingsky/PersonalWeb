import * as THREE from '/vendor/three/three.module.min.js';
import {FOCUS_LAYER} from './optics.js';

const upstream = 'https://raw.githubusercontent.com/lXiaoSel1/AI-Buddy/5a3d8275e0eaa41991b4cae76e412ac8542d599d/assets/';
const mirror = 'https://cdn.jsdelivr.net/gh/lXiaoSel1/AI-Buddy@5a3d8275e0eaa41991b4cae76e412ac8542d599d/assets/';
const cardWidth = 448;
const cardHeight = 592;
const imageBox = {x:13, y:13, width:422, height:515};
const characters = [
  ['GPT', 'chatgpt', '#4baf9b'],
  ['Claude', 'claude', '#cb885e'],
  ['Gemini', 'gemini', '#748fea'],
  ['DeepSeek', 'deepseek', '#4c9af4'],
  ['Kimi', 'kimi', '#806bd5'],
  ['Qwen', 'qwen', '#b782ef'],
];

// Only cache a successfully drawn, origin-clean panel at its full resolution.
// No external script, visitor image upload or public copy of the source files.
async function loadPanel(id, canvas, context, texture, paint) {
  const key = new URL('./panels/5a3d827-v1/' + id, location.href).href;
  let cache;
  try {
    cache = await caches.open('winter-panels-v1');
    const saved = await cache.match(key);
    if (saved) {
      const panel = await createImageBitmap(await saved.blob());
      context.drawImage(panel, 0, 0, cardWidth, cardHeight);
      panel.close();
      texture.needsUpdate = true;
      return;
    }
  } catch { /* Private browsing or a full cache must not block the gallery. */ }
  const path = 'card-games/p/' + id + '.webp';
  for (const source of [upstream + path, mirror + path, upstream + 'theme/' + id + '/portrait.webp']) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.decoding = 'async';
    const ok = await new Promise(resolve => {
      const timeout = setTimeout(() => { image.removeAttribute('src'); resolve(false); }, 7500);
      image.onload = image.onerror = () => {
        clearTimeout(timeout);
        resolve(image.naturalWidth > 0 && image.naturalHeight > 0);
      };
      image.src = source;
    });
    if (!ok) continue;
    paint(image);
    if (cache) canvas.toBlob(blob => {
      if (blob) cache.put(key, new Response(blob)).catch(() => {});
    });
    return;
  }
  paint(null, '星光暂未抵达');
}

function makePhoto([name, id, accent], geometry, edge, auraTexture, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth * 2;
  canvas.height = cardHeight * 2;
  const context = canvas.getContext('2d');
  context.scale(2,2);
  context.imageSmoothingQuality = 'high';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  function paint(image, label) {
    const {x, y, width, height} = imageBox;
    context.fillStyle = '#f2e7d1';
    context.fillRect(0, 0, cardWidth, cardHeight);
    const gradient = context.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, accent);
    gradient.addColorStop(1, '#081529');
    context.fillStyle = gradient;
    context.fillRect(x, y, width, height);
    if (image) {
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
    } else {
      context.fillStyle = '#f3f6ff';
      context.textAlign = 'center';
      context.font = '110px Georgia';
      context.fillText('✧', cardWidth / 2, 250);
      context.font = '25px system-ui';
      context.fillText(label, cardWidth / 2, 334);
    }
    context.textAlign = 'center';
    context.fillStyle = '#1a2940';
    context.font = '600 33px Georgia';
    context.fillText(name, cardWidth / 2, 571);
    texture.needsUpdate = true;
  }
  paint(null, '正在加载');
  loadPanel(id, canvas, context, texture, paint).catch(() => paint(null, '星光暂未抵达'));
  const frame = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map:texture, side:THREE.DoubleSide}));
  const backing = new THREE.Mesh(edge, new THREE.MeshStandardMaterial({color:0xd4aa76,roughness:.46,metalness:.26}));
  backing.position.z = -.036;
  const aura = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    map:auraTexture,color:0xffc970,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,
  }));
  aura.position.z = -.09;
  aura.scale.set(1.88,1.63,1);
  frame.add(backing,aura);
  return {
    name, frame, aura, hover:0, focused:false, progress:1, delay:0, flightSide:1,
    from:new THREE.Vector3(), fromRotation:new THREE.Quaternion(), fromScale:0,
  };
}

function setVisibility(mesh, opacity) {
  const material = mesh.material;
  material.opacity = opacity;
  if (material.transparent !== (opacity < 1)) {
    material.transparent = opacity < 1;
    material.depthWrite = !material.transparent;
    material.needsUpdate = true;
  }
  mesh.visible = opacity > .001;
}

export function createPhotos(scene, anisotropy, mobile) {
  const geometry = new THREE.PlaneGeometry(1.44, 1.90);
  const edge = new THREE.BoxGeometry(1.44,1.90,.054);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,7,64,64,64);
  glow.addColorStop(0,'#fff');
  glow.addColorStop(.48,'#ffffffb0');
  glow.addColorStop(1,'#ffffff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  const auraTexture = new THREE.CanvasTexture(canvas);
  const frames = characters.map(character => makePhoto(character, geometry, edge, auraTexture, anisotropy));
  const meshes = frames.map(photo => photo.frame);
  const sightlines = frames.map(() => ({center:new THREE.Vector3(), halfWidth:0, halfHeight:0}));
  const center = new THREE.Vector3();
  scene.add(...meshes);
  const hits = [];
  const near = new THREE.Vector3();
  const orbit = new THREE.Vector3(), first = new THREE.Vector3(), second = new THREE.Vector3();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), forward = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const rotation = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  let slideX = 0, slideY = 0, slideGoalX = 0, slideGoalY = 0;
  let magnification = 1, zoomGoal = 1;
  let lastSelected=-1, focus=0, held=0;
  let glideX = 0, glideY = 0, zoomVelocity = 0;
  // Exact critically damped spring, stable even on a delayed mobile frame.
  function velocity(x, target, speed, rate, dt) {
    return (speed - rate * (speed + rate * (x-target)) * dt) * Math.exp(-rate * dt);
  }
  function position(x, target, speed, rate, dt) {
    const error = x-target;
    return target + (error + (speed + rate * error) * dt) * Math.exp(-rate * dt);
  }
  return {
    personalize(pictures) {
      // Default panel loads may still finish later. Their cache always owns
      // a different canvas and can never receive a local photograph.
      pictures.forEach((canvas,index)=>{
        const photo=frames[index];
        const map=new THREE.CanvasTexture(canvas);
        map.colorSpace=THREE.SRGBColorSpace;
        map.anisotropy=anisotropy;
        photo.frame.material.map.dispose();
        photo.frame.material.map=map;
        photo.name='冬日相片 '+(index+1);
      });
    },
    reveal(amount) {
      for (const photo of frames) {
        photo.frame.visible=amount>0;
        photo.frame.scale.multiplyScalar(amount);
      }
    },
    count:frames.length,
    sightlines,
    name:index=>frames[index].name,
    get focus() { return focus; },
    get zoom() { return zoomGoal; },
    setZoom(value) { zoomGoal = THREE.MathUtils.clamp(value, 1, 1.40); },
    slide(x, y) {
      slideGoalX = .50 * Math.tanh(1.7 * x);
      slideGoalY = .36 * Math.tanh(2.2 * y);
    },
    pick(ray) {
      hits.length = 0;
      ray.intersectObjects(meshes, false, hits);
      const hit = hits.find(item => item.object.material.opacity > .36);
      return hit && {index: meshes.indexOf(hit.object), distance: hit.distance};
    },
    draw(camera, time, yaw, expanded, selected, hovering, delta, reduced) {
      if (selected !== lastSelected) {
        slideX = slideY = slideGoalX = slideGoalY = 0;
        magnification = zoomGoal = 1;
        glideX = glideY = zoomVelocity = 0;
      }
      const rate = slideGoalX || slideGoalY ? 38 : 17;
      const vx = velocity(slideX,slideGoalX,glideX,rate,delta);
      const vy = velocity(slideY,slideGoalY,glideY,rate,delta);
      const vz = velocity(magnification,zoomGoal,zoomVelocity,25,delta);
      slideX = reduced ? 0 : position(slideX,slideGoalX,glideX,rate,delta);
      slideY = reduced ? 0 : position(slideY,slideGoalY,glideY,rate,delta);
      magnification = reduced ? zoomGoal : position(magnification,zoomGoal,zoomVelocity,25,delta);
      glideX = vx;
      glideY = vy;
      zoomVelocity = vz;
      const narrow = camera.aspect < .85;
      center.set(0, 4.12, 0).applyMatrix4(camera.matrixWorldInverse);
      const maxRadius = -center.z / camera.projectionMatrix.elements[0];
      const limit = maxRadius * (.76 + .025*expanded);
      const azimuth = Math.atan2(camera.position.x, camera.position.z);
      near.set(0, 0, -5.35).applyMatrix4(camera.matrixWorld);
      right.set(1,0,0).applyQuaternion(camera.quaternion);
      up.set(0,1,0).applyQuaternion(camera.quaternion);
      forward.set(0,0,-1).applyQuaternion(camera.quaternion);
      const viewHeight = 2 * 5.35 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      near.addScaledVector(right, slideX * viewHeight * camera.aspect).addScaledVector(up, -slideY * viewHeight);
      const largeScale = Math.min(
        viewHeight * .66 / 1.9, viewHeight * camera.aspect * .68 / 1.44,
      ) * magnification * (1 - Math.abs(slideY) * .24);
      const exchanging=lastSelected>=0 && selected>=0 && selected!==lastSelected;
      for (const [index, photo] of frames.entries()) {
        const {frame} = photo;
        const focused = index === selected;
        const focusChanged = focused !== photo.focused;
        if (focusChanged) {
          photo.focused = focused;
          photo.from.copy(frame.position);
          photo.fromRotation.copy(frame.quaternion);
          photo.fromScale = frame.scale.x;
          photo.progress = 0;
          photo.delay = focused && exchanging ? .17 : 0;
        }
        const highlight = index === hovering && !focused ? 1 : 0;
        photo.hover = reduced ? highlight : THREE.MathUtils.damp(photo.hover,highlight,8,delta);
        // Two staggered turns wind around the tree in world space.
        const phase = index / frames.length * Math.PI * 2;
        const winding = 3.48 + phase - time*.145;
        const angle = winding - yaw;
        const height = 4.18 + (index%2 ? 1 : -1)*1.12
          + .68*Math.sin(phase*2 + .4) + .69*Math.sin(winding);
        const crown = 3.35*Math.pow(1-(height-.35)/7.8,1.06)+.07;
        const radius = Math.min(limit, crown + .95 + expanded*(narrow ? .93 : 1.75));
        orbit.set(radius*Math.cos(angle),height,radius*Math.sin(angle));
        const side = Math.cos(angle+azimuth);
        const depthPhase = Math.sin(angle+azimuth);
        if (focusChanged) photo.flightSide = side < 0 ? -1 : 1;
        // Additive needles cannot occlude opaque surfaces on their own.
        const behind = THREE.MathUtils.smoothstep(-depthPhase,0,.48);
        const edgeDistance = Math.abs(side)*radius - crown*(1+.12*expanded);
        const cover = behind*(1-THREE.MathUtils.smoothstep(edgeDistance,-.58,.52));
        if (focused) tilt.set(slideY * .20, slideX * .33, -slideX * .24);
        else tilt.set(Math.sin(angle)*.09,side*.42,Math.cos(angle+index)*.16);
        roll.setFromEuler(tilt);
        rotation.copy(camera.quaternion).multiply(roll);
        const destination = focused ? near : orbit;
        const restingScale = (narrow ? .80 : .84) + (narrow ? .20 : .16) * expanded;
        const scale = focused ? largeScale : restingScale * Math.min(
          (.65 + expanded*.13 + photo.hover*.14)*(.91+.025*depthPhase), maxRadius * .235);
        const moving = Math.max(0,delta-photo.delay);
        photo.delay = Math.max(0,photo.delay-delta);
        photo.progress = reduced ? 1 : Math.min(1,photo.progress+moving/(focused?1.18:.92));
        const t = THREE.MathUtils.smootherstep(photo.progress,0,1);
        const rest = 1-t;
        if (t < 1) {
          const side = photo.flightSide;
          first.copy(photo.from).lerp(destination,.29).addScaledVector(right,side*.95).addScaledVector(up,1.18);
          second.copy(photo.from).lerp(destination,.70).addScaledVector(right,-side*(focused?.78:1.04))
            .addScaledVector(up,.42).addScaledVector(forward,focused ? -.70 : 1.50);
          frame.position.copy(photo.from).multiplyScalar(rest**3)
            .addScaledVector(first,3*rest*rest*t).addScaledVector(second,3*rest*t*t).addScaledVector(destination,t**3);
        } else frame.position.copy(destination);
        frame.quaternion.copy(photo.fromRotation).slerp(rotation,t);
        const sway = reduced ? 0 : Math.sin(Math.PI*t) * (1-t) * photo.flightSide;
        if (sway) frame.rotateZ(sway * (focused ? -.26 : .21));
        frame.scale.setScalar(THREE.MathUtils.lerp(photo.fromScale,scale,t));
        const foreground = focused || (photo.fromScale > 0 && t < 1);
        const layer = foreground ? FOCUS_LAYER : 0;
        frame.layers.set(layer);
        for (const part of frame.children) part.layers.set(layer);
        const visibility = 1-cover*(1-.24*expanded)*(focused ? rest : t);
        setVisibility(frame, visibility);
        setVisibility(frame.children[0], visibility);
        const highlightLevel = THREE.MathUtils.clamp(.74 + expanded*.26 + photo.hover*.22,0,1);
        frame.material.color.setScalar(THREE.MathUtils.lerp(highlightLevel,1,focused ? t : rest));
        photo.aura.material.opacity = visibility*(photo.hover*.66+(focused?t*.46:rest*.3));
        frame.updateMatrixWorld();
        const view = sightlines[index];
        view.center.copy(frame.position).applyMatrix4(camera.matrixWorldInverse);
        view.halfWidth = frame.scale.x*.87;
        view.halfHeight = frame.scale.x*1.07;
      }
      if (mobile) {
        // Keep pinch zoom in focus. A swipe clears blur on its first moving frame.
        const settled = selected >= 0 && frames[selected].progress === 1 &&
          !slideGoalX && !slideGoalY && Math.abs(slideX)+Math.abs(slideY) < .001;
        held = settled ? Math.min(.2, held + delta) : 0;
        focus = reduced ? Number(settled) : THREE.MathUtils.smoothstep(held,0,.2);
      } else {
        const goal = selected >= 0 ? 1 : 0;
        focus = reduced ? goal : THREE.MathUtils.damp(focus, goal, selected >= 0 ? 3.1 : 4.6, delta);
        if (Math.abs(focus - goal) < .012) focus = goal;
        if (goal && !focus) focus = .001;
      }
      lastSelected=selected;
    },
  };
}
