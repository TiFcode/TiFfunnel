import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TILT, clampTilt, tiltAngle, createState, setTiltTarget, stepWorld, stepSpring,
} from '../src/physics.js';
import { loadSettings, saveSettings, saveStage, loadStage } from '../src/storage.js';
import { STAGES } from '../src/levels.js';

function mem() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

test('înclinarea este limitată la cel mult 20 de grade', () => {
  const c = clampTilt(2, -3);
  assert.ok(tiltAngle(c) <= MAX_TILT + 1e-9);
  assert.ok(Math.abs(tiltAngle(c) - MAX_TILT) < 1e-9);
  const s = createState();
  setTiltTarget(s, 4, 4);
  assert.ok(tiltAngle(s.target) <= MAX_TILT + 1e-9);
  for (let i = 0; i < 400; i++) stepWorld(s, 1 / 60);
  assert.ok(tiltAngle(s.tilt) <= MAX_TILT + 1e-6);
  assert.ok(tiltAngle(s.tilt) > MAX_TILT * 0.98);
});

test('netezirea critic amortizată converge spre țintă fără să depășească limita', () => {
  const tilt = { x: 0, z: 0 };
  const vel = { x: 0, z: 0 };
  const target = clampTilt(0.2, -0.1);
  let prevErr = Math.hypot(target.x, target.z);
  for (let i = 0; i < 240; i++) {
    stepSpring(tilt, vel, target, 1 / 60);
    const err = Math.hypot(target.x - tilt.x, target.z - tilt.z);
    assert.ok(tiltAngle(tilt) <= MAX_TILT + 1e-9);
    if (i > 8) assert.ok(err <= prevErr + 0.01);
    prevErr = err;
  }
  assert.ok(Math.hypot(target.x - tilt.x, target.z - tilt.z) < 0.002);
});

test('bila alunecă spre partea coborâtă în cadrul înclinat', () => {
  const s = createState();
  s.ball.x = 0;
  s.ball.z = 3.2;
  s.ball.vx = 0;
  s.ball.vz = 0;
  s.ball.r = 3.2;
  s.tilt.x = 0.28;
  s.tilt.z = 0;
  s.target.x = 0.28;
  s.target.z = 0;
  const x0 = s.ball.x;
  for (let i = 0; i < 120; i++) stepWorld(s, 1 / 60);
  assert.ok(s.ball.x > x0 + 0.15, 'bila trebuie să meargă spre +X când +X este coborât, x=' + s.ball.x);
});

test('pe pâlnie dreaptă bila ajunge în centru și apoi continuă', () => {
  const s = createState();
  let arrived = false;
  let spawned = false;
  for (let i = 0; i < 60 * 80; i++) {
    const ev = stepWorld(s, 1 / 60);
    if (ev.some((e) => e.type === 'arrive')) arrived = true;
    if (ev.some((e) => e.type === 'spawn')) { spawned = true; break; }
  }
  assert.ok(arrived, 'bila trebuie să ajungă în centru');
  assert.ok(spawned, 'după scufundare apare o bilă nouă');
  assert.equal(s.ball.phase, 'rolling');
});

test('localStorage păstrează doar setări și etapă, cu prefix tifFunnel', () => {
  const store = mem();
  saveSettings({ volume: 0.4, sensitivity: 1.2, muted: true }, store);
  saveStage(2, store);
  assert.equal(loadSettings(store).volume, 0.4);
  assert.equal(loadStage(store), 2);
  for (const k of store.keys()) assert.ok(k.startsWith('tifFunnel'));
  assert.ok(STAGES.length >= 3);
  assert.equal(STAGES[0].name, 'Respirație');
});
