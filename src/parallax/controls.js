// Control mental: mouse (desktop), touch + înclinare (mobil), tastatură și cameră frontală opțională
import * as THREE from 'three';
import { R_MAX } from './levels.js';

export class MindControls {
  constructor(canvas, camera, onStatus) {
    this.canvas = canvas;
    this.camera = camera;
    this.onStatus = onStatus || (() => {});

    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 6.6);
    this.tiltQuat = new THREE.Quaternion();
    this.tiltEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    this.localHit = new THREE.Vector3();
    this.ndc = new THREE.Vector2();
    this.hit = new THREE.Vector3();

    this.focusX = 0;
    this.focusZ = 0;
    this.focusActive = false;
    this.mode = 'pointer'; // 'pointer' | 'tilt' | 'camera' | 'keys'

    // Tastatură
    this.keys = new Set();
    this.tiltTarget = { x: 0, z: 0 };
    this.deviceTilt = { x: 0, z: 0 };
    this.autoTilt = false;

    // Tilt (DeviceOrientation)
    this.tiltEnabled = false;
    this.tiltBaseBeta = null;
    this.tiltBaseGamma = null;
    this._onOrientation = this._handleOrientation.bind(this);

    // Cameră frontală (opt-in, diferențiere de cadre + centroid)
    this.cameraEnabled = false;
    this.video = null;
    this.camStream = null;
    this.camCanvas = null;
    this.camCtx = null;
    this.prevFrame = null;
    this.camX = 0;
    this.camZ = 0;
    this.camTimer = 0;

    this._bindPointerAndKeys();
  }

  _bindPointerAndKeys() {
    const updateFromClient = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.ndc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.plane, this.hit)) {
        this.localHit.copy(this.hit).applyQuaternion(this.tiltQuat.clone().invert());
        this.hit.copy(this.localHit);
        const r = Math.hypot(this.hit.x, this.hit.z);
        const maxR = R_MAX - 0.25;
        if (r > maxR) {
          this.focusX = (this.hit.x / r) * maxR;
          this.focusZ = (this.hit.z / r) * maxR;
        } else {
          this.focusX = this.hit.x;
          this.focusZ = this.hit.z;
        }
        this.focusActive = true;
        this.mode = 'pointer';
      }
    };

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.tiltEnabled || this.cameraEnabled) {
        if (e.buttons === 0 && e.pointerType === 'mouse') return;
      }
      updateFromClient(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      updateFromClient(e.clientX, e.clientY);
    });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        this.keys.add(e.code);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  async setTiltEnabled(enable) {
    if (!enable) {
      this.tiltEnabled = false;
      window.removeEventListener('deviceorientation', this._onOrientation);
      this.tiltBaseBeta = null;
      this.tiltBaseGamma = null;
      return { ok: true, message: 'Controlul prin înclinare a fost oprit.' };
    }

    if (typeof DeviceOrientationEvent === 'undefined') {
      return { ok: false, message: 'Dispozitivul nu are senzor de orientare disponibil.' };
    }

    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          return { ok: false, message: 'Permisiunea pentru senzorul de înclinare a fost refuzată.' };
        }
      }
      this.tiltBaseBeta = null;
      this.tiltBaseGamma = null;
      this.tiltEnabled = true;
      window.addEventListener('deviceorientation', this._onOrientation, true);
      this.onStatus('Înclinare activă — mișcă ușor telefonul');
      return { ok: true, message: 'Control prin înclinare activat!' };
    } catch {
      return { ok: false, message: 'Nu am putut activa senzorul de înclinare.' };
    }
  }

  _handleOrientation(e) {
    if (!this.tiltEnabled || e.beta == null || e.gamma == null) return;
    if (this.tiltBaseBeta === null) {
      this.tiltBaseBeta = e.beta;
      this.tiltBaseGamma = e.gamma;
    }
    const dGamma = Math.max(-40, Math.min(40, e.gamma - this.tiltBaseGamma));
    const dBeta = Math.max(-40, Math.min(40, e.beta - this.tiltBaseBeta));
    const maxTilt = (40 * Math.PI) / 180;
    const tx = (dGamma / 40) * maxTilt;
    const tz = (dBeta / 40) * maxTilt;
    this.deviceTilt.x += (tx - this.deviceTilt.x) * 0.12;
    this.deviceTilt.z += (tz - this.deviceTilt.z) * 0.12;
    this.tiltTarget.x = this.deviceTilt.x;
    this.tiltTarget.z = this.deviceTilt.z;
  }

  async setCameraEnabled(enable) {
    if (!enable) {
      this.cameraEnabled = false;
      if (this.camStream) {
        for (const t of this.camStream.getTracks()) t.stop();
        this.camStream = null;
      }
      this.video = null;
      this.prevFrame = null;
      return { ok: true, message: 'Urmărirea cu camera frontală a fost oprită.' };
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { ok: false, message: 'Browserul nu permite accesul la camera frontală.' };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 120 } },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();

      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 48;
      this.camCanvas = c;
      this.camCtx = c.getContext('2d', { willReadFrequently: true });
      this.video = video;
      this.camStream = stream;
      this.prevFrame = null;
      this.cameraEnabled = true;
      this.onStatus('Urmărire cap activă — mișcă ușor capul');
      return { ok: true, message: 'Urmărire cap activată! Mișcă ușor capul pentru a ghida bila.' };
    } catch {
      return { ok: false, message: 'Nu s-a putut accesa camera frontală. Se folosește controlul tactil/cursor.' };
    }
  }

  update(dt) {
    // 1. WASD / săgeți înclină pâlnia; cursorul rămâne controlul mental
    let kx = 0;
    let kz = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) kz -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) kz += 1;
    const maxTilt = (40 * Math.PI) / 180;
    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz) || 1;
      this.tiltTarget.x = (kx / len) * maxTilt;
      this.tiltTarget.z = (kz / len) * maxTilt;
    } else if (!this.tiltEnabled) {
      this.tiltTarget.x *= Math.exp(-dt * 2.2);
      this.tiltTarget.z *= Math.exp(-dt * 2.2);
    }

    // 2. Urmărire cap cu camera frontală (diferențiere de cadre + centroid)
    if (this.cameraEnabled && this.video && this.camCtx && this.video.readyState >= 2) {
      this.camTimer += dt;
      if (this.camTimer >= 0.05) {
        this.camTimer = 0;
        const w = this.camCanvas.width;
        const h = this.camCanvas.height;
        this.camCtx.drawImage(this.video, 0, 0, w, h);
        const data = this.camCtx.getImageData(0, 0, w, h).data;
        if (this.prevFrame) {
          let sumX = 0;
          let sumY = 0;
          let weight = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const diff =
                Math.abs(data[i] - this.prevFrame[i]) +
                Math.abs(data[i + 1] - this.prevFrame[i + 1]) +
                Math.abs(data[i + 2] - this.prevFrame[i + 2]);
              if (diff > 42) {
                const wgt = diff - 42;
                // Oglindire orizontală pentru camera frontală
                sumX += (w - 1 - x) * wgt;
                sumY += y * wgt;
                weight += wgt;
              }
            }
          }
          if (weight > 450) {
            const nx = (sumX / weight / w) * 2 - 1;
            const ny = (sumY / weight / h) * 2 - 1;
            const targetX = Math.max(-1, Math.min(1, nx * 1.45)) * (R_MAX * 0.85);
            const targetZ = Math.max(-1, Math.min(1, ny * 1.45)) * (R_MAX * 0.85);
            this.camX += (targetX - this.camX) * 0.24;
            this.camZ += (targetZ - this.camZ) * 0.24;
            this.focusX = this.camX;
            this.focusZ = this.camZ;
            this.focusActive = true;
            this.mode = 'camera';
          }
        }
        this.prevFrame = new Uint8ClampedArray(data);
      }
    }
  }

  getInput(sensitivity = 1.0) {
    return {
      focusX: this.focusX,
      focusZ: this.focusZ,
      focusActive: this.focusActive,
      sensitivity,
      tiltX: this.tiltTarget.x,
      tiltZ: this.tiltTarget.z,
    };
  }

  setFunnelTilt(tx, tz) {
    this.tiltEuler.set(tz || 0, 0, -(tx || 0), 'XYZ');
    this.tiltQuat.setFromEuler(this.tiltEuler);
    const n = new THREE.Vector3(0, 1, 0).applyQuaternion(this.tiltQuat);
    const p = new THREE.Vector3(0, -6.6, 0).applyQuaternion(this.tiltQuat);
    this.plane.setFromNormalAndCoplanarPoint(n, p);
  }

  recalibrate() {
    this.tiltBaseBeta = null;
    this.tiltBaseGamma = null;
    this.deviceTilt.x = 0;
    this.deviceTilt.z = 0;
  }
}
