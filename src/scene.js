// Scena 3D calmă (Zbor și BallRoll): pâlnia psihedelică + coadă ascuțită prelungită în jos
import * as THREE from 'three';
import { R_MAX, HOLE_RADIUS, STAGES } from './levels.js';
import { funnelY, tailRadius, tailY, TAIL_LENGTH, BALL_RADIUS } from './physics.js';
import { createMarble, updateMarble } from './marble.js';

const ORGANIC_GLSL = /* glsl */ `
vec3 organicFunnel(vec3 p) {
  if (uOrganic > 0.5) {
    float r = length(p.xz);
    float ang = atan(p.z, p.x);
    float breath = sin(uTime * 0.62) * 0.16;
    float ripple = sin(r * 1.55 - uTime * 1.05) * 0.18;
    float ripple2 = sin(r * 2.6 + ang * 2.0 - uTime * 0.68) * 0.05;
    float lobe = sin(ang * 3.0 + uTime * 0.42) * 0.06;
    float edge = smoothstep(0.4, 6.8, r);
    p.y += (breath + ripple + ripple2 + lobe) * (0.35 + 0.65 * edge);
    float radial = 1.0 + sin(uTime * 0.55 + r * 0.35) * 0.018;
    p.x *= radial;
    p.z *= radial;
    float rim = smoothstep(4.2, 7.6, r);
    p.x *= 1.0 + uAttract * 0.12 * rim;
    p.z *= 1.0 + uAttract * 0.12 * rim;
    float dir = length(uReach);
    vec2 reachDir = dir > 0.001 ? uReach / dir : vec2(0.0, 1.0);
    float facing = max(0.0, dot(normalize(p.xz + vec2(0.0001)), reachDir));
    p.x += reachDir.x * uAttract * rim * (1.15 + 1.85 * facing);
    p.z += reachDir.y * uAttract * rim * (1.15 + 1.85 * facing);
    p.y += uAttract * rim * (0.55 + 1.15 * facing);
    p.y += sin(r * 2.2 + uSwirlTime * 1.6) * 0.05 * uAttract;
  }
  return p;
}
`;

const FUNNEL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uOrganic;
  uniform float uAttract;
  uniform float uSwirlTime;
  uniform vec2 uReach;
  varying vec3 vLocalPos;
  
vec3 organicFunnel(vec3 p) {
  if (uOrganic > 0.5) {
    float r = length(p.xz);
    float ang = atan(p.z, p.x);
    float breath = sin(uTime * 0.62) * 0.16;
    float ripple = sin(r * 1.55 - uTime * 1.05) * 0.18;
    float ripple2 = sin(r * 2.6 + ang * 2.0 - uTime * 0.68) * 0.05;
    float lobe = sin(ang * 3.0 + uTime * 0.42) * 0.06;
    float edge = smoothstep(0.4, 6.8, r);
    p.y += (breath + ripple + ripple2 + lobe) * (0.35 + 0.65 * edge);
    float radial = 1.0 + sin(uTime * 0.55 + r * 0.35) * 0.018;
    p.x *= radial;
    p.z *= radial;
    float rim = smoothstep(4.2, 7.6, r);
    p.x *= 1.0 + uAttract * 0.12 * rim;
    p.z *= 1.0 + uAttract * 0.12 * rim;
    float dir = length(uReach);
    vec2 reachDir = dir > 0.001 ? uReach / dir : vec2(0.0, 1.0);
    float facing = max(0.0, dot(normalize(p.xz + vec2(0.0001)), reachDir));
    p.x += reachDir.x * uAttract * rim * (1.15 + 1.85 * facing);
    p.z += reachDir.y * uAttract * rim * (1.15 + 1.85 * facing);
    p.y += uAttract * rim * (0.55 + 1.15 * facing);
    p.y += sin(r * 2.2 + uSwirlTime * 1.6) * 0.05 * uAttract;
  }
  return p;
}

  void main() {
    vLocalPos = position;
    vec3 p = organicFunnel(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FUNNEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uHoleRadius;
  uniform float uBloom;
  uniform vec2 uBallPos;
  uniform float uBallActive;
  uniform float uOrganic;
  uniform float uAttract;
  uniform float uSwirlTime;
  uniform vec3 uDeep;
  uniform vec3 uViolet;
  uniform vec3 uMagenta;
  uniform vec3 uPink;
  uniform vec3 uCore;
  varying vec3 vLocalPos;

  void main() {
    float r = length(vLocalPos.xz);
    float ang = atan(vLocalPos.z, vLocalPos.x);
    float rn = clamp((r - uHoleRadius) / (7.6 - uHoleRadius), 0.0, 1.0);

    float logR = log(max(r, 0.25));
    float swirlClock = mix(uTime, uSwirlTime, uOrganic);
    float spiral1 = sin(ang * 5.0 - logR * 9.0 + swirlClock * 0.55);
    float spiral2 = cos(ang * 7.0 + logR * 6.0 - swirlClock * 0.38);
    float rings = sin(r * 3.6 - uTime * 1.15);
    float pulse = 0.5 + 0.5 * sin(uTime * 0.7 - r * 0.8);

    float band = 0.5 + 0.5 * spiral1;
    vec3 base = mix(uDeep, uViolet, smoothstep(0.0, 0.65, band));
    base = mix(base, uMagenta, smoothstep(0.35, 0.92, 0.5 + 0.5 * spiral2) * (0.55 + 0.45 * pulse));
    base += uPink * smoothstep(0.72, 1.0, rings * 0.5 + 0.5) * 0.28 * (1.0 - rn * 0.35);

    float gridRing = smoothstep(0.93, 1.0, abs(cos(r * 3.14159)));
    base += uPink * gridRing * 0.16;

    float coreGlow = exp(-max(0.0, r - uHoleRadius) * 1.9);
    base = mix(base, uCore, coreGlow * (0.62 + uBloom * 0.3));
    base += uMagenta * coreGlow * 0.28;

    float rimGlow = smoothstep(0.86, 1.0, rn);
    base += uPink * rimGlow * 0.38;

    if (uBallActive > 0.5) {
      float db = length(vLocalPos.xz - uBallPos);
      float ripple = exp(-db * 1.6) * (0.55 + 0.25 * sin(db * 6.0 - uTime * 2.2));
      base += vec3(0.75, 0.92, 1.0) * ripple * 0.28;
    }

    base += uCore * uBloom * exp(-r * 0.55) * 0.55;
    if (uOrganic > 0.5) {
      float inward = 0.5 + 0.5 * sin(ang * 4.0 + logR * 7.0 + uSwirlTime * 1.35);
      base += uPink * inward * uAttract * 0.22;
      base += uCore * uAttract * exp(-max(0.0, r - uHoleRadius) * 1.15) * 0.35;
      float rimBand = smoothstep(0.78, 1.0, rn);
      base += uMagenta * rimBand * uAttract * 0.28;
    }
    gl_FragColor = vec4(base, 0.98);
  }
`;

const TAIL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uOrganic;
  uniform float uAttract;
  varying vec3 vLocalPos;
  varying float vT;
  attribute float aT;
  void main() {
    vec3 p = position;
    vLocalPos = position;
    vT = aT;
    if (uOrganic > 0.5) {
      float t = aT;
      float swayX = sin(t * 4.6 + uTime * 0.72) * 1.15 + sin(t * 7.8 - uTime * 0.46 + 1.1) * 0.42;
      float swayZ = cos(t * 3.8 - uTime * 0.61) * 0.95 + sin(t * 6.6 + uTime * 0.39) * 0.34;
      float amp = t * (0.35 + 0.65 * t);
      p.x += swayX * amp;
      p.z += swayZ * amp;
      float pulse = sin(t * 9.0 - uTime * 1.25) * 0.06 * (1.0 - t * 0.3);
      float ang = atan(p.z, p.x);
      p.x += cos(ang) * pulse;
      p.z += sin(ang) * pulse;
      p.x *= 1.0 + sin(uTime * 0.7 + t * 3.0) * 0.04;
      p.z *= 1.0 + sin(uTime * 0.7 + t * 3.0) * 0.04;
      // La bază, coada urmează aceeași respirație ca gura de jos a pâlniei, ca să nu apară cusături
      float join = 1.0 - smoothstep(0.0, 0.22, t);
      float r0 = length(p.xz);
      float ang0 = atan(p.z, p.x);
      float breath = sin(uTime * 0.62) * 0.16;
      float ripple = sin(r0 * 1.55 - uTime * 1.05) * 0.18;
      float ripple2 = sin(r0 * 2.6 + ang0 * 2.0 - uTime * 0.68) * 0.05;
      float lobe = sin(ang0 * 3.0 + uTime * 0.42) * 0.06;
      float edge = smoothstep(0.4, 6.8, r0);
      p.y += (breath + ripple + ripple2 + lobe) * (0.35 + 0.65 * edge) * join;
      float radial = 1.0 + sin(uTime * 0.55 + r0 * 0.35) * 0.018;
      p.x *= mix(1.0, radial, join);
      p.z *= mix(1.0, radial, join);
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const TAIL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBloom;
  uniform float uOrganic;
  uniform float uTailPulse;
  uniform vec3 uDeep;
  uniform vec3 uViolet;
  uniform vec3 uMagenta;
  uniform vec3 uPink;
  uniform vec3 uCore;
  varying vec3 vLocalPos;
  varying float vT;

  void main() {
    float ang = atan(vLocalPos.z, vLocalPos.x);
    float swirl = 0.5 + 0.5 * sin(ang * 5.0 + vT * 18.0 + uTime * 1.15);
    float pulse = 0.5 + 0.5 * sin(vT * 24.0 - uTime * 2.0);
    vec3 col = mix(uViolet, uMagenta, swirl);
    col = mix(col, uPink, pulse * 0.45);
    // Strălucire continuă din gâtul pâlniei și spre vârful ascuțit
    float topGlow = exp(-vT * 5.0);
    float tipGlow = smoothstep(0.65, 1.0, vT);
    col = mix(col, uCore, topGlow * (0.55 + uBloom * 0.35));
    col += uPink * tipGlow * 0.55;
    col += uCore * uBloom * exp(-vT * 2.2) * 0.45;
    if (uOrganic > 0.5 && uTailPulse > 0.0) {
      float band = exp(-pow((vT - uTailPulse) * 7.0, 2.0));
      col += uCore * band * 0.85;
      col += uPink * band * 0.35;
    }
    gl_FragColor = vec4(col, 0.96);
  }
`;

function createGlowTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.4, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function rgb(arr) { return new THREE.Color(arr[0], arr[1], arr[2]); }

export class FunnelScene {
  constructor(canvas, quality = 'auto') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090214);
    this.scene.fog = new THREE.FogExp2(0x0c021c, 0.017);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.1, 160);
    this.funnel = new THREE.Group();
    this.funnel.position.y = 2.1; // Ridicăm ușor pâlnia ca să se vadă clar coada ascuțită prelungită în jos
    this.scene.add(this.funnel);

    this.setQuality(quality);
    this.scene.add(new THREE.AmbientLight(0xe2c4ff, 0.85));
    const key = new THREE.PointLight(0xff6ad0, 2.2, 48);
    key.position.set(6, 12, 8);
    this.scene.add(key);
    const fill = new THREE.PointLight(0x9b7bff, 1.5, 42);
    fill.position.set(-7, 6, -4);
    this.scene.add(fill);

    this.glowCyan = createGlowTexture('rgba(255,255,255,1)', 'rgba(150,230,255,0.52)');
    this.glowMagenta = createGlowTexture('rgba(255,236,255,0.95)', 'rgba(255,70,200,0.44)');

    const s0 = STAGES[0];
    this.uniforms = {
      uTime: { value: 0 },
      uHoleRadius: { value: HOLE_RADIUS },
      uBloom: { value: 0 },
      uBallPos: { value: new THREE.Vector2() },
      uBallActive: { value: 1 },
      uDeep: { value: rgb(s0.deep) },
      uViolet: { value: rgb(s0.violet) },
      uMagenta: { value: rgb(s0.magenta) },
      uPink: { value: rgb(s0.pink) },
      uCore: { value: rgb(s0.core) },
      uOrganic: { value: 0 },
      uAttract: { value: 0 },
      uSwirlTime: { value: 0 },
      uReach: { value: new THREE.Vector2(0, 1) },
      uTailPulse: { value: -1 },
    };
    this.palette = {
      deep: rgb(s0.deep), violet: rgb(s0.violet), magenta: rgb(s0.magenta), pink: rgb(s0.pink), core: rgb(s0.core),
    };
    this.paletteTarget = this.palette;
    this.bg = new THREE.Color(s0.bg);
    this.bgTarget = new THREE.Color(s0.bg);

    this.bloom = 0;
    this.swirlTime = 0;
    this.tailPulse = -1;
    this.attractSmooth = 0;
    this._tmpVec = new THREE.Vector3();
    this._buildFunnel();
    this._buildTail();
    this._buildBall();
    this._buildStarfield();
    this.resize();
  }

  setQuality(quality) {
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
    let cap = 1.5;
    if (quality === 'high') cap = 2.0;
    else if (quality === 'mobile' || (quality === 'auto' && isMobile)) cap = 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const portraitBoost = w < h ? Math.min(2.65, Math.max(1.2, (h / w) * 1.15)) : 1.0;
    const frame = 1.16;
    this.camera.position.set(0, 6.4 * portraitBoost * frame, 16.4 * portraitBoost * frame);
    this.camera.lookAt(0, -2.5, 0);
    this.camera.updateProjectionMatrix();
  }

  _buildFunnel() {
    const radialSegs = 48;
    const angularSegs = 112;
    const positions = [];
    const indices = [];
    for (let ir = 0; ir <= radialSegs; ir++) {
      const t = ir / radialSegs;
      const r = HOLE_RADIUS + (R_MAX - HOLE_RADIUS) * Math.pow(t, 1.3);
      const y = funnelY(r);
      for (let ia = 0; ia <= angularSegs; ia++) {
        const ang = (ia / angularSegs) * Math.PI * 2;
        positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      }
    }
    const row = angularSegs + 1;
    for (let ir = 0; ir < radialSegs; ir++) {
      for (let ia = 0; ia < angularSegs; ia++) {
        const a = ir * row + ia;
        const b = (ir + 1) * row + ia;
        const c = (ir + 1) * row + ia + 1;
        const d = ir * row + ia + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      vertexShader: FUNNEL_VERT,
      fragmentShader: FUNNEL_FRAG,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.funnel.add(new THREE.Mesh(geo, mat));

    const rimMat = new THREE.MeshStandardMaterial({ color: 0xff5ccc, emissive: 0xc218d8, emissiveIntensity: 0.9, roughness: 0.28, metalness: 0.45 });
    rimMat.userData.ringY = funnelY(R_MAX) + 0.03;
    this._organicizeRing(rimMat);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(R_MAX, 0.12, 16, 120),
      rimMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = funnelY(R_MAX) + 0.03;
    this.funnel.add(rim);

    const holeMat = new THREE.MeshBasicMaterial({ color: 0xffe6ff });
    holeMat.userData.ringY = funnelY(HOLE_RADIUS) + 0.03;
    this._organicizeRing(holeMat);
    const hole = new THREE.Mesh(
      new THREE.TorusGeometry(HOLE_RADIUS, 0.07, 14, 72),
      holeMat
    );
    hole.rotation.x = Math.PI / 2;
    hole.position.y = funnelY(HOLE_RADIUS) + 0.03;
    this.funnel.add(hole);

    this.bloomSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowMagenta,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.bloomSprite.scale.set(2.4, 2.4, 1);
    this.bloomSprite.position.y = funnelY(HOLE_RADIUS) + 0.2;
    this.funnel.add(this.bloomSprite);

    this.haloRings = [];
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(R_MAX + 0.9 + i * 1.05, 0.028, 8, 110),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff4dcc : 0x9a62ff,
          transparent: true,
          opacity: 0.28 - i * 0.06,
          blending: THREE.AdditiveBlending,
        })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = -0.45 - i * 1.15;
      this.funnel.add(mesh);
      this.haloRings.push(mesh);
    }
  }

  _buildTail() {
    // Coadă ascuțită care prelungește pâlnia în jos până la baza ecranului
    const lengthSegs = 40;
    const angularSegs = 64;
    const positions = [];
    const tAttr = [];
    const indices = [];

    for (let iy = 0; iy <= lengthSegs; iy++) {
      const t = iy / lengthSegs;
      const r = tailRadius(t);
      const y = tailY(t);
      for (let ia = 0; ia <= angularSegs; ia++) {
        const ang = (ia / angularSegs) * Math.PI * 2;
        positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
        tAttr.push(t);
      }
    }

    const row = angularSegs + 1;
    for (let iy = 0; iy < lengthSegs; iy++) {
      for (let ia = 0; ia < angularSegs; ia++) {
        const a = iy * row + ia;
        const b = (iy + 1) * row + ia;
        const c = (iy + 1) * row + ia + 1;
        const d = iy * row + ia + 1;
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(tAttr, 1));
    geo.setIndex(indices);

    const mat = new THREE.ShaderMaterial({
      vertexShader: TAIL_VERT,
      fragmentShader: TAIL_FRAG,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.tailMesh = new THREE.Mesh(geo, mat);
    this.funnel.add(this.tailMesh);

    // Fină aură luminoasă de-a lungul cozii
    const spineGeo = new THREE.BufferGeometry();
    const spinePos = new Float32Array([0, tailY(0), 0, 0, tailY(1), 0]);
    spineGeo.setAttribute('position', new THREE.BufferAttribute(spinePos, 3));
    const spine = new THREE.Line(
      spineGeo,
      new THREE.LineBasicMaterial({ color: 0xffb3f6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
    );
    this.funnel.add(spine);
  }

  _buildBall() {
    // Bila și urma stau în scena globală ca tranziția zbor -> rostogolire să fie perfect continuă
    this.ballGroup = createMarble(BALL_RADIUS);
    this.scene.add(this.ballGroup);

    const trailLen = 46;
    const trailPos = new Float32Array(trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
      color: 0xd8fbff, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending,
    }));
    this.trail.visible = false;
    this.scene.add(this.trail);
    this.trailPos = trailPos;
    this.trailLen = trailLen;
    this.trailReady = false;
  }

  _buildStarfield() {
    const count = 640;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [new THREE.Color(0xff62d0), new THREE.Color(0xb07cff), new THREE.Color(0x8fe7ff), new THREE.Color(0xffb0ea)];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 10 + Math.random() * 22;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 24 - 3;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      const c = palette[i % palette.length];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starfield = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.22, vertexColors: true, map: this.glowMagenta, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.scene.add(this.starfield);
  }


  _organicizeRing(mat) {
    const uniforms = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uOrganic = uniforms.uOrganic;
      shader.uniforms.uAttract = uniforms.uAttract;
      shader.uniforms.uSwirlTime = uniforms.uSwirlTime;
      shader.uniforms.uReach = uniforms.uReach;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
  uniform float uTime;
  uniform float uOrganic;
  uniform float uAttract;
  uniform float uSwirlTime;
  uniform vec2 uReach;
  uniform float uRingY;
  ${ORGANIC_GLSL}
        `.replace('${ORGANIC_GLSL}', ORGANIC_GLSL))
        .replace('#include <begin_vertex>', `
          vec3 transformed = vec3(position);
          if (uOrganic > 0.5) {
            vec3 q = vec3(position.x, -position.z + uRingY, position.y);
            q = organicFunnel(q);
            transformed = vec3(q.x, q.z, uRingY - q.y);
          }
        `);
      shader.uniforms.uRingY = { value: mat.userData.ringY || 0 };
    };
    mat.customProgramCacheKey = () => 'organic-ring-' + (mat.userData.ringY || 0);
  }

  setStage(index) {
    const s = STAGES[((index % STAGES.length) + STAGES.length) % STAGES.length];
    this.paletteTarget = {
      deep: rgb(s.deep), violet: rgb(s.violet), magenta: rgb(s.magenta), pink: rgb(s.pink), core: rgb(s.core),
    };
    this.bgTarget = new THREE.Color(s.bg);
  }

  sync(state, dt, time, stageIndex) {
    this.setStage(stageIndex);
    const k = 1 - Math.exp(-dt * 0.7);
    for (const key of ['deep', 'violet', 'magenta', 'pink', 'core']) {
      this.palette[key].lerp(this.paletteTarget[key], k);
      this.uniforms['u' + key[0].toUpperCase() + key.slice(1)].value.copy(this.palette[key]);
    }
    this.bg.lerp(this.bgTarget, k);
    this.scene.background.copy(this.bg);

    this.funnel.rotation.order = 'XYZ';
    this.funnel.rotation.x = state.tilt.z;
    this.funnel.rotation.z = -state.tilt.x;
    this.funnel.rotation.y = 0;
    this.funnel.updateMatrixWorld(true);

    const b = state.ball;
    const zbor = state.mode === 'zbor';
    this.uniforms.uOrganic.value = zbor ? 1 : 0;
    if (zbor) {
      const lean = Math.min(40 * Math.PI / 180, (b.attract || 0) * 0.28);
      const dirx = b.wx || 0;
      const dirz = b.wz || 0;
      const len = Math.hypot(dirx, dirz) || 1;
      this.funnel.rotation.x = (dirz / len) * lean;
      this.funnel.rotation.z = -(dirx / len) * lean;
      this.funnel.rotation.y = Math.sin((b.flightT || 0) * 0.35) * 0.08;
    }
    this.funnel.updateMatrixWorld(true);

    if (zbor && (b.phase === 'flying' || b.phase === 'sinking' || b.phase === 'waiting')) {
      this.ballGroup.position.set(b.wx, b.wy, b.wz);
      this.uniforms.uBallActive.value = b.phase === 'flying' ? 0 : 1;
      this.uniforms.uBallPos.value.set(b.wx, b.wz);
    } else if (b.phase === 'flying') {
      const t = Math.min(1, b.flightT / 2.35);
      const u = t * t * (3 - 2 * t);
      const landR = Math.hypot(b.flightLand.x, b.flightLand.z);
      this._tmpVec.set(b.flightLand.x, funnelY(landR) + BALL_RADIUS, b.flightLand.z);
      this._tmpVec.applyMatrix4(this.funnel.matrixWorld);
      const arc = Math.sin(t * Math.PI) * 1.9;
      const wx = b.flightStart.x + (this._tmpVec.x - b.flightStart.x) * u;
      const wy = b.flightStart.y + (this._tmpVec.y - b.flightStart.y) * u + arc;
      const wz = b.flightStart.z + (this._tmpVec.z - b.flightStart.z) * u;
      this.ballGroup.position.set(wx, wy, wz);
      this.uniforms.uBallActive.value = 0;
    } else {
      this._tmpVec.set(b.x, b.y, b.z).applyMatrix4(this.funnel.matrixWorld);
      this.ballGroup.position.copy(this._tmpVec);
      this.uniforms.uBallPos.value.set(b.x, b.z);
      this.uniforms.uBallActive.value = 1;
    }

    if (zbor && b.phase === 'flying') {
      const t = Math.min(1, b.flightT / 18);
      const fade = Math.pow(1 - t, 1.35);
      if (fade > 0.001) {
        const dist = 6.2;
        const ndc = new THREE.Vector3(0, -0.98, 0.5);
        ndc.unproject(this.camera);
        const dir = ndc.sub(this.camera.position).normalize();
        const start = this.camera.position.clone().add(dir.multiplyScalar(dist));
        this.ballGroup.position.x += (start.x - this.ballGroup.position.x) * fade;
        this.ballGroup.position.y += (start.y - this.ballGroup.position.y) * fade;
        this.ballGroup.position.z += (start.z - this.ballGroup.position.z) * fade;
      }
    }

    let scale = 1;
    if (b.phase === 'sinking') {
      const t = Math.min(1, b.sinkT / 2.4);
      scale = Math.max(0.04, 1 - t * 0.88);
      this.bloom += (1 - this.bloom) * (1 - Math.exp(-dt * 1.6));
    } else if (zbor && b.phase === 'waiting') {
      this.bloom += (0.35 - this.bloom) * (1 - Math.exp(-dt * 0.7));
    } else {
      this.bloom += (0 - this.bloom) * (1 - Math.exp(-dt * 0.8));
      if (!zbor && b.phase === 'flying' && b.flightT < 0.35) {
        scale = Math.min(1, 0.35 + (b.flightT / 0.35) * 0.65);
      } else if (b.phase === 'rolling' && b.spawnT < 0.9 && state.mode === 'ballroll') {
        scale = Math.min(1, 0.15 + b.spawnT / 0.9);
      }
    }
    if (zbor && b.phase === 'flying') {
      const t = Math.min(1, b.flightT / 18);
      const startScale = 3.4;
      const endScale = b.visualScale || 1;
      scale *= startScale + (endScale - startScale) * Math.pow(t, 0.8);
    }
    if (zbor && b.phase === 'waiting') scale = 0.001;
    if (zbor && b.phase === 'sinking') scale *= Math.max(0.12, b.visualScale || 1) * (this.camera.aspect < 1 ? 1.72 : 1);
    this.ballGroup.scale.setScalar(scale);
    updateMarble(this.ballGroup, time);
    this.ballGroup.visible = !(zbor && b.phase === 'waiting');
    this.uniforms.uBloom.value = this.bloom;
    this.bloomSprite.material.opacity = 0.44 + this.bloom * 0.5;
    const bs = 2.3 + this.bloom * 3.4 + Math.sin(time * 0.8) * 0.08;
    this.bloomSprite.scale.set(bs, bs, 1);
    this.uniforms.uTime.value = time;
    if (zbor) {
      const targetA = b.attract || 0;
      this.attractSmooth += (targetA - this.attractSmooth) * (1 - Math.exp(-dt * 1.8));
      this.uniforms.uAttract.value = this.attractSmooth;
      this.swirlTime += dt * (1 + this.attractSmooth * 1.8);
      this.uniforms.uSwirlTime.value = this.swirlTime;
      const rx = b.wx - 0;
      const rz = b.wz - 0;
      const rl = Math.hypot(rx, rz);
      if (!this.reachDir) this.reachDir = new THREE.Vector2(0, 1);
      if (rl > 1.6) this.reachDir.set(rx / rl, rz / rl);
      this.uniforms.uReach.value.copy(this.reachDir);
      if (b.phase === 'sinking') this.tailPulse = Math.min(1.05, b.sinkT / 2.2);
      else if (b.phase === 'waiting') this.tailPulse = 1.1;
      else this.tailPulse = -1;
      this.uniforms.uTailPulse.value = this.tailPulse;
    } else {
      this.uniforms.uAttract.value = 0;
      this.uniforms.uTailPulse.value = -1;
    }

    const p = this.ballGroup.position;
    const arr = this.trailPos;
    const jump = Math.hypot(p.x - arr[0], p.y - arr[1], p.z - arr[2]);
    if (!this.trailReady || jump > 2.8) {
      for (let i = 0; i < this.trailLen; i++) {
        arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
      }
      this.trailReady = true;
    }
    for (let i = this.trailLen - 1; i > 0; i--) {
      arr[i * 3] = arr[(i - 1) * 3];
      arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
      arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
    }
    arr[0] = p.x; arr[1] = p.y; arr[2] = p.z;
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.visible = false;
    this.trail.material.opacity = 0;

    this.starfield.rotation.y = time * 0.018;
    this.haloRings.forEach((h, i) => {
      h.rotation.z = time * (i % 2 === 0 ? 0.05 : -0.04);
    });

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
