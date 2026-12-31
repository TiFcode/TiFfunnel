// Fizica bilei în cadrul înclinat al pâlniei — fără obstacole, fără eșec
import { R_MAX, HOLE_RADIUS } from './levels.js';

export const BALL_RADIUS = 0.34;
export const MAX_TILT = (20 * Math.PI) / 180;
export const MAX_SUBSTEP = 0.01;
export const MAX_FRAME_DT = 0.12;
export const SPRING_OMEGA = 3.4;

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

export function funnelSlope(r) {
  const rr = Math.max(0.12, r);
  const denom = rr * B + C;
  return (A * B) / (denom * denom);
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

// R = Rx(alpha) * Rz(gamma), aceeași ordine ca Euler XYZ din Three.js (ry = 0)
// Convenție: tilt.x > 0 coboară partea +X; tilt.z > 0 coboară partea +Z
export function gravityInFunnelFrame(tilt, g = G) {
  const alpha = -tilt.z;
  const gamma = tilt.x;
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  const cg = Math.cos(gamma);
  const sg = Math.sin(gamma);
  // R^T * (0, -g, 0) = -g * (a doua coloană a lui R)
  // R = Rx * Rz
  // coloana 1 a lui Rz: (-sin γ, cos γ, 0)
  // Rx * acea coloană:
  const colx = -sg;
  const coly = ca * cg;
  const colz = sa * cg;
  return { x: -g * colx, y: -g * coly, z: -g * colz };
}

export function createState() {
  const angle = 0.6;
  const r = 5.7;
  return {
    tilt: { x: 0, z: 0 },
    tiltVel: { x: 0, z: 0 },
    target: { x: 0, z: 0 },
    ball: {
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      vx: -Math.sin(angle) * 2.2,
      vz: Math.cos(angle) * 2.2,
      r,
      y: funnelY(r) + BALL_RADIUS,
      speed: 2.2,
      phase: 'rolling', // rolling | sinking | waiting
      sinkT: 0,
      spawnT: 0,
    },
    arrivals: 0,
    stageIndex: 0,
  };
}

export function setTiltTarget(state, tx, tz) {
  const c = clampTilt(tx, tz);
  state.target.x = c.x;
  state.target.z = c.z;
}

function spawnBall(ball, arrivals) {
  const angle = 0.6 + arrivals * 1.7;
  const r = 5.6;
  const dir = arrivals % 2 === 0 ? 1 : -1;
  ball.x = Math.cos(angle) * r;
  ball.z = Math.sin(angle) * r;
  ball.vx = -Math.sin(angle) * 2.1 * dir;
  ball.vz = Math.cos(angle) * 2.1 * dir;
  ball.r = r;
  ball.y = funnelY(r) + BALL_RADIUS;
  ball.speed = 2.1;
  ball.phase = 'rolling';
  ball.sinkT = 0;
  ball.spawnT = 0;
}

export function stepWorld(state, rawDt) {
  const events = [];
  const dtTotal = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  if (dtTotal <= 0) return events;
  const steps = Math.max(1, Math.ceil(dtTotal / MAX_SUBSTEP));
  const dt = dtTotal / steps;

  for (let s = 0; s < steps; s++) {
    stepSpring(state.tilt, state.tiltVel, state.target, dt);
    const ball = state.ball;

    if (ball.phase === 'sinking') {
      ball.sinkT += dt;
      ball.spawnT = ball.sinkT;
      const k = Math.min(1, ball.sinkT / 2.4);
      ball.r = Math.max(0.02, ball.r * Math.exp(-dt * 1.6));
      const ang = Math.atan2(ball.z, ball.x) + dt * (1.2 + k * 1.4);
      ball.x = Math.cos(ang) * ball.r;
      ball.z = Math.sin(ang) * ball.r;
      ball.y = funnelY(Math.max(0.2, ball.r)) - k * 2.6;
      ball.speed *= Math.exp(-dt * 1.5);
      if (ball.sinkT >= 2.6) {
        state.arrivals += 1;
        spawnBall(ball, state.arrivals);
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
    let ax = (gl.x - nx * gn) * ROLL;
    let az = (gl.z - nz * gn) * ROLL;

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
