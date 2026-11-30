import {landscape} from './landscape.js';
import {winterMusic} from './music.js';

const stage = document.querySelector('#stage');
const morph = document.querySelector('#morph');
const hint = document.querySelector('#hint');
const navigation = document.querySelector('#photo-controls');
const countdown = document.querySelector('#countdown');
const music = document.querySelector('#music');
const tour = document.querySelector('#tour');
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
  stopTour();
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
let arriving = false;
let tourTime = null;
let cue = 0;
const cycle = 30;
const cues = [
  {time:5.7,expanded:true},
  {time:8.7,expanded:true,photo:0},
  {time:13.2,expanded:true,photo:1},
  {time:17.6,expanded:true,photo:2},
  {time:21.8,expanded:true},
  {time:24.0,expanded:false},
];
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

function setView(scattered, index=-1) {
  expanded = scattered;
  selected = index;
  renderState();
}

function setTourControl(active) {
  const label = active ? '暂停自动演示' : '启动自动演示';
  tour.textContent = active ? 'Ⅱ' : '▷';
  tour.setAttribute('aria-pressed', String(active));
  tour.setAttribute('aria-label', label);
  tour.title = label;
}

function startTour() {
  arriving = false;
  tourTime = 0;
  cue = 0;
  setTourControl(true);
  setView(false);
}

function stopTour() {
  arriving = false;
  if (tourTime === null) return;
  tourTime = null;
  setTourControl(false);
}

function focusPhoto(index) {
  arriving = false;
  const photo = (index + scene.photoCount) % scene.photoCount;
  nextPhoto = (photo + 1) % scene.photoCount;
  setView(true,photo);
}

function closePhoto() {
  if (selected < 0) return;
  const returnFocus = navigation.contains(document.activeElement);
  setView(expanded);
  if (returnFocus) morph.focus();
}

function toggleTree() {
  if (navigation.contains(document.activeElement)) morph.focus();
  arriving = !expanded;
  setView(!expanded);
}

function clickScene(index) {
  if (index >= 0 && index !== selected) focusPhoto(index);
  else if (selected >= 0) closePhoto();
  else toggleTree();
}

function advance(delta, amount) {
  if (tourTime === null) {
    if (arriving && amount>=.88) focusPhoto(nextPhoto);
    return;
  }
  tourTime += delta;
  if (tourTime>=cycle) {
    tourTime -= cycle;
    cue=0;
  }
  while (cue<cues.length && tourTime>=cues[cue].time) {
    const step=cues[cue++];
    setView(step.expanded, step.photo ?? -1);
  }
}

function manual(action) {
  return event => {
    stopTour();
    action(event);
  };
}

try {
  const backdrop = landscape(document.querySelector('.landscape'));
  backdrop.resize();
  backdrop.draw(0);
  const {createScene} = await import('./scene.js');
  scene = createScene(stage, backdrop, {onClick:clickScene,onInput:stopTour,onFrame:advance});
  morph.disabled = false;
  tour.disabled = false;
  tour.addEventListener('click', () => tourTime === null ? startTour() : stopTour());
  morph.addEventListener('click', manual(toggleTree));
  previousButton.addEventListener('click', manual(() => focusPhoto(selected - 1)));
  nextButton.addEventListener('click', manual(() => focusPhoto(selected + 1)));
  closeButton.addEventListener('click', manual(closePhoto));
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') stopTour();
    if (event.key === 'Escape') {
      stopTour();
      closePhoto();
    }
    if (selected >= 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      stopTour();
      focusPhoto(selected + (event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.target === stage && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      stopTour();
      clickScene(-1);
    }
  });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  reduce.addEventListener('change',event=>{if(event.matches) stopTour()});
  if (reduce.matches) renderState();
  else startTour();
} catch (error) {
  console.error(error);
  hint.textContent = '此浏览器暂时无法运行 3D 场景';
}
