// 100% offline, seamless study audio engine (Web Audio API):
// - Brown Noise: infinite real-time AudioWorklet leaky-integrated stereo noise
//   (with dual coprime-length equal-power crossfaded buffer fallback)
// - Soft Rain: infinite stereo pink noise + gentle organic swell + soft droplets
// - Lo-Fi: continuous vinyl bed + clock-locked lookahead generative Rhodes & soft beat

export type AmbientTrack = "off" | "brown" | "lofi" | "rain";

export interface AmbientOption {
  id: AmbientTrack;
  label: string;
  subtitle: string;
}

export const AMBIENT_OPTIONS: AmbientOption[] = [
  { id: "off", label: "Off", subtitle: "Silence" },
  { id: "brown", label: "Brown Noise", subtitle: "Deep warm focus hum" },
  { id: "lofi", label: "Lo-Fi", subtitle: "Warm Rhodes & soft beat" },
  { id: "rain", label: "Soft Rain", subtitle: "Gentle steady rain" },
];

type NoiseMode = "brown" | "rain" | "vinyl";

export interface LoFiNoteEvent {
  freq: number;
  beatOffset: number;
  durationBeats: number;
  velocity: number;
}

export interface LoFiPercEvent {
  beatOffset: number;
  velocity: number;
}

export interface LoFiBarPlan {
  progressionIndex: number;
  barInProgression: number;
  chord: number[];
  strumSec: number;
  reverseStrum: boolean;
  melodyNotes: LoFiNoteEvent[];
  kicks: LoFiPercEvent[];
  snares: LoFiPercEvent[];
  hats: LoFiPercEvent[];
}

/**
 * Wraps `raw` (length >= loopLength + fadeLength) into a seamlessly looping
 * buffer of length `loopLength` using equal-power (sin / cos) overlap-add:
 * - Wrap boundary: `out[loopLength - 1]` -> `out[0]` equals `raw[loopLength - 1]` -> `raw[loopLength]`
 *   (strictly consecutive samples from the continuous generator: zero click).
 * - Crossfade zone: `sin^2 + cos^2 = 1` preserves constant RMS power (zero -3 dB dip).
 */
export function createEqualPowerSeamlessLoop(
  raw: Float32Array,
  loopLength: number,
  fadeLength: number
): Float32Array {
  const safeLoop = Math.max(1, Math.floor(loopLength));
  const safeFade = Math.max(
    0,
    Math.min(Math.floor(fadeLength), Math.floor(safeLoop / 2), raw.length - safeLoop)
  );
  const out = new Float32Array(safeLoop);

  for (let i = 0; i < safeFade; i++) {
    const t = i / safeFade;
    const angle = t * (Math.PI / 2);
    const fadeIn = Math.sin(angle);
    const fadeOut = Math.cos(angle);
    out[i] = raw[i] * fadeIn + raw[safeLoop + i] * fadeOut;
  }

  for (let i = safeFade; i < safeLoop; i++) {
    out[i] = raw[i];
  }

  return out;
}

/**
 * Pure lookahead clock math ("A Tale of Two Clocks") so Lo-Fi scheduling stays
 * locked to AudioContext.currentTime with zero drift, and recovers gracefully
 * after laptop sleep or background throttling without bursting missed bars.
 */
export function computeNextScheduleTimes(
  currentTime: number,
  nextBarTime: number,
  barSec: number,
  lookaheadSec: number
): { scheduled: number[]; nextBarTime: number } {
  let cursor = nextBarTime;
  // If audio clock jumped forward (e.g. system sleep), re-anchor cleanly instead of bursting.
  if (cursor < currentTime - 0.15) {
    cursor = currentTime + 0.06;
  }

  const scheduled: number[] = [];
  const horizon = currentTime + lookaheadSec;
  while (cursor < horizon) {
    scheduled.push(cursor);
    cursor += barSec;
  }

  return { scheduled, nextBarTime: cursor };
}

// Three complementary jazz-hop 4-bar progressions in C major / A minor (72 BPM).
// Rotating across progressions avoids the obvious 13-second repetition loop.
const LOFI_PROGRESSIONS: number[][][] = [
  // A: Warm classic home base (Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
  [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [164.81, 196.0, 246.94, 293.66, 392.0],
    [146.83, 174.61, 220.0, 261.63, 329.63],
    [130.81, 196.0, 246.94, 293.66, 329.63],
  ],
  // B: Gentle lift (Fmaj9 -> G13 -> Em9 -> Am9)
  [
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [196.0, 246.94, 293.66, 349.23, 440.0],
    [164.81, 196.0, 246.94, 293.66, 369.99],
    [110.0, 196.0, 246.94, 261.63, 329.63],
  ],
  // C: Soft turnaround (Dm9 -> G9sus4 -> Cmaj9 -> Am11)
  [
    [146.83, 220.0, 261.63, 329.63, 349.23],
    [196.0, 261.63, 293.66, 349.23, 440.0],
    [130.81, 164.81, 246.94, 293.66, 392.0],
    [110.0, 164.81, 196.0, 261.63, 293.66],
  ],
];

// 16-bar macro cycle: A -> B -> A -> C
const PROGRESSION_ORDER = [0, 1, 0, 2];

// Calm C major pentatonic upper register for occasional sparse Rhodes touches
const PENTATONIC_HIGH = [523.25, 587.33, 659.25, 783.99, 880.0];

export function nextLoFiBarPlan(
  barIndex: number,
  rng: () => number = Math.random
): LoFiBarPlan {
  const safeBar = Math.max(0, Math.floor(barIndex));
  const phraseIdx = Math.floor(safeBar / 4);
  const barInProgression = safeBar % 4;
  const progressionIndex =
    PROGRESSION_ORDER[phraseIdx % PROGRESSION_ORDER.length];
  const baseChord = LOFI_PROGRESSIONS[progressionIndex][barInProgression];

  // Subtle voicing variation: occasionally omit one inner/top voice or lift bass slightly
  const chord = baseChord.slice();
  if (rng() < 0.28 && chord.length >= 5) {
    // Drop the 4th voice occasionally for an airier texture
    chord.splice(3, 1);
  } else if (rng() < 0.22 && chord.length >= 5) {
    // Softly drop the top extension for a warmer low voicing
    chord.pop();
  }

  const strumSec = 0.024 + rng() * 0.018;
  const reverseStrum = barInProgression === 3 && rng() < 0.35;

  // Occasional whisper-soft pentatonic Rhodes top notes (~45% of bars)
  const melodyNotes: LoFiNoteEvent[] = [];
  if (rng() < 0.45) {
    const pick = PENTATONIC_HIGH[Math.floor(rng() * PENTATONIC_HIGH.length)];
    const beatOffset = rng() < 0.5 ? 2.5 : 3.0;
    melodyNotes.push({
      freq: pick,
      beatOffset,
      durationBeats: 1.15,
      velocity: 0.022 + rng() * 0.012,
    });
    if (rng() < 0.35) {
      const nextIdx = Math.max(
        0,
        Math.min(
          PENTATONIC_HIGH.length - 1,
          PENTATONIC_HIGH.indexOf(pick) + (rng() < 0.5 ? -1 : 1)
        )
      );
      melodyNotes.push({
        freq: PENTATONIC_HIGH[nextIdx],
        beatOffset: Math.min(3.58, beatOffset + 0.58),
        durationBeats: 0.9,
        velocity: 0.018 + rng() * 0.008,
      });
    }
  }

  // Soft muted kick groove with subtle bar-to-bar variation
  const kicks: LoFiPercEvent[] = [{ beatOffset: 0, velocity: 0.145 + rng() * 0.02 }];
  if (barInProgression % 2 === 0 || rng() < 0.72) {
    kicks.push({ beatOffset: 2.58, velocity: 0.11 + rng() * 0.025 });
  } else {
    kicks.push({ beatOffset: 2.0, velocity: 0.105 + rng() * 0.02 });
  }
  if (barInProgression === 3 && rng() < 0.45) {
    kicks.push({ beatOffset: 3.62, velocity: 0.075 + rng() * 0.02 });
  }

  // Pillowy brushed snare on beats 2 & 4 (with quiet breath on every 8th bar turnaround)
  const snares: LoFiPercEvent[] = [
    { beatOffset: 1.0, velocity: 0.068 + rng() * 0.014 },
  ];
  const isTurnaroundBreath = safeBar % 8 === 7 && rng() < 0.4;
  if (!isTurnaroundBreath) {
    snares.push({ beatOffset: 3.0, velocity: 0.064 + rng() * 0.015 });
  }
  if (barInProgression === 1 && rng() < 0.35) {
    snares.push({ beatOffset: 3.58, velocity: 0.028 + rng() * 0.01 });
  }

  // Whisper-quiet swung 8th-note brushed hats
  const hats: LoFiPercEvent[] = [];
  for (let beat = 0; beat < 4; beat++) {
    if (rng() < 0.85) {
      hats.push({ beatOffset: beat, velocity: 0.016 + rng() * 0.008 });
    }
    if (rng() < 0.78) {
      // Classic gentle lo-fi swing (~58% off-beat)
      hats.push({ beatOffset: beat + 0.58, velocity: 0.011 + rng() * 0.006 });
    }
  }

  return {
    progressionIndex,
    barInProgression,
    chord,
    strumSec,
    reverseStrum,
    melodyNotes,
    kicks,
    snares,
    hats,
  };
}

// Inline AudioWorkletProcessor: runs on the dedicated audio rendering thread,
// generating mathematically endless zero-loop stereo Brown Noise, Soft Rain, and Vinyl bed.
const WORKLET_PROCESSOR_CODE = `
class LockInAmbientNoiseProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.mode = opts.mode || "brown";
    this.alive = true;
    this.sampleCount = 0;

    this.port.onmessage = (event) => {
      if (event && event.data === "stop") {
        this.alive = false;
      }
    };

    // Per-channel Brown noise state
    this.brown = [0, 0];
    this.brownShared = 0;

    // Per-channel Paul Kellet pink noise state
    this.pink = [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0]
    ];
    this.pinkShared = [0, 0, 0, 0, 0, 0, 0];

    // Soft rain droplet resonance state per channel
    this.dropEnv = [0, 0];
    this.dropPhase = [0, 0];
    this.dropFreq = [900, 1100];

    // Vinyl warm crackle envelope
    this.popEnv = [0, 0];
    this.vinylLp = [0, 0];
  }

  nextPink(state, white) {
    state[0] = 0.99886 * state[0] + white * 0.0555179;
    state[1] = 0.99332 * state[1] + white * 0.0750759;
    state[2] = 0.96900 * state[2] + white * 0.1538520;
    state[3] = 0.86650 * state[3] + white * 0.3104856;
    state[4] = 0.55000 * state[4] + white * 0.5329522;
    state[5] = -0.7616 * state[5] - white * 0.0168980;
    const out = state[0] + state[1] + state[2] + state[3] + state[4] + state[5] + state[6] + white * 0.5362;
    state[6] = white * 0.115926;
    return out * 0.05;
  }

  process(_inputs, outputs) {
    if (!this.alive) return false;
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const frames = output[0].length;
    const chCount = Math.min(2, output.length);
    const sr = sampleRate || 44100;

    if (this.mode === "brown") {
      for (let i = 0; i < frames; i++) {
        const wShared = Math.random() * 2 - 1;
        this.brownShared = this.brownShared * 0.9965 + wShared * 0.032;

        for (let ch = 0; ch < chCount; ch++) {
          const w = Math.random() * 2 - 1;
          this.brown[ch] = this.brown[ch] * 0.9965 + w * 0.032;
          const mixed = this.brown[ch] * 0.82 + this.brownShared * 0.18;
          // Gentle soft-clipping prevents DC drift over hours of listening
          const scaled = mixed * 2.55;
          output[ch][i] = scaled / (1 + Math.abs(scaled) * 0.35);
        }
      }
      return true;
    }

    if (this.mode === "rain") {
      const dropProb = 3.2 / sr;
      for (let i = 0; i < frames; i++) {
        this.sampleCount++;
        const tSec = this.sampleCount / sr;
        // Very slow organic swell (±9% over ~32–52s cycles) so rain breathes naturally
        const swell =
          1 +
          0.055 * Math.sin(2 * Math.PI * 0.031 * tSec) +
          0.035 * Math.sin(2 * Math.PI * 0.019 * tSec + 1.4);

        const sharedPink = this.nextPink(this.pinkShared, Math.random() * 2 - 1);

        for (let ch = 0; ch < chCount; ch++) {
          const chPink = this.nextPink(this.pink[ch], Math.random() * 2 - 1);
          let sample = (chPink * 0.78 + sharedPink * 0.22) * swell;

          // Subtle organic droplet texture (Minnaert slight upward pitch chirp, no overlap clicks)
          if (this.dropEnv[ch] < 0.002 && Math.random() < dropProb) {
            this.dropEnv[ch] = 0.025 + Math.random() * 0.038;
            this.dropFreq[ch] = 580 + Math.random() * 880;
            this.dropPhase[ch] = 0;
          }
          if (this.dropEnv[ch] > 0.0005) {
            this.dropFreq[ch] *= 1.00035;
            this.dropPhase[ch] += (2 * Math.PI * this.dropFreq[ch]) / sr;
            sample += Math.sin(this.dropPhase[ch]) * this.dropEnv[ch];
            this.dropEnv[ch] *= 0.992;
          }

          output[ch][i] = sample;
        }
      }
      return true;
    }

    // "vinyl": gentle continuous hiss + rare non-repeating soft dust crackles
    const popProb = 6.5 / sr;
    for (let i = 0; i < frames; i++) {
      for (let ch = 0; ch < chCount; ch++) {
        const w = Math.random() * 2 - 1;
        this.vinylLp[ch] = this.vinylLp[ch] * 0.82 + w * 0.18;
        let sample = this.vinylLp[ch] * 0.022;

        if (Math.random() < popProb) {
          const sign = Math.random() < 0.5 ? -1 : 1;
          this.popEnv[ch] = sign * (0.08 + Math.random() * 0.18);
        }
        if (Math.abs(this.popEnv[ch]) > 0.0008) {
          sample += this.popEnv[ch];
          this.popEnv[ch] *= 0.76;
        }

        output[ch][i] = sample;
      }
    }
    return true;
  }
}

registerProcessor("lockin-ambient-noise", LockInAmbientNoiseProcessor);
`;

interface TrackSession {
  trackGain: GainNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  intervals: ReturnType<typeof setInterval>[];
  stopped: boolean;
}

function generateBrownRaw(length: number, warmup: number): Float32Array {
  const raw = new Float32Array(length);
  let state = 0;
  for (let i = 0; i < warmup; i++) {
    state = state * 0.9965 + (Math.random() * 2 - 1) * 0.032;
  }
  for (let i = 0; i < length; i++) {
    state = state * 0.9965 + (Math.random() * 2 - 1) * 0.032;
    const scaled = state * 2.55;
    raw[i] = scaled / (1 + Math.abs(scaled) * 0.35);
  }
  return raw;
}

function generatePinkRaw(length: number, warmup: number): Float32Array {
  const raw = new Float32Array(length);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;

  const step = () => {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
    b6 = white * 0.115926;
    return out;
  };

  for (let i = 0; i < warmup; i++) step();
  for (let i = 0; i < length; i++) raw[i] = step();
  return raw;
}

function generateVinylRaw(length: number): Float32Array {
  const raw = new Float32Array(length);
  let lp = 0;
  let pop = 0;
  for (let i = 0; i < length; i++) {
    lp = lp * 0.82 + (Math.random() * 2 - 1) * 0.18;
    let s = lp * 0.022;
    if (Math.random() < 0.00015) {
      pop = (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.16);
    }
    if (Math.abs(pop) > 0.0008) {
      s += pop;
      pop *= 0.76;
    }
    raw[i] = s;
  }
  return raw;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSession: TrackSession | null = null;
  private track: AmbientTrack = "off";
  private volume = 0.45;
  private workletLoadPromise: Promise<boolean> | null = null;
  private sessionGeneration = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = Math.max(0.0001, this.volume * 0.65);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureWorklet(ctx: AudioContext): Promise<boolean> {
    if (this.workletLoadPromise) return this.workletLoadPromise;
    if (
      !ctx.audioWorklet ||
      typeof AudioWorkletNode === "undefined" ||
      typeof Blob === "undefined" ||
      typeof URL === "undefined"
    ) {
      this.workletLoadPromise = Promise.resolve(false);
      return this.workletLoadPromise;
    }

    const blob = new Blob([WORKLET_PROCESSOR_CODE], {
      type: "application/javascript",
    });
    const url = URL.createObjectURL(blob);

    this.workletLoadPromise = ctx.audioWorklet
      .addModule(url)
      .then(() => {
        URL.revokeObjectURL(url);
        return true;
      })
      .catch(() => {
        URL.revokeObjectURL(url);
        return false;
      });

    return this.workletLoadPromise;
  }

  private fadeOutAndDispose(session: TrackSession | null) {
    if (!session) return;
    session.stopped = true;
    for (const id of session.intervals) {
      clearInterval(id);
    }
    session.intervals = [];

    const ctx = this.ctx;
    if (ctx) {
      const now = ctx.currentTime;
      try {
        const gainParam = session.trackGain.gain as AudioParam & {
          cancelAndHoldAtTime?: (time: number) => AudioParam;
        };
        if (typeof gainParam.cancelAndHoldAtTime === "function") {
          gainParam.cancelAndHoldAtTime(now);
        } else {
          gainParam.cancelScheduledValues(now);
        }
        gainParam.setTargetAtTime(0.0001, now, 0.042);
      } catch {
        // Ignore if context already closed
      }
    }

    setTimeout(() => {
      for (const src of session.sources) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Already stopped
        }
      }
      for (const node of session.nodes) {
        try {
          if (
            typeof AudioWorkletNode !== "undefined" &&
            node instanceof AudioWorkletNode
          ) {
            node.port.postMessage("stop");
          }
          node.disconnect();
        } catch {
          // Ignore
        }
      }
      try {
        session.trackGain.disconnect();
      } catch {
        // Ignore
      }
      session.sources = [];
      session.nodes = [];
    }, 260);
  }

  public setVolume(percent: number) {
    this.volume = Math.max(0, Math.min(100, percent)) / 100;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.65),
        now,
        0.06
      );
    }
  }

  public setTrack(next: AmbientTrack) {
    if (next === this.track) return;
    this.track = next;
    const gen = ++this.sessionGeneration;

    this.fadeOutAndDispose(this.activeSession);
    this.activeSession = null;

    if (next === "off") return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    void this.startTrackAsync(ctx, this.masterGain, next, gen);
  }

  public stop() {
    this.setTrack("off");
  }

  private async startTrackAsync(
    ctx: AudioContext,
    master: GainNode,
    next: Exclude<AmbientTrack, "off">,
    gen: number
  ) {
    const useWorklet = await this.ensureWorklet(ctx);
    // Bail out if user switched tracks or stopped while worklet was loading
    if (gen !== this.sessionGeneration || this.track !== next) return;

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const trackGain = ctx.createGain();
    const now = ctx.currentTime;
    trackGain.gain.setValueAtTime(0.0001, now);
    trackGain.gain.linearRampToValueAtTime(1.0, now + 0.38);
    trackGain.connect(master);

    const session: TrackSession = {
      trackGain,
      nodes: [],
      sources: [],
      intervals: [],
      stopped: false,
    };
    this.activeSession = session;

    if (next === "brown") {
      this.buildBrownNoise(ctx, session, useWorklet);
    } else if (next === "rain") {
      this.buildSoftRain(ctx, session, useWorklet);
    } else if (next === "lofi") {
      this.buildLoFi(ctx, session, useWorklet);
    }
  }

  private attachContinuousNoise(
    ctx: AudioContext,
    session: TrackSession,
    mode: NoiseMode,
    dest: AudioNode,
    useWorklet: boolean
  ) {
    if (useWorklet) {
      try {
        const worklet = new AudioWorkletNode(ctx, "lockin-ambient-noise", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { mode },
        });
        worklet.connect(dest);
        session.nodes.push(worklet);
        return;
      } catch {
        // Fall through to seamless equal-power dual-loop fallback
      }
    }

    // Fallback: two coprime-length buffers (19s & 23s -> 437s combined cycle)
    // each wrapped with exact equal-power sin/cos overlap-add (zero seam, zero dip).
    const durations = [19, 23];
    const fadeSec = 2;
    const layerGain = ctx.createGain();
    layerGain.gain.value = Math.SQRT1_2; // -3 dB per uncorrelated layer => unity sum
    layerGain.connect(dest);
    session.nodes.push(layerGain);

    for (const dur of durations) {
      const loopLen = Math.floor(ctx.sampleRate * dur);
      const fadeLen = Math.floor(ctx.sampleRate * fadeSec);
      const totalLen = loopLen + fadeLen;
      const warmup = ctx.sampleRate;
      const buf = ctx.createBuffer(2, loopLen, ctx.sampleRate);

      const sharedRaw =
        mode === "brown"
          ? generateBrownRaw(totalLen, warmup)
          : mode === "rain"
            ? generatePinkRaw(totalLen, warmup)
            : null;
      const centerWeight = mode === "brown" ? 0.18 : mode === "rain" ? 0.22 : 0;

      for (let ch = 0; ch < 2; ch++) {
        const raw =
          mode === "brown"
            ? generateBrownRaw(totalLen, warmup)
            : mode === "rain"
              ? generatePinkRaw(totalLen, warmup)
              : generateVinylRaw(totalLen);
        if (sharedRaw && centerWeight > 0) {
          const sideWeight = 1 - centerWeight;
          for (let i = 0; i < totalLen; i++) {
            raw[i] = raw[i] * sideWeight + sharedRaw[i] * centerWeight;
          }
        }
        buf
          .getChannelData(ch)
          .set(createEqualPowerSeamlessLoop(raw, loopLen, fadeLen));
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(layerGain);
      src.start();
      session.sources.push(src);
    }
  }

  private buildBrownNoise(
    ctx: AudioContext,
    session: TrackSession,
    useWorklet: boolean
  ) {
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 38;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 365;
    lp.Q.value = 0.65;

    // Imperceptibly slow filter warmth drift (~28s period) so the bed feels alive
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = 0.036;
    lfoGain.gain.value = 32;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.value = 0.78;

    hp.connect(lp);
    lp.connect(gain);
    gain.connect(session.trackGain);

    this.attachContinuousNoise(ctx, session, "brown", hp, useWorklet);

    session.sources.push(lfo);
    session.nodes.push(hp, lp, lfoGain, gain);
  }

  private buildSoftRain(
    ctx: AudioContext,
    session: TrackSession,
    useWorklet: boolean
  ) {
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 210;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1750;
    lp.Q.value = 0.55;

    // Subtle slow brightness swell mimicking soft wind through rain (~34s period)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = 0.029;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.value = 0.92;

    hp.connect(lp);
    lp.connect(gain);
    gain.connect(session.trackGain);

    this.attachContinuousNoise(ctx, session, "rain", hp, useWorklet);

    session.sources.push(lfo);
    session.nodes.push(hp, lp, lfoGain, gain);
  }

  private buildLoFi(
    ctx: AudioContext,
    session: TrackSession,
    useWorklet: boolean
  ) {
    // 1. Seamless, non-repeating warm vinyl crackle bed
    const vinylFilter = ctx.createBiquadFilter();
    vinylFilter.type = "bandpass";
    vinylFilter.frequency.value = 1350;
    vinylFilter.Q.value = 0.65;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0.34;

    vinylFilter.connect(vinylGain);
    vinylGain.connect(session.trackGain);
    this.attachContinuousNoise(ctx, session, "vinyl", vinylFilter, useWorklet);
    session.nodes.push(vinylFilter, vinylGain);

    // 2. Shared warm Lo-Fi music bus (lowpass + tidy sub-bass highpass + gentle filter warmth)
    const busHp = ctx.createBiquadFilter();
    busHp.type = "highpass";
    busHp.frequency.value = 36;

    const musicBus = ctx.createBiquadFilter();
    musicBus.type = "lowpass";
    musicBus.frequency.value = 1120;
    musicBus.Q.value = 0.52;

    const filterLfo = ctx.createOscillator();
    const filterLfoGain = ctx.createGain();
    filterLfo.type = "sine";
    filterLfo.frequency.value = 0.08;
    filterLfoGain.gain.value = 120;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(musicBus.frequency);
    filterLfo.start();

    busHp.connect(musicBus);
    musicBus.connect(session.trackGain);
    session.sources.push(filterLfo);
    session.nodes.push(busHp, musicBus, filterLfoGain);

    // 3. Pre-generated reusable brush noise buffers (zero per-hit allocation)
    const snareLen = Math.floor(ctx.sampleRate * 0.14);
    const snareBuf = ctx.createBuffer(1, snareLen, ctx.sampleRate);
    const sd = snareBuf.getChannelData(0);
    for (let i = 0; i < snareLen; i++) {
      sd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snareLen * 0.28));
    }

    const hatLen = Math.floor(ctx.sampleRate * 0.045);
    const hatBuf = ctx.createBuffer(1, hatLen, ctx.sampleRate);
    const hd = hatBuf.getChannelData(0);
    for (let i = 0; i < hatLen; i++) {
      hd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (hatLen * 0.22));
    }

    const hatFilter = ctx.createBiquadFilter();
    hatFilter.type = "highpass";
    hatFilter.frequency.value = 3200;
    hatFilter.connect(busHp);
    session.nodes.push(hatFilter);

    const beatSec = 60 / 72; // Relaxed 72 BPM
    const barSec = beatSec * 4;
    let barIndex = 0;
    let nextBarTime = ctx.currentTime + 0.06;

    const scheduleBarAt = (start: number) => {
      if (session.stopped) return;
      const plan = nextLoFiBarPlan(barIndex++);

      // Warm staggered Rhodes chord with subtle tape detune & velocity humanization
      const orderedChord = plan.reverseStrum
        ? plan.chord.slice().reverse()
        : plan.chord;

      orderedChord.forEach((freq, idx) => {
        const t = start + idx * plan.strumSec;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = "triangle";
        osc2.type = "sine";
        // Gentle warm tape detune (varies slightly per note)
        const drift = 1.0018 + (idx % 2) * 0.0009;
        osc.frequency.setValueAtTime(freq, t);
        osc2.frequency.setValueAtTime(freq * drift, t);

        const noteDur = beatSec * 3.92;
        const peak = 0.044 + (idx === 0 ? 0.008 : 0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.045);
        g.gain.exponentialRampToValueAtTime(peak * 0.34, t + noteDur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t + noteDur);

        osc.connect(g);
        osc2.connect(g);
        g.connect(busHp);

        osc.onended = () => {
          osc.disconnect();
          osc2.disconnect();
          g.disconnect();
        };

        osc.start(t);
        osc2.start(t);
        osc.stop(t + noteDur + 0.05);
        osc2.stop(t + noteDur + 0.05);
      });

      // Occasional whisper-soft upper Rhodes motif
      for (const note of plan.melodyNotes) {
        const t = start + note.beatOffset * beatSec;
        const dur = note.durationBeats * beatSec;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq, t);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(note.velocity, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(g);
        g.connect(busHp);
        osc.onended = () => {
          osc.disconnect();
          g.disconnect();
        };

        osc.start(t);
        osc.stop(t + dur + 0.04);
      }

      // Soft muted lo-fi kick
      for (const kick of plan.kicks) {
        const t = start + kick.beatOffset * beatSec;
        const k = ctx.createOscillator();
        const kg = ctx.createGain();
        k.type = "sine";
        k.frequency.setValueAtTime(110, t);
        k.frequency.exponentialRampToValueAtTime(40, t + 0.14);

        kg.gain.setValueAtTime(0.0001, t);
        kg.gain.linearRampToValueAtTime(kick.velocity, t + 0.009);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

        k.connect(kg);
        kg.connect(busHp);
        k.onended = () => {
          k.disconnect();
          kg.disconnect();
        };
        k.start(t);
        k.stop(t + 0.24);
      }

      // Pillowy brushed snare
      for (const snare of plan.snares) {
        const t = start + snare.beatOffset * beatSec;
        const sSrc = ctx.createBufferSource();
        sSrc.buffer = snareBuf;

        const sg = ctx.createGain();
        sg.gain.setValueAtTime(snare.velocity, t);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

        sSrc.connect(sg);
        sg.connect(busHp);
        sSrc.onended = () => {
          sSrc.disconnect();
          sg.disconnect();
        };
        sSrc.start(t);
      }

      // Whisper-quiet swung hi-hat
      for (const hat of plan.hats) {
        const t = start + hat.beatOffset * beatSec;
        const hSrc = ctx.createBufferSource();
        hSrc.buffer = hatBuf;

        const hg = ctx.createGain();
        hg.gain.setValueAtTime(hat.velocity, t);
        hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

        hSrc.connect(hg);
        hg.connect(hatFilter);
        hSrc.onended = () => {
          hSrc.disconnect();
          hg.disconnect();
        };
        hSrc.start(t);
      }
    };

    const pumpScheduler = () => {
      if (session.stopped) return;
      // 1.5s lookahead survives 1000ms OS timer throttling when window is minimized
      const res = computeNextScheduleTimes(
        ctx.currentTime,
        nextBarTime,
        barSec,
        1.5
      );
      nextBarTime = res.nextBarTime;
      for (const t of res.scheduled) {
        scheduleBarAt(t);
      }
    };

    pumpScheduler();
    const timer = setInterval(pumpScheduler, 250);
    session.intervals.push(timer);
  }
}

export const ambientAudio = new AmbientAudioEngine();
