import {landscape} from './landscape.js';
import {winterMusic} from './music.js';

const stage = document.querySelector('#stage');
const hint = document.querySelector('#hint');
const navigation = document.querySelector('#photo-controls');
const arrival = document.querySelector('#arrival');
const music = document.querySelector('#music');
const audio = document.querySelector('#soundtrack');
const musicStatus = document.querySelector('#music-status');
const musicCue = document.querySelector('#music-cue');
let cueTimer, hasSeenCue = false;
function updateCue() {
  const eligible = expanded && selected < 0 && audio.paused && !reduced.matches && musicStatus.hidden;
  if (!eligible) {
    clearTimeout(cueTimer);
    musicCue.hidden = true;
  } else if (!hasSeenCue) {
    hasSeenCue = true;
    musicCue.hidden = false;
    cueTimer = setTimeout(() => { musicCue.hidden = true; }, 4400);
  }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = matchMedia('(pointer: coarse)');
const winter = stage.closest('.winter');
let touchInput = coarsePointer.matches;
winter.toggleAttribute('data-touch', touchInput);
let pendingOpening=Boolean(arrival);
let hold=0;
const autoRotate = () => !audio.paused && !reduced.matches && !pendingOpening;
function takeControl() {
  if (!pendingOpening || arrival?.isConnected) return;
  pendingOpening=false;
  updateMusicButton();
}
function advanceOpening(delta) {
  if (!pendingOpening || arrival?.isConnected) return;
  hold+=delta;
  if (hold<1.5) return;
  takeControl();
  if (!reduced.matches && selected<0 && !expanded) setView(true);
}
function starCue() {
  soundtrack.reveal().catch(()=>{
    audio.pause();
    musicStatus.textContent='轻点右上角 ♫ 开启音乐';
    musicStatus.hidden=false;
    updateMusicButton();
  });
}

const soundtrack = winterMusic(audio);
function updateMusicButton() {
  const playing = !audio.paused;
  if (playing) hasSeenCue = true;
  music.setAttribute('aria-pressed', String(playing));
  music.setAttribute('aria-label', playing ? '暂停音乐' : '播放音乐');
  music.title = (playing ? '暂停' : '播放') + ' Sinos de Natal';
  stage.toggleAttribute('data-playing', autoRotate());
  if (scene) renderHint();
}
function showMusicError() {
  musicStatus.textContent = '暂时无法播放 Sinos de Natal';
  musicStatus.hidden = false;
  updateMusicButton();
}
audio.addEventListener('play', updateMusicButton);
audio.addEventListener('pause', updateMusicButton);
audio.addEventListener('error', showMusicError);
reduced.addEventListener('change', updateMusicButton);
function setTouchInput(value) {
  if (touchInput === value) return;
  touchInput = value;
  winter.toggleAttribute('data-touch', value);
  if (scene) renderHint();
}
coarsePointer.addEventListener('change', event => setTouchInput(event.matches));
function trackPointer(event) {
  setTouchInput(event.pointerType === 'touch' || event.pointerType === 'pen');
}
winter.addEventListener('pointerdown', trackPointer, {capture: true, passive: true});
winter.addEventListener('pointerover', trackPointer, {passive: true});
window.addEventListener('pagehide', () => audio.pause());
async function toggleMusic() {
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
}

// After a canvas pinch, mobile browsers can deliver pointerup but omit the subsequent click.
// Start media inside that release gesture; a compatibility click belongs to the same tap.
let directPress = null;
let directInput = false;
music.addEventListener('pointerdown', event => {
  directInput = event.pointerType === 'touch' || event.pointerType === 'pen';
  directPress = directInput && event.isPrimary && event.button === 0
    ? {id: event.pointerId, x: event.clientX, y: event.clientY}
    : null;
});
function movedOffTap(event) {
  return Math.hypot(event.clientX - directPress.x, event.clientY - directPress.y) > 12;
}
music.addEventListener('pointermove', event => {
  if (directPress?.id === event.pointerId && movedOffTap(event)) directPress = null;
});
music.addEventListener('pointercancel', () => { directPress = null; });
music.addEventListener('lostpointercapture', () => { directPress = null; });
music.addEventListener('pointerup', event => {
  if (directPress?.id !== event.pointerId) return;
  const moved = movedOffTap(event);
  directPress = null;
  const bounds = music.getBoundingClientRect();
  if (!moved && event.clientX >= bounds.left && event.clientX <= bounds.right &&
      event.clientY >= bounds.top && event.clientY <= bounds.bottom) toggleMusic();
});
music.addEventListener('click', event => {
  if (directInput && (event.detail > 0 || event.pointerType === 'touch' || event.pointerType === 'pen')) return;
  toggleMusic();
});

let scene;
let expanded = false;
let selected = -1;
const previousButton = document.querySelector('#previous');
const nextButton = document.querySelector('#next');
const closeButton = document.querySelector('#close-photo');

function renderHint() {
  updateCue();
  if (selected >= 0) {
    const guide = touchInput ? '左右划换片 · 双指缩放 · 下划收起' : '左右切换 · 滚轮缩放 · 轻点收起';
    hint.textContent = scene.photoName(selected) + ' · ' + (selected + 1) + ' / ' + scene.photoCount + ' · ' + guide;
  } else {
    const controls = [
      expanded ? '点灯带内侧聚合' : '点树身附近散开',
      autoRotate() ? '随音乐旋转' : touchInput ? '单指拖动旋转' : '拖动旋转',
      touchInput ? '双指缩放' : '滚轮缩放',
      touchInput ? '点相框看照片' : '点相框或按 P 看照片',
    ];
    if (expanded && !reduced.matches) controls.push(touchInput ? '轻划礼物或彩球' : '掠过礼物和彩球');
    hint.replaceChildren();
    for (const label of controls) {
      const action = document.createElement('span');
      action.textContent = label;
      hint.append(action);
    }
  }
}

function renderState() {
  scene.setState(expanded, selected);
  navigation.hidden = selected < 0;
  winter.toggleAttribute('data-viewing', selected >= 0);
  stage.setAttribute('aria-pressed', String(expanded));
  stage.setAttribute('aria-label', selected >= 0 ? '收起当前相框' : expanded ? '聚合圣诞树' : '散开圣诞树');
  renderHint();
}

function setView(scattered, index=-1) {
  takeControl();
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
  if (returnFocus) stage.focus();
}

function clickScene(index, nearTree = false) {
  if (index >= 0 && index !== selected) focusPhoto(index);
  else if (selected >= 0) closePhoto();
  else if (nearTree) setView(!expanded);
}

try {
  const backdrop = landscape(document.querySelector('.landscape'));
  backdrop.resize();
  backdrop.draw(0);
  const {createScene} = await import('./scene.js');
  scene = createScene(stage, backdrop, {onClick: clickScene, sampleMusic: soundtrack.sample, autoRotate, reduced, starCue, advanceOpening});
  if (arrival) {
    stage.inert=true;
    const {invite}=await import('./invite.js');
    invite(arrival,scene,soundtrack);
    for(const event of ['pointerdown','wheel','keydown','click'])
      winter.addEventListener(event,takeControl,{capture:true,passive:true});
  }
  stage.removeAttribute('aria-disabled');
  stage.addEventListener('click', event => {
    // Pointer activation is handled by the 3D hit test. Assistive click activation has no pointer.
    if (event.detail === 0 && !event.pointerType) clickScene(-1, true);
  });
  previousButton.addEventListener('click', () => focusPhoto(selected - 1));
  nextButton.addEventListener('click', () => focusPhoto(selected + 1));
  closeButton.addEventListener('click', closePhoto);
  document.addEventListener('keydown', event => {
    if (arrival?.isConnected) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') closePhoto();
    if (event.key.toLowerCase() === 'p' && !event.repeat && selected < 0) {
      event.preventDefault();
      focusPhoto(0);
      return;
    }
    if (selected >= 0 && ['+', '=', '-', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      scene.zoomPhoto(event.key === '-' || event.key === 'ArrowDown' ? 1/1.1 : 1.1);
      return;
    }
    if (selected >= 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      focusPhoto(selected + (event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.target !== stage || event.defaultPrevented) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) clickScene(-1, true);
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
  arrival?.remove();
  console.error(error);
  hint.textContent = '此浏览器暂时无法运行 3D 场景';
}
