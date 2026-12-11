import assert from 'node:assert/strict';
import test from 'node:test';
import {bindGestures} from '../experiment-scen/christmas/gestures.js';

function input() {
  const stage = new EventTarget();
  stage.setPointerCapture = stage.setAttribute = stage.removeAttribute = () => {};
  const events = [];
  const gestures = bindGestures(stage, {
    begin: () => { events.push('begin'); return 'tree'; },
    drag: (contact, dx, dy) => events.push(['drag', dx, dy]),
    tap: contact => events.push(['tap', contact.action]),
    end: (_, cancelled) => events.push(cancelled ? 'cancel' : 'end'),
    beginPinch: () => 1.25,
    pinch: (anchor, scale) => events.push(['zoom', anchor * scale]),
  });
  function send(type, id, x, y, stamp, pointerType = 'touch') {
    const event = new Event(type);
    Object.assign(event, {button: 0, pointerId: id, pointerType, clientX: x, clientY: y, width: 12, height: 12});
    Object.defineProperty(event, 'timeStamp', {value: stamp});
    stage.dispatchEvent(event);
  }
  return {send, events, gestures};
}

test('a slightly unsteady finger taps its original target; a long hold does not', () => {
  const {send, events} = input();
  send('pointerdown', 1, 40, 40, 0);
  send('pointermove', 1, 46, 45, 50);
  send('pointerup', 1, 47, 44, 85);
  send('pointerdown', 2, 40, 40, 100);
  send('pointerup', 2, 40, 40, 700);
  assert.deepEqual(events, ['begin', ['tap', 'tree'], 'end', 'begin', 'end']);
});

test('a release beyond tap slop is a drag even if the last move event was coalesced', () => {
  const {send, events} = input();
  send('pointerdown', 1, 100, 100, 0);
  send('pointerup', 1, 56, 100, 70);
  assert.deepEqual(events, ['begin', ['drag', -44, 0], 'end']);
});

test('pinch cancels a drag, scales from the initial gap, and consumes both releases', () => {
  const {send, gestures, events} = input();
  send('pointerdown', 1, 0, 0, 0);
  send('pointermove', 1, 12, 0, 10);
  send('pointerdown', 2, 112, 0, 20);
  send('pointermove', 2, 162, 0, 45);
  send('pointermove', 2, 212, 0, 65);
  send('pointerup', 2, 212, 0, 75);
  send('pointermove', 1, 85, 30, 90);
  send('pointerup', 1, 85, 30, 100);
  assert.deepEqual(events, ['begin', ['drag', 12, 0], 'cancel', ['zoom', 1.875], ['zoom', 2.5]]);
  assert.equal(gestures.active, false);
  send('pointerdown', 3, 40, 60, 120);
  send('pointerup', 3, 40, 60, 175);
  assert.deepEqual(events.slice(-3), ['begin', ['tap', 'tree'], 'end']);
});

test('loss of capture and a backgrounded page clear gestures without a late tap', () => {
  const {send, gestures, events} = input();
  send('pointerdown', 1, 0, 0, 0);
  send('lostpointercapture', 1, 0, 0, 40);
  send('pointerup', 1, 0, 0, 55);
  send('pointerdown', 2, 40, 40, 65);
  gestures.cancel();
  send('pointerup', 2, 40, 40, 85);
  assert.deepEqual(events, ['begin', 'cancel', 'begin', 'cancel']);
  assert.equal(gestures.active, false);
});

test('mixed mouse and touch contacts cannot start a two-finger zoom', () => {
  const {send, events} = input();
  send('pointerdown', 1, 40, 40, 0, 'mouse');
  send('pointerdown', 2, 100, 40, 10);
  send('pointermove', 2, 160, 40, 40);
  send('pointerup', 1, 40, 40, 55, 'mouse');
  send('pointerup', 2, 160, 40, 75);
  assert.deepEqual(events, ['begin', 'cancel']);
});

test('mouse drag and mouse click retain their own movement and hold thresholds', () => {
  const {send, events} = input();
  send('pointerdown', 1, 50, 40, 0, 'mouse');
  send('pointerup', 1, 50, 40, 650, 'mouse');
  send('pointerdown', 1, 50, 40, 700, 'mouse');
  send('pointermove', 1, 57, 40, 715, 'mouse');
  send('pointerup', 1, 57, 40, 725, 'mouse');
  assert.deepEqual(events, ['begin', ['tap', 'tree'], 'end', 'begin', ['drag', 7, 0], 'end']);
});
