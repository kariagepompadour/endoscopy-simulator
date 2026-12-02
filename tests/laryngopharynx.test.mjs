import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ANTERIOR_COMMISSURE, REST_OPENING, VOCAL_PROCESS, breathingOffsetX, epiglottisDistance,
  extractSurface, floorHeight, glotticHalfWidth, laryngopharynxField, regionWeight, sampleField} from '../src/laryngopharynx.mjs';

const air = (x, y, z) => laryngopharynxField(x, y, z, REST_OPENING) < 0;
// Height of the first tissue met when looking straight down from above.
function surfaceBelow(x, y, from = 6) {
  let z = from;
  while (z > -12 && air(x, y, z)) z -= .02;
  return z;
}

test('the glottis is an inverted V with its apex at the anterior commissure', () => {
  assert.ok(glotticHalfWidth(ANTERIOR_COMMISSURE + .1) < 0);
  assert.ok(glotticHalfWidth(1) < glotticHalfWidth(-1));
  assert.ok(glotticHalfWidth(VOCAL_PROCESS) > glotticHalfWidth(0));
  assert.ok(air(0, 0, -.2), 'the glottic slit is open at rest');
  assert.ok(!air(.9, 0, -.2), 'the true fold lies lateral to the slit');
  assert.ok(air(0, 0, -6), 'the slit continues into the trachea');
});

test('false folds sit lateral to and above the true folds, with a ventricle between', () => {
  // The fold shelf is fixed; only the slit width changes with breathing.
  const at = x => surfaceBelow(x, -.5);
  assert.ok(at(1.75) > at(.9) + .4, 'vestibular fold is higher than the true fold');
  assert.ok(at(1.32) < at(.9) - .2, 'ventricle groove between the two folds');
});

test('one pair of arytenoid mounds on the posterior rim, with a notch between', () => {
  const mound = surfaceBelow(1.1, -2.9), notch = surfaceBelow(0, -3.1);
  assert.ok(mound > notch + .8);
  assert.ok(Math.abs(surfaceBelow(-1.1, -2.9) - mound) < 1e-6);
  // No further mounds between and beside them.
  assert.ok(surfaceBelow(2.2, -2.9) < mound - .5);
});

test('piriform recesses are deep blind pockets beside the aryepiglottic folds', () => {
  for (const side of [-1, 1]) {
    const rim = surfaceBelow(side * 2.45, -.5);
    const pocket = surfaceBelow(side * 4.9, -.8);
    assert.ok(pocket < rim - 6, 'recess drops well below the rim');
    assert.ok(pocket > -11, 'recess ends blindly');
  }
});

test('the esophageal inlet is a closed transverse slit behind the cricoid', () => {
  assert.ok(surfaceBelow(1.5, -4.7) > 0, 'postcricoid mucosa stays near the arytenoid level');
  assert.ok(!air(0, -4.6, -.6) && !air(0, -5.6, -.6), 'no wide round opening');
  assert.ok(air(0, -5.1, -1), 'a narrow slit leads to the esophagus');
  assert.ok(air(0, -5.1, -5), 'the upper esophagus continues below');
  assert.ok(!air(0, -4, -5), 'a party wall separates trachea and esophagus');
});

test('the epiglottis is a thin leaf with its free margin above the inlet', () => {
  const free = surfaceBelow(0, 3.76, 8);
  assert.ok(free > 3 && free < 3.6);
  assert.ok(epiglottisDistance(0, 3.76 - .6, 2.5) > 0 && epiglottisDistance(0, 3.76 + .6, 2.5) > 0,
    'thin in the anteroposterior direction');
  assert.ok(floorHeight(0, 4.6) < floorHeight(0, 6.5), 'vallecula in front of the leaf');
});

test('breathing moves both free margins outward together and leaves the false folds', () => {
  assert.ok(breathingOffsetX(.3, -1, 0) > .1);
  assert.equal(breathingOffsetX(-.3, -1, 0), -breathingOffsetX(.3, -1, 0));
  assert.equal(breathingOffsetX(.3, 2.5, 0), 0);
  assert.ok(Math.abs(breathingOffsetX(1.9, -1, 0)) < .01);
  for (let i = -30; i < 30; i++) {
    const x = .05 * i;
    assert.ok(x + breathingOffsetX(x, -1, 0) < x + .05 + breathingOffsetX(x + .05, -1, 0));
  }
});

test('the region blends fully in its core and not at all outside it', () => {
  assert.equal(regionWeight(0), 1);
  assert.equal(regionWeight(17), 0);
  assert.equal(regionWeight(-11), 0);
});

test('the surface extracts with finite normals', () => {
  const mesh = extractSurface(sampleField((x, y, z) => laryngopharynxField(x, y, z, REST_OPENING),
    {min: [-3, -4, -2], max: [3, 4, 4]}, .25));
  assert.ok(mesh.indices.length > 1000);
  assert.ok(mesh.normals.every(Number.isFinite));
});
