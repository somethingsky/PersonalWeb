import {landscape} from './landscape.js';
import {winterMusic} from './music.js';

const stage = document.querySelector('#stage');
const morph = document.querySelector('#morph');
const hint = document.querySelector('#hint');
const navigation = document.querySelector('#photo-controls');
const countdown = document.querySelector('#countdown');
const music = document.querySelector('#music');
const audio = document.querySelector('#soundtrack');
const musicStatus = document.querySelector('#music-status');
const sceneHint = '拖动旋转 · 滚轮或双指缩放 · 点装饰或相框';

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

const soundtrack = winterMusic(audio);
function updateMusicButton() {
  const playing = !audio.paused;
  music.setAttribute('aria-pressed', String(playing));
  music.setAttribute('aria-label', playing ? '暂停音乐' : '播放音乐');
  music.title = (playing ? '暂停' : '播放') + ' Sinos de Natal';
}
function showMusicError() {
  updateMusicButton();
  musicStatus.textContent = '暂时无法播放 Sinos de Natal';
  musicStatus.hidden = false;
}
audio.addEventListener('play', updateMusicButton);
audio.addEventListener('pause', updateMusicButton);
audio.addEventListener('error', showMusicError);
window.addEventListener('pagehide', () => audio.pause());
music.addEventListener('click', async () => {
  if (!audio.paused) {
    audio.pause();
    return;
  }
  musicStatus.hidden = true;
  try {
    await soundtrack.play();
  } catch (error) {
    if (error.name !== 'AbortError') showMusicError();
  }
});

let scene;
let expanded = false;
let selected = -1;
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
    hint.textContent = sceneHint + (expanded ? ' · 点空白处聚合' : ' · 点空白处散开');
  }
}

function setView(scattered, index=-1) {
  expanded = scattered;
  selected = index;
  renderState();
}

function focusPhoto(index) {
  const photo = (index + scene.photoCount) % scene.photoCount;
  setView(expanded, photo);
}

function closePhoto() {
  if (selected < 0) return;
  const returnFocus = navigation.contains(document.activeElement);
  setView(expanded);
  if (returnFocus) morph.focus();
}

function toggleTree() {
  if (navigation.contains(document.activeElement)) morph.focus();
  setView(!expanded);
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
  scene = createScene(stage, backdrop, {onClick: clickScene, sampleMusic: soundtrack.sample});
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
    if (event.target !== stage || event.defaultPrevented) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      clickScene(-1);
    }
    if (event.key.startsWith('Arrow')) {
      const horizontal = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const vertical = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown');
      event.preventDefault();
      scene.rotate(horizontal, vertical);
    }
  });
  renderState();
} catch (error) {
  console.error(error);
  hint.textContent = '此浏览器暂时无法运行 3D 场景';
}
