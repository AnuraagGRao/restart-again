/**
 * Procedural Web Audio DSP Sound Generator
 * Pure procedural synthesis — zero external MP3/WAV files, instant load, sub-millisecond latency.
 * Shares a single AudioContext with Music.ts using separate SFX & Music gain buses.
 */

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private initFailed = false;

  private sfxVolume = 0.78;
  private musicVolume = 0.55;
  private muted = false;

  private tryGetContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (this.initFailed) return null;
    if (typeof window === "undefined") return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) {
      this.initFailed = true;
      return null;
    }

    try {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      compressor.connect(ctx.destination);

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 1;
      masterGain.connect(compressor);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.sfxVolume * 0.42;
      sfxGain.connect(masterGain);

      const musicGain = ctx.createGain();
      musicGain.gain.value = this.musicVolume * 0.36;
      musicGain.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.musicGain = musicGain;
      this.noiseBuffer = this.buildNoiseBuffer(ctx);
      return ctx;
    } catch {
      this.initFailed = true;
      return null;
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private getSfxCtx(): { ctx: AudioContext; bus: GainNode } | null {
    const ctx = this.tryGetContext();
    if (!ctx || !this.sfxGain) return null;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return { ctx, bus: this.sfxGain };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      this.noiseBuffer = this.buildNoiseBuffer(ctx);
    }
    return this.noiseBuffer;
  }

  private applyGain(node: GainNode | null, target: number): void {
    if (!node || !this.ctx) return;
    if (this.ctx.state === "running") {
      node.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } else {
      node.gain.value = target;
    }
  }

  /** Resume AudioContext on first user gesture */
  unlock(): void {
    const ctx = this.tryGetContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  /** Shared AudioContext for Music.ts (safe, never throws) */
  getContext(): AudioContext {
    return this.tryGetContext() as AudioContext;
  }

  /** Dedicated music bus routed through the master mute/compressor chain */
  getMusicBus(): GainNode {
    this.tryGetContext();
    return this.musicGain as GainNode;
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = clamp01(v);
    this.applyGain(this.sfxGain, this.sfxVolume * 0.42);
  }

  setMusicVolume(v: number): void {
    this.musicVolume = clamp01(v);
    this.applyGain(this.musicGain, this.musicVolume * 0.36);
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyGain(this.masterGain, this.muted ? 0 : 1);
  }

  /** Punchy rising square wave jump boing */
  playJump(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(385, now + 0.115);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Crisp high-frequency wall kick */
  playWallKick(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.08);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Electric filtered noise burst for 8-way air dash */
  playDash(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(2500, now + 0.14);
    filter.Q.value = 2.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    noise.start(now);
    noise.stop(now + 0.165);

    // Subtle low punch under the dash whoosh
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(65, now + 0.09);
    subGain.gain.setValueAtTime(0.2, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    sub.connect(subGain);
    subGain.connect(bus);
    sub.start(now);
    sub.stop(now + 0.1);
  }

  /** Shimmering crystal refuel chime */
  playCrystalPickup(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const frequencies = [587.33, 880.0, 1174.66]; // D5, A5, D6
    frequencies.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.038;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  /** Shattering cybernetic death burst */
  playDeath(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.25);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.19);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(bus);
    noise.start(now);
    noise.stop(now + 0.21);
  }

  /** Instant cybernetic rewind sweep */
  playRespawn(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.085);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Crisp metallic Tai-Chi parry / deflect clang (pitches up on chains!) */
  playParry(chain = 1): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const pitchMult = Math.pow(1.12, Math.max(0, Math.min(5, chain - 1)));

    // Bright dual metallic partials (clang!)
    const freqs = [1046.5, 1567.98, 2489.02];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      const targetF = f * pitchMult;
      osc.frequency.setValueAtTime(targetF, now);
      osc.frequency.exponentialRampToValueAtTime(targetF * 0.94, now + 0.24);
      g.gain.setValueAtTime(idx === 0 ? 0.34 : 0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.28);
    });

    // Crisp harmonic chime sparkle for x2+ chains
    if (chain >= 2) {
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = "sine";
      chime.frequency.setValueAtTime(1318.51 * pitchMult, now + 0.03);
      cg.gain.setValueAtTime(0.18, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      chime.connect(cg);
      cg.connect(bus);
      chime.start(now + 0.03);
      chime.stop(now + 0.34);
    }

    // Crisp transient spark
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(3200, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(bus);
    noise.start(now, 0, 0.06);
  }

  /** Bouncy upward FM/pitch chirp for spring pads */
  playSpring(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = "triangle";
    carrier.frequency.setValueAtTime(175, now);
    carrier.frequency.exponentialRampToValueAtTime(640, now + 0.1);
    carrier.frequency.exponentialRampToValueAtTime(880, now + 0.22);

    mod.type = "sine";
    mod.frequency.setValueAtTime(34, now);
    mod.frequency.linearRampToValueAtTime(20, now + 0.22);
    modGain.gain.setValueAtTime(55, now);
    modGain.gain.exponentialRampToValueAtTime(8, now + 0.22);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(bus);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.25);
    mod.stop(now + 0.25);
  }

  /** Short crackling descending rattle for crumbling tiles */
  playCrumble(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const buffer = this.getNoiseBuffer(ctx);

    const pops = [
      { offset: 0.0, freq: 1450, dur: 0.048, amp: 0.22 },
      { offset: 0.045, freq: 880, dur: 0.055, amp: 0.24 },
      { offset: 0.095, freq: 440, dur: 0.075, amp: 0.2 },
    ];

    pops.forEach((p) => {
      const start = now + p.offset;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(p.freq, start);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(p.amp, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + p.dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      noise.start(start, Math.random() * 0.4, p.dur + 0.01);
    });

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(140, now + 0.03);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    tGain.gain.setValueAtTime(0.18, now + 0.03);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thud.connect(tGain);
    tGain.connect(bus);
    thud.start(now + 0.03);
    thud.stop(now + 0.16);
  }

  /** Classic crisp Mario-style hidden-block thud */
  playBlockBonk(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(80, now + 0.085);
    tGain.gain.setValueAtTime(0.45, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    thud.connect(tGain);
    tGain.connect(bus);
    thud.start(now);
    thud.stop(now + 0.1);

    const knock = ctx.createOscillator();
    const kGain = ctx.createGain();
    knock.type = "square";
    knock.frequency.setValueAtTime(520, now);
    knock.frequency.exponentialRampToValueAtTime(180, now + 0.03);
    kGain.gain.setValueAtTime(0.22, now);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    knock.connect(kGain);
    kGain.connect(bus);
    knock.start(now);
    knock.stop(now + 0.04);
  }

  /** Sharp metallic spike pop-up snap */
  playTrapSnap(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2400, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(bus);
    noise.start(now, Math.random() * 0.3, 0.06);

    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = "sawtooth";
    ping.frequency.setValueAtTime(1550, now);
    ping.frequency.exponentialRampToValueAtTime(420, now + 0.075);
    pGain.gain.setValueAtTime(0.18, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    ping.connect(pGain);
    pGain.connect(bus);
    ping.start(now);
    ping.stop(now + 0.09);
  }

  /** Hollow crack + falling whoosh for fake floors */
  playFakeFloor(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    // Hollow crack
    const crack = ctx.createOscillator();
    const cGain = ctx.createGain();
    crack.type = "square";
    crack.frequency.setValueAtTime(340, now);
    crack.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    cGain.gain.setValueAtTime(0.24, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    crack.connect(cGain);
    cGain.connect(bus);
    crack.start(now);
    crack.stop(now + 0.075);

    // Falling whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1100, now + 0.02);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.28);
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(bus);
    noise.start(now + 0.02, 0.1, 0.3);

    // Cartoonish slip drop tone
    const drop = ctx.createOscillator();
    const dGain = ctx.createGain();
    drop.type = "sine";
    drop.frequency.setValueAtTime(520, now + 0.03);
    drop.frequency.exponentialRampToValueAtTime(140, now + 0.27);
    dGain.gain.setValueAtTime(0.14, now + 0.03);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    drop.connect(dGain);
    dGain.connect(bus);
    drop.start(now + 0.03);
    drop.stop(now + 0.3);
  }

  /** Heavy low-end bass thump + noise transient for crusher slams */
  playCrusherSlam(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    sGain.gain.setValueAtTime(0.55, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    sub.connect(sGain);
    sGain.connect(bus);
    sub.start(now);
    sub.stop(now + 0.27);

    const grit = ctx.createOscillator();
    const gFilter = ctx.createBiquadFilter();
    const gGain = ctx.createGain();
    grit.type = "sawtooth";
    grit.frequency.setValueAtTime(75, now);
    grit.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    gFilter.type = "lowpass";
    gFilter.frequency.setValueAtTime(420, now);
    gGain.gain.setValueAtTime(0.24, now);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    grit.connect(gFilter);
    gFilter.connect(gGain);
    gGain.connect(bus);
    grit.start(now);
    grit.stop(now + 0.17);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.15);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.34, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(bus);
    noise.start(now, Math.random() * 0.25, 0.17);
  }

  /** Cheeky rapid 4-note staccato "wah-wah-wah-waaah" synth tease for fake portals */
  playTrollLaugh(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const notes = [
      { freq: 466.16, offset: 0.0, dur: 0.085, slide: 440 }, // Bb4
      { freq: 440.0, offset: 0.1, dur: 0.085, slide: 415.3 }, // A4
      { freq: 415.3, offset: 0.2, dur: 0.085, slide: 392.0 }, // Ab4
      { freq: 392.0, offset: 0.31, dur: 0.3, slide: 329.63 }, // G4 drooping tease
    ];

    notes.forEach((n, idx) => {
      const start = now + n.offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(n.freq, start);
      osc.frequency.exponentialRampToValueAtTime(n.slide, start + n.dur);

      filter.type = "lowpass";
      filter.Q.value = 5.5;
      filter.frequency.setValueAtTime(1600, start);
      filter.frequency.exponentialRampToValueAtTime(
        idx === notes.length - 1 ? 420 : 680,
        start + n.dur
      );

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.26, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur + 0.02);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    });
  }

  /** Warm ascending major-9th chime for checkpoints */
  playCheckpoint(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    // C5, E5, G5, B5, D6
    const freqs = [523.25, 659.25, 783.99, 987.77, 1174.66];
    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  }

  /** Bright rising synth arpeggio sweep for clearing a room portal */
  playPortalClear(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    // C5, E5, G5, C6, E6, G6
    const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? "square" : "sine";
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + 0.24);

      gain.gain.setValueAtTime(idx % 2 === 0 ? 0.1 : 0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  /** Subtle tactile UI click */
  playMenuClick(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1120, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.028);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** Heavy boss stomp / reflected orb impact */
  playBossHit(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.16);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** Boss phase transition / telegraph roar */
  playBossRoar(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.25);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  /** Joyful sparkling chime when a cute Pip mate is rescued! */
  playPipRescue(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;
    [659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.055;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  /** Celebratory 6-note chord fanfare for chapter clear */
  playChapterClear(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    // C5 - E5 - G5 - A5 - B5 - C6 fanfare
    const lead = [
      { freq: 523.25, t: 0.0, d: 0.11 },
      { freq: 659.25, t: 0.09, d: 0.11 },
      { freq: 783.99, t: 0.18, d: 0.11 },
      { freq: 880.0, t: 0.27, d: 0.12 },
      { freq: 987.77, t: 0.38, d: 0.14 },
      { freq: 1046.5, t: 0.5, d: 0.65 },
    ];

    lead.forEach((n) => {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(n.freq, start);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2800, start);
      filter.frequency.exponentialRampToValueAtTime(1100, start + n.d);

      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.d + 0.04);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + n.d + 0.05);
    });

    // Warm Cmaj9 chord bed under final note
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    const chordStart = now + 0.5;
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, chordStart);
      gain.gain.setValueAtTime(0.001, chordStart);
      gain.gain.linearRampToValueAtTime(0.1, chordStart + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, chordStart + 0.78);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(chordStart);
      osc.stop(chordStart + 0.8);
    });
  }

  /** Epic multi-bar retro victory fanfare */
  playVictory(): void {
    const out = this.getSfxCtx();
    if (!out) return;
    const { ctx, bus } = out;
    const now = ctx.currentTime;

    // Bar 1: C-E-G-C | Bar 2: F-A-C-G | Bar 3: triumphant climb to C6
    const melody = [
      { freq: 523.25, t: 0.0, d: 0.14 },
      { freq: 523.25, t: 0.15, d: 0.1 },
      { freq: 523.25, t: 0.26, d: 0.1 },
      { freq: 659.25, t: 0.38, d: 0.22 },
      { freq: 783.99, t: 0.62, d: 0.22 },
      { freq: 880.0, t: 0.88, d: 0.18 },
      { freq: 783.99, t: 1.08, d: 0.18 },
      { freq: 659.25, t: 1.28, d: 0.18 },
      { freq: 783.99, t: 1.48, d: 0.16 },
      { freq: 987.77, t: 1.66, d: 0.16 },
      { freq: 1046.5, t: 1.84, d: 1.15 },
    ];

    const bass = [
      { freq: 130.81, t: 0.0, d: 0.36 },
      { freq: 164.81, t: 0.38, d: 0.46 },
      { freq: 174.61, t: 0.88, d: 0.38 },
      { freq: 196.0, t: 1.28, d: 0.54 },
      { freq: 130.81, t: 1.84, d: 1.2 },
    ];

    melody.forEach((n) => {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(n.freq, start);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3200, start);
      filter.frequency.exponentialRampToValueAtTime(1200, start + n.d);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.d + 0.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + n.d + 0.06);
    });

    bass.forEach((b) => {
      const start = now + b.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(b.freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + b.d + 0.06);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + b.d + 0.08);
    });

    // Final shimmering chord hit
    const finalChord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    finalChord.forEach((freq, i) => {
      const start = now + 1.84 + i * 0.02;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 3 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.085, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.25);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(start);
      osc.stop(start + 1.3);
    });
  }
}

export const Sound = new SoundEngine();
