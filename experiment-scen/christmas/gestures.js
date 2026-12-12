// Keep ownership of a contact until release, even when the scene moves underneath it.
export function bindGestures(stage, {begin, drag, tap, end, beginPinch, pinch, hold}) {
  const contacts = new Map();
  let mode = 'idle', firstGap = 0, zoomAnchor, heldSeconds = 0;

  // Use the scene's clock so background tabs, cancelled touches and pinches cannot fire a late wish.
  function advance(seconds) {
    if (mode !== 'single' || !hold) return;
    const finger = contacts.values().next().value;
    if (!finger.action?.star || finger.dragged || finger.held) return;
    heldSeconds += seconds;
    if (heldSeconds + 1e-6 < 1) return;
    finger.held = true;
    hold();
  }

  function gap() {
    const [a, b] = contacts.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function cancel() {
    if (mode === 'single') end(contacts.values().next().value, true);
    contacts.clear();
    mode = 'idle';
    stage.removeAttribute('data-dragging');
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || contacts.has(event.pointerId)) return;
    const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
    const contact = {
      touch, pointerType: event.pointerType, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
      startTime: event.timeStamp, stamp: event.timeStamp, dragged: false,
      slop: touch ? 10 : 6, radius: Math.min(13, Math.max(8, Math.max(event.width || 1, event.height || 1) / 2)),
    };
    stage.setPointerCapture(event.pointerId);
    contacts.set(event.pointerId, contact);
    if (contacts.size === 1) {
      mode = 'single';
      heldSeconds = 0;
      contact.action = begin(contact);
    } else if (contacts.size === 2 && mode === 'single') {
      const first = contacts.values().next().value;
      end(first, true);
      if (first.pointerType !== 'touch' || contact.pointerType !== 'touch') {
        mode = 'blocked';
        return;
      }
      mode = 'pinch';
      firstGap = gap();
      zoomAnchor = beginPinch();
      stage.setAttribute('data-dragging', '');
    } else mode = 'blocked';
  });

  function move(contact, event) {
    const {x, y, stamp} = contact;
    contact.x = event.clientX;
    contact.y = event.clientY;
    contact.stamp = event.timeStamp;
    if (mode === 'pinch') {
      const distance = gap();
      if (firstGap < 20) firstGap = distance;
      else pinch(zoomAnchor, Math.max(18, distance) / firstGap);
    } else if (mode === 'single' && !contact.held) {
      const totalX = contact.x - contact.startX, totalY = contact.y - contact.startY;
      if (!contact.dragged && Math.hypot(totalX, totalY) <= contact.slop) return;
      const dx = contact.dragged ? contact.x - x : totalX;
      const dy = contact.dragged ? contact.y - y : totalY;
      if (!contact.dragged) stage.setAttribute('data-dragging', '');
      contact.dragged = true;
      if (dx || dy) drag(contact, dx, dy, Math.min(.08, Math.max(.008, (contact.stamp - stamp) / 1000)));
    }
  }

  stage.addEventListener('pointermove', event => {
    const contact = contacts.get(event.pointerId);
    if (contact) move(contact, event);
  });

  function release(event, cancelled) {
    const contact = contacts.get(event.pointerId);
    if (!contact) return;
    if (mode === 'single') {
      if (!cancelled && (event.clientX !== contact.x || event.clientY !== contact.y)) move(contact, event);
      contact.stamp = event.timeStamp;
      const brief = !contact.touch || contact.stamp - contact.startTime <= 480;
      if (!cancelled && !contact.held && !contact.dragged && brief) tap(contact);
      end(contact, cancelled);
    }
    contacts.delete(event.pointerId);
    // The remaining finger after a pinch cannot become a tap, swipe or orbit.
    mode = contacts.size ? 'blocked' : 'idle';
    if (!contacts.size) stage.removeAttribute('data-dragging');
  }
  stage.addEventListener('pointerup', event => release(event, false));
  stage.addEventListener('pointercancel', event => release(event, true));
  stage.addEventListener('lostpointercapture', event => release(event, true));
  return {cancel, advance, get active() { return contacts.size > 0; }};
}
