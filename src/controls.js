// Înclinarea pâlniei: telefon (DeviceOrientation) sau mouse / taste pe desktop. Fără control tactil.
import { MAX_TILT, clampTilt } from './physics.js';

const DEG = Math.PI / 180;

export class TiltControls {
  constructor() {
    this.target = { x: 0, z: 0 };
    this.source = 'none'; // none | mouse | keys | device
    this.tiltEnabled = false;
    this.baseBeta = null;
    this.baseGamma = null;
    this.filtBeta = null;
    this.filtGamma = null;
    this.rawBeta = null;
    this.rawGamma = null;
    this.sensitivity = 1;
    this.keys = new Set();
    this.mouse = null;
    this._ac = new AbortController();
    this._onOrientation = (e) => this._handleOrientation(e);
    this._bindDesktop();
  }

  _bindDesktop() {
    const sig = this._ac.signal;
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (this.tiltEnabled) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      this.mouse = { x: nx, y: ny };
      this.source = 'mouse';
    }, { signal: sig });

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        this.keys.add(e.code);
        this.source = 'keys';
      }
    }, { signal: sig });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    }, { signal: sig });
  }

  async enableDeviceTilt() {
    if (typeof DeviceOrientationEvent === 'undefined') {
      return { ok: false, message: 'Acest dispozitiv nu oferă senzor de înclinare. Pe calculator folosește mouse-ul.' };
    }
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          return { ok: false, message: 'Permisiunea pentru înclinare nu a fost acordată. Poți continua cu mouse-ul.' };
        }
      }
      this.tiltEnabled = true;
      this.baseBeta = null;
      this.baseGamma = null;
      this.filtBeta = null;
      this.filtGamma = null;
      window.addEventListener('deviceorientation', this._onOrientation, true);
      return { ok: true, message: 'Înclinarea telefonului ghidează pâlnia.' };
    } catch {
      return { ok: false, message: 'Nu am putut porni senzorul de înclinare.' };
    }
  }

  _handleOrientation(e) {
    if (!this.tiltEnabled || e.beta == null || e.gamma == null) return;
    this.rawBeta = e.beta;
    this.rawGamma = e.gamma;
    if (this.filtBeta == null) {
      this.filtBeta = e.beta;
      this.filtGamma = e.gamma;
    }
    if (this.baseBeta == null) {
      this.baseBeta = this.filtBeta;
      this.baseGamma = this.filtGamma;
    }
    this.source = 'device';
  }

  recalibrate() {
    if (this.filtBeta == null && this.rawBeta == null) {
      return { ok: false, message: 'Nu am încă o citire a înclinării. Mișcă ușor telefonul și încearcă din nou.' };
    }
    this.baseBeta = this.filtBeta ?? this.rawBeta;
    this.baseGamma = this.filtGamma ?? this.rawGamma;
    this.target.x = 0;
    this.target.z = 0;
    return { ok: true, message: 'Poziția de repaus a fost recalibrată.' };
  }

  _screenAxes(dGamma, dBeta) {
    const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    if (angle === 90) return { x: dBeta, z: -dGamma };
    if (angle === -90 || angle === 270) return { x: -dBeta, z: dGamma };
    if (angle === 180) return { x: -dGamma, z: -dBeta };
    return { x: dGamma, z: dBeta };
  }

  update(dt) {
    if (this.tiltEnabled && this.rawBeta != null) {
      const a = 1 - Math.exp(-dt / 0.18);
      this.filtBeta += (this.rawBeta - this.filtBeta) * a;
      this.filtGamma += (this.rawGamma - this.filtGamma) * a;
      if (this.baseBeta == null) {
        this.baseBeta = this.filtBeta;
        this.baseGamma = this.filtGamma;
      }
      const dGamma = this.filtGamma - this.baseGamma;
      const dBeta = this.filtBeta - this.baseBeta;
      const axes = this._screenAxes(dGamma, dBeta);
      const scale = (MAX_TILT / (28 * DEG)) * this.sensitivity;
      const c = clampTilt(axes.x * DEG * scale, axes.z * DEG * scale);
      this.target.x = c.x;
      this.target.z = c.z;
      this.source = 'device';
      return this.target;
    }

    let kx = 0;
    let kz = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) kz -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) kz += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz) || 1;
      const c = clampTilt((kx / len) * MAX_TILT * this.sensitivity, (kz / len) * MAX_TILT * this.sensitivity);
      this.target.x = c.x;
      this.target.z = c.z;
      this.source = 'keys';
      return this.target;
    }

    if (this.source === 'keys') {
      this.target.x = 0;
      this.target.z = 0;
      this.source = 'none';
    }

    if (this.mouse && this.source !== 'device') {
      const c = clampTilt(this.mouse.x * MAX_TILT * this.sensitivity, this.mouse.y * MAX_TILT * this.sensitivity);
      this.target.x = c.x;
      this.target.z = c.z;
      this.source = 'mouse';
    }
    return this.target;
  }

  destroy() {
    this._ac.abort();
    window.removeEventListener('deviceorientation', this._onOrientation, true);
  }
}
