// Scena 3D Three.js r160: pâlnie psihedelică magenta/violet/roz, shadere, particule, urme și efecte
import * as THREE from 'three';
import { R_MAX } from './levels.js';
import { funnelY, BALL_RADIUS } from './physics.js';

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
    // Pe ecrane portret (mobil) retragem ușor camera ca să încapă toată pâlnia
    const portraitBoost = w < h ? Math.min(1.55, (h / w) * 0.92) : 1.0;
    this.camera.position.set(0, 9.8 * portraitBoost, 12.2 * portraitBoost);
    this.camera.lookAt(0, -1.65, 0);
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
    this.scene.add(this.funnelMesh);

    // Inelul luminos al orificiului central
    const hrGeo = new THREE.TorusGeometry(holeRadius, 0.09, 16, 64);
    const hrMat = new THREE.MeshBasicMaterial({
      color: 0xffd6ff,
      blending: THREE.AdditiveBlending,
    });
    this.holeRing = new THREE.Mesh(hrGeo, hrMat);
    this.holeRing.rotation.x = Math.PI / 2;
    this.holeRing.position.y = funnelY(holeRadius) + 0.04;
    this.scene.add(this.holeRing);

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
    this.scene.add(this.holeDisc);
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
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(BALL_RADIUS, 28, 28),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: col,
          emissiveIntensity: 0.95,
          roughness: 0.12,
          metalness: 0.3,
        })
      );
      group.add(sphere);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTexCyan,
          color: col,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(1.55, 1.55, 1);
      group.add(halo);
      this.dynamicGroup.add(group);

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
      const scale = b.state === 'captured' ? Math.max(0.01, 1 - b.captureT * 1.2) : 1;
      entry.group.scale.setScalar(scale);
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
      entry.trailLine.visible = scale > 0.05;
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

    this.renderer.render(this.scene, this.camera);
  }
}
