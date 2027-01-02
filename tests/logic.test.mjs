import { BALLROLL_MAX_TILT } from '../src/physics.js';
import { TiltControls } from '../src/controls.js';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TILT, TAIL_LENGTH, clampTilt, tiltAngle, tailRadius, tailY, funnelY,
  createState, setTiltTarget, stepWorld, stepSpring, ZBOR_CENTER, organicSample,
} from '../src/physics.js';
import { HOLE_RADIUS, STAGES } from '../src/levels.js';
import { loadSettings, saveSettings, saveStage, loadStage, loadMode, saveMode } from '../src/storage.js';
import { LEVELS as P_LEVELS, R_MAX as P_RMAX } from '../src/parallax/levels.js';
import { createLevelState as pCreate, stepPhysics as pStep, clampParallaxTilt, PARALLAX_MAX_TILT } from '../src/parallax/physics.js';
import { parallaxFrame } from '../src/parallax/scene.js';
import * as THREE from 'three';
import { funnelY as pFunnelY } from '../src/parallax/physics.js';

function mem() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

test('înclinarea este limitată la cel mult 40 de grade și converge lin', () => {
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

test('modul Zbor pornește bila mare dinspre privitor și ajunge direct în centru în circa 18 secunde', () => {
  const s = createState('zbor');
  assert.equal(s.ball.phase, 'flying');
  assert.ok(s.ball.z > 12, 'bila pornește din față, aproape de privitor');
  assert.ok((s.ball.visualScale || 0) > 1.8, 'bila pornește vizibil mai mare');
  setTiltTarget(s, 0.32, -0.22);
  let arrivedAt = null;
  let landed = false;
  let sawRoll = false;
  let maxOff = 0;
  let respawned = false;
  for (let i = 0; i < 60 * 30; i++) {
    const ev = stepWorld(s, 1 / 60);
    if (ev.some((e) => e.type === 'land')) landed = true;
    if (s.ball.phase === 'rolling') sawRoll = true;
    if (s.ball.phase === 'flying') maxOff = Math.max(maxOff, Math.hypot(s.ball.drift.x, s.ball.drift.y));
    if (ev.some((e) => e.type === 'arrive') && arrivedAt == null) {
      arrivedAt = (i + 1) / 60;
      assert.ok(Math.hypot(s.ball.wx - ZBOR_CENTER.x, s.ball.wz - ZBOR_CENTER.z) < 0.35, 'sosirea este în centrul pâlniei');
    }
    if (ev.some((e) => e.type === 'spawn')) { respawned = true; break; }
  }
  assert.equal(landed, false);
  assert.equal(sawRoll, false);
  assert.ok(arrivedAt != null);
  assert.ok(Math.abs(arrivedAt - 18) <= 0.5, 'durata zborului ' + arrivedAt);
  assert.ok(maxOff > 0.4, 'înclinarea deviază blând traiectoria');
  assert.ok(respawned);
  assert.equal(s.ball.phase, 'flying');
  assert.ok(tiltAngle(s.tilt) < 1e-6, 'pâlnia nu se înclină în Zbor');
});

test('deformarea organică este continuă în timp', () => {
  let prev = organicSample(0, 0.4, 1.2);
  for (let i = 1; i <= 400; i++) {
    const t = i * 0.02;
    const cur = organicSample(t, 0.4, 1.2);
    const d = Math.hypot(cur.breath - prev.breath, cur.ripple - prev.ripple, cur.sway - prev.sway);
    assert.ok(d < 0.05, 'salt la t=' + t + ' d=' + d);
    prev = cur;
  }
  const a = organicSample(1.0, 0.2, 0.5);
  const b = organicSample(1.0, 0.8, 0.5);
  assert.ok(Math.abs(a.sway - b.sway) > 0.01);
});

test('modul BallRoll pornește bila pe pâlnie și alunecă spre partea coborâtă', () => {
  const s = createState('ballroll');
  assert.equal(s.ball.phase, 'rolling');
  s.ball.x = 0; s.ball.z = 3.2; s.ball.vx = 0; s.ball.vz = 0; s.ball.r = 3.2;
  s.tilt.x = 0.2; s.target.x = 0.2;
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

test('Parallax: respingerea obstacolelor este suavă, fără inversare instantanee a vitezei', () => {
  const lvl = {
    ...P_LEVELS[1], gravity: 0, vortexSpin: 0,
    balls: [{ r: 3.0, angle: 0, tangentSpeed: 0 }],
    bumpers: [{ r: 4.0, angle: 0, radius: 0.5, orbitSpeed: 0 }],
    rings: [], zones: [],
  };
  const s = pCreate(lvl);
  s.balls[0].vx = 4;
  s.balls[0].vz = 0;
  let prev = s.balls[0].vx;
  let maxJump = 0;
  let hit = false;
  let movedAway = false;
  let sawApproachSlow = false;
  for (let i = 0; i < 90; i++) {
    const ev = pStep(s, 1 / 60, { focusActive: false });
    if (ev.some((e) => e.type === 'bumper')) hit = true;
    const vx = s.balls[0].vx;
    maxJump = Math.max(maxJump, Math.abs(vx - prev));
    if (hit && vx > 0 && vx < 3.2) sawApproachSlow = true;
    if (vx < -0.4) movedAway = true;
    prev = vx;
    if (s.status !== 'playing') break;
  }
  assert.ok(hit, 'contactul cu obstacolul este raportat');
  assert.ok(sawApproachSlow, 'viteza de apropiere scade treptat');
  assert.ok(maxJump < 1.6, 'fără inversare instantanee, salt maxim ' + maxJump);
  assert.ok(movedAway, 'bila se îndepărtează lin de obstacol');
});

test('Parallax: captura marchează bila și încheie nivelul când toate bilele au intrat', () => {
  const lvl = {
    ...P_LEVELS[0], vortexSpin: 0,
    balls: [{ r: 0.4, angle: 0, tangentSpeed: 0 }],
    bumpers: [], rings: [], zones: [],
  };
  const s = pCreate(lvl);
  let captured = false;
  let won = false;
  for (let i = 0; i < 120; i++) {
    const ev = pStep(s, 1 / 60, { focusActive: true, focusX: 0, focusZ: 0, sensitivity: 1.2 });
    if (ev.some((e) => e.type === 'capture')) captured = true;
    if (ev.some((e) => e.type === 'levelWon')) won = true;
    if (won) break;
  }
  assert.ok(captured);
  assert.ok(won);
  assert.equal(s.balls[0].state, 'captured');
});


test('marmura, aura și lipsa urmei albe sunt comune tuturor modurilor', () => {
  const marble = readFileSync(new URL('../src/marble.js', import.meta.url), 'utf8');
  const calm = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8');
  const parallax = readFileSync(new URL('../src/parallax/scene.js', import.meta.url), 'utf8');
  assert.ok(!marble.includes('marble-helix'));
  assert.ok(marble.includes('marble-nebula'));
  assert.ok(marble.includes('marble-aura'));
  assert.ok(calm.includes('createMarble'));
  assert.ok(parallax.includes('createMarble'));
  assert.ok(calm.includes('this.trail.visible = false'));
  assert.ok(parallax.includes('trailLine.visible = false'));
  assert.ok(parallax.includes('renderViews'));
  assert.ok(parallax.includes('setScissor'));
});

test('BallRoll la 15 de grade poate ajunge în centru după ce înclinarea revine', () => {
  const s = createState('ballroll');
  setTiltTarget(s, BALLROLL_MAX_TILT, 0);
  for (let i = 0; i < 60 * 4; i++) stepWorld(s, 1 / 60);
  setTiltTarget(s, 0, 0);
  let sank = false;
  for (let i = 0; i < 60 * 40; i++) {
    stepWorld(s, 1 / 60);
    if (s.ball.phase === 'sinking') { sank = true; break; }
  }
  assert.ok(sank);
  assert.ok(Math.abs(BALLROLL_MAX_TILT * 180 / Math.PI - 15) < 1e-6);
  assert.ok(Math.abs(MAX_TILT * 180 / Math.PI - 40) < 1e-6);
});

test('Parallax: înclinarea este limitată la 40° și mută bila', () => {
  const c = clampParallaxTilt(2, 2);
  assert.ok(Math.hypot(c.x, c.z) <= PARALLAX_MAX_TILT + 1e-9);
  assert.ok(Math.abs(PARALLAX_MAX_TILT * 180 / Math.PI - 40) < 1e-6);
  const a = pCreate(P_LEVELS[0]);
  const b = pCreate(P_LEVELS[0]);
  for (let i = 0; i < 90; i++) {
    pStep(a, 1 / 60, { tiltX: PARALLAX_MAX_TILT, tiltZ: 0 });
    pStep(b, 1 / 60, { tiltX: 0, tiltZ: 0 });
  }
  assert.ok(Math.hypot(a.tilt.x, a.tilt.z) <= PARALLAX_MAX_TILT + 1e-6);
  assert.ok(a.tilt.x > 0.4);
  const da = Math.hypot(a.balls[0].x - b.balls[0].x, a.balls[0].z - b.balls[0].z);
  assert.ok(da > 0.4, 'înclinarea trebuie să schimbe poziția bilei, delta=' + da);
});

test('Parallax: pâlnia și coada încap în cadru la înclinare maximă pe mai multe formate', () => {
  const pts = [];
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * (P_RMAX + 0.3), pFunnelY(P_RMAX) + 0.2, Math.sin(ang) * (P_RMAX + 0.3)));
  }
  for (let k = 0; k <= 20; k++) pts.push(new THREE.Vector3(0, -3.05 - k, 0));
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800], [768, 1024]]) {
    const f = parallaxFrame(w, h);
    for (let dx = -40; dx <= 40; dx += 10) {
      for (let dz = -40; dz <= 40; dz += 10) {
        if (Math.hypot(dx, dz) > 40.01) continue;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(dz * Math.PI / 180, 0, -dx * Math.PI / 180, 'XYZ'));
        for (const p of pts) {
          const v = p.clone().applyQuaternion(q).project(f.camera);
          assert.ok(Math.abs(v.x) <= 1, w + 'x' + h + ' x ' + v.x);
          assert.ok(v.y <= 1 - 2 * f.topSafe + 1e-6, w + 'x' + h + ' sus ' + v.y);
          assert.ok(v.y >= -1 + 2 * f.bottomSafe - 1e-6, w + 'x' + h + ' jos ' + v.y);
        }
      }
    }
  }
});

test('Parallax: captura nu oprește fizica, iar intrarea nu sare', () => {
  const s = pCreate(P_LEVELS[4]);
  assert.equal(s.balls.length, 2);
  s.balls[0].state = 'captured';
  s.balls[0].captureT = 0;
  s.balls[0].captureR = Math.hypot(s.balls[0].x, s.balls[0].z);
  s.balls[0].captureAngle = Math.atan2(s.balls[0].z, s.balls[0].x);
  s.balls[0].captureY0 = s.balls[0].y;
  s.capturedCount = 1;
  let prev = null;
  let sawCapture = false;
  let otherMoved = 0;
  let otherBefore = null;
  let timeAtCapture = null;
  let maxJump = 0;
  for (let i = 0; i < 60 * 12; i++) {
    pStep(s, 1 / 60, { focusActive: false, sensitivity: 1 });
    const captured = s.balls.find((b) => b.state === 'captured');
    const other = s.balls.find((b) => b.state === 'active');
    if (captured && !sawCapture) {
      sawCapture = true;
      timeAtCapture = s.timeLeft;
      if (other) otherBefore = { x: other.x, z: other.z };
    }
    if (sawCapture && other && otherBefore) {
      otherMoved = Math.max(otherMoved, Math.hypot(other.x - otherBefore.x, other.z - otherBefore.z));
    }
    if (prev) {
      for (let k = 0; k < s.balls.length; k++) {
        const b = s.balls[k];
        const p = prev[k];
        const d = Math.hypot(b.x - p.x, b.z - p.z, b.y - p.y);
        if (d > maxJump) maxJump = d;
      }
    }
    prev = s.balls.map((b) => ({ x: b.x, z: b.z, y: b.y }));
    if (sawCapture && timeAtCapture - s.timeLeft > 1.2) break;
  }
  assert.ok(sawCapture);
  assert.ok(timeAtCapture - s.timeLeft > 1.0, 'cronometrul continuă după captură');
  assert.ok(otherMoved > 0.15, 'cealaltă bilă continuă să se miște, ' + otherMoved);
  assert.ok(maxJump < 0.35, 'salt de poziție ' + maxJump);
  assert.equal(s.status, 'playing');
});

test('BallRoll nu depășește niciodată 15° și răspunde gradual, fără salt sau depășire', () => {
  const deg = (v) => v * 180 / Math.PI;
  const rad = (v) => v * Math.PI / 180;
  assert.ok(Math.abs(deg(BALLROLL_MAX_TILT) - 15) < 1e-9);
  for (let a = 0; a < 16; a++) {
    const s = createState('ballroll');
    const angle = a / 16 * Math.PI * 2;
    setTiltTarget(s, Math.cos(angle) * 3, Math.sin(angle) * 3);
    assert.ok(deg(tiltAngle(s.target)) <= 15 + 1e-9);
    let prev = { ...s.tilt };
    for (let i = 0; i < 240; i++) {
      stepWorld(s, 1 / 60);
      assert.ok(deg(tiltAngle(s.tilt)) <= 15 + 1e-9);
      assert.ok(Math.abs(deg(s.tilt.x)) <= 15 + 1e-9 && Math.abs(deg(s.tilt.z)) <= 15 + 1e-9);
      assert.ok(deg(Math.hypot(s.tilt.x - prev.x, s.tilt.z - prev.z)) < 0.5);
      prev = { ...s.tilt };
    }
    assert.ok(Math.abs(deg(tiltAngle(s.tilt)) - 15) < 0.1, 'ajunge la limita de 15°');
  }

  const s = createState('ballroll');
  setTiltTarget(s, rad(10), 0);
  stepWorld(s, 1 / 60);
  assert.ok(deg(s.tilt.x) > 0 && deg(s.tilt.x) < 0.1, 'primul cadru nu sare');
  let previous = s.tilt.x;
  for (let i = 1; i < 240; i++) {
    stepWorld(s, 1 / 60);
    assert.ok(s.tilt.x >= previous - 1e-12, 'mișcare monotonă');
    assert.ok(s.tilt.x <= rad(10) + 1e-12, 'fără depășire');
    previous = s.tilt.x;
    if (i === 59) {
      const fraction = s.tilt.x / rad(10);
      assert.ok(fraction > 0.6 && fraction < 0.85, 'răspuns calm, dar controlabil: ' + fraction);
    }
  }
  assert.ok(Math.abs(deg(s.tilt.x) - 10) < 0.05);

  setTiltTarget(s, 0, 0);
  previous = s.tilt.x;
  for (let i = 0; i < 240; i++) {
    stepWorld(s, 0.12);
    assert.ok(s.tilt.x <= previous + 1e-12 && s.tilt.x >= -1e-12);
    previous = s.tilt.x;
  }

  const z = createState('zbor');
  setTiltTarget(z, MAX_TILT, 0);
  assert.ok(Math.abs(z.flightInput.x - MAX_TILT) < 1e-9);
});

test('BallRoll mapează proporțional telefonul și controlele desktop, cu filtrare', () => {
  globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
  globalThis.screen = { orientation: { angle: 0 } };
  try {
    const make = (mode) => {
      const c = new TiltControls(mode);
      c.tiltEnabled = true;
      c._handleOrientation({ beta: 45, gamma: 0 });
      return c;
    };
    const settle = (c) => { let out; for (let i = 0; i < 240; i++) out = c.update(1 / 60); return out; };
    const deg = (v) => v * 180 / Math.PI;

    for (const phone of [2, 5, 10, 15, 20, 30, 60]) {
      const c = make('ballroll');
      c._handleOrientation({ beta: 45, gamma: phone });
      const first = c.update(1 / 60);
      assert.ok(Math.abs(deg(first.x)) < Math.min(15, phone / 2));
      const out = settle(c);
      assert.ok(Math.abs(deg(out.x) - Math.min(15, phone * 0.5)) < 0.01, phone + '° -> ' + deg(out.x));
    }

    const z = make('zbor');
    z._handleOrientation({ beta: 45, gamma: 14 });
    assert.ok(Math.abs(deg(settle(z).x) - 20) < 0.01, 'Zbor păstrează maparea');

    const mouse = new TiltControls('ballroll');
    mouse.mouse = { x: 0.5, y: -0.5 };
    mouse.source = 'mouse';
    const m = settle(mouse);
    assert.ok(Math.abs(deg(m.x) - 7.5) < 0.01 && Math.abs(deg(m.z) + 7.5) < 0.01);

    const keys = new TiltControls('ballroll');
    keys.keys.add('ArrowRight');
    keys.keys.add('ArrowDown');
    assert.ok(Math.abs(deg(tiltAngle(settle(keys))) - 15) < 0.01);
  } finally {
    delete globalThis.window;
    delete globalThis.screen;
  }
});
