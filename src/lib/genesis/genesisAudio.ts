/**
 * Procedural Web Audio API Cosmic Soundscape for SOL Genesis Mode.
 * Zero external audio files — 100% real-time Web Audio synthesis:
 * - Warm sub-harmonic nebular drone that evolves harmonically across all 10 cosmic epochs
 * - Soft band-passed solar wind shimmer
 * - Low-end gravitational impact thump triggered on Theia Impact / major accretions
 */

class GenesisAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private shimmerOsc: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private running = false;

  start(): void {
    if (this.running) return;
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 1.2);
      master.connect(ctx.destination);
      this.master = master;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(220, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);
      filter.connect(master);
      this.droneFilter = filter;

      // Deep sub-harmonic cosmic drone (A1 = 55 Hz + E2 = 82.41 Hz)
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(55, ctx.currentTime);
      const g1 = ctx.createGain();
      g1.gain.value = 0.55;
      osc1.connect(g1).connect(filter);
      osc1.start();
      this.droneOsc1 = osc1;

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(82.41, ctx.currentTime);
      const g2 = ctx.createGain();
      g2.gain.value = 0.28;
      osc2.connect(g2).connect(filter);
      osc2.start();
      this.droneOsc2 = osc2;

      // Ethereal upper harmonic shimmer (A3 = 220 Hz)
      const shimmer = ctx.createOscillator();
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(220, ctx.currentTime);
      const gShim = ctx.createGain();
      gShim.gain.value = 0.08;
      shimmer.connect(gShim).connect(filter);
      shimmer.start();
      this.shimmerOsc = shimmer;

      // Soft filtered solar wind noise wash
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + white * 0.04;
        data[i] = b0 * 3.5;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.setValueAtTime(340, ctx.currentTime);
      windFilter.Q.setValueAtTime(0.8, ctx.currentTime);

      const windGain = ctx.createGain();
      windGain.gain.value = 0.14;
      noise.connect(windFilter).connect(windGain).connect(master);
      noise.start();
      this.windGain = windGain;

      this.running = true;
    } catch {
      this.running = false;
    }
  }

  updateEpoch(timelineT: number): void {
    if (!this.running || !this.ctx || !this.droneFilter || !this.droneOsc2 || !this.shimmerOsc || !this.windGain) {
      return;
    }
    const now = this.ctx.currentTime;
    // Shift harmonic brightness & tension smoothly across the 12.6 Ga arc
    const cutoff = timelineT < 0.12 ? 140 : timelineT < 0.55 ? 240 + timelineT * 320 : timelineT > 0.88 ? 190 : 320;
    this.droneFilter.frequency.setTargetAtTime(cutoff, now, 0.35);

    // Subtle fifth -> fourth -> minor sixth shift for Solar Death
    const fifthFreq = timelineT > 0.88 ? 77.78 : timelineT > 0.42 && timelineT < 0.60 ? 73.42 : 82.41;
    this.droneOsc2.frequency.setTargetAtTime(fifthFreq, now, 0.45);

    const shimFreq = timelineT > 0.95 ? 329.63 : timelineT > 0.78 ? 220.0 : 164.81;
    this.shimmerOsc.frequency.setTargetAtTime(shimFreq, now, 0.45);

    const windVol = timelineT < 0.35 ? 0.20 : timelineT > 0.88 ? 0.18 : 0.08;
    this.windGain.gain.setTargetAtTime(windVol, now, 0.4);
  }

  triggerImpact(intensity = 0.8): void {
    if (!this.running || !this.ctx || !this.master) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      gain.gain.setValueAtTime(Math.min(0.45, intensity * 0.42), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.68);
    } catch {
      /* noop */
    }
  }

  stop(): void {
    if (!this.running || !this.ctx || !this.master) return;
    try {
      const ctx = this.ctx;
      this.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      setTimeout(() => {
        try {
          this.droneOsc1?.stop();
          this.droneOsc2?.stop();
          this.shimmerOsc?.stop();
          ctx.close();
        } catch {
          /* noop */
        }
      }, 320);
    } catch {
      /* noop */
    }
    this.ctx = null;
    this.master = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.shimmerOsc = null;
    this.droneFilter = null;
    this.windGain = null;
    this.running = false;
  }
}

export const genesisAudio = new GenesisAudioEngine();
