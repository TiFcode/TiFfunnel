import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TILT, TAIL_LENGTH, clampTilt, tiltAngle, tailRadius, tailY, funnelY,
  createState, setTiltTarget, stepWorld, stepSpring,
} from '../src/physics.js';
import { HOLE_RADIUS, STAGES } from '../src/levels.js';
import { loadSettings, saveSettings, saveStage, loadStage, loadMode, saveMode } from '../src/storage.js';
import { LEVELS as P_LEVELS, R_MAX as P_RMAX } from '../src/parallax/levels.js';
import { createLevelState as pCreate, stepPhysics as pStep } from '../src/parallax/physics.js';

function mem() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

test('înclinarea este limitată la cel mult 20 de grade și converge lin', () => {
  const c = clampTilt(2, -3);
  assert.ok(Math.abs(tiltAngle(c) - MAX_TILT) < 1e-9);
  const tilt = { x: 0, z: 0 };
  const vel = { x: 0, z: 0 };
  const target = clampTilt(0.2, -0.1);
  for (let i = 0; i < 240; i++) {
    stepSpring(tilt, vel, target, 1 / 60);
    assert.ok(tiltAngle(tilt) <= MAX_TILT + 1e-9);
  }
  assert.ok(Math.hypot(target.x - tilt.x, target.z - tilt.z) < 0.002);
});

test('coada ascuțită a pâlniei pornește din baza pâlniei și se subțiază până la vârf', () => {
  assert.ok(Math.abs(tailRadius(0) - HOLE_RADIUS) < 1e-6);
  assert.ok(tailRadius(0.5) < tailRadius(0));
  assert.ok(tailRadius(1) <= 0.03);
  assert.ok(Math.abs(tailY(0) - funnelY(HOLE_RADIUS)) < 1e-6);
  assert.ok(Math.abs((tailY(0) - tailY(1)) - TAIL_LENGTH) < 1e-6);
  assert.ok(TAIL_LENGTH >= 15);
});

test('modul Zbor pornește bila dinspre privitor, aterizează pe pâlnie și ajunge în centru', () => {
  const s = createState('zbor');
  assert.equal(s.ball.phase, 'flying');
  assert.ok(s.ball.z > 12, 'bila trebuie să pornească din față, aproape de privitor');
  let landed = false;
  let arrived = false;
  let respawned = false;
  for (let i = 0; i < 60 * 90; i++) {
    const ev = stepWorld(s, 1 / 60);
    if (ev.some((e) => e.type === 'land')) landed = true;
    if (ev.some((e) => e.type === 'arrive')) arrived = true;
    if (ev.some((e) => e.type === 'spawn')) { respawned = true; break; }
  }
  assert.ok(landed, 'bila trebuie să aterizeze pe pâlnie');
  assert.ok(arrived, 'bila trebuie să ajungă în centrul luminos');
  assert.ok(respawned, 'după sosire pornește o bilă nouă dinspre privitor');
  assert.equal(s.ball.phase, 'flying');
});

test('modul BallRoll pornește bila pe pâlnie și alunecă spre partea coborâtă', () => {
  const s = createState('ballroll');
  assert.equal(s.ball.phase, 'rolling');
  s.ball.x = 0; s.ball.z = 3.2; s.ball.vx = 0; s.ball.vz = 0; s.ball.r = 3.2;
  s.tilt.x = 0.28; s.target.x = 0.28;
  for (let i = 0; i < 120; i++) stepWorld(s, 1 / 60);
  assert.ok(s.ball.x > 0.15);
});

test('persistența localStorage salvează modul, setările și etapa cu prefix tifFunnel_', () => {
  const store = mem();
  assert.equal(loadMode(store), 'zbor');
  saveMode('parallax', store);
  assert.equal(loadMode(store), 'parallax');
  saveMode('ballroll', store);
  assert.equal(loadMode(store), 'ballroll');
  saveMode('invalid', store);
  assert.equal(loadMode(store), 'zbor');
  saveSettings({ volume: 0.4, sensitivity: 1.2, muted: true }, store);
  saveStage(2, store);
  assert.equal(loadSettings(store).volume, 0.4);
  assert.equal(loadStage(store), 2);
  for (const k of store.keys()) assert.ok(k.startsWith('tifFunnel_'));
  assert.equal(STAGES[0].name, 'Respirație');
});

test('modul Parallax păstrează exact logica v1 (12 niveluri, obstacole, inele, captură și timp)', () => {
  assert.equal(P_LEVELS.length, 12);
  // Test coliziune cu cristal
  const lvlB = {
    ...P_LEVELS[0], gravity: 0, vortexSpin: 0,
    balls: [{ r: 3.0, angle: 0, tangentSpeed: 0 }],
    bumpers: [{ r: 4.0, angle: 0, radius: 0.5, orbitSpeed: 0 }],
    rings: [], zones: [],
  };
  const sb = pCreate(lvlB);
  sb.balls[0].vx = 6;
  let hit = false;
  for (let i = 0; i < 20; i++) if (pStep(sb, 0.016, { focusActive: false }).some((e) => e.type === 'bumper')) hit = true;
  assert.ok(hit);

  // Test inel + captură + victorie
  const lvlW = {
    ...P_LEVELS[0], vortexSpin: 0, holeRadius: 1.2,
    balls: [{ r: 2.5, angle: 0, tangentSpeed: 0 }],
    bumpers: [], rings: [{ r: 2.2, angle: 0, radius: 0.7 }], zones: [],
  };
  const sw = pCreate(lvlW);
  let won = false;
  for (let i = 0; i < 200; i++) {
    if (pStep(sw, 0.016, { focusActive: true, focusX: 0, focusZ: 0, sensitivity: 1.2 }).some((e) => e.type === 'levelWon')) {
      won = true; break;
    }
  }
  assert.ok(won);
  assert.equal(sw.status, 'won');
  assert.ok(P_RMAX > 7);
});
