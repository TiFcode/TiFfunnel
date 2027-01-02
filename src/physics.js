// Fizica bilei în cadrul înclinat al pâlniei (modurile Zbor și BallRoll) — fără obstacole, fără eșec
import { R_MAX, HOLE_RADIUS } from './levels.js';

export const BALL_RADIUS = 0.34;
export const MAX_TILT = (40 * Math.PI) / 180;
export const MAX_SUBSTEP = 0.01;
export const MAX_FRAME_DT = 0.12;
export const SPRING_OMEGA = 3.4;
export const BALLROLL_MAX_TILT = (15 * Math.PI) / 180;
export const BALLROLL_SPRING_OMEGA = 2.6;
export const FLIGHT_DURATION = 2.35;
// Zbor v4: zbor direct spre centrul pâlniei, ~6 secunde
export const ZBOR_FLIGHT_DURATION = 18.0;
export const ZBOR_SINK_DURATION = 2.4;
export const ZBOR_PAUSE = 1.3;
export const ZBOR_START = { x: 0, y: 4.55, z: 12.8 };
export const ZBOR_DRIFT = 2.6;
export const TAIL_LENGTH = 17.5;

const A = 6.8;
const B = 0.62;
const C = 0.85;
const Y_RIM = -A / (R_MAX * B + C);
const G = 1.8;
const ROLL = 5 / 7;

export function funnelY(r) {
  const rr = Math.max(0.12, r);
  return -A / (rr * B + C) - Y_RIM;
}

export const ZBOR_CENTER = { x: 0, y: 2.1 + funnelY(HOLE_RADIUS) + 0.15, z: 0 };

export function funnelSlope(r) {
  const rr = Math.max(0.12, r);
  const denom = rr * B + C;
  return (A * B) / (denom * denom);
}

// Raza cozii ascuțite care coboară din partea de jos a pâlniei (t = 0 la baza pâlniei, t = 1 la vârf)
export function tailRadius(t) {
  const u = Math.min(1, Math.max(0, t));
  return Math.max(0.02, HOLE_RADIUS * Math.pow(1 - u, 1.48));
}

export function tailY(t) {
  const u = Math.min(1, Math.max(0, t));
  return funnelY(HOLE_RADIUS) - u * TAIL_LENGTH;
}

export function clampTilt(tx, tz, maxTilt = MAX_TILT) {
  const m = Math.hypot(tx, tz);
  if (m > maxTilt && m > 1e-9) {
    return { x: (tx / m) * maxTilt, z: (tz / m) * maxTilt };
  }
  return { x: tx, z: tz };
}

export function tiltAngle(tilt) {
  return Math.hypot(tilt.x, tilt.z);
}

// Arc critic amortizat: fluid, fără oscilații și fără tremur
export function stepSpring(tilt, vel, target, dt, omega = SPRING_OMEGA) {
  const ax = omega * omega * (target.x - tilt.x) - 2 * omega * vel.x;
  const az = omega * omega * (target.z - tilt.z) - 2 * omega * vel.z;
  vel.x += ax * dt;
  vel.z += az * dt;
  tilt.x += vel.x * dt;
  tilt.z += vel.z * dt;
  const c = clampTilt(tilt.x, tilt.z);
  if (c.x !== tilt.x || c.z !== tilt.z) {
    tilt.x = c.x;
    tilt.z = c.z;
    vel.x = 0;
    vel.z = 0;
  }
  return tilt;
}

// Soluția exactă a arcului critic amortizat, doar pentru BallRoll
export function stepBallRollSpring(tilt, vel, target, dt) {
  const omega = BALLROLL_SPRING_OMEGA;
  const decay = Math.exp(-omega * dt);
  for (const axis of ['x', 'z']) {
    const d = tilt[axis] - target[axis];
    const v = vel[axis];
    const k = v + omega * d;
    tilt[axis] = target[axis] + (d + k * dt) * decay;
    vel[axis] = (v - omega * k * dt) * decay;
  }
  const c = clampTilt(tilt.x, tilt.z, BALLROLL_MAX_TILT);
  if (c.x !== tilt.x || c.z !== tilt.z) {
    tilt.x = c.x;
    tilt.z = c.z;
    const m = Math.hypot(c.x, c.z);
    if (m > 1e-9) {
      const nx = c.x / m;
      const nz = c.z / m;
      const outward = vel.x * nx + vel.z * nz;
      if (outward > 0) {
        vel.x -= outward * nx;
        vel.z -= outward * nz;
      }
    }
  }
  return tilt;
}

// R = Rx(alpha) * Rz(gamma), aceeași ordine ca Euler XYZ din Three.js (ry = 0)
// Convenție: tilt.x > 0 coboară partea +X; tilt.z > 0 coboară partea +Z
export function gravityInFunnelFrame(tilt, g = G) {
  const alpha = -tilt.z;
  const gamma = tilt.x;
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  const cg = Math.cos(gamma);
  const sg = Math.sin(gamma);
  const colx = -sg;
  const coly = ca * cg;
  const colz = sa * cg;
  return { x: -g * colx, y: -g * coly, z: -g * colz };
}

function makeFlightBall(arrivals) {
  const side = arrivals % 2 === 0 ? 1 : -1;
  const startX = ZBOR_START.x + Math.sin(arrivals * 1.1) * 0.25;
  const startY = ZBOR_START.y;
  const startZ = ZBOR_START.z;
  return {
    x: startX,
    y: startY,
    z: startZ,
    wx: startX,
    wy: startY,
    wz: startZ,
    vx: 0,
    vz: 0,
    r: Math.hypot(startX, startZ),
    speed: 0.8,
    phase: 'flying', // flying | sinking | waiting
    flightT: 0,
    flightStart: { x: startX, y: startY, z: startZ },
    drift: { x: 0, y: 0 },
    driftVel: { x: 0, y: 0 },
    swaySide: side,
    attract: 0,
    sinkT: 0,
    waitT: 0,
    spawnT: 0,
    visualScale: 2.05,
  };
}

function makeRollBall(arrivals) {
  const angle = 0.6 + arrivals * 1.7;
  const r = arrivals === 0 ? 5.7 : 5.6;
  const dir = arrivals % 2 === 0 ? 1 : -1;
  const tanSpeed = arrivals === 0 ? 2.2 : 2.1;
  return {
    x: Math.cos(angle) * r,
    z: Math.sin(angle) * r,
    vx: -Math.sin(angle) * tanSpeed * dir,
    vz: Math.cos(angle) * tanSpeed * dir,
    r,
    y: funnelY(r) + BALL_RADIUS,
    wx: Math.cos(angle) * r,
    wy: funnelY(r) + BALL_RADIUS,
    wz: Math.sin(angle) * r,
    speed: tanSpeed,
    phase: 'rolling',
    flightT: 0,
    flightStart: null,
    flightLand: null,
    sinkT: 0,
    spawnT: 0,
  };
}

export function createState(mode = 'zbor') {
  const m = mode === 'ballroll' ? 'ballroll' : 'zbor';
  return {
    mode: m,
    flightInput: { x: 0, z: 0 },
    tilt: { x: 0, z: 0 },
    tiltVel: { x: 0, z: 0 },
    target: { x: 0, z: 0 },
    ball: m === 'zbor' ? makeFlightBall(0) : makeRollBall(0),
    arrivals: 0,
    stageIndex: 0,
  };
}

export function setTiltTarget(state, tx, tz) {
  const c = clampTilt(tx, tz, state.mode === 'ballroll' ? BALLROLL_MAX_TILT : MAX_TILT);
  if (state.mode === 'zbor') {
    // În Zbor, mișcarea telefonului / mouse-ului ghidează doar zborul bilei.
    state.flightInput = { x: c.x, z: c.z };
    state.target.x = 0;
    state.target.z = 0;
    return;
  }
  state.target.x = c.x;
  state.target.z = c.z;
}

export function zborProgress(t) {
  const u = Math.min(1, Math.max(0, t));
  // Pornire lină, apoi o ușoară accelerare spre final (atracția pâlniei)
  const base = u * u * (3 - 2 * u);
  const pull = Math.pow(u, 1.55);
  return base * 0.62 + pull * 0.38;
}

export function zborDriftEnvelope(t) {
  const u = Math.min(1, Math.max(0, t));
  // Zero la lansare și la sosire: bila ajunge mereu în centru
  return Math.sin(Math.PI * u) ** 1.15;
}

// Deformare organică (aceleași unde ca în shader), folosită și de teste
export function organicSample(time, along, angle) {
  const breath = Math.sin(time * 0.62) * 0.07;
  const ripple = Math.sin(along * 2.1 - time * 1.15) * 0.09;
  const ripple2 = Math.sin(along * 3.4 + angle * 2.0 - time * 0.72) * 0.045;
  const sway = Math.sin(along * 1.6 + time * 0.55) * 0.5 + Math.sin(along * 2.7 - time * 0.38 + 1.3) * 0.28;
  return { breath, ripple, ripple2, sway };
}

function respawnBall(state) {
  if (state.mode === 'zbor') {
    state.ball = makeFlightBall(state.arrivals);
  } else {
    state.ball = makeRollBall(state.arrivals);
  }
}

export function stepWorld(state, rawDt) {
  const events = [];
  const dtTotal = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  if (dtTotal <= 0) return events;
  const steps = Math.max(1, Math.ceil(dtTotal / MAX_SUBSTEP));
  const dt = dtTotal / steps;

  for (let s = 0; s < steps; s++) {
    if (state.mode === 'ballroll') stepBallRollSpring(state.tilt, state.tiltVel, state.target, dt);
    else stepSpring(state.tilt, state.tiltVel, state.target, dt);
    const ball = state.ball;

    if (ball.phase === 'flying' && state.mode === 'zbor') {
      ball.flightT += dt;
      ball.spawnT = ball.flightT;
      const t = Math.min(1, ball.flightT / ZBOR_FLIGHT_DURATION);
      const u = zborProgress(t);
      const env = zborDriftEnvelope(t);
      const input = state.flightInput || { x: 0, z: 0 };
      const nx = input.x / MAX_TILT;
      const nz = input.z / MAX_TILT;
      const wantX = nx * ZBOR_DRIFT * env;
      const wantY = -nz * ZBOR_DRIFT * 0.72 * env;
      // Urmărire lină a derivei
      const omega = 2.4;
      const ax = omega * omega * (wantX - ball.drift.x) - 2 * omega * ball.driftVel.x;
      const ay = omega * omega * (wantY - ball.drift.y) - 2 * omega * ball.driftVel.y;
      ball.driftVel.x += ax * dt;
      ball.driftVel.y += ay * dt;
      ball.drift.x += ball.driftVel.x * dt;
      ball.drift.y += ball.driftVel.y * dt;

      const sway = Math.sin(t * Math.PI) * 0.42 * ball.swaySide;
      const arc = Math.sin(t * Math.PI) * 0.85;
      ball.wx = ball.flightStart.x + (ZBOR_CENTER.x - ball.flightStart.x) * u + ball.drift.x + sway * (1 - u * 0.35);
      // Rămâne deasupra gurii pâlniei, apoi coboară lin în lumina din centru
      const cruise = Math.pow(u, 1.35);
      const hoverY = 3.35;
      let y = ball.flightStart.y + (hoverY - ball.flightStart.y) * cruise + arc;
      const diveT = Math.min(1, Math.max(0, (t - 0.74) / 0.26));
      const dive = diveT * diveT * (3 - 2 * diveT);
      y = y + (ZBOR_CENTER.y - y) * dive;
      ball.wy = y + ball.drift.y * (1 - dive);
      ball.wz = ball.flightStart.z + (ZBOR_CENTER.z - ball.flightStart.z) * u;
      ball.x = ball.wx;
      ball.y = ball.wy;
      ball.z = ball.wz;
      ball.r = Math.hypot(ball.x, ball.z);
      ball.speed = 0.7 + u * 1.4 + (t > 0.62 ? (t - 0.62) * 2.2 : 0);
      ball.attract = Math.max(0, Math.min(1, (t - 0.42) / 0.5));
      ball.visualScale = 2.05 + (1 - 2.05) * Math.pow(u, 0.85);

      if (t >= 1) {
        ball.phase = 'sinking';
        ball.sinkT = 0;
        ball.wx = ZBOR_CENTER.x;
        ball.wy = ZBOR_CENTER.y;
        ball.wz = ZBOR_CENTER.z;
        ball.x = 0;
        ball.z = 0;
        ball.y = ZBOR_CENTER.y;
        ball.attract = 1;
        ball.visualScale = 1;
        events.push({ type: 'arrive' });
      }
      continue;
    }

    if (ball.phase === 'flying') {
      ball.flightT += dt;
      ball.spawnT = ball.flightT;
      const t = Math.min(1, ball.flightT / FLIGHT_DURATION);
      const targetSteerX = state.tilt.x * 7.2;
      const targetSteerZ = state.tilt.z * 4.2;
      let lx = ball.flightLand.x + (targetSteerX - ball.flightLand.x * 0.15) * dt * 1.1;
      let lz = ball.flightLand.z + (targetSteerZ) * dt * 0.85;
      const lr = Math.hypot(lx, lz);
      if (lr > 6.4) { lx = (lx / lr) * 6.4; lz = (lz / lr) * 6.4; }
      else if (lr < 2.3) { lx = (lx / (lr || 1)) * 2.3; lz = (lz / (lr || 1)) * 2.3; }
      ball.flightLand.x = lx;
      ball.flightLand.z = lz;
      const u = t * t * (3 - 2 * t);
      const landY = funnelY(Math.hypot(lx, lz)) + BALL_RADIUS;
      const arc = Math.sin(t * Math.PI) * 1.85;
      ball.wx = ball.flightStart.x + (lx - ball.flightStart.x) * u;
      ball.wz = ball.flightStart.z + (lz - ball.flightStart.z) * u;
      ball.wy = ball.flightStart.y + (landY - ball.flightStart.y) * u + arc;
      ball.x = ball.wx;
      ball.y = ball.wy;
      ball.z = ball.wz;
      ball.r = Math.hypot(ball.x, ball.z);
      ball.speed = 1.6 + Math.sin(t * Math.PI) * 1.2;
      if (t >= 1) {
        ball.phase = 'rolling';
        ball.x = lx;
        ball.z = lz;
        const r = Math.max(0.5, Math.hypot(lx, lz));
        ball.r = r;
        ball.y = funnelY(r) + BALL_RADIUS;
        const dir = state.arrivals % 2 === 0 ? 1 : -1;
        const tx = -lz / r;
        const tz = lx / r;
        ball.vx = tx * 2.05 * dir - (lx / r) * 0.45;
        ball.vz = tz * 2.05 * dir - (lz / r) * 0.45;
        ball.speed = Math.hypot(ball.vx, ball.vz);
        events.push({ type: 'land' });
      }
      continue;
    }

    if (ball.phase === 'waiting') {
      ball.waitT += dt;
      ball.attract = Math.max(0, 1 - ball.waitT / ZBOR_PAUSE);
      if (ball.waitT >= ZBOR_PAUSE) {
        state.arrivals += 1;
        respawnBall(state);
        events.push({ type: 'spawn' });
      }
      continue;
    }

    if (ball.phase === 'sinking' && state.mode === 'zbor') {
      ball.sinkT += dt;
      ball.spawnT = ball.sinkT;
      const k = Math.min(1, ball.sinkT / ZBOR_SINK_DURATION);
      ball.wy = ZBOR_CENTER.y - k * 5.4;
      const ang = ball.sinkT * 2.2;
      const rr = Math.max(0.01, 0.18 * (1 - k));
      ball.wx = Math.cos(ang) * rr;
      ball.wz = Math.sin(ang) * rr;
      ball.x = ball.wx;
      ball.y = ball.wy;
      ball.z = ball.wz;
      ball.visualScale = Math.max(0.08, 1 - k * 0.9);
      ball.attract = 1;
      if (ball.sinkT >= ZBOR_SINK_DURATION) {
        ball.phase = 'waiting';
        ball.waitT = 0;
        ball.visualScale = 0;
      }
      continue;
    }

    if (ball.phase === 'sinking') {
      ball.sinkT += dt;
      ball.spawnT = ball.sinkT;
      const k = Math.min(1, ball.sinkT / 2.4);
      ball.r = Math.max(0.02, ball.r * Math.exp(-dt * 1.7));
      const ang = Math.atan2(ball.z, ball.x) + dt * (1.2 + k * 1.6);
      ball.x = Math.cos(ang) * ball.r;
      ball.z = Math.sin(ang) * ball.r;
      ball.y = funnelY(Math.max(0.2, ball.r)) - k * 4.2;
      ball.speed *= Math.exp(-dt * 1.5);
      if (ball.sinkT >= 2.6) {
        state.arrivals += 1;
        respawnBall(state);
        events.push({ type: 'spawn' });
      }
      continue;
    }

    const r = Math.hypot(ball.x, ball.z);
    const safeR = Math.max(r, 1e-4);
    const slope = funnelSlope(safeR);
    const nx0 = -slope * (ball.x / safeR);
    const nz0 = -slope * (ball.z / safeR);
    const nlen = Math.hypot(nx0, 1, nz0);
    const nx = nx0 / nlen;
    const ny = 1 / nlen;
    const nz = nz0 / nlen;

    const gl = gravityInFunnelFrame(state.tilt);
    const gn = gl.x * nx + gl.y * ny + gl.z * nz;
    const ax = (gl.x - nx * gn) * ROLL;
    const az = (gl.z - nz * gn) * ROLL;

    ball.vx += ax * dt;
    ball.vz += az * dt;
    const damp = Math.exp(-0.16 * dt);
    ball.vx *= damp;
    ball.vz *= damp;

    const sp = Math.hypot(ball.vx, ball.vz);
    const maxSpeed = 7.5;
    if (sp > maxSpeed) {
      ball.vx = (ball.vx / sp) * maxSpeed;
      ball.vz = (ball.vz / sp) * maxSpeed;
    }

    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;

    let nr = Math.hypot(ball.x, ball.z);
    const rim = R_MAX - BALL_RADIUS;
    if (nr > rim) {
      const ux = ball.x / nr;
      const uz = ball.z / nr;
      ball.x = ux * rim;
      ball.z = uz * rim;
      const vn = ball.vx * ux + ball.vz * uz;
      if (vn > 0) {
        ball.vx -= 1.35 * vn * ux;
        ball.vz -= 1.35 * vn * uz;
      }
      nr = rim;
    }

    ball.r = nr;
    ball.y = funnelY(nr) + BALL_RADIUS;
    ball.speed = Math.hypot(ball.vx, ball.vz);
    ball.spawnT += dt;

    if (nr <= HOLE_RADIUS + BALL_RADIUS * 0.15) {
      ball.phase = 'sinking';
      ball.sinkT = 0;
      ball.vx = 0;
      ball.vz = 0;
      events.push({ type: 'arrive' });
    }
  }
  return events;
}
