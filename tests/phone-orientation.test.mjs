import assert from 'node:assert/strict';
import {test} from 'node:test';
import {canApplyPhonePose, deviceRotation, relativePhonePose} from '../src/phone-orientation.mjs';

test('manual steering stays with the PC until the phone resumes the current takeover', () => {
  const phone = {sensor_active: true, seq: 8, zero_seq: 2};
  const desktop = {appliedSeq: 7, pcSteeringEpoch: 4, zeroSeq: 2};
  assert.equal(canApplyPhonePose(phone, {...desktop, pcSteeringEpoch: 0}), true);
  assert.equal(canApplyPhonePose(phone, desktop), false);
  assert.equal(canApplyPhonePose({...phone, resumeSteeringEpoch: 3}, desktop), false);
  const resume = {...phone, resumeSteeringEpoch: 4};
  assert.equal(canApplyPhonePose(resume, desktop), true);
  assert.equal(canApplyPhonePose(resume, {...desktop, appliedSeq: 8}), false);
  assert.equal(canApplyPhonePose(resume, {...desktop, zeroPending: true}), false);
  assert.equal(canApplyPhonePose(resume, {...desktop, zeroSeq: 3}), false);
});

function compose(first, second) {
  return first.map(row => second[0].map((_, column) =>
    row.reduce((sum, value, k) => sum + value*second[k][column], 0)));
}

test('a right tilt in a calibrated tilted grip drives lateral input without axial roll', () => {
  const neutral = deviceRotation(30, 66, -13);
  const localTilt = deviceRotation(0, 0, 20);
  const pose = relativePhonePose(neutral, compose(neutral,localTilt));
  assert.ok(Math.abs(pose.roll-20) < 1e-8);
  assert.ok(Math.abs(pose.pitch) < 1e-8);
  assert.ok(Math.abs(pose.yaw) < 1e-8);
});

test('neutral pose and axial twist do not masquerade as lateral bending', () => {
  const neutral = deviceRotation(354, 30, 10);
  const still = relativePhonePose(neutral,neutral);
  assert.ok(Object.values(still).every(angle => Math.abs(angle) < 1e-8));
  const twist = relativePhonePose(neutral,compose(neutral,deviceRotation(15,0,0)));
  assert.ok(Math.abs(twist.yaw-15) < 1e-8);
  assert.ok(Math.abs(twist.roll) < 1e-8);
});
