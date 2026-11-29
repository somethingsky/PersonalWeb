import * as THREE from './vendor/three.module.min.js';

const upstream = 'https://raw.githubusercontent.com/lXiaoSel1/AI-Buddy/5a3d8275e0eaa41991b4cae76e412ac8542d599d/assets/theme/';
const characters = [
  ['GPT', 'chatgpt', '#4baf9b'],
  ['Claude', 'claude', '#cb885e'],
  ['Gemini', 'gemini', '#748fea'],
  ['DeepSeek', 'deepseek', '#4c9af4'],
  ['Kimi', 'kimi', '#806bd5'],
  ['Qwen', 'qwen', '#b782ef'],
];

function makePhoto([name, id, accent], geometry) {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 592;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  function paint(image, label) {
    const {width, height} = canvas;
    context.fillStyle = '#f2e7d1';
    context.fillRect(0, 0, width, height);
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, accent);
    gradient.addColorStop(1, '#081529');
    context.fillStyle = gradient;
    context.fillRect(13, 13, 422, 515);
    if (image) {
      context.save();
      context.beginPath();
      context.rect(13, 13, 422, 515);
      context.clip();
      const scale = Math.max(422 / image.naturalWidth, 515 / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.drawImage(image, (width - w) / 2, 13 - (h - 515) * .26, w, h);
      context.restore();
    } else {
      context.fillStyle = '#f3f6ff';
      context.font = '25px system-ui';
      context.textAlign = 'center';
      context.fillText(label, width / 2, 245);
    }
    context.textAlign = 'center';
    context.fillStyle = '#1a2940';
    context.font = '600 33px Georgia';
    context.fillText(name, width / 2, 571);
    texture.needsUpdate = true;
  }
  paint(null, '正在加载');
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.referrerPolicy = 'no-referrer';
  image.onload = () => paint(image);
  image.onerror = () => paint(null, '暂时无法读取立绘');
  image.src = upstream + id + '/portrait.webp';
  const frame = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map:texture, side:THREE.DoubleSide}));
  return {name, frame, focus:0};
}

export function createPhotos(scene) {
  const geometry = new THREE.PlaneGeometry(1.44, 1.90);
  const frames = characters.map(character => makePhoto(character, geometry));
  const meshes = frames.map(photo => photo.frame);
  scene.add(...meshes);
  const ray = new THREE.Raycaster();
  const near = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  return {
    count:frames.length,
    name:index=>frames[index].name,
    pick(pointer, camera) {
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(meshes)[0];
      return hit ? meshes.indexOf(hit.object) : -1;
    },
    draw(camera, time, yaw, expanded, selected, delta, reduced) {
      const narrow = camera.aspect < .85;
      const maxRadius = 15 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const xRadius = Math.min(narrow ? 2.4 : 3.25, maxRadius * .62);
      const spread = Math.min(narrow ? 1.04 : 2.45, maxRadius * .22);
      near.set(0, 0, -5.35).applyMatrix4(camera.matrixWorld);
      const largeScale = Math.min(
        2 * 5.35 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * .66 / 1.9,
        2 * 5.35 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * .68 / 1.44,
      );
      for (const [index, photo] of frames.entries()) {
        const {frame} = photo;
        const target = index === selected ? 1 : 0;
        photo.focus = reduced ? target : THREE.MathUtils.damp(photo.focus, target, target ? 3.0 : 5.2, delta);
        const angle = index / frames.length * Math.PI * 2 + yaw * .78 + time * .18 + expanded * .55;
        const band = Math.floor(index / 2);
        const orbitX = Math.cos(angle) * (xRadius + expanded * spread);
        const orbitY = (narrow ? 2.2 : 1.95) + band * 1.76 + Math.sin(time * .8 + index * 2) * .22;
        const orbitZ = Math.sin(angle) * (1.55 + expanded * 1.3);
        frame.position.set(orbitX, orbitY, orbitZ).lerp(near, photo.focus);
        roll.setFromAxisAngle(zAxis, Math.cos(angle+index) * .19 * (1 - photo.focus));
        frame.quaternion.copy(camera.quaternion).multiply(roll);
        frame.scale.setScalar(THREE.MathUtils.lerp(.65 + expanded * .13, largeScale, photo.focus));
      }
    },
  };
}
