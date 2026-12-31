// Sunet doar armonic pentru modurile calme (Zbor și BallRoll): pad-uri calde, respirație lentă, clopot blând
export class HarmonyAudio {
  constructor(settings = {}) {
    this.ctx = null;
    this.muted = Boolean(settings.muted);
    this.volume = settings.volume ?? 0.55;
    this.master = null;
    this.padGain = null;
    this.rollGain = null;
    this.rollOsc = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this._build();
      this._applyGain(1.6);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _level() {
    if (this.muted) return 0;
    return 0.22 * this.volume;
  }

  _applyGain(seconds = 0.8) {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this._level(), this.ctx.currentTime, Math.max(0.05, seconds / 3));
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyGain(0.6);
  }

  setVolume(volume) {
    this.volume = Math.min(1, Math.max(0, volume));
    this._applyGain(0.5);
  }

  _build() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 0.6;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.0;
    filter.connect(this.padGain);
    this.padGain.connect(this.master);

    const freqs = [130.81, 164.81, 196.0, 220.0, 261.63, 329.63];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const det = ctx.createOscillator();
      det.type = 'sine';
      det.frequency.value = f * (i % 2 === 0 ? 1.0022 : 0.9981);
      const g = ctx.createGain();
      g.gain.value = i < 3 ? 0.16 : 0.09;
      osc.connect(g);
      det.connect(g);
      g.connect(filter);
      osc.start();
      det.start();
    });

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.16;
    lfo.connect(lfoGain);
    lfoGain.connect(this.padGain.gain);
    lfo.start();
    this.padGain.gain.value = 0.42;

    this.rollOsc = ctx.createOscillator();
    this.rollOsc.type = 'sine';
    this.rollOsc.frequency.value = 196;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'lowpass';
    rollFilter.frequency.value = 520;
    this.rollOsc.connect(rollFilter);
    rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.master);
    this.rollOsc.start();
  }

  updateRolling(speed, sinking) {
    if (!this.ctx || !this.rollGain) return;
    const t = this.ctx.currentTime;
    const amt = sinking ? 0.012 : Math.min(0.045, speed * 0.008);
    this.rollGain.gain.setTargetAtTime(amt, t, 0.25);
    const freq = 174.61 + Math.min(1, speed / 6) * 22;
    this.rollOsc.frequency.setTargetAtTime(freq, t, 0.3);
  }

  playLand() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 1.15);
  }

  updateFlight(active, progress) {
    if (!this.ctx) return;
    if (!this.flightGain) {
      this.flightOsc = this.ctx.createOscillator();
      this.flightOsc.type = 'sine';
      this.flightOsc.frequency.value = 196;
      this.flightGain = this.ctx.createGain();
      this.flightGain.gain.value = 0;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 640;
      this.flightOsc.connect(f);
      f.connect(this.flightGain);
      this.flightGain.connect(this.master);
      this.flightOsc.start();
    }
    const t = this.ctx.currentTime;
    const p = Math.min(1, Math.max(0, progress || 0));
    const amp = active ? 0.012 + p * 0.038 : 0;
    this.flightGain.gain.setTargetAtTime(amp, t, 0.35);
    this.flightOsc.frequency.setTargetAtTime(196 + p * 66, t, 0.4);
  }

  playArrival() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.18;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.07, start + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 2.4);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 2.5);
    });
  }

  destroy() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
