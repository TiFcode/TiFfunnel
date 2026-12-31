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
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -16;
      this.limiter.knee.value = 18;
      this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.012;
      this.limiter.release.value = 0.28;
      this.master.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);
      this._buildReverb();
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


  _buildReverb() {
    const ctx = this.ctx;
    const seconds = 2.4;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.4);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse;
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.55;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);
  }

  _voice(freq, start, dur, peak, type = 'sine', destWet = 0.35) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.min(0.18, dur * 0.28));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    if (this.reverb && destWet > 0) {
      const wet = ctx.createGain();
      wet.gain.value = destWet;
      g.connect(wet);
      wet.connect(this.reverb);
    }
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  playBumper(intensity = 0.6) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const scale = [392.0, 440.0, 493.88, 587.33];
    const f = scale[Math.floor(Math.random() * scale.length)];
    const amp = 0.045 * Math.max(0.35, intensity);
    this._voice(f, t, 0.7, amp, 'sine', 0.45);
    this._voice(f * 1.5, t + 0.02, 0.55, amp * 0.35, 'triangle', 0.4);
  }


  playRim(intensity = 0.4) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const amp = 0.038 * Math.max(0.3, intensity);
    this._voice(293.66, t, 0.65, amp, 'sine', 0.4);
    this._voice(440.0, t + 0.03, 0.5, amp * 0.4, 'sine', 0.35);
  }


  playRing(combo = 1) {
    if (!this.ctx || this.muted) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.5];
    const f1 = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    const t = this.ctx.currentTime;
    this._voice(f1, t, 0.9, 0.055, 'sine', 0.5);
    this._voice(f1 * 1.25, t + 0.06, 0.8, 0.032, 'sine', 0.45);
    this._voice(f1 * 1.5, t + 0.12, 0.7, 0.022, 'triangle', 0.4);
  }


  playCapture() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Arpegiu ascendent în La major cu nonă și culoare lidiană (fa#)
    const arp = [220.0, 277.18, 329.63, 415.30, 493.88, 554.37, 659.25, 830.61];
    arp.forEach((freq, i) => {
      const start = t + i * 0.09;
      this._voice(freq, start, 1.7, 0.05, 'sine', 0.55);
      this._voice(freq * 2.0, start + 0.01, 1.15, 0.016, 'sine', 0.6);
    });
    // Pad cald, atac lent
    [220.0, 277.18, 329.63, 415.30, 493.88].forEach((freq) => {
      this._voice(freq, t + 0.15, 2.6, 0.028, 'triangle', 0.5);
    });
    // Clopoței / celestă
    [1318.5, 1661.2, 1975.5].forEach((freq, i) => {
      this._voice(freq, t + 0.55 + i * 0.16, 1.4, 0.018, 'sine', 0.7);
    });
  }


  playWin() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [174.61, 220.0, 277.18, 329.63, 415.30, 493.88, 554.37, 659.25];
    chord.forEach((freq, i) => {
      this._voice(freq, t + i * 0.08, 2.8, 0.042, i % 2 ? 'sine' : 'triangle', 0.55);
    });
    [880, 1108.7, 1318.5, 1661.2].forEach((freq, i) => {
      this._voice(freq, t + 0.7 + i * 0.14, 1.6, 0.016, 'sine', 0.7);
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
