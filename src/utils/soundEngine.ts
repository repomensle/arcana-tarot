/**
 * Procedural Web Audio foley synthesizer for tactile tarot card sounds.
 * Uses cached noise buffers + master dynamics compression for crisp, warm,
 * audible cardstock physics on both desktop speakers and iPhone PWA.
 */
class TarotSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;

  private enabled = true;
  private lastBrushTime = 0;
  private lastSwirlTime = 0;
  private lastFanTickTime = 0;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Call synchronously inside a user pointer gesture to unlock iOS Web Audio */
  unlock() {
    this.getContext();
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus with soft limiter/compressor so fast riffs stay punchy without clipping
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.08, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.95, ctx.currentTime);
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // Pre-generate 1.2s white & warm pink-ish noise buffers once (zero per-tick GC)
      const len = Math.floor(ctx.sampleRate * 1.2);
      const white = ctx.createBuffer(1, len, ctx.sampleRate);
      const pink = ctx.createBuffer(1, len, ctx.sampleRate);
      const wd = white.getChannelData(0);
      const pd = pink.getChannelData(0);

      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        wd[i] = w;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.8));
      }
      this.whiteNoiseBuf = white;
      this.pinkNoiseBuf = pink;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playFilteredNoise(
    buffer: AudioBuffer,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    peakGain: number,
    attackSec = 0.005,
  ) {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const maxOffset = Math.max(0, buffer.duration - duration - 0.02);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(attackSec, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(startTime, offset, duration + 0.01);
    src.stop(startTime + duration + 0.015);
  }

  /** Soft cardstock hover / subtle brush tick */
  playBrush(intensity = 0.65) {
    const nowMs = performance.now();
    if (nowMs - this.lastBrushTime < 34) return;
    this.lastBrushTime = nowMs;

    const ctx = this.getContext();
    if (!ctx || !this.whiteNoiseBuf || !this.pinkNoiseBuf) return;

    const now = ctx.currentTime;
    const level = Math.min(1.2, Math.max(0.25, intensity));

    // Warm paper body + subtle edge crispness
    this.playFilteredNoise(
      this.pinkNoiseBuf,
      now,
      0.044,
      'bandpass',
      1100 + Math.random() * 450,
      1500,
      1.3,
      0.13 * level,
      0.006,
    );
    this.playFilteredNoise(
      this.whiteNoiseBuf,
      now,
      0.022,
      'bandpass',
      2600 + Math.random() * 800,
      2200,
      2.2,
      0.075 * level,
      0.002,
    );
  }

  /**
   * Rich tactile cardstock-on-velvet rustle for press-and-swirl shuffling.
   * Layered dual-card friction + muted table body scales naturally with drag speed.
   */
  playSwirlSlide(speedNorm = 0.7) {
    const nowMs = performance.now();
    const minGap = speedNorm > 0.75 ? 46 : 64;
    if (nowMs - this.lastSwirlTime < minGap) return;
    this.lastSwirlTime = nowMs;

    const ctx = this.getContext();
    if (!ctx || !this.whiteNoiseBuf || !this.pinkNoiseBuf) return;

    const now = ctx.currentTime;
    const lvl = Math.min(1.3, Math.max(0.35, speedNorm));

    // 1. Primary velvet-cloth + stacked cardstock glide
    this.playFilteredNoise(
      this.pinkNoiseBuf,
      now,
      0.095,
      'bandpass',
      680 + Math.random() * 280,
      1350 + Math.random() * 350,
      0.95,
      0.24 * lvl,
      0.012,
    );

    // 2. Crisp overlapping card-edge flutter staggered 20ms later
    this.playFilteredNoise(
      this.whiteNoiseBuf,
      now + 0.018,
      0.048,
      'bandpass',
      2200 + Math.random() * 900,
      1550,
      1.7,
      0.14 * lvl,
      0.004,
    );

    // 3. Subtle warm wooden-table / deck-mass friction body
    if (this.masterGain) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.055);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.075 * lvl, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.065);
    }
  }

  /**
   * Crisp physical card-corner flick/tick when scrubbing or flicking across the arc fan,
   * or during riffle interleaving.
   */
  playFanTick(speedNorm = 0.7) {
    const nowMs = performance.now();
    const minGap = speedNorm > 0.8 ? 26 : 38;
    if (nowMs - this.lastFanTickTime < minGap) return;
    this.lastFanTickTime = nowMs;

    const ctx = this.getContext();
    if (!ctx || !this.whiteNoiseBuf || !this.pinkNoiseBuf) return;

    const now = ctx.currentTime;
    const lvl = Math.min(1.25, Math.max(0.35, speedNorm));

    // Crisp leading edge snap
    this.playFilteredNoise(
      this.whiteNoiseBuf,
      now,
      0.024,
      'bandpass',
      2800 + Math.random() * 1100,
      1900,
      2.1,
      0.17 * lvl,
      0.0015,
    );

    // Cardstock body resonance
    this.playFilteredNoise(
      this.pinkNoiseBuf,
      now,
      0.048,
      'bandpass',
      900 + Math.random() * 400,
      1300,
      1.4,
      0.16 * lvl,
      0.004,
    );

    // Subtle percussive tick transient for crisp tactile feedback on mobile speakers
    if (this.masterGain) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.022);
      g.gain.setValueAtTime(0.06 * lvl, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.028);
    }
  }

  /** Tactile friction sound when pulling a card upward out of the fan */
  playPullCard() {
    const ctx = this.getContext();
    if (!ctx || !this.pinkNoiseBuf || !this.whiteNoiseBuf) return;

    const now = ctx.currentTime;
    this.playFilteredNoise(this.pinkNoiseBuf, now, 0.115, 'bandpass', 720, 2300, 1.15, 0.22, 0.014);
    this.playFilteredNoise(this.whiteNoiseBuf, now + 0.01, 0.065, 'bandpass', 2400, 3400, 1.9, 0.11, 0.008);
  }

  /** Weighted deck knock + cardstock settle when cutting or squaring the deck */
  playCut() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain || !this.pinkNoiseBuf) return;

    const now = ctx.currentTime;
    // Deep wooden table / deck-pack thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.095);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.115);

    // Crisp cardstock slap layer
    this.playFilteredNoise(this.pinkNoiseBuf, now, 0.065, 'bandpass', 1250, 700, 1.1, 0.22, 0.003);
  }

  /** Expressive slide-out whoosh + soft landing tap when drawing a card into a spread slot */
  playDraw() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain || !this.pinkNoiseBuf || !this.whiteNoiseBuf) return;

    const now = ctx.currentTime;

    // 1. Airy cardstock slide-out sweep
    this.playFilteredNoise(this.pinkNoiseBuf, now, 0.125, 'bandpass', 850, 2600, 1.05, 0.28, 0.012);
    this.playFilteredNoise(this.whiteNoiseBuf, now + 0.01, 0.08, 'highpass', 2000, 3200, 0.9, 0.13, 0.01);

    // 2. Soft velvet-table landing pat at 95ms
    const landTime = now + 0.095;
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, landTime);
    osc.frequency.exponentialRampToValueAtTime(64, landTime + 0.055);
    oscGain.gain.setValueAtTime(0.001, landTime);
    oscGain.gain.linearRampToValueAtTime(0.16, landTime + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.001, landTime + 0.065);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(landTime);
    osc.stop(landTime + 0.07);

    this.playFilteredNoise(this.pinkNoiseBuf, landTime, 0.04, 'lowpass', 950, 480, 0.8, 0.14, 0.003);
  }

  /** Crisp paper flip snap + luminous warm brass harmonic chime when revealing a card */
  playFlip() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain || !this.whiteNoiseBuf || !this.pinkNoiseBuf) return;

    const now = ctx.currentTime;

    // 1. Crisp paper whip + snap
    this.playFilteredNoise(this.whiteNoiseBuf, now, 0.055, 'highpass', 1500, 2600, 0.8, 0.2, 0.002);
    this.playFilteredNoise(this.pinkNoiseBuf, now + 0.01, 0.07, 'bandpass', 1050, 1800, 1.2, 0.18, 0.005);

    // 2. Warm celestial harmonic overtone (root + soft fifth)
    const rootFreq = 528 + Math.random() * 36;
    [
      { freq: rootFreq, peak: 0.07, dur: 0.38 },
      { freq: rootFreq * 1.5, peak: 0.028, dur: 0.28 },
    ].forEach(({ freq, peak, dur }) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.018);
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(peak, now + 0.035);
      oscGain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  }
}

export const soundEngine = new TarotSoundEngine();
