import * as THREE from '/vendor/three/three.module.min.js';

const upstream = 'https://raw.githubusercontent.com/lXiaoSel1/AI-Buddy/5a3d8275e0eaa41991b4cae76e412ac8542d599d/assets/';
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
      context.font = '25px system-ui';
      context.textAlign = 'center';
      context.fillText(label, cardWidth / 2, 245);
    }
    context.textAlign = 'center';
    context.fillStyle = '#1a2940';
    context.font = '600 33px Georgia';
    context.fillText(name, cardWidth / 2, 571);
    texture.needsUpdate = true;
  }
  paint(null, '正在加载');
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.referrerPolicy = 'no-referrer';
  image.onload = () => paint(image);
  image.onerror = () => {
    image.onerror = () => paint(null, '暂时无法读取立绘');
    image.src = upstream + 'theme/' + id + '/portrait.webp';
  };
  image.src = upstream + 'card-games/p/' + id + '.webp';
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

export function createPhotos(scene, anisotropy) {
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
  let lastSelected=-1;
  return {
    count:frames.length,
    sightlines,
    name:index=>frames[index].name,
    get zoom() { return zoomGoal; },
    setZoom(value) { zoomGoal = THREE.MathUtils.clamp(value, 1, 1.40); },
    slide(x, y) {
      slideGoalX = .50 * Math.tanh(1.7 * x);
      slideGoalY = .36 * Math.tanh(2.2 * y);
    },
    pick(ray) {
      hits.length = 0;
      ray.intersectObjects(meshes, false, hits);
      const hit = hits[0];
      return hit && {index: meshes.indexOf(hit.object), distance: hit.distance};
    },
    draw(camera, time, yaw, expanded, selected, hovering, delta, reduced) {
      if (selected !== lastSelected) {
        slideX = slideY = slideGoalX = slideGoalY = 0;
        magnification = zoomGoal = 1;
      }
      slideX = reduced ? 0 : THREE.MathUtils.damp(slideX, slideGoalX, 23, delta);
      slideY = reduced ? 0 : THREE.MathUtils.damp(slideY, slideGoalY, 23, delta);
      magnification = reduced ? zoomGoal : THREE.MathUtils.damp(magnification, zoomGoal, 18, delta);
      const narrow = camera.aspect < .85;
      // Offset neighbours in both axes. Scale the orbit in the camera plane before
      // applying depth so the back and front arcs cannot collapse into one column.
      center.set(0, 4.12, 0).applyMatrix4(camera.matrixWorldInverse);
      const maxRadius = -center.z / camera.projectionMatrix.elements[0];
      const xRadius = Math.min(narrow ? 2.52 + .92*expanded : 3.12 + 2.14*expanded,
        maxRadius * (.64 + .13*expanded));
      const yRadius = 2.12 + .32*expanded;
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
        const angle = index / frames.length * Math.PI * 2 - yaw + time * .14 + expanded * .55;
        const orbitX = Math.cos(angle) * xRadius * (.98+.045*Math.cos(time*.49+index));
        if (focusChanged) photo.flightSide = orbitX < 0 ? -1 : 1;
        const orbitY = Math.sin(angle)*yRadius + .13*Math.sin(time*.79+index*2);
        // The lower coils project farther toward the camera. Keep the paper just
        // in front of the wire even as a frame turns from the far side to the near side.
        const depthPhase = Math.sin(2*angle+index*.54);
        const orbitZ = Math.min(-center.z-6.1, 3.29 - Math.sin(angle)*1.05 + .40*expanded + .67*depthPhase);
        const perspective = 1 + orbitZ / center.z;
        orbit.set(orbitX*perspective, (center.y+orbitY)*perspective, center.z+orbitZ).applyMatrix4(camera.matrixWorld);
        if (focused) tilt.set(slideY * .20, slideX * .33, -slideX * .24);
        else tilt.set(Math.sin(angle)*.09,Math.sin(angle+.45)*.27,Math.cos(angle+index)*.16);
        roll.setFromEuler(tilt);
        rotation.copy(camera.quaternion).multiply(roll);
        const destination = focused ? near : orbit;
        const scale = focused ? largeScale : perspective * Math.min(
          (.65 + expanded*.13 + photo.hover*.14)*(1+.10*depthPhase), maxRadius * .235);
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
        frame.scale.setScalar(THREE.MathUtils.lerp(photo.fromScale,scale,t));
        photo.aura.material.opacity = photo.hover*.66+(focused?t*.46:rest*.3);
        frame.updateMatrixWorld();
        const view = sightlines[index];
        view.center.copy(frame.position).applyMatrix4(camera.matrixWorldInverse);
        view.halfWidth = frame.scale.x*.87;
        view.halfHeight = frame.scale.x*1.07;
      }
      lastSelected=selected;
    },
  };
}
