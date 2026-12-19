(function () {
  "use strict";

  class ProceduralAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.engineOsc = null;
      this.engineOsc2 = null;
      this.engineGain = null;
      this.scrubGain = null;
      this.unlocked = false;

      try { this.muted = localStorage.getItem("apex_muted") === "1"; } catch (_) {}
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = "sawtooth";
        this.engineOsc.frequency.value = 56;
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineOsc2.type = "triangle";
        this.engineOsc2.frequency.value = 112;

        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 260;

        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(lp);
        this.engineOsc2.connect(lp);
        lp.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc.start();
        this.engineOsc2.start();

        const buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;

        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1450;
        bp.Q.value = 3.2;

        this.scrubGain = this.ctx.createGain();
        this.scrubGain.gain.value = 0;
        noise.connect(bp);
        bp.connect(this.scrubGain);
        this.scrubGain.connect(this.ctx.destination);
        noise.start();

        this.unlocked = true;
      } catch (_) {}
    }

    setMuted(muted) {
      this.muted = muted;
      try { localStorage.setItem("apex_muted", muted ? "1" : "0"); } catch (_) {}
      if (this.ctx && muted) {
        if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
        if (this.scrubGain) this.scrubGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
    }

    update(phys, active) {
      if (!this.unlocked || !this.ctx || this.muted || !active) {
        if (this.engineGain && this.ctx) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
        if (this.scrubGain && this.ctx) this.scrubGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
        return;
      }
      const now = this.ctx.currentTime;
      const speedAbs = Math.abs(phys.signedSpeed);
      const gearRatio = phys.gear === "R" ? 1.8 : 1.0;
      const rpmNorm = Math.min(1, ((speedAbs * gearRatio) % 14) / 14 + phys.throttleApplied * 0.25);
      const freq = 52 + speedAbs * 2.1 + rpmNorm * 40;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(freq * 1.98, now, 0.05);
      const targetGain = 0.018 + phys.throttleApplied * 0.045 + Math.min(0.025, speedAbs * 0.0007);
      this.engineGain.gain.setTargetAtTime(targetGain, now, 0.06);
      this.scrubGain.gain.setTargetAtTime(phys.slipRatio > 0.12 ? phys.slipRatio * 0.05 : 0, now, 0.05);
    }

    _tone(type, f1, f2, dur, vol, delay) {
      if (!this.unlocked || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }

    playTick() { this._tone("sine", 1180, 680, 0.018, 0.032); }
    playShift() { this._tone("sine", 340, 180, 0.06, 0.08); }
    playLockThud() { this._tone("triangle", 125, 48, 0.075, 0.14); }
    playBump(intensity) { this._tone("sawtooth", 110, 34, 0.15, 0.16 * Math.max(0.25, intensity)); }
    playCoin() {
      this._tone("sine", 987, 1318, 0.09, 0.10, 0);
      this._tone("sine", 1318, 1568, 0.12, 0.08, 0.06);
    }
    playBlinker(high) { this._tone("square", high ? 880 : 660, high ? 860 : 640, 0.028, 0.03); }
    playHorn() {
      this._tone("sawtooth", 392, 390, 0.22, 0.06, 0);
      this._tone("sawtooth", 493, 490, 0.22, 0.05, 0);
    }
    playSuccess() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        this._tone("triangle", n, n, 0.34, 0.10, i * 0.09);
      });
    }
  }

  window.ApexAudio = { ProceduralAudio };
})();
