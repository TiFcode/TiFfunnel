import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, R_MAX } from '../src/levels.js';
import { funnelY, funnelSlope, createLevelState, stepPhysics } from '../src/physics.js';
import { loadProgress, saveLevelResult, resetProgress, loadSettings, saveSettings } from '../src/storage.js';

function makeMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

test('toate cele 12 niveluri sunt definite corect și au dificultate crescătoare', () => {
  assert.equal(LEVELS.length, 12);
  for (let i = 0; i < LEVELS.length; i++) {
    const l = LEVELS[i];
    assert.equal(l.id, i + 1);
    assert.ok(l.name.length > 0);
    assert.ok(l.holeRadius > 0.5 && l.holeRadius < 2);
    assert.ok(l.balls.length >= 1);
    assert.ok(l.timeLimit >= 60);
  }
  assert.ok(LEVELS[11].holeRadius < LEVELS[0].holeRadius);
  assert.ok(LEVELS[11].vortexSpin > LEVELS[0].vortexSpin);
});

test('geometria pâlniei coboară spre centru și are pantă pozitivă mai abruptă la nucleu', () => {
  assert.ok(funnelY(1.0) < funnelY(4.0));
  assert.ok(funnelY(4.0) < funnelY(R_MAX));
  assert.ok(Math.abs(funnelY(R_MAX)) < 1e-6);
  assert.ok(funnelSlope(1.0) > funnelSlope(5.0));
  assert.ok(funnelSlope(5.0) > 0);
});

test('gravitația trage o bilă fără viteză spre centrul pâlniei', () => {
  const lvl = { ...LEVELS[0], vortexSpin: 0, balls: [{ r: 5.0, angle: 0, tangentSpeed: 0 }], bumpers: [], rings: [], zones: [] };
  const st = createLevelState(lvl);
  const startR = st.balls[0].r;
  for (let i = 0; i < 60; i++) stepPhysics(st, 0.016, { focusActive: false });
  assert.ok(st.balls[0].r < startR - 0.5, `expected r to decrease: ${st.balls[0].r} vs ${startR}`);
});

test('controlul mental atrage bila spre punctul de concentrare', () => {
  const lvl = { ...LEVELS[0], gravity: 0, vortexSpin: 0, balls: [{ r: 4.0, angle: 0, tangentSpeed: 0 }], bumpers: [], rings: [], zones: [] };
  const st = createLevelState(lvl);
  for (let i = 0; i < 30; i++) {
    stepPhysics(st, 0.016, { focusActive: true, focusX: 0, focusZ: 4.0, sensitivity: 1.0 });
  }
  assert.ok(st.balls[0].z > 0.5, `expected ball z > 0.5, got ${st.balls[0].z}`);
});

test('coliziunea cu marginea exterioară păstrează bila în interiorul pâlniei', () => {
  const lvl = { ...LEVELS[0], gravity: 0, vortexSpin: 0, balls: [{ r: R_MAX - 0.4, angle: 0, tangentSpeed: 0 }], bumpers: [], rings: [], zones: [] };
  const st = createLevelState(lvl);
  st.balls[0].vx = 10;
  const ev = stepPhysics(st, 0.05, { focusActive: false });
  assert.ok(st.balls[0].r <= R_MAX - st.balls[0].radius + 1e-4);
  assert.ok(ev.some((e) => e.type === 'rim'));
});

test('coliziunea cu un cristal (bumper) ricoșează bila și emite eveniment bumper', () => {
  const lvl = {
    ...LEVELS[0],
    gravity: 0,
    vortexSpin: 0,
    balls: [{ r: 3.0, angle: 0, tangentSpeed: 0 }],
    bumpers: [{ r: 4.0, angle: 0, radius: 0.5, orbitSpeed: 0 }],
    rings: [],
    zones: [],
  };
  const st = createLevelState(lvl);
  st.balls[0].vx = 6;
  let hit = false;
  for (let i = 0; i < 20; i++) {
    const ev = stepPhysics(st, 0.016, { focusActive: false });
    if (ev.some((e) => e.type === 'bumper')) hit = true;
  }
  assert.ok(hit, 'expected bumper collision event');
  assert.ok(st.balls[0].vx < 0, 'expected ball to bounce back');
});

test('inelul de rezonanță acordă puncte și crește combo-ul, iar centrul capturează bila și câștigă nivelul', () => {
  const lvl = {
    ...LEVELS[0],
    vortexSpin: 0,
    holeRadius: 1.2,
    balls: [{ r: 2.5, angle: 0, tangentSpeed: 0 }],
    bumpers: [],
    rings: [{ r: 2.2, angle: 0, radius: 0.7 }],
    zones: [],
  };
  const st = createLevelState(lvl);
  let ringPicked = false;
  let won = false;
  for (let i = 0; i < 200; i++) {
    const ev = stepPhysics(st, 0.016, { focusActive: true, focusX: 0, focusZ: 0, sensitivity: 1.2 });
    if (ev.some((e) => e.type === 'ring')) ringPicked = true;
    if (ev.some((e) => e.type === 'levelWon')) { won = true; break; }
  }
  assert.ok(ringPicked, 'expected ring pickup');
  assert.ok(won, 'expected levelWon event');
  assert.equal(st.status, 'won');
  assert.ok(st.score > 650);
});

test('expirarea timpului duce la status lost', () => {
  const lvl = { ...LEVELS[0], timeLimit: 0.2, gravity: 0, vortexSpin: 0, balls: [{ r: 5.0, angle: 0, tangentSpeed: 0 }], bumpers: [], rings: [], zones: [] };
  const st = createLevelState(lvl);
  let lost = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepPhysics(st, 0.02, { focusActive: false });
    if (ev.some((e) => e.type === 'levelLost')) lost = true;
  }
  assert.ok(lost);
  assert.equal(st.status, 'lost');
});

test('persistența localStorage folosește exclusiv chei cu prefix tifFunnel', () => {
  const store = makeMemStorage();
  const p1 = saveLevelResult(1, 1450, 12, store);
  assert.equal(p1.bestScore, 1450);
  assert.equal(p1.unlockedLevel, 2);
  saveSettings({ muted: true, sensitivity: 1.25 }, store);
  for (const k of store.keys()) {
    assert.ok(k.startsWith('tifFunnel_'), `key ${k} missing tifFunnel_ prefix`);
  }
  assert.equal(loadProgress(store).bestScore, 1450);
  assert.equal(loadSettings(store).muted, true);
  assert.equal(resetProgress(store).unlockedLevel, 1);
});
