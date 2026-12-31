// Sintetizator audio procedural hipnotic (Web Audio API, fără fișiere externe)
export class HypnoticAudio {
  constructor(muted = false) {
    this.ctx = null;
    this.muted = muted;
    this.running = false;
    this.master = null;
    this.droneGain = null;
    this.droneFilter = null;
    this.shimmerOsc = null;
    this.shimmerGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
      this._buildDrone();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildDrone() {
    const ctx = this.ctx;
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 340;
    this.droneFilter.Q.value = 3.2;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.0;

    // Două oscilatoare ușor dezacordate (puls binaural ~4.5 Hz, undă theta hipnotică)
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 110;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 114.5;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.value = 55;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;

    // LFO lent care face filtrul să respire hipnotic
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.24;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);

    oscA.connect(this.droneFilter);
    oscB.connect(this.droneFilter);
    oscSub.connect(subGain);
    subGain.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.master);

    // Strat de sclipire legat de viteza și apropierea bilei de nucleu
    this.shimmerOsc = ctx.createOscillator();
    this.shimmerOsc.type = 'sine';
    this.shimmerOsc.frequency.value = 220;
    this.shimmerGain = ctx.createGain();
    this.shimmerGain.gain.value = 0.0;
    this.shimmerOsc.connect(this.shimmerGain);
    this.shimmerGain.connect(this.master);

    oscA.start();
    oscB.start();
    oscSub.start();
    lfo.start();
    this.shimmerOsc.start();
    this.running = true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  updateGameplay(active, ballSpeed = 0, proximity = 0) {
    if (!this.ctx || !this.running) return;
    const t = this.ctx.currentTime;
    const targetDrone = active ? 0.22 + proximity * 0.14 : 0.06;
    this.droneGain.gain.setTargetAtTime(targetDrone, t, 0.12);

    const cutoff = 260 + Math.min(1, ballSpeed / 11) * 520 + proximity * 640;
    this.droneFilter.frequency.setTargetAtTime(cutoff, t, 0.1);

    const shimmerFreq = 220 + proximity * 330 + Math.min(1, ballSpeed / 12) * 110;
    const shimmerAmp = active ? Math.min(0.16, 0.015 + proximity * 0.09 + (ballSpeed / 16) * 0.05) : 0;
    this.shimmerOsc.frequency.setTargetAtTime(shimmerFreq, t, 0.08);
    this.shimmerGain.gain.setTargetAtTime(shimmerAmp, t, 0.1);
  }

  playBumper(intensity = 0.6) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 420 + Math.random() * 120;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.55, t + 0.16);
    g.gain.setValueAtTime(0.18 * Math.max(0.25, intensity), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playRim(intensity = 0.4) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.12);
    g.gain.setValueAtTime(0.14 * Math.max(0.2, intensity), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playRing(combo = 1) {
    if (!this.ctx || this.muted) return;
    const scale = [330, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
    const f1 = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    const t = this.ctx.currentTime;
    [f1, f1 * 1.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      g.gain.setValueAtTime(0.16, t + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.45);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.48);
    });
  }

  playCapture() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const start = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.18, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  playWin() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [220, 277.18, 329.63, 440, 554.37, 659.25];
    chord.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.07;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 1.1);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 1.15);
    });
  }

  playLose() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [330, 261.63, 196].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.14;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }
}
