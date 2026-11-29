import {landscape} from './landscape.js';

const stage = document.querySelector('#stage');
const floating = document.querySelector('#floating');
const morph = document.querySelector('#morph');
const album = document.querySelector('#album');
const hint = document.querySelector('#hint');
const viewer = document.querySelector('#viewer');
const upload = document.querySelector('#upload');
const portrait = document.querySelector('#portrait');
const caption = document.querySelector('#caption');
const counter = document.querySelector('#counter');
const treeHint = '轻点散开粒子 · 拖动旋转 · 滚轮或双指缩放';
const photos = [
  {src:'./frost.webp', name:'霜蓝 · 冰川计算助手'},
  {src:'./ember.webp', name:'暖绯 · 创意生成助手'},
  {src:'./tide.webp', name:'暮潮 · 深海推理助手'},
];

let selected = 0;
let expanded = false;
let updateScene;
let returnFocus;

function selectPhoto(index) {
  selected = (index + photos.length) % photos.length;
  const photo = photos[selected];
  portrait.src = photo.src;
  portrait.alt = photo.name;
  caption.textContent = photo.name;
  counter.textContent = (selected + 1) + ' / ' + photos.length;
}

function openPhoto(index, trigger) {
  selectPhoto(index);
  if(viewer.open) return;
  returnFocus = trigger;
  viewer.showModal();
}

function addFrame(photo, index) {
  const card = document.createElement('button');
  card.className = 'photo';
  card.type = 'button';
  card.setAttribute('aria-label', '查看'+photo.name);
  const thumb = document.createElement('img');
  thumb.src = photo.src;
  thumb.alt = '';
  card.append(thumb);
  card.addEventListener('click', () => openPhoto(index, card));
  floating.append(card);
}

function toggleTree() {
  expanded = !expanded;
  morph.setAttribute('aria-pressed', String(expanded));
  morph.textContent = expanded ? '聚合圣诞树' : '散开圣诞树';
  hint.textContent = expanded ? '点相框看大图 · 点空白处收拢粒子' : treeHint;
  floating.hidden = !expanded;
  updateScene?.(expanded);
}

photos.forEach(addFrame);
morph.addEventListener('click', toggleTree);
album.addEventListener('click', () => openPhoto(selected, album));
document.querySelector('#previous').addEventListener('click', () => selectPhoto(selected - 1));
document.querySelector('#next').addEventListener('click', () => selectPhoto(selected + 1));
viewer.addEventListener('keydown', event => {
  if(event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  selectPhoto(selected + (event.key === 'ArrowLeft' ? -1 : 1));
});
viewer.addEventListener('close', () => returnFocus?.focus());

upload.addEventListener('change', async () => {
  const files = [...upload.files];
  upload.value = '';
  const first = photos.length;
  for(const file of files.slice(0, Math.max(0, 9 - photos.length))) {
    if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type) || file.size > 10 * 1024 * 1024) continue;
    const src = URL.createObjectURL(file);
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
      if(photos.length >= 9) {
        URL.revokeObjectURL(src);
        break;
      }
      const photo = {src, name:file.name};
      photos.push(photo);
      addFrame(photo, photos.length - 1);
    } catch {
      URL.revokeObjectURL(src);
    }
  }
  if(photos.length > first) {
    openPhoto(first, upload);
    hint.textContent = '已添加相片，仅在此页面的当前会话中展示';
  } else {
    hint.textContent = photos.length >= 9 ? '相册最多展示 9 张' : '请选择不超过 10 MB 的 JPG、PNG、WebP 或 AVIF 图片';
  }
});

try {
  const backdrop = landscape(document.querySelector('.landscape'));
  backdrop.resize();
  backdrop.draw(0);
  const {createScene} = await import('./scene.js');
  updateScene = createScene(stage, backdrop, floating, toggleTree);
  morph.disabled = false;
  hint.textContent = treeHint;
} catch {
  morph.disabled = true;
  floating.hidden = true;
  const message = document.createElement('p');
  message.className = 'error';
  message.textContent = '暂时无法启动 3D 场景。可以继续浏览冬夜相册。';
  stage.append(message);
  hint.textContent = '冬夜相册仍可打开';
}
