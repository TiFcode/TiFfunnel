// Bilă comună: marmură de sticlă transparentă cu nebuloasă calmă și aură de emanație pozitivă
import * as THREE from 'three';

const GLASS_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLASS_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vView);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.4);
    vec3 rim = mix(vec3(0.72, 0.92, 1.0), vec3(1.0, 0.72, 0.95), 0.5 + 0.5 * sin(uTime * 0.7 + vLocal.y * 4.0));
    vec3 glass = vec3(0.86, 0.78, 1.0);
    vec3 col = mix(glass, rim, fres);
    vec3 lightDir = normalize(vec3(-0.35, 0.82, 0.45));
    float spec = pow(max(dot(n, normalize(lightDir + v)), 0.0), 48.0);
    float spec2 = pow(max(dot(n, normalize(vec3(0.6, 0.2, 0.7) + v)), 0.0), 18.0);
    col += vec3(1.0) * spec * 0.95;
    col += vec3(1.0, 0.86, 0.95) * spec2 * 0.22;
    float alpha = 0.08 + fres * 0.55 + spec * 0.3;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

function glowTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

let sharedGlow = null;
function auraGlow() {
  if (!sharedGlow) sharedGlow = glowTexture('rgba(255,255,245,0.95)', 'rgba(255,186,120,0.42)');
  return sharedGlow;
}

export function createMarble(radius = 0.34) {
  const group = new THREE.Group();
  group.name = 'marble';
  group.userData.marble = true;

  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 24),
    new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  glass.renderOrder = 3;
  glass.name = 'marble-glass';
  group.add(glass);


  const nebula = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.86, 28, 20),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vLocal = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uTime;
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vView;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.02 + vec3(1.7, 9.2, 2.3);
            a *= 0.5;
          }
          return v;
        }
        void main() {
          float t = uTime * 0.045;
          vec3 p = vLocal * 1.7;
          float swirl = sin(t * 0.7) * 0.35;
          p.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * p.xz;
          float n = fbm(p + vec3(t, -t * 0.6, t * 0.35));
          float n2 = fbm(p * 1.6 - vec3(t * 0.4, t * 0.2, -t * 0.5));
          vec3 pearl = vec3(0.98, 0.86, 0.96);
          vec3 pink = vec3(0.98, 0.42, 0.76);
          vec3 lav = vec3(0.52, 0.38, 0.95);
          vec3 col = mix(lav, pink, smoothstep(0.28, 0.72, n));
          col = mix(col, pearl, smoothstep(0.5, 0.9, n2) * 0.42);
          float breath = 0.78 + 0.22 * sin(uTime * 0.35);
          col *= breath;
          float ndv = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
          float core = 0.55 + 0.45 * ndv;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  nebula.name = 'marble-nebula';
  nebula.renderOrder = 4;
  nebula.material.toneMapped = false;
  nebula.material.depthWrite = false;
  group.add(nebula);

  const aura = new THREE.Group();
  aura.name = 'marble-aura';
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: auraGlow(),
    color: 0xffc6e8,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  halo.scale.set(radius * 2.6, radius * 2.6, 1);
  halo.name = 'marble-halo';
  aura.add(halo);

  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.15, radius * 1.28, 36),
      new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xffd0f2 : 0xfff1c8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.userData.phase = i / 3;
    ring.visible = false;
    aura.add(ring);
    rings.push(ring);
  }

  const sparkCount = 14;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    map: auraGlow(),
    color: 0xfff4d2,
    size: radius * 0.55,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  sparks.name = 'marble-sparks';
  aura.add(sparks);
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.18, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0xffb0e4,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
      toneMapped: false,
    })
  );
  shell.name = 'marble-shell';
  aura.add(shell);
  group.add(aura);

  group.userData.parts = { glass, nebula, halo, rings, sparks, sparkPos, sparkCount, radius, shell };
  return group;
}

export function updateMarble(group, time) {
  if (!group || !group.userData.parts) return;
  const { glass, nebula, halo, rings, sparks, sparkPos, sparkCount, radius, shell } = group.userData.parts;
  if (nebula) nebula.material.uniforms.uTime.value = time;
  if (shell) {
    const sp = 1 + Math.sin(time * 0.55) * 0.04;
    shell.scale.setScalar(sp);
    shell.material.opacity = 0.10 + Math.sin(time * 0.55) * 0.03;
  }
  glass.material.uniforms.uTime.value = time;
        const pulse = 1 + Math.sin(time * 0.6) * 0.045;
  halo.scale.set(radius * 3.6 * pulse, radius * 3.6 * pulse, 1);
  halo.material.opacity = 0.28 + Math.sin(time * 0.55) * 0.05;
  for (const ring of rings) {
    const u = (ring.userData.phase + time * 0.28) % 1;
    const s = 0.85 + u * 0.7;
    ring.scale.setScalar(s);
    ring.material.opacity = (1 - u) * 0.28;
    ring.lookAt(ring.parent.parent ? ring.parent.parent.position : ring.position);
  }
  for (let i = 0; i < sparkCount; i++) {
    const u = (i / sparkCount + time * 0.07) % 1;
    const a = i * 2.399 + time * 0.35;
    const rr = radius * (1.3 + u * 2.4);
    sparkPos[i * 3] = Math.cos(a) * rr;
    sparkPos[i * 3 + 1] = Math.sin(a * 1.3) * rr * 0.55 + Math.sin(time + i) * 0.04;
    sparkPos[i * 3 + 2] = Math.sin(a) * rr;
  }
  sparks.geometry.attributes.position.needsUpdate = true;
  sparks.material.opacity = 0.38 + Math.sin(time * 0.7) * 0.1;
}
