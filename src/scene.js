// Scena 3D: pâlnia psihedelică se balansează ca un bol, lent și fluid
import * as THREE from 'three';
import { R_MAX, HOLE_RADIUS, STAGES } from './levels.js';
import { funnelY, BALL_RADIUS } from './physics.js';

const FUNNEL_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FUNNEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uHoleRadius;
  uniform float uBloom;
  uniform vec2 uBallPos;
  uniform float uBallActive;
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
    float spiral1 = sin(ang * 5.0 - logR * 9.0 + uTime * 0.55);
    float spiral2 = cos(ang * 7.0 + logR * 6.0 - uTime * 0.38);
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
    gl_FragColor = vec4(base, 0.98);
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
    this.scene.fog = new THREE.FogExp2(0x0c021c, 0.022);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 140);
    this.funnel = new THREE.Group();
    this.scene.add(this.funnel);

    this.setQuality(quality);
    this.scene.add(new THREE.AmbientLight(0xe2c4ff, 0.85));
    const key = new THREE.PointLight(0xff6ad0, 2.2, 42);
    key.position.set(6, 11, 7);
    this.scene.add(key);
    const fill = new THREE.PointLight(0x9b7bff, 1.4, 36);
    fill.position.set(-7, 8, -4);
    this.scene.add(fill);

    this.glowCyan = createGlowTexture('rgba(255,255,255,1)', 'rgba(150,230,255,0.5)');
    this.glowMagenta = createGlowTexture('rgba(255,236,255,0.95)', 'rgba(255,70,200,0.42)');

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
    };
    this.palette = {
      deep: rgb(s0.deep), violet: rgb(s0.violet), magenta: rgb(s0.magenta), pink: rgb(s0.pink), core: rgb(s0.core),
    };
    this.targetPalette = this.palette;
    this.bg = new THREE.Color(s0.bg);
    this.bgTarget = new THREE.Color(s0.bg);

    this.bloom = 0;
    this._buildFunnel();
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
    const portraitBoost = w < h ? Math.min(3.4, Math.max(1.2, (h / w) * 1.45)) : 1.0;
    this.camera.position.set(0, 6.4 * portraitBoost, 14.6 * portraitBoost);
    this.camera.lookAt(0, -1.4, 0);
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

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(R_MAX, 0.12, 16, 120),
      new THREE.MeshStandardMaterial({ color: 0xff5ccc, emissive: 0xc218d8, emissiveIntensity: 0.9, roughness: 0.28, metalness: 0.45 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = funnelY(R_MAX) + 0.03;
    this.funnel.add(rim);

    const hole = new THREE.Mesh(
      new THREE.TorusGeometry(HOLE_RADIUS, 0.07, 14, 72),
      new THREE.MeshBasicMaterial({ color: 0xffe6ff })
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

  _buildBall() {
    this.ballGroup = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 32, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbff7ff, emissiveIntensity: 0.7, roughness: 0.18, metalness: 0.2 })
    );
    this.ballGroup.add(sphere);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowCyan,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    halo.scale.set(1.45, 1.45, 1);
    this.ballGroup.add(halo);
    this.funnel.add(this.ballGroup);

    const trailLen = 42;
    const trailPos = new Float32Array(trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
      color: 0xd8fbff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending,
    }));
    this.funnel.add(this.trail);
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
      const rad = 9 + Math.random() * 20;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16 - 1;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      const c = palette[i % palette.length];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starfield = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.2, vertexColors: true, map: this.glowMagenta, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.scene.add(this.starfield);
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

    // Înclinare: tilt.x > 0 coboară +X; tilt.z > 0 coboară +Z
    this.funnel.rotation.order = 'XYZ';
    this.funnel.rotation.x = state.tilt.z;
    this.funnel.rotation.z = -state.tilt.x;
    this.funnel.rotation.y = 0;

    const b = state.ball;
    this.ballGroup.position.set(b.x, b.y, b.z);
    let scale = 1;
    if (b.phase === 'sinking') {
      const t = Math.min(1, b.sinkT / 2.4);
      scale = Math.max(0.05, 1 - t * 0.85);
      this.bloom += (1 - this.bloom) * (1 - Math.exp(-dt * 1.6));
    } else {
      this.bloom += (0 - this.bloom) * (1 - Math.exp(-dt * 0.8));
      if (b.spawnT < 1.2) scale = Math.min(1, 0.15 + b.spawnT / 1.2);
    }
    this.ballGroup.scale.setScalar(scale);
    this.uniforms.uBloom.value = this.bloom;
    this.bloomSprite.material.opacity = 0.42 + this.bloom * 0.5;
    const bs = 2.3 + this.bloom * 3.4 + Math.sin(time * 0.8) * 0.08;
    this.bloomSprite.scale.set(bs, bs, 1);

    this.uniforms.uTime.value = time;
    this.uniforms.uBallPos.value.set(b.x, b.z);
    this.uniforms.uBallActive.value = scale > 0.08 ? 1 : 0;

    const arr = this.trailPos;
    const jump = Math.hypot(b.x - arr[0], b.z - arr[2]);
    if (!this.trailReady || jump > 2.4) {
      for (let i = 0; i < this.trailLen; i++) {
        arr[i * 3] = b.x; arr[i * 3 + 1] = b.y; arr[i * 3 + 2] = b.z;
      }
      this.trailReady = true;
    }
    for (let i = this.trailLen - 1; i > 0; i--) {
      arr[i * 3] = arr[(i - 1) * 3];
      arr[i * 3 + 1] = arr[(i - 1) * 3 + 1];
      arr[i * 3 + 2] = arr[(i - 1) * 3 + 2];
    }
    arr[0] = b.x; arr[1] = b.y + 0.02; arr[2] = b.z;
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.material.opacity = 0.18 + scale * 0.28;

    this.starfield.rotation.y = time * 0.018;
    this.haloRings.forEach((h, i) => {
      h.rotation.z = time * (i % 2 === 0 ? 0.05 : -0.04);
    });

    this.renderer.render(this.scene, this.camera);
  }
}
