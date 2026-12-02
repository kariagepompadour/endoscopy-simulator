import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bindPhoneDrag} from '../src/phone-drag.mjs';

test('the optional phone drag follows vertical distance and reverses direction', () => {
  const surface = new EventTarget();
  let captured = null;
  surface.setPointerCapture = id => { captured = id; };
  surface.hasPointerCapture = id => captured === id;
  surface.releasePointerCapture = () => { captured = null; };
  surface.toggleAttribute = () => {};
  const distances = [];
  const enable = bindPhoneDrag(surface, distance => distances.push(distance));
  const send = (type, x, y, pointerId = 1) => {
    surface.dispatchEvent(Object.assign(new Event(type), {
      clientX: x, clientY: y, pointerId, isPrimary: pointerId === 1, button: 0,
    }));
  };

  send('pointerdown', 10, 100);
  send('pointermove', 10, 70);
  assert.deepEqual(distances, []);

  enable(true);
  send('pointerdown', 10, 100);
  send('pointermove', 12, 97);
  send('pointermove', 12, 75);
  send('pointermove', 12, 75);
  send('pointermove', 12, 20, 2);
  send('pointermove', 12, 86);
  send('pointerup', 12, 90);
  assert.deepEqual(distances, [25, -11, -4]);
  assert.equal(captured, null);

  send('pointerdown', 10, 100);
  send('pointermove', 22, 99);
  send('pointermove', 22, 50);
  send('pointerdown', 10, 100);
  send('pointercancel', 10, 80);
  send('pointermove', 10, 60);
  assert.deepEqual(distances, [25, -11, -4]);
});
