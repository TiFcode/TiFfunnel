// Scena 3D Three.js r160: pâlnie psihedelică magenta/violet/roz, shadere, particule, urme și efecte
import * as THREE from 'three';
import { R_MAX } from './levels.js';
import { funnelY, BALL_RADIUS } from './physics.js';
import { createMarble, updateMarble } from '../marble.js';


export const PARALLAX_FRAME_RADIUS = 17.6;

function frameSamples() {
  const pts = [];
  const rim = R_MAX + 0.35;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rim, funnelY(R_MAX) + 0.25, Math.sin(a) * rim));
  }
  for (let k = 0; k <= 24; k++) pts.push(new THREE.Vector3(0, -3.05 - k * 0.85, 0));
  const out = [];
  for (let dx = -40; dx <= 40; dx += 8) {
    for (let dz = -40; dz <= 40; dz += 8) {
      if (Math.hypot(dx, dz) > 40.01) continue;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((dz * Math.PI) / 180, 0, (-dx * Math.PI) / 180, 'XYZ'));
      for (const p of pts) out.push(p.clone().applyQuaternion(q));
    }
  }
  return out;
}

function placeFrameCamera(w, h, dist, shift) {
  const aspect = w / h;
  const look = new THREE.Vector3(0, -6.4, 0);
  const camera = new THREE.PerspectiveCamera(46, aspect, 0.1, Math.max(160, dist + 40));
  const dir = new THREE.Vector3(0, 0.62, 0.78).normalize();
  camera.position.copy(look).addScaledVector(dir, dist);
  camera.lookAt(look);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  camera.position.addScaledVector(up, shift);
  camera.lookAt(look.clone().addScaledVector(up, shift));
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}

function frameFits(camera, samples, topSafe, bottomSafe) {
  const top = 1 - 2 * topSafe;
  const bot = -1 + 2 * bottomSafe;
  for (const p of samples) {
    const v = p.clone().project(camera);
    if (Math.abs(v.x) > 0.98 || v.y > top || v.y < bot || v.z > 1) return false;
  }
  return true;
}

export function parallaxFrame(w, h) {
  const topSafe = h < 520 ? 0.28 : 0.14;
  const bottomSafe = 0.05;
  const samples = frameSamples();
  let lo = 6;
  let hi = 180;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    const cam = placeFrameCamera(w, h, mid, 0);
    if (frameFits(cam, samples, topSafe, bottomSafe)) hi = mid;
    else lo = mid;
  }
  const dist = hi * 1.03;
  const camera = placeFrameCamera(w, h, dist, 0);
  return { camera, radius: PARALLAX_FRAME_RADIUS, topSafe, bottomSafe, dist };
}

const FUNNEL_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FUNNEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uHoleRadius;
  uniform float uSpin;
  uniform vec2 uBallPos;
  uniform float uBallActive;
  uniform vec2 uFocusPos;
  uniform float uFocusActive;

  varying vec3 vWorldPos;

  void main() {
    float r = length(vWorldPos.xz);
    float ang = atan(vWorldPos.z, vWorldPos.x);
    float rn = clamp((r - uHoleRadius) / (7.6 - uHoleRadius), 0.0, 1.0);

    // Spirale hipnotice logaritmice rotative
    float logR = log(max(r, 0.25));
    float spiral1 = sin(ang * 5.0 - logR * 9.0 + uTime * (1.8 + uSpin * 0.65));
    float spiral2 = cos(ang * 8.0 + logR * 6.5 - uTime * (1.2 + uSpin * 0.4));
    float rings = sin(r * 4.4 - uTime * 3.8);
    float pulse = 0.5 + 0.5 * sin(uTime * 2.4 - r * 1.4);

    // Paletă psihedelică: violet cosmic -> magenta intens -> roz neon -> nucleu luminos
    vec3 colDeep    = vec3(0.09, 0.02, 0.20);
    vec3 colViolet  = vec3(0.49, 0.10, 0.86);
    vec3 colMagenta = vec3(0.98, 0.09, 0.62);
    vec3 colPink    = vec3(1.00, 0.45, 0.88);
    vec3 colCore    = vec3(0.98, 0.88, 1.00);

    float band = 0.5 + 0.5 * spiral1;
    vec3 base = mix(colDeep, colViolet, smoothstep(0.0, 0.65, band));
    base = mix(base, colMagenta, smoothstep(0.35, 0.92, 0.5 + 0.5 * spiral2) * (0.55 + 0.45 * pulse));
    base += colPink * smoothstep(0.72, 1.0, rings * 0.5 + 0.5) * 0.36 * (1.0 - rn * 0.35);

    // Inele concentrice holografice fine pentru percepția adâncimii
    float gridRing = smoothstep(0.92, 1.0, abs(cos(r * 3.14159)));
    float gridSpoke = smoothstep(0.96, 1.0, abs(cos(ang * 6.0 + uTime * 0.25)));
    base += vec3(0.95, 0.35, 0.95) * (gridRing * 0.28 + gridSpoke * 0.14);

    // Strălucire intensă spre nucleul pâlniei
    float coreGlow = exp(-max(0.0, r - uHoleRadius) * 2.1);
    base = mix(base, colCore, coreGlow * 0.72);
    base += vec3(1.0, 0.2, 0.8) * coreGlow * 0.45;

    // Margine exterioară neon
    float rimGlow = smoothstep(0.84, 1.0, rn);
    base += vec3(1.0, 0.28, 0.78) * rimGlow * 0.55;

    // Undă reactivă sub bilă
    if (uBallActive > 0.5) {
      float db = length(vWorldPos.xz - uBallPos);
      float ripple = exp(-db * 1.45) * (0.65 + 0.35 * sin(db * 10.0 - uTime * 11.0));
      base += vec3(0.35, 0.95, 1.0) * ripple * 0.55;
    }

    // Aură de concentrare mentală
    if (uFocusActive > 0.5) {
      float df = length(vWorldPos.xz - uFocusPos);
      float focusHalo = exp(-df * 1.9) * 0.45;
      base += vec3(1.0, 0.78, 0.35) * focusHalo;
    }

    gl_FragColor = vec4(base, 0.97);
  }
`;


const TUNNEL_VERT = /* glsl */ `
  uniform float uTime;
  attribute float aT;
  varying float vT;
  varying float vAng;
  varying vec3 vLocal;
  void main() {
    vec3 p = position;
    float t = aT;
    float swayX = sin(t * 3.4 + uTime * 0.52) * 0.85 * t + sin(t * 6.2 - uTime * 0.33 + 0.8) * 0.28 * t;
    float swayZ = cos(t * 2.8 - uTime * 0.46) * 0.72 * t + sin(t * 5.4 + uTime * 0.29) * 0.22 * t;
    p.x += swayX;
    p.z += swayZ;
    float ang = atan(position.z, position.x);
    float ripple = sin(t * 16.0 - uTime * 2.4 + ang * 3.0) * 0.055
      + sin(t * 9.0 + uTime * 1.3 - ang * 2.0) * 0.03;
    float rad = length(position.xz);
    if (rad > 0.001) {
      p.x += (position.x / rad) * ripple;
      p.z += (position.z / rad) * ripple;
    }
    vT = t;
    vAng = ang;
    vLocal = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const TUNNEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBloom;
  varying float vT;
  varying float vAng;
  void main() {
    float streak = pow(0.5 + 0.5 * sin(vAng * 7.0 + vT * 2.0), 6.0);
    float flow = 0.5 + 0.5 * sin(vT * 28.0 - uTime * 6.5 + vAng * 1.5);
    float bands = 0.5 + 0.5 * sin(vT * 42.0 - uTime * 8.0);
    vec3 deep = vec3(0.05, 0.01, 0.12);
    vec3 violet = vec3(0.28, 0.05, 0.55);
    vec3 magenta = vec3(0.72, 0.06, 0.46);
    vec3 pink = vec3(0.85, 0.32, 0.72);
    vec3 col = mix(deep, violet, 0.35 + 0.3 * flow);
    col = mix(col, magenta, streak * 0.7);
    col += pink * pow(bands, 10.0) * 0.28;
    col += vec3(1.0, 0.75, 0.95) * streak * flow * 0.18;
    col += vec3(1.0, 0.75, 0.95) * uBloom * (0.35 + 0.65 * vT);
    float alpha = 0.92;
    gl_FragColor = vec4(col, alpha);
  }
`;

function tunnelSpine(t, time) {
  const swayX = Math.sin(t * 3.4 + time * 0.52) * 0.85 * t + Math.sin(t * 6.2 - time * 0.33 + 0.8) * 0.28 * t;
  const swayZ = Math.cos(t * 2.8 - time * 0.46) * 0.72 * t + Math.sin(t * 5.4 + time * 0.29) * 0.22 * t;
  return { x: swayX, z: swayZ };
}

function createGlowTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.38, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class FunnelScene {
  constructor(canvas, quality = 'auto') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090214);
    this.scene.fog = new THREE.FogExp2(0x0c021c, 0.024);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
    this.camera.position.set(0, 11.4, 11.2);
    this.camera.lookAt(0, -1.6, 0);

    this.setQuality(quality);

    // Lumini
    this.scene.add(new THREE.AmbientLight(0xd6a6ff, 0.9));
    const key = new THREE.PointLight(0xff4fd8, 3.2, 40);
    key.position.set(6, 10, 6);
    this.scene.add(key);

    const fill = new THREE.PointLight(0x5aeaff, 2.2, 35);
    fill.position.set(-7, 8, -5);
    this.scene.add(fill);

    this.coreLight = new THREE.PointLight(0xff28c8, 4.0, 22);
    this.coreLight.position.set(0, -3.5, 0);
    this.scene.add(this.coreLight);

    this.glowTexCyan = createGlowTexture('rgba(255,255,255,1)', 'rgba(80,240,255,0.55)');
    this.glowTexMagenta = createGlowTexture('rgba(255,230,255,0.95)', 'rgba(255,40,190,0.45)');
    this.glowTexGold = createGlowTexture('rgba(255,255,230,0.95)', 'rgba(255,195,60,0.45)');

    this.funnelUniforms = {
      uTime: { value: 0 },
      uHoleRadius: { value: 1.0 },
      uSpin: { value: 1.0 },
      uBallPos: { value: new THREE.Vector2(0, 0) },
      uBallActive: { value: 0 },
      uFocusPos: { value: new THREE.Vector2(0, 0) },
      uFocusActive: { value: 0 },
    };

    this.funnelMesh = null;
    this.holeRing = null;
    this.holeDisc = null;
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this.ballEntries = [];
    this.bumperMeshes = [];
    this.ringMeshes = [];
    this.zoneMeshes = [];
    this.bursts = [];

    this._buildStaticEnvironment();
    this._buildFocusVisuals();
    this._buildStarfield();
    this._buildTunnel();
    this.tunnelActive = false;
    this.tunnelT = 0;
    this.tunnelDur = 4.2;
    this.pipCamera = new THREE.PerspectiveCamera(58, 1.35, 0.05, 120);
    this.pipActive = false;
    this.baseCam = new THREE.Vector3();
    this.baseLook = new THREE.Vector3(0, -1.65, 0);
    this.resize();
  }


  _buildTunnel() {
    this.tunnelGroup = new THREE.Group();
    this.tunnelUniforms = {
      uTime: { value: 0 },
      uBloom: { value: 0 },
    };
    const lengthSegs = 48;
    const angularSegs = 36;
    const positions = [];
    const tAttr = [];
    const indices = [];
    this.tunnelTopY = -3.05;
    this.tunnelLen = 20;
    this.tunnelTopR = 1.05;
    for (let iy = 0; iy <= lengthSegs; iy++) {
      const t = iy / lengthSegs;
      const r = this.tunnelTopR * (1 - t) + 0.12 * t;
      const y = this.tunnelTopY - t * this.tunnelLen;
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
      vertexShader: TUNNEL_VERT,
      fragmentShader: TUNNEL_FRAG,
      uniforms: this.tunnelUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      toneMapped: false,
    });
    this.tunnelMesh = new THREE.Mesh(geo, mat);
    this.tunnelGroup.add(this.tunnelMesh);

    this.warpRings = [];
    for (let i = 0; i < 10; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.025, 6, 28),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? 0xff7ae0 : 0xb48cff,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.userData.phase = i / 10;
      this.tunnelGroup.add(ring);
      this.warpRings.push(ring);
    }

    this.tunnelBloom = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTexMagenta,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.tunnelBloom.scale.set(3.2, 3.2, 1);
    this.tunnelGroup.add(this.tunnelBloom);
    this.scene.add(this.tunnelGroup);
  }

  startTunnel() {
    this.tunnelActive = true;
    this.tunnelT = 0;
  }

  endTunnel() {
    this.tunnelActive = false;
    this.tunnelT = 0;
    this.tunnelUniforms.uBloom.value = 0;
    this.tunnelBloom.material.opacity = 0;
    if (this.baseCam.lengthSq() > 0) {
      this.camera.position.copy(this.baseCam);
      this.camera.lookAt(this.baseLook);
    }
  }

  _tunnelPoint(t, time) {
    const tt = Math.min(1, Math.max(0, t));
    const spine = tunnelSpine(tt, time);
    return {
      x: spine.x,
      y: this.tunnelTopY - tt * this.tunnelLen,
      z: spine.z,
      r: this.tunnelTopR * (1 - tt) + 0.12 * tt,
    };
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
    this.fitCamera(w, h);
    this.camera.updateProjectionMatrix();
    this.baseCam.copy(this.camera.position);
    this.baseLook.copy(this.frameLook || new THREE.Vector3(0, -6, 0));
  }

  fitCamera(w, h) {
    // Sferă care cuprinde pâlnia, coada și înclinarea maximă de 40°
    const framed = parallaxFrame(w, h);
    this.camera.fov = framed.camera.fov;
    this.camera.aspect = framed.camera.aspect;
    this.camera.near = framed.camera.near;
    this.camera.far = framed.camera.far;
    this.camera.position.copy(framed.camera.position);
    this.camera.quaternion.copy(framed.camera.quaternion);
    this.frameLook = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    this.camera.updateProjectionMatrix();
  }

  _buildStaticEnvironment() {
    // Marginea exterioară neon a pâlniei
    const rimGeo = new THREE.TorusGeometry(R_MAX, 0.14, 18, 96);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xff46c8,
      emissive: 0xd81bff,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.7,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = funnelY(R_MAX) + 0.04;
    this.scene.add(rim);

    // Inele exterioare plutitoare hipnotice
    this.haloRings = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.TorusGeometry(R_MAX + 0.95 + i * 1.15, 0.035, 10, 96);
      const m = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff3ec9 : 0x8f3dff,
        transparent: true,
        opacity: 0.34 - i * 0.08,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = -0.5 - i * 1.3;
      this.scene.add(mesh);
      this.haloRings.push(mesh);
    }
  }

  _buildFocusVisuals() {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.36, 0.54, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.focusRing = new THREE.Mesh(ringGeo, ringMat);
    this.focusRing.rotation.x = -Math.PI / 2;
    group.add(this.focusRing);

    const spriteMat = new THREE.SpriteMaterial({
      map: this.glowTexGold,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spriteMat);
    sp.scale.set(1.8, 1.8, 1);
    group.add(sp);

    group.visible = false;
    this.focusGroup = group;
    this.scene.add(group);

    // Filament energetic (tether) între bilă și punctul de concentrare mentală
    const tetherGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(20 * 3);
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tetherMat = new THREE.LineBasicMaterial({
      color: 0x7df9ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    this.tetherLine = new THREE.Line(tetherGeo, tetherMat);
    this.tetherLine.visible = false;
    this.scene.add(this.tetherLine);
  }

  _buildStarfield() {
    const count = 720;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xff42c6),
      new THREE.Color(0xa64dff),
      new THREE.Color(0x52f2ff),
      new THREE.Color(0xff9ce6),
    ];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 8.5 + Math.random() * 19;
      const y = (Math.random() - 0.5) * 18 - 1.5;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.24,
      vertexColors: true,
      map: this.glowTexMagenta,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starfield = new THREE.Points(geo, mat);
    this.scene.add(this.starfield);
  }

  _buildFunnelMesh(holeRadius) {
    if (this.funnelMesh) {
      this.scene.remove(this.funnelMesh);
      this.funnelMesh.geometry.dispose();
    }
    if (this.holeRing) {
      this.scene.remove(this.holeRing);
      this.holeRing.geometry.dispose();
    }
    if (this.holeDisc) {
      this.scene.remove(this.holeDisc);
      this.holeDisc.geometry.dispose();
    }

    const radialSegs = 44;
    const angularSegs = 96;
    const positions = [];
    const indices = [];

    for (let ir = 0; ir <= radialSegs; ir++) {
      const t = ir / radialSegs;
      // Distribuție mai densă aproape de nucleu pentru curbură fină
      const r = holeRadius + (R_MAX - holeRadius) * Math.pow(t, 1.35);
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
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      vertexShader: FUNNEL_VERT,
      fragmentShader: FUNNEL_FRAG,
      uniforms: this.funnelUniforms,
      side: THREE.DoubleSide,
      transparent: true,
    });

    this.funnelMesh = new THREE.Mesh(geo, mat);
    this._attach(this.funnelMesh);

    // Inelul luminos al orificiului central
    const hrGeo = new THREE.TorusGeometry(holeRadius, 0.09, 16, 64);
    const hrMat = new THREE.MeshBasicMaterial({
      color: 0xffd6ff,
      blending: THREE.AdditiveBlending,
    });
    this.holeRing = new THREE.Mesh(hrGeo, hrMat);
    this.holeRing.rotation.x = Math.PI / 2;
    this.holeRing.position.y = funnelY(holeRadius) + 0.04;
    this._attach(this.holeRing);

    // Portal radiant sub gaură
    const hdGeo = new THREE.CircleGeometry(holeRadius * 1.15, 48);
    const hdMat = new THREE.MeshBasicMaterial({
      color: 0xff28c8,
      map: this.glowTexMagenta,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.holeDisc = new THREE.Mesh(hdGeo, hdMat);
    this.holeDisc.rotation.x = -Math.PI / 2;
    this.holeDisc.position.y = funnelY(holeRadius) - 0.12;
    this._attach(this.holeDisc);
  }

  loadLevel(state) {
    // Curăță obiectele dinamice ale nivelului anterior
    while (this.dynamicGroup.children.length > 0) {
      const ch = this.dynamicGroup.children[0];
      this.dynamicGroup.remove(ch);
    }
    this.ballEntries = [];
    this.bumperMeshes = [];
    this.ringMeshes = [];
    this.zoneMeshes = [];
    this.bursts = [];

    this.funnelUniforms.uHoleRadius.value = state.level.holeRadius;
    this.funnelUniforms.uSpin.value = state.level.vortexSpin;
    this._buildFunnelMesh(state.level.holeRadius);

    // Bile
    const ballColors = [0x6efbff, 0xffe066, 0x8eff9c];
    for (let i = 0; i < state.balls.length; i++) {
      const col = ballColors[i % ballColors.length];
      const group = createMarble(BALL_RADIUS);
      this.dynamicGroup.add(group);
      const halo = group.userData.parts.halo;

      // Urmă luminoasă
      const trailLen = 28;
      const trailPos = new Float32Array(trailLen * 3);
      const b = state.balls[i];
      for (let k = 0; k < trailLen; k++) {
        trailPos[k * 3] = b.x;
        trailPos[k * 3 + 1] = b.y;
        trailPos[k * 3 + 2] = b.z;
      }
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
      const trailLine = new THREE.Line(
        trailGeo,
        new THREE.LineBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
        })
      );
      trailLine.visible = false;
      this.dynamicGroup.add(trailLine);

      this.ballEntries.push({ group, halo, trailLine, trailPos, trailLen });
    }

    // Cristale / Bumpers
    for (const bp of state.bumpers) {
      const g = new THREE.Group();
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(bp.radius * 0.95, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff2f92,
          emissive: 0x7b00ff,
          emissiveIntensity: 0.9,
          roughness: 0.18,
          metalness: 0.65,
        })
      );
      crystal.scale.set(1, 1.35, 1);
      crystal.position.y = bp.radius * 0.85;
      g.add(crystal);

      const baseRing = new THREE.Mesh(
        new THREE.TorusGeometry(bp.radius * 0.95, 0.05, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0xff62d4,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
        })
      );
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.08;
      g.add(baseRing);

      g.position.set(bp.x, bp.y, bp.z);
      this.dynamicGroup.add(g);
      this.bumperMeshes.push({ group: g, crystal });
    }

    // Inele de rezonanță (bonus combo)
    for (const rg of state.rings) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(rg.radius * 0.68, 0.075, 12, 32),
        new THREE.MeshStandardMaterial({
          color: 0xffe97d,
          emissive: 0xffb300,
          emissiveIntensity: 1.25,
          roughness: 0.2,
          metalness: 0.6,
        })
      );
      mesh.position.set(rg.x, rg.y + 0.15, rg.z);
      mesh.lookAt(0, rg.y + 0.15, 0);
      this.dynamicGroup.add(mesh);
      this.ringMeshes.push(mesh);
    }

    // Zone de respingere / curenți
    for (const zn of state.zones) {
      const isRep = zn.type === 'repulsor';
      const g = new THREE.Group();
      const disc = new THREE.Mesh(
        new THREE.RingGeometry(0.18, zn.radius, 36),
        new THREE.MeshBasicMaterial({
          color: isRep ? 0xff3b5c : 0x22e3ff,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      disc.rotation.x = -Math.PI / 2;
      g.add(disc);

      const border = new THREE.Mesh(
        new THREE.TorusGeometry(zn.radius, 0.055, 8, 42),
        new THREE.MeshBasicMaterial({
          color: isRep ? 0xff5470 : 0x52f2ff,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
        })
      );
      border.rotation.x = Math.PI / 2;
      g.add(border);

      g.position.set(zn.x, zn.y + 0.18, zn.z);
      this.dynamicGroup.add(g);
      this.zoneMeshes.push({ group: g, type: zn.type, dir: zn.dir });
    }
  }

  spawnBurst(x, y, z, colorHex = 0xff66e5, count = 20) {
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.8 + Math.random() * 4.5;
      vel.push({ x: Math.cos(a) * sp, y: 1.5 + Math.random() * 3.5, z: Math.sin(a) * sp });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.36,
      map: this.glowTexCyan,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.dynamicGroup.add(pts);
    this.bursts.push({ pts, pos, vel, life: 0.75, maxLife: 0.75 });
  }

  sync(state, dt, time) {
    this.funnelUniforms.uTime.value = time;

    // Animație halouri exterioare și stele
    this.starfield.rotation.y = time * 0.055;
    this.haloRings.forEach((h, i) => {
      h.rotation.z = time * (i % 2 === 0 ? 0.18 : -0.14);
      const s = 1 + Math.sin(time * 1.8 + i) * 0.025;
      h.scale.set(s, s, 1);
    });
    if (this.holeDisc) {
      const ps = 1 + Math.sin(time * 4.5) * 0.08;
      this.holeDisc.scale.set(ps, ps, 1);
    }

    // Sincronizează bilele și urmele
    let primaryActive = null;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      const entry = this.ballEntries[i];
      if (!entry) continue;
      entry.group.position.set(b.x, b.y, b.z);
      let scale = 1;
      if (b.state === 'captured') {
        const k = Math.min(1, b.captureT / 3.6);
        const ease = k * k * (3 - 2 * k);
        scale = Math.max(0.12, 1 - ease * 0.82);
      }
      entry.group.scale.setScalar(scale);
      const seeThrough = this.tunnelActive && b.state === 'captured';
      entry.group.traverse((obj) => {
        if (obj.material) {
          obj.material.depthTest = !seeThrough;
          if (seeThrough) obj.renderOrder = 5;
        }
      });
      if (b.state === 'active' && !primaryActive) primaryActive = b;

      // Actualizează urma (resetează dacă bila a sărit brusc)
      const arr = entry.trailPos;
      const jump = Math.hypot(b.x - arr[0], b.z - arr[2]);
      if (jump > 2.2) {
        for (let k = 0; k < entry.trailLen; k++) {
          arr[k * 3] = b.x;
          arr[k * 3 + 1] = b.y;
          arr[k * 3 + 2] = b.z;
        }
      }
      for (let k = entry.trailLen - 1; k > 0; k--) {
        arr[k * 3] = arr[(k - 1) * 3];
        arr[k * 3 + 1] = arr[(k - 1) * 3 + 1];
        arr[k * 3 + 2] = arr[(k - 1) * 3 + 2];
      }
      arr[0] = b.x;
      arr[1] = b.y;
      arr[2] = b.z;
      entry.trailLine.geometry.attributes.position.needsUpdate = true;
      entry.trailLine.visible = false;
      updateMarble(entry.group, time);
    }

    if (primaryActive) {
      this.funnelUniforms.uBallPos.value.set(primaryActive.x, primaryActive.z);
      this.funnelUniforms.uBallActive.value = 1;
    } else {
      this.funnelUniforms.uBallActive.value = 0;
    }

    // Indicatorul de concentrare mentală + filamentul către bilă
    if (state.focusActive && state.status === 'playing') {
      const fr = Math.hypot(state.focusX, state.focusZ);
      const fy = funnelY(fr) + 0.16;
      this.focusGroup.visible = true;
      this.focusGroup.position.set(state.focusX, fy, state.focusZ);
      const fs = 1 + Math.sin(time * 6.0) * 0.12;
      this.focusRing.scale.set(fs, fs, 1);
      this.funnelUniforms.uFocusPos.value.set(state.focusX, state.focusZ);
      this.funnelUniforms.uFocusActive.value = 1;

      if (primaryActive) {
        this.tetherLine.visible = true;
        const pos = this.tetherLine.geometry.attributes.position.array;
        const segs = 20;
        for (let k = 0; k < segs; k++) {
          const t = k / (segs - 1);
          const x = primaryActive.x + (state.focusX - primaryActive.x) * t;
          const z = primaryActive.z + (state.focusZ - primaryActive.z) * t;
          const arc = Math.sin(t * Math.PI) * 0.45;
          const y = funnelY(Math.hypot(x, z)) + 0.28 + arc;
          pos[k * 3] = x;
          pos[k * 3 + 1] = y;
          pos[k * 3 + 2] = z;
        }
        this.tetherLine.geometry.attributes.position.needsUpdate = true;
      } else {
        this.tetherLine.visible = false;
      }
    } else {
      this.focusGroup.visible = false;
      this.tetherLine.visible = false;
      this.funnelUniforms.uFocusActive.value = 0;
    }

    // Obstacole
    for (let i = 0; i < state.bumpers.length; i++) {
      const bp = state.bumpers[i];
      const bm = this.bumperMeshes[i];
      if (!bm) continue;
      bm.group.position.set(bp.x, bp.y, bp.z);
      bm.crystal.rotation.y = time * 1.9 + i;
      bm.crystal.material.emissiveIntensity = 0.9 + bp.hitFlash * 2.5;
    }

    // Inele bonus
    for (let i = 0; i < state.rings.length; i++) {
      const rg = state.rings[i];
      const rm = this.ringMeshes[i];
      if (!rm) continue;
      rm.visible = !rg.collected;
      if (!rg.collected) {
        rm.rotation.z = time * 2.2 + i;
        rm.position.y = rg.y + 0.16 + Math.sin(time * 3.5 + i) * 0.08;
      }
    }

    // Zone
    for (let i = 0; i < this.zoneMeshes.length; i++) {
      const zm = this.zoneMeshes[i];
      const s = 1 + Math.sin(time * 4.0 + i) * 0.05;
      zm.group.scale.set(s, 1, s);
      if (zm.type === 'wind') zm.group.rotation.y += dt * 1.6 * zm.dir;
    }

    // Explozii de particule
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.dynamicGroup.remove(b.pts);
        b.pts.geometry.dispose();
        b.pts.material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      for (let k = 0; k < b.vel.length; k++) {
        b.vel[k].y -= 6.5 * dt;
        b.pos[k * 3] += b.vel[k].x * dt;
        b.pos[k * 3 + 1] += b.vel[k].y * dt;
        b.pos[k * 3 + 2] += b.vel[k].z * dt;
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = b.life / b.maxLife;
    }

    this._syncTilt(state);
    this._syncTunnel(dt, time, state);
    this._pipApproach(state);
    this.renderViews();
  }

  _attach(obj) {
    if (this.tiltGroup) this.tiltGroup.add(obj);
    else this.scene.add(obj);
  }

  _ensureTiltGroup() {
    if (this.tiltGroup) return;
    this.tiltGroup = new THREE.Group();
    this.scene.add(this.tiltGroup);
    const movers = [];
    for (const child of [...this.scene.children]) {
      if (child === this.tiltGroup || child.isLight || child === this.starfield) continue;
      movers.push(child);
    }
    for (const child of movers) this.tiltGroup.add(child);
  }

  _syncTilt(state) {
    this._ensureTiltGroup();
    const tilt = state.tilt || { x: 0, z: 0 };
    this.tiltGroup.rotation.order = 'XYZ';
    this.tiltGroup.rotation.x = tilt.z;
    this.tiltGroup.rotation.z = -tilt.x;
  }

  _pipApproach(state) {
    let nearest = 99;
    for (const b of state.balls) {
      if (b.state === 'active') nearest = Math.min(nearest, b.r);
      if (b.state === 'captured') nearest = 0;
    }
    const hole = state.level ? state.level.holeRadius : 1.1;
    const start = hole + 2.4;
    const u = Math.max(0, Math.min(1, (start - nearest) / 2.4));
    this.pipApproach = u;
    if (u > 0.02 && !this.tunnelActive) this.pipPreview = true;
    if (this.tunnelActive) this.pipPreview = true;
    if (!this.tunnelActive && u <= 0.02) this.pipPreview = false;
  }

  _syncTunnel(dt, time, state) {
    if (!this.tunnelGroup) return;
    this.tunnelUniforms.uTime.value = time;
    const hole = state && state.level ? state.level.holeRadius : 1.1;
    this.tunnelTopY = funnelY(hole) - 0.02;
    this.tunnelTopR = Math.max(0.7, hole * 0.92);

    for (const ring of this.warpRings) {
      const speed = this.tunnelActive ? 0.55 : 0.12;
      const t = (ring.userData.phase + time * speed) % 1;
      const pt = this._tunnelPoint(t, time);
      ring.position.set(pt.x, pt.y, pt.z);
      const rr = Math.max(0.08, pt.r * 0.92);
      ring.scale.set(rr, rr, rr);
      ring.material.opacity = this.tunnelActive ? 0.85 : 0.45;
    }

    if (!this.tunnelActive) {
      this.tunnelUniforms.uBloom.value = 0;
      const captured = state.balls.find((b) => b.state === 'captured');
      const near = captured || state.balls.find((b) => b.state === 'active');
      if (near) {
        this.pipCamera.position.set(near.x * 0.4, (near.y || 0) + 4.6, near.z * 0.4 + 5.2);
        this.pipCamera.lookAt(near.x, near.y || 0, near.z);
      }
      return;
    }
    const u = Math.min(1, this.tunnelT / this.tunnelDur);
    const bloom = u > 0.78 ? (u - 0.78) / 0.22 : 0;
    this.tunnelUniforms.uBloom.value = bloom;
    const end = this._tunnelPoint(0.96, time);
    this.tunnelBloom.position.set(end.x, end.y, end.z);
    this.tunnelBloom.material.opacity = bloom * 0.95;
    this.tunnelBloom.scale.setScalar(2.2 + bloom * 5.5);

    const travel = Math.min(1, Math.max(0, (this.tunnelT - 0.45) / 3.2));
    const eased = travel * travel * (3 - 2 * travel);
    const ballPt = this._tunnelPoint(eased * 0.9, time);
    const ahead = this._tunnelPoint(Math.min(1, eased * 0.9 + 0.12), time);
    const enter = Math.min(1, this.tunnelT / 0.7);
    const k = enter * enter * (3 - 2 * enter);
    // Vederea principală rămâne din exterior
    if (this.baseCam.lengthSq() > 0) {
      this.camera.position.copy(this.baseCam);
      this.camera.lookAt(this.baseLook);
    }
    const camTarget = new THREE.Vector3(ballPt.x, ballPt.y + 3.6, ballPt.z + 1.6);
    this.pipCamera.position.copy(camTarget);
    this.pipCamera.lookAt(ahead.x, ahead.y - 0.4, ahead.z);
    this.pipActive = true;
  }

  renderViews() {
    const size = this.renderer.getSize(new THREE.Vector2());
    const w = size.x;
    const h = size.y;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.render(this.scene, this.camera);
    const show = this.tunnelActive || this.pipPreview;
    const frame = document.getElementById('p-pip');
    if (frame) {
      frame.hidden = !show;
      if (show) {
        const u = Math.min(1, this.tunnelT / this.tunnelDur);
        const fadeIn = this.tunnelActive ? Math.max(this.pipApproach || 0, Math.min(1, this.tunnelT / 0.8)) : (this.pipApproach || 0);
        const fadeOut = this.tunnelActive && u > 0.86 ? Math.max(0, (1 - u) / 0.14) : 1;
        frame.style.opacity = String(Math.min(1, fadeIn) * fadeOut);
      }
    }
    if (!show) {
      this.pipActive = false;
      return;
    }
    const portrait = w < h;
    const pw = Math.round(w * (portrait ? 0.52 : 0.32));
    const ph = Math.round(pw * 0.72);
    const x = Math.round(w - pw - 14);
    const y = Math.round(16);
    this.pipCamera.aspect = pw / ph;
    this.pipCamera.updateProjectionMatrix();
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(x, y, pw, ph);
    this.renderer.setViewport(x, y, pw, ph);
    this.renderer.render(this.scene, this.pipCamera);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    if (frame) {
      frame.style.width = pw + 'px';
      frame.style.height = ph + 'px';
      frame.style.right = '14px';
      frame.style.bottom = '16px';
    }
  }
}
