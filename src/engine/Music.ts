/**
 * Procedural 5-Chapter Step-Sequencer BGM Engine
 * Zero external audio files — lookahead Web Audio scheduling (`setInterval` + `ctx.currentTime`).
 * Shares AudioContext & Music Bus with `Sound` (`src/engine/Audio.ts`).
 */

import { Sound } from "./Audio";

const LOOKAHEAD_SEC = 0.12;
const TICK_MS = 25;
const STEPS_PER_LOOP = 32; // 2 bars of 16th notes
const N = -1; // rest sentinel

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface GrooveDef {
  id: number;
  name: string;
  bpm: number;
  bassWave: OscillatorType;
  bassCutoff: number;
  bassGain: number;
  leadWave: OscillatorType;
  leadCutoff: number;
  leadGain: number;
  leadDecay: number;
  padGain: number;
  kickGain: number;
  snareGain: number;
  hatGain: number;
  bass: number[];       // 32 steps (MIDI or N)
  arp: number[];        // 32 steps (MIDI or N)
  pad: number[][];      // 4 half-note chords (indices 0, 8, 16, 24)
  kick: number[];       // 32 steps (0..1 velocity)
  snare: number[];      // 32 steps (0..1 velocity)
  hat: number[];        // 32 steps (0..1 velocity, >0.8 = open hat)
}

// 0: Menu — Chill ambient C minor 9 / Abmaj7 / Fm9 / G7sus4 (96 BPM)
const GROOVE_MENU: GrooveDef = {
  id: 0,
  name: "Menu",
  bpm: 96,
  bassWave: "sine",
  bassCutoff: 420,
  bassGain: 0.22,
  leadWave: "sine",
  leadCutoff: 2400,
  leadGain: 0.085,
  leadDecay: 0.42,
  padGain: 0.06,
  kickGain: 0.16,
  snareGain: 0.0,
  hatGain: 0.03,
  bass: [
    36, N, N, N, N, N, N, N,
    44, N, N, N, N, N, N, N,
    41, N, N, N, N, N, N, N,
    43, N, N, N, N, N, N, N,
  ],
  arp: [
    72, N, N, 75, N, N, 79, N,
    N, N, 74, N, 72, N, N, N,
    68, N, N, 72, N, N, 77, N,
    N, N, 79, N, 74, N, 70, N,
  ],
  pad: [
    [48, 55, 58, 63], // Cm7
    [44, 51, 55, 60], // Abmaj7
    [41, 48, 53, 60], // Fm
    [43, 50, 53, 58], // Gm7
  ],
  kick: [
    0.55, 0, 0, 0, 0, 0, 0, 0,
    0.45, 0, 0, 0, 0, 0, 0, 0,
    0.55, 0, 0, 0, 0, 0, 0, 0,
    0.4, 0, 0, 0, 0, 0, 0, 0,
  ],
  snare: new Array<number>(32).fill(0),
  hat: [
    0, 0, 0.35, 0, 0, 0, 0.3, 0,
    0, 0, 0.35, 0, 0, 0, 0.3, 0,
    0, 0, 0.35, 0, 0, 0, 0.3, 0,
    0, 0, 0.35, 0, 0, 0, 0.45, 0,
  ],
};

// 1: Boot Sector — C minor synthwave pulse (122 BPM)
const GROOVE_CH1: GrooveDef = {
  id: 1,
  name: "Boot Sector",
  bpm: 122,
  bassWave: "sawtooth",
  bassCutoff: 680,
  bassGain: 0.2,
  leadWave: "square",
  leadCutoff: 1900,
  leadGain: 0.085,
  leadDecay: 0.16,
  padGain: 0.04,
  kickGain: 0.42,
  snareGain: 0.2,
  hatGain: 0.08,
  bass: [
    36, N, 36, N, 36, N, 48, N,
    39, N, 39, N, 39, N, 46, N,
    41, N, 41, N, 41, N, 48, N,
    43, N, 43, N, 46, N, 43, N,
  ],
  arp: [
    60, N, 63, N, 67, N, 70, N,
    72, N, 67, N, 63, N, 67, N,
    65, N, 68, N, 72, N, 70, N,
    67, N, 70, N, 74, N, 70, 67,
  ],
  pad: [
    [48, 55, 63], // Cm
    [51, 58, 63], // Eb
    [41, 48, 56], // Fm
    [43, 50, 58], // Gm
  ],
  kick: [
    1, 0, 0, 0, 0.9, 0, 0, 0,
    1, 0, 0, 0, 0.9, 0, 0, 0,
    1, 0, 0, 0, 0.9, 0, 0, 0,
    1, 0, 0, 0, 0.9, 0, 0.45, 0,
  ],
  snare: [
    0, 0, 0, 0, 1, 0, 0, 0,
    0, 0, 0, 0, 1, 0, 0, 0,
    0, 0, 0, 0, 1, 0, 0, 0,
    0, 0, 0, 0, 1, 0, 0, 0.35,
  ],
  hat: [
    0.4, 0, 0.7, 0, 0.4, 0, 0.7, 0,
    0.4, 0, 0.7, 0, 0.4, 0, 0.9, 0,
    0.4, 0, 0.7, 0, 0.4, 0, 0.7, 0,
    0.4, 0, 0.7, 0, 0.4, 0.3, 0.9, 0.3,
  ],
};

// 2: Mirage Protocol — F# minor eerie dotted-eighth arp (128 BPM)
const GROOVE_CH2: GrooveDef = {
  id: 2,
  name: "Mirage Protocol",
  bpm: 128,
  bassWave: "triangle",
  bassCutoff: 540,
  bassGain: 0.28,
  leadWave: "triangle",
  leadCutoff: 2800,
  leadGain: 0.115,
  leadDecay: 0.24,
  padGain: 0.055,
  kickGain: 0.34,
  snareGain: 0.14,
  hatGain: 0.095,
  bass: [
    42, N, N, 42, N, N, 45, N,
    49, N, N, 49, N, N, 47, N,
    38, N, N, 38, N, N, 42, N,
    44, N, N, 49, N, 47, 45, N,
  ],
  // Dotted-eighth spooky hypnotic arp (accenting 3-step spacing)
  arp: [
    66, N, N, 69, N, N, 73, N,
    N, 76, N, N, 73, N, N, 69,
    74, N, N, 71, N, N, 68, N,
    N, 73, N, N, 72, N, N, 68,
  ],
  pad: [
    [42, 49, 57], // F#m
    [45, 52, 57], // A
    [38, 45, 54], // D
    [49, 56, 61], // C#
  ],
  kick: [
    0.9, 0, 0, 0, 0, 0, 0.65, 0,
    0.9, 0, 0, 0, 0, 0, 0, 0,
    0.9, 0, 0, 0, 0, 0, 0.65, 0,
    0.85, 0, 0.45, 0, 0, 0, 0.5, 0,
  ],
  snare: [
    0, 0, 0, 0, 0.75, 0, 0, 0,
    0, 0, 0, 0, 0.85, 0, 0, 0.3,
    0, 0, 0, 0, 0.75, 0, 0, 0,
    0, 0, 0, 0, 0.85, 0, 0.35, 0,
  ],
  hat: [
    0.5, 0.25, 0.65, 0.3, 0.5, 0.25, 0.85, 0.25,
    0.5, 0.3, 0.65, 0.25, 0.5, 0.35, 0.65, 0.3,
    0.5, 0.25, 0.65, 0.3, 0.5, 0.25, 0.85, 0.25,
    0.5, 0.3, 0.7, 0.35, 0.5, 0.4, 0.9, 0.35,
  ],
};

// 3: Grinder Foundry — D minor industrial saw bass & offbeat snare (134 BPM)
const GROOVE_CH3: GrooveDef = {
  id: 3,
  name: "Grinder Foundry",
  bpm: 134,
  bassWave: "sawtooth",
  bassCutoff: 960,
  bassGain: 0.23,
  leadWave: "sawtooth",
  leadCutoff: 1550,
  leadGain: 0.08,
  leadDecay: 0.11,
  padGain: 0.03,
  kickGain: 0.48,
  snareGain: 0.28,
  hatGain: 0.105,
  bass: [
    38, 38, N, 38, 41, N, 38, N,
    43, 43, N, 41, 38, N, 37, N,
    38, 38, N, 38, 45, N, 43, N,
    41, N, 40, N, 37, N, 38, N,
  ],
  arp: [
    62, N, N, 65, N, 62, N, 69,
    N, N, 67, N, 65, N, 61, N,
    62, N, N, 69, N, 67, N, 70,
    N, N, 69, N, 65, 64, 61, N,
  ],
  pad: [
    [38, 45, 50], // D5
    [43, 50, 55], // G5
    [41, 48, 53], // F5
    [37, 44, 49], // C#5 tension
  ],
  kick: [
    1, 0, 0, 0.65, 0, 0, 0.85, 0,
    1, 0, 0, 0, 0, 0.55, 0, 0,
    1, 0, 0, 0.65, 0, 0, 0.85, 0,
    1, 0, 0.55, 0, 0.85, 0, 0, 0,
  ],
  snare: [
    0, 0, 0.55, 0, 1, 0, 0, 0,
    0, 0, 0.6, 0, 1, 0, 0, 0.45,
    0, 0, 0.55, 0, 1, 0, 0, 0,
    0, 0, 0.6, 0, 1, 0, 0.65, 0,
  ],
  hat: [
    0.55, 0, 0.85, 0.3, 0.55, 0, 0.7, 0.3,
    0.55, 0, 0.85, 0.3, 0.55, 0, 0.9, 0.35,
    0.55, 0, 0.85, 0.3, 0.55, 0, 0.7, 0.3,
    0.55, 0.35, 0.85, 0.35, 0.6, 0.4, 0.95, 0.4,
  ],
};

// 4: Pulse Spire — A minor soaring energetic arpeggio + 4-on-the-floor (140 BPM)
const GROOVE_CH4: GrooveDef = {
  id: 4,
  name: "Pulse Spire",
  bpm: 140,
  bassWave: "sawtooth",
  bassCutoff: 880,
  bassGain: 0.21,
  leadWave: "square",
  leadCutoff: 2600,
  leadGain: 0.095,
  leadDecay: 0.14,
  padGain: 0.045,
  kickGain: 0.48,
  snareGain: 0.22,
  hatGain: 0.095,
  bass: [
    45, N, 57, N, 45, N, 57, N,
    41, N, 53, N, 41, N, 53, N,
    43, N, 55, N, 43, N, 55, N,
    40, N, 52, N, 40, N, 52, 55,
  ],
  arp: [
    69, 72, 76, 81, 76, 72, 69, 76,
    65, 69, 72, 77, 72, 69, 65, 72,
    67, 71, 74, 79, 74, 71, 67, 74,
    64, 68, 71, 76, 79, 76, 71, 68,
  ],
  pad: [
    [45, 52, 60], // Am
    [41, 48, 57], // F
    [43, 50, 59], // G
    [40, 47, 56], // E
  ],
  kick: [
    1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0.65, 0,
  ],
  snare: [
    0, 0, 0, 0, 0.9, 0, 0, 0,
    0, 0, 0, 0, 0.9, 0, 0, 0,
    0, 0, 0, 0, 0.9, 0, 0, 0,
    0, 0, 0, 0, 1, 0, 0, 0.5,
  ],
  hat: [
    0.35, 0, 0.9, 0, 0.35, 0, 0.9, 0,
    0.35, 0, 0.9, 0, 0.35, 0, 0.9, 0.3,
    0.35, 0, 0.9, 0, 0.35, 0, 0.9, 0,
    0.35, 0, 0.9, 0.35, 0.4, 0.35, 0.95, 0.4,
  ],
};

// 5: Kernel Panic — E minor frantic boss-rush double-time (150 BPM)
const GROOVE_CH5: GrooveDef = {
  id: 5,
  name: "Kernel Panic",
  bpm: 150,
  bassWave: "sawtooth",
  bassCutoff: 1200,
  bassGain: 0.24,
  leadWave: "square",
  leadCutoff: 3000,
  leadGain: 0.1,
  leadDecay: 0.1,
  padGain: 0.035,
  kickGain: 0.5,
  snareGain: 0.28,
  hatGain: 0.11,
  bass: [
    40, 40, 52, 40, 40, 40, 52, 40,
    43, 43, 55, 43, 42, 42, 54, 42,
    36, 36, 48, 36, 38, 38, 50, 38,
    47, 47, 59, 47, 46, 47, 52, 51,
  ],
  arp: [
    76, 79, 83, 79, 76, 74, 76, 83,
    84, 83, 79, 78, 79, 76, 74, 71,
    72, 76, 79, 76, 74, 78, 81, 78,
    83, 79, 78, 75, 76, 79, 83, 88,
  ],
  pad: [
    [40, 47, 55], // Em
    [43, 50, 57], // G/F# drive
    [36, 43, 52], // C
    [47, 54, 63], // B
  ],
  kick: [
    1, 0, 0.7, 0, 1, 0, 0.7, 0,
    1, 0, 0.7, 0, 1, 0, 0.8, 0.45,
    1, 0, 0.7, 0, 1, 0, 0.7, 0,
    1, 0, 0.75, 0, 1, 0.6, 0.85, 0.5,
  ],
  snare: [
    0, 0, 0, 0, 1, 0, 0, 0.35,
    0, 0, 0, 0, 1, 0, 0.4, 0,
    0, 0, 0, 0, 1, 0, 0, 0.35,
    0, 0, 0.5, 0, 1, 0, 0.65, 0.5,
  ],
  hat: [
    0.55, 0.35, 0.85, 0.35, 0.55, 0.35, 0.85, 0.35,
    0.55, 0.35, 0.9, 0.35, 0.55, 0.35, 0.9, 0.4,
    0.55, 0.35, 0.85, 0.35, 0.55, 0.35, 0.85, 0.35,
    0.55, 0.4, 0.9, 0.4, 0.65, 0.45, 0.95, 0.5,
  ],
};

const GROOVES: Record<number, GrooveDef> = {
  0: GROOVE_MENU,
  1: GROOVE_CH1,
  2: GROOVE_CH2,
  3: GROOVE_CH3,
  4: GROOVE_CH4,
  5: GROOVE_CH5,
};

function normalizeChapter(chapterId: number): number {
  if (!Number.isFinite(chapterId)) return 0;
  const id = Math.round(chapterId);
  if (id <= 0) return 0;
  // Chapters 1-20 (5 rooms each): each pair reuses one of the 5 synthwave grooves.
  return ((Math.floor((id - 1) / 2)) % 5) + 1;
}

class MusicEngine {
  private timerId: number | null = null;
  private isPlaying = false;
  private currentChapter = 0;
  private stepIndex = 0;
  private nextNoteTime = 0;
  private tempoMult = 1.0; // 1.0 .. 1.08 based on deathCount
  private paused = false;

  private duckGain: GainNode | null = null;
  private pauseFilter: BiquadFilterNode | null = null;
  private connectedCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureOutput(): { ctx: AudioContext; out: AudioNode } | null {
    const ctx = Sound.getContext();
    const musicBus = Sound.getMusicBus();
    if (!ctx || !musicBus) return null;

    if (this.connectedCtx !== ctx || !this.duckGain || !this.pauseFilter) {
      try {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = this.paused ? 850 : 14000;
        filter.Q.value = 0.7;

        const duck = ctx.createGain();
        duck.gain.value = this.paused ? 0.24 : 1.0;

        filter.connect(duck);
        duck.connect(musicBus);

        this.pauseFilter = filter;
        this.duckGain = duck;
        this.connectedCtx = ctx;
        this.noiseBuffer = this.buildNoiseBuffer(ctx);
      } catch {
        return null;
      }
    }

    return { ctx, out: this.pauseFilter };
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ensureScheduler(): void {
    if (this.timerId !== null || typeof window === "undefined") return;
    this.timerId = window.setInterval(() => {
      this.schedulerTick();
    }, TICK_MS);
  }

  private schedulerTick(): void {
    if (!this.isPlaying) return;
    const output = this.ensureOutput();
    if (!output) return;
    const { ctx, out } = output;

    // Wait cleanly until AudioContext is unlocked & running
    if (ctx.state !== "running") {
      this.nextNoteTime = 0;
      return;
    }

    const groove = GROOVES[this.currentChapter] ?? GROOVE_MENU;
    const effectiveBpm = groove.bpm * this.tempoMult;
    const stepDur = 60 / effectiveBpm / 4; // 16th-note duration

    if (this.nextNoteTime < ctx.currentTime - 0.1 || this.nextNoteTime === 0) {
      this.nextNoteTime = ctx.currentTime + 0.04;
    }

    while (this.nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
      this.scheduleStep(ctx, out, groove, this.stepIndex, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % STEPS_PER_LOOP;
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    out: AudioNode,
    groove: GrooveDef,
    step: number,
    time: number,
    stepDur: number
  ): void {
    // 1. Pad chords every 8 steps (half notes)
    if (step % 8 === 0 && groove.padGain > 0) {
      const chordIdx = Math.floor(step / 8) % groove.pad.length;
      const chord = groove.pad[chordIdx];
      if (chord) {
        this.triggerPad(ctx, out, chord, time, stepDur * 8.2, groove.padGain);
      }
    }

    // 2. Bassline
    const bassMidi = groove.bass[step] ?? N;
    if (bassMidi !== N) {
      const dur = groove.id === 0 ? stepDur * 7.2 : stepDur * 1.45;
      this.triggerBass(
        ctx,
        out,
        midiToFreq(bassMidi),
        time,
        dur,
        groove.bassWave,
        groove.bassCutoff,
        groove.bassGain
      );
    }

    // 3. Arp / Lead
    const arpMidi = groove.arp[step] ?? N;
    if (arpMidi !== N) {
      this.triggerLead(
        ctx,
        out,
        midiToFreq(arpMidi),
        time,
        groove.leadDecay,
        groove.leadWave,
        groove.leadCutoff,
        groove.leadGain
      );
    }

    // 4. Drums
    const kickVel = groove.kick[step] ?? 0;
    if (kickVel > 0 && groove.kickGain > 0) {
      this.triggerKick(ctx, out, time, groove.kickGain * kickVel);
    }

    const snareVel = groove.snare[step] ?? 0;
    if (snareVel > 0 && groove.snareGain > 0) {
      this.triggerSnare(ctx, out, time, groove.snareGain * snareVel, groove.id === 3);
    }

    const hatVel = groove.hat[step] ?? 0;
    if (hatVel > 0 && groove.hatGain > 0) {
      const open = hatVel > 0.82;
      this.triggerHat(ctx, out, time, groove.hatGain * hatVel, open);
    }
  }

  private triggerPad(
    ctx: AudioContext,
    out: AudioNode,
    notes: number[],
    time: number,
    dur: number,
    amp: number
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(920, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amp, time + Math.min(0.18, dur * 0.25));
    gain.gain.setValueAtTime(amp * 0.85, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    filter.connect(gain);
    gain.connect(out);

    notes.forEach((midi, i) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.detune.setValueAtTime((i - 1) * 4.5, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    });
  }

  private triggerBass(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    time: number,
    dur: number,
    wave: OscillatorType,
    cutoff: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = "lowpass";
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(cutoff * 1.45, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.45), time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amp, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerLead(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    time: number,
    decay: number,
    wave: OscillatorType,
    cutoff: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = "lowpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(300, cutoff * 0.35), time + decay);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amp, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    osc.start(time);
    osc.stop(time + decay + 0.02);
  }

  private triggerKick(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    amp: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(gain);
    gain.connect(out);

    osc.start(time);
    osc.stop(time + 0.17);
  }

  private triggerSnare(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    amp: number,
    industrial: boolean
  ): void {
    if (!this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = industrial ? "bandpass" : "highpass";
    filter.frequency.setValueAtTime(industrial ? 1350 : 1200, time);
    filter.Q.value = industrial ? 1.5 : 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (industrial ? 0.11 : 0.095));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    noise.start(time, Math.random() * 0.2, 0.13);

    // Body snap
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(industrial ? 210 : 185, time);
    body.frequency.exponentialRampToValueAtTime(85, time + 0.055);
    bGain.gain.setValueAtTime(amp * 0.5, time);
    bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
    body.connect(bGain);
    bGain.connect(out);
    body.start(time);
    body.stop(time + 0.07);
  }

  private triggerHat(
    ctx: AudioContext,
    out: AudioNode,
    time: number,
    amp: number,
    open: boolean
  ): void {
    if (!this.noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(open ? 5600 : 7200, time);

    const dur = open ? 0.11 : 0.036;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(out);

    noise.start(time, Math.random() * 0.2, dur + 0.01);
  }

  /** Start playing a chapter groove (0 = menu, 1..5 = chapters). Idempotent if already on that chapter. */
  start(chapterId: number): void {
    const normalized = normalizeChapter(chapterId);
    if (this.isPlaying && this.currentChapter === normalized && this.timerId !== null) {
      return;
    }

    this.currentChapter = normalized;
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.isPlaying = true;
    this.ensureOutput();
    this.ensureScheduler();
  }

  /** Switch to another chapter's groove cleanly on the downbeat */
  setChapter(chapterId: number): void {
    const normalized = normalizeChapter(chapterId);
    if (!this.isPlaying) {
      this.start(normalized);
      return;
    }
    if (this.currentChapter === normalized) return;

    this.currentChapter = normalized;
    this.stepIndex = 0;
    const output = this.ensureOutput();
    if (output && output.ctx.state === "running") {
      this.nextNoteTime = output.ctx.currentTime + 0.03;
    } else {
      this.nextNoteTime = 0;
    }
  }

  /** Subtly nudge tempo up by up to +8% as room deaths climb (reset with 0) */
  setTension(deathCount: number): void {
    if (!Number.isFinite(deathCount) || deathCount <= 0) {
      this.tempoMult = 1.0;
      return;
    }
    const boost = Math.min(0.08, deathCount * 0.004);
    this.tempoMult = 1.0 + boost;
  }

  /** Smoothly duck volume & soften filter when paused instead of abruptly killing audio */
  setPaused(paused: boolean): void {
    this.paused = Boolean(paused);
    const ctx = this.connectedCtx;
    if (!ctx || !this.duckGain || !this.pauseFilter) return;

    const targetGain = this.paused ? 0.24 : 1.0;
    const targetCutoff = this.paused ? 850 : 14000;
    if (ctx.state === "running") {
      const now = ctx.currentTime;
      this.duckGain.gain.setTargetAtTime(targetGain, now, 0.06);
      this.pauseFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
    } else {
      this.duckGain.gain.value = targetGain;
      this.pauseFilter.frequency.value = targetCutoff;
    }
  }

  /** Stop the sequencer timer cleanly */
  stop(): void {
    this.isPlaying = false;
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    if (this.timerId !== null && typeof window !== "undefined") {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const Music = new MusicEngine();
