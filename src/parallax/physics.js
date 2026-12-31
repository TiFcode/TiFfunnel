// Motor de fizică pur JS pentru suprafața pâlniei 3D — testabil direct în Node
import { R_MAX } from './levels.js';

export const BALL_RADIUS = 0.34;
export const PARALLAX_MAX_TILT = (40 * Math.PI) / 180;

export function clampParallaxTilt(tx, tz, maxTilt = PARALLAX_MAX_TILT) {
  const m = Math.hypot(tx, tz);
  if (m > maxTilt && m > 1e-9) return { x: (tx / m) * maxTilt, z: (tz / m) * maxTilt };
  return { x: tx, z: tz };
}
export const MAX_SUBSTEP = 0.01;
export const MAX_FRAME_DT = 0.12;

// Profilul pâlniei: y(r) = 0 la marginea exterioară R_MAX și coboară abrupt spre nucleu
const A = 6.8;
const B = 0.62;
const C = 0.85;
const Y_RIM = -A / (R_MAX * B + C);

export function funnelY(r) {
  const rr = Math.max(0.15, r);
  return -A / (rr * B + C) - Y_RIM;
}

// Panta radială dy/dr > 0 (crește pe măsură ce ne apropiem de centru)
export function funnelSlope(r) {
  const rr = Math.max(0.15, r);
  const denom = rr * B + C;
  return (A * B) / (denom * denom);
}

export function createLevelState(level) {
  const balls = level.balls.map((b, idx) => {
    const x = Math.cos(b.angle) * b.r;
    const z = Math.sin(b.angle) * b.r;
    const tx = -Math.sin(b.angle);
    const tz = Math.cos(b.angle);
    return {
      id: idx,
      x,
      z,
      vx: tx * (b.tangentSpeed || 0),
      vz: tz * (b.tangentSpeed || 0),
      r: b.r,
      y: funnelY(b.r) + BALL_RADIUS,
      radius: BALL_RADIUS,
      state: 'active', // 'active' | 'captured'
      captureT: 0,
      captureAngle: b.angle,
      captureR: b.r,
      speed: Math.abs(b.tangentSpeed || 0),
    };
  });

  const bumpers = level.bumpers.map((bp, idx) => ({
    id: idx,
    r: bp.r,
    angle: bp.angle,
    radius: bp.radius,
    orbitSpeed: bp.orbitSpeed || 0,
    x: Math.cos(bp.angle) * bp.r,
    z: Math.sin(bp.angle) * bp.r,
    y: funnelY(bp.r),
    hitFlash: 0,
  }));

  const rings = level.rings.map((rg, idx) => ({
    id: idx,
    r: rg.r,
    angle: rg.angle,
    radius: rg.radius,
    x: Math.cos(rg.angle) * rg.r,
    z: Math.sin(rg.angle) * rg.r,
    y: funnelY(rg.r) + 0.35,
    collected: false,
    pulse: 0,
  }));

  const zones = level.zones.map((zn, idx) => ({
    id: idx,
    type: zn.type, // 'repulsor' | 'wind'
    r: zn.r,
    angle: zn.angle,
    radius: zn.radius,
    strength: zn.strength,
    dir: zn.dir || 1,
    x: Math.cos(zn.angle) * zn.r,
    z: Math.sin(zn.angle) * zn.r,
    y: funnelY(zn.r),
  }));

  return {
    level,
    timeLeft: level.timeLimit,
    elapsed: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    balls,
    bumpers,
    rings,
    zones,
    capturedCount: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    tilt: { x: 0, z: 0 },
    tiltVel: { x: 0, z: 0 },
    tiltTarget: { x: 0, z: 0 },
    focusX: 0,
    focusZ: 0,
    focusActive: false,
  };
}

export function stepPhysics(state, rawDt, input = {}) {
  const events = [];
  if (state.status !== 'playing' && state.status !== 'won') return events;
  const wonAlready = state.status === 'won';

  const dtTotal = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  if (dtTotal <= 0) return events;

  const sensitivity = input.sensitivity ?? 1.0;
  if (input.tiltX != null || input.tiltZ != null) {
    const c = clampParallaxTilt(input.tiltX || 0, input.tiltZ || 0);
    state.tiltTarget.x = c.x;
    state.tiltTarget.z = c.z;
  }
  state.focusActive = Boolean(input.focusActive);
  if (state.focusActive) {
    // Limităm ținta în interiorul pâlniei
    const fr = Math.hypot(input.focusX || 0, input.focusZ || 0);
    const maxF = R_MAX - 0.3;
    if (fr > maxF && fr > 1e-5) {
      state.focusX = (input.focusX / fr) * maxF;
      state.focusZ = (input.focusZ / fr) * maxF;
    } else {
      state.focusX = input.focusX || 0;
      state.focusZ = input.focusZ || 0;
    }
  }

  const steps = Math.max(1, Math.ceil(dtTotal / MAX_SUBSTEP));
  const dt = dtTotal / steps;
  const lvl = state.level;

  for (let s = 0; s < steps; s++) {
    state.elapsed += dt;
    state.timeLeft = Math.max(0, state.timeLeft - dt);

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        state.comboTimer = 0;
      }
    }

    // Înclinarea pâlniei, amortizată critic, max 40°
    {
      const omega = 3.2;
      const axT = omega * omega * (state.tiltTarget.x - state.tilt.x) - 2 * omega * state.tiltVel.x;
      const azT = omega * omega * (state.tiltTarget.z - state.tilt.z) - 2 * omega * state.tiltVel.z;
      state.tiltVel.x += axT * dt;
      state.tiltVel.z += azT * dt;
      state.tilt.x += state.tiltVel.x * dt;
      state.tilt.z += state.tiltVel.z * dt;
      const c = clampParallaxTilt(state.tilt.x, state.tilt.z);
      state.tilt.x = c.x;
      state.tilt.z = c.z;
    }

    // Actualizează obstacolele orbitale
    for (const bp of state.bumpers) {
      if (bp.orbitSpeed !== 0) {
        bp.angle += bp.orbitSpeed * dt;
        bp.x = Math.cos(bp.angle) * bp.r;
        bp.z = Math.sin(bp.angle) * bp.r;
      }
      if (bp.hitFlash > 0) bp.hitFlash = Math.max(0, bp.hitFlash - dt * 3.5);
    }

    for (const rg of state.rings) {
      if (rg.pulse > 0) rg.pulse = Math.max(0, rg.pulse - dt * 2.5);
    }

    // Fizica fiecărei bile
    for (const ball of state.balls) {
      if (ball.state === 'captured') {
        ball.captureT += dt;
        // Spirală lină care accelerează treptat, fără salt de poziție
        const spin = 2.2 + Math.min(4.5, ball.captureT * 1.6);
        ball.captureAngle += spin * dt;
        const shrink = 1 - Math.exp(-dt * 1.15);
        ball.captureR = Math.max(0.04, ball.captureR * (1 - shrink));
        ball.x = Math.cos(ball.captureAngle) * ball.captureR;
        ball.z = Math.sin(ball.captureAngle) * ball.captureR;
        const sink = ball.captureT * ball.captureT * 0.42;
        const surface = funnelY(Math.max(0.2, ball.captureR)) + ball.radius;
        const base = ball.captureY0 ?? surface;
        const follow = Math.min(1, ball.captureT / 0.8);
        const ease = follow * follow * (3 - 2 * follow);
        ball.y = base + (surface - base) * ease - Math.min(16, sink);
        continue;
      }

      const r = Math.hypot(ball.x, ball.z);
      const safeR = Math.max(r, 1e-4);
      const rx = ball.x / safeR;
      const rz = ball.z / safeR;
      const tx = -rz;
      const tz = rx;

      // 1. Gravitația pe suprafața curbată a pâlniei
      const slope = funnelSlope(safeR);
      const aGrav = -lvl.gravity * slope / (1 + slope * slope);
      let ax = rx * aGrav;
      let az = rz * aGrav;

      // Înclinarea pâlniei: tilt.x > 0 coboară +X, tilt.z > 0 coboară +Z
      ax += Math.sin(state.tilt.x) * lvl.gravity * 0.85;
      az += Math.sin(state.tilt.z) * lvl.gravity * 0.85;

      // 2. Rotația vortexului (curent circular hipnotic)
      const spinFactor = lvl.vortexSpin * (1.2 / (0.6 + safeR * 0.25));
      ax += tx * spinFactor;
      az += tz * spinFactor;

      // 3. Control mental — forță de atracție lină către punctul de concentrare
      if (state.focusActive) {
        const dx = state.focusX - ball.x;
        const dz = state.focusZ - ball.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.02) {
          const pull = lvl.mindStrength * sensitivity * (1 - Math.exp(-dist / 1.65));
          ax += (dx / dist) * pull;
          az += (dz / dist) * pull;
        }
      }

      // 4. Zone de respingere și curenți astrali
      for (const zn of state.zones) {
        const dx = ball.x - zn.x;
        const dz = ball.z - zn.z;
        const d = Math.hypot(dx, dz);
        if (d < zn.radius) {
          const falloff = 1 - d / zn.radius;
          if (zn.type === 'repulsor') {
            const nx = d > 1e-4 ? dx / d : rx;
            const nz = d > 1e-4 ? dz / d : rz;
            ax += nx * zn.strength * (0.45 + 0.55 * falloff);
            az += nz * zn.strength * (0.45 + 0.55 * falloff);
          } else if (zn.type === 'wind') {
            ax += tx * zn.dir * zn.strength * (0.4 + 0.6 * falloff);
            az += tz * zn.dir * zn.strength * (0.4 + 0.6 * falloff);
          }
        }
      }

      // Integrare semi-implicită Euler + frecare de rulare
      ball.vx += ax * dt;
      ball.vz += az * dt;

      const damping = Math.exp(-0.52 * dt);
      ball.vx *= damping;
      ball.vz *= damping;

      // Limită realistă de viteză
      const speed = Math.hypot(ball.vx, ball.vz);
      const maxSpeed = 16.5;
      if (speed > maxSpeed) {
        ball.vx = (ball.vx / speed) * maxSpeed;
        ball.vz = (ball.vz / speed) * maxSpeed;
      }

      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;

      // 5. Coliziune cu marginea exterioară a pâlniei
      let newR = Math.hypot(ball.x, ball.z);
      const rimLimit = R_MAX - ball.radius;
      const rimCushion = rimLimit - 0.55;
      if (newR > rimCushion) {
        const nx = ball.x / newR;
        const nz = ball.z / newR;
        const vDotN = ball.vx * nx + ball.vz * nz;
        const pen = newR - rimCushion;
        let force = 22 * pen;
        if (vDotN > 0) force += 8 * vDotN;
        ball.vx -= nx * force * dt;
        ball.vz -= nz * force * dt;
        if (newR > rimLimit + 0.25) {
          ball.x = nx * (rimLimit + 0.25);
          ball.z = nz * (rimLimit + 0.25);
        }
        if (vDotN > 1.2 && !(ball.rimCool > 0)) {
          ball.rimCool = 0.5;
          events.push({ type: 'rim', x: ball.x, y: funnelY(rimLimit), z: ball.z, intensity: Math.min(1, vDotN / 8) });
        }
        newR = Math.hypot(ball.x, ball.z);
      }
      if (ball.rimCool > 0) ball.rimCool = Math.max(0, ball.rimCool - dt);

      // 6. Cristale / bumpers: respingere suavă, ca o pernă elastică (fără ricoșeu instantaneu)
      for (const bp of state.bumpers) {
        const dx = ball.x - bp.x;
        const dz = ball.z - bp.z;
        const d = Math.hypot(dx, dz);
        const minD = ball.radius + bp.radius;
        const cushion = minD + 0.72;
        if (bp.softCool > 0) bp.softCool = Math.max(0, bp.softCool - dt);
        if (d < cushion && d > 1e-5) {
          const nx = dx / d;
          const nz = dz / d;
          const pen = cushion - d;
          const bvx = -Math.sin(bp.angle) * bp.r * bp.orbitSpeed;
          const bvz = Math.cos(bp.angle) * bp.r * bp.orbitSpeed;
          const relN = (ball.vx - bvx) * nx + (ball.vz - bvz) * nz;
          // Arc moale + amortizare doar pe apropiere: viteza se schimbă treptat
          let force = 16 * pen;
          if (d < minD) force += 22 * (minD - d);
          if (relN < 0) force += -6.5 * relN;
          ball.vx += nx * force * dt;
          ball.vz += nz * force * dt;
          if (d < minD) {
            const push = (minD - d) * Math.min(1, dt * 8);
            ball.x += nx * push;
            ball.z += nz * push;
          }
          bp.hitFlash = Math.max(bp.hitFlash, Math.min(1, pen / 0.72));
          if (!(bp.softCool > 0) && relN < -0.15) {
            bp.softCool = 0.55;
            events.push({ type: 'bumper', x: bp.x + nx * bp.radius, y: funnelY(bp.r) + 0.3, z: bp.z + nz * bp.radius, intensity: Math.min(1, Math.abs(relN) / 7) });
          }
        }
      }

      // 7. Inele de rezonanță (bonus combo)
      for (const rg of state.rings) {
        if (rg.collected) continue;
        const d = Math.hypot(ball.x - rg.x, ball.z - rg.z);
        if (d < rg.radius + ball.radius * 0.4) {
          rg.collected = true;
          rg.pulse = 1;
          const pts = Math.round(150 * state.combo);
          state.score += pts;
          state.combo = Math.min(8, state.combo + 1);
          state.comboTimer = 8.0;
          events.push({ type: 'ring', x: rg.x, y: rg.y, z: rg.z, points: pts, combo: state.combo });
        }
      }

      // Actualizează coordonatele finale ale bilei
      newR = Math.hypot(ball.x, ball.z);
      ball.r = newR;
      ball.y = funnelY(newR) + ball.radius;
      ball.speed = Math.hypot(ball.vx, ball.vz);

      // 8. Captura în centrul vortexului
      if (newR <= lvl.holeRadius + ball.radius * 0.25) {
        ball.state = 'captured';
        ball.captureT = 0;
        ball.captureAngle = Math.atan2(ball.z, ball.x);
        ball.captureR = Math.max(0.15, newR);
        ball.captureY0 = ball.y;
        state.capturedCount += 1;
        const pts = Math.round(500 * state.combo);
        state.score += pts;
        state.combo = Math.min(8, state.combo + 1);
        state.comboTimer = 8.0;
        events.push({ type: 'capture', ballId: ball.id, points: pts, combo: state.combo, remaining: state.balls.length - state.capturedCount });
      }
    }

    // 9. Coliziuni bilă-bilă (pe nivelurile cu 2-3 bile)
    for (let i = 0; i < state.balls.length; i++) {
      const a = state.balls[i];
      if (a.state !== 'active') continue;
      for (let j = i + 1; j < state.balls.length; j++) {
        const b = state.balls[j];
        if (b.state !== 'active') continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const minD = a.radius + b.radius;
        if (d < minD && d > 1e-5) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (minD - d) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relN = rvx * nx + rvz * nz;
          if (relN < 0) {
            const imp = -0.92 * relN;
            a.vx -= imp * nx;
            a.vz -= imp * nz;
            b.vx += imp * nx;
            b.vz += imp * nz;
            events.push({ type: 'ballHit', x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5, z: (a.z + b.z) * 0.5, intensity: Math.min(1, Math.abs(relN) / 6) });
          }
        }
      }
    }

    // Verifică finalul nivelului
    if (!wonAlready && state.capturedCount >= state.balls.length) {
      const timeBonus = Math.round(state.timeLeft * 15);
      state.score += timeBonus;
      state.status = 'won';
      events.push({ type: 'levelWon', score: state.score, timeBonus, timeLeft: state.timeLeft });
      break;
    }

    if (!wonAlready && state.timeLeft <= 0) {
      state.status = 'lost';
      events.push({ type: 'levelLost', score: state.score });
      break;
    }
  }

  return events;
}
