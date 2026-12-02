export function bindPhoneDrag(surface, onDrag) {
  let enabled = false;
  let gesture = null;

  function stop() {
    const pointer = gesture?.pointer;
    gesture = null;
    if (pointer !== undefined && surface.hasPointerCapture(pointer)) {
      surface.releasePointerCapture(pointer);
    }
  }

  function move(event) {
    if (gesture?.pointer !== event.pointerId) return;
    const dy = gesture.y - event.clientY;
    if (!gesture.vertical) {
      const dx = event.clientX - gesture.x;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        stop();
        return;
      }
      gesture.vertical = true;
    }
    gesture.y = event.clientY;
    if (dy) onDrag(dy);
  }

  surface.addEventListener('pointerdown', event => {
    if (!enabled || !event.isPrimary || event.button !== 0 || gesture) return;
    gesture = {pointer: event.pointerId, x: event.clientX, y: event.clientY, vertical: false};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', event => {
    if (gesture?.pointer !== event.pointerId) return;
    move(event);
    stop();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    surface.addEventListener(type, event => {
      if (gesture?.pointer === event.pointerId) stop();
    });
  }

  return active => {
    stop();
    enabled = active;
    surface.toggleAttribute('data-drag-enabled', active);
  };
}
