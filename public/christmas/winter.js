import {landscape} from './landscape.js';
import {winterMusic} from './music.js';

const stage = document.querySelector('#stage');
const morph = document.querySelector('#morph');
const hint = document.querySelector('#hint');
const navigation = document.querySelector('#photo-controls');
const countdown = document.querySelector('#countdown');
const music = document.querySelector('#music');
const treeHint = '轻点散开 · 点相框看立绘 · 拖动旋转 · 双指或滚轮缩放';

function updateCountdown() {
  const now = Date.now();
  const localYear = new Date(now + 8 * 3600_000).getUTCFullYear();
  const christmas = year => Date.UTC(year, 11, 24, 16);
  const thisChristmas = christmas(localYear);
  if (now >= thisChristmas && now < thisChristmas + 86400_000) {
    countdown.textContent = '圣诞快乐';
    return;
  }
  const seconds = Math.max(0, Math.floor(((now < thisChristmas ? thisChristmas : christmas(localYear + 1)) - now) / 1000));
  countdown.textContent = '距圣诞 ' + Math.floor(seconds / 86400) + ' 天 ' +
    String(Math.floor(seconds / 3600) % 24).padStart(2, '0') + ' 时 ' +
    String(Math.floor(seconds / 60) % 60).padStart(2, '0') + ' 分';
}
updateCountdown();
setInterval(updateCountdown, 1000);

const soundtrack = winterMusic();
music.addEventListener('click', async () => {
  music.disabled = true;
  try {
    const playing = await soundtrack.toggle();
    const label = playing ? '关闭音乐' : '播放音乐';
    music.setAttribute('aria-pressed', String(playing));
    music.setAttribute('aria-label', label);
    music.title = label;
  } catch {
    hint.textContent = '当前浏览器无法播放音乐';
  } finally {
    music.disabled = false;
  }
});

let scene;
let expanded = false;
let selected = -1;
let nextPhoto = 0;
let arrivalTimer;
const previousButton = document.querySelector('#previous');
const nextButton = document.querySelector('#next');
const closeButton = document.querySelector('#close-photo');

function renderState() {
  scene.setState(expanded, selected);
  navigation.hidden = selected < 0;
  const label = expanded ? '聚合圣诞树' : '散开圣诞树';
  morph.setAttribute('aria-label', label);
  morph.title = label;
  morph.setAttribute('aria-pressed', String(expanded));
  if (selected >= 0) {
    hint.textContent = scene.photoName(selected) + ' · ' + (selected + 1) + ' / ' + scene.photoCount + ' · 用右侧箭头切换，点空白处关闭';
  } else {
    hint.textContent = expanded ? '点击漂浮相框查看立绘 · 点击空白处聚合' : treeHint;
  }
}

function focusPhoto(index) {
  clearTimeout(arrivalTimer);
  expanded = true;
  selected = (index + scene.photoCount) % scene.photoCount;
  nextPhoto = (selected + 1) % scene.photoCount;
  renderState();
}

function closePhoto() {
  if (selected < 0) return;
  const returnFocus = navigation.contains(document.activeElement);
  selected = -1;
  renderState();
  if (returnFocus) morph.focus();
}

function toggleTree() {
  clearTimeout(arrivalTimer);
  if (navigation.contains(document.activeElement)) morph.focus();
  expanded = !expanded;
  selected = -1;
  renderState();
  if (expanded) arrivalTimer = setTimeout(() => focusPhoto(nextPhoto), 1260);
}

function clickScene(index) {
  if (index >= 0 && index !== selected) focusPhoto(index);
  else if (selected >= 0) closePhoto();
  else toggleTree();
}

try {
  const backdrop = landscape(document.querySelector('.landscape'));
  backdrop.resize();
  backdrop.draw(0);
  const {createScene} = await import('./scene.js');
  scene = createScene(stage, backdrop, clickScene);
  morph.disabled = false;
  morph.addEventListener('click', toggleTree);
  previousButton.addEventListener('click', () => focusPhoto(selected - 1));
  nextButton.addEventListener('click', () => focusPhoto(selected + 1));
  closeButton.addEventListener('click', closePhoto);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePhoto();
    if (selected >= 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      focusPhoto(selected + (event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.target === stage && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      clickScene(-1);
    }
  });
  renderState();
} catch (error) {
  console.error(error);
  hint.textContent = '此浏览器暂时无法运行 3D 场景';
}
