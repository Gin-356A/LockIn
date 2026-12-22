// 100% offline generative study audio engine (Web Audio API):
// - Brown Noise: warm, low-passed stereo Brownian noise
// - Lo-Fi: cozy offline Rhodes chords + subtle vinyl warmth + soft brushed beat
// - Soft Rain: gentle stereo pink-noise rain texture

export type AmbientTrack = "off" | "brown" | "lofi" | "rain";

export interface AmbientOption {
  id: AmbientTrack;
  label: string;
  subtitle: string;
}

export const AMBIENT_OPTIONS: AmbientOption[] = [
  { id: "off", label: "Off", subtitle: "Silence" },
  { id: "brown", label: "Brown Noise", subtitle: "Deep warm focus hum" },
  { id: "lofi", label: "Lo-Fi", subtitle: "Warm Rhodes & vinyl beat" },
  { id: "rain", label: "Soft Rain", subtitle: "Gentle steady rain" },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: AudioScheduledSourceNode[] = [];
  private lofiTimer: ReturnType<typeof setInterval> | null = null;
  private track: AmbientTrack = "off";
  private volume = 0.45;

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
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private teardownImmediate() {
    if (this.lofiTimer) {
      clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeSources = [];
    this.activeNodes = [];
  }

  public setVolume(percent: number) {
    this.volume = Math.max(0, Math.min(100, percent)) / 100;
    if (this.ctx && this.masterGain && this.track !== "off") {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.65),
        now,
        0.08
      );
    }
  }

  public setTrack(next: AmbientTrack) {
    if (next === this.track) return;
    this.track = next;
    this.teardownImmediate();

    if (next === "off") {
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, this.volume * 0.65),
      now + 0.45
    );

    if (next === "brown") {
      this.startBrownNoise(ctx, this.masterGain);
    } else if (next === "rain") {
      this.startSoftRain(ctx, this.masterGain);
    } else if (next === "lofi") {
      this.startLoFi(ctx, this.masterGain);
    }
  }

  public stop() {
    this.setTrack("off");
  }

  private startBrownNoise(ctx: AudioContext, dest: AudioNode) {
    const durationSec = 6;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.1;
      }
      // Seamless crossfade loop edges (first/last 0.1s)
      const fade = Math.floor(ctx.sampleRate * 0.1);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[length - fade + i] * (1 - t);
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 42;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 380;
    lp.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.value = 0.72;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    src.start();

    this.activeSources.push(src);
    this.activeNodes.push(hp, lp, gain);
  }

  private startSoftRain(ctx: AudioContext, dest: AudioNode) {
    const durationSec = 5;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
      const fade = Math.floor(ctx.sampleRate * 0.08);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = data[i] * t + data[length - fade + i] * (1 - t);
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 220;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(dest);
    src.start();

    this.activeSources.push(src);
    this.activeNodes.push(hp, lp);
  }

  private startLoFi(ctx: AudioContext, dest: AudioNode) {
    // 1. Subtle warm vinyl crackle bed
    const crackleLen = ctx.sampleRate * 4;
    const crackleBuf = ctx.createBuffer(2, crackleLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = crackleBuf.getChannelData(ch);
      for (let i = 0; i < crackleLen; i++) {
        const hiss = (Math.random() * 2 - 1) * 0.012;
        const pop = Math.random() < 0.00028 ? (Math.random() * 2 - 1) * 0.22 : 0;
        d[i] = hiss + pop;
      }
    }
    const vinylSrc = ctx.createBufferSource();
    vinylSrc.buffer = crackleBuf;
    vinylSrc.loop = true;

    const vinylFilter = ctx.createBiquadFilter();
    vinylFilter.type = "bandpass";
    vinylFilter.frequency.value = 1400;
    vinylFilter.Q.value = 0.7;

    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0.35;

    vinylSrc.connect(vinylFilter);
    vinylFilter.connect(vinylGain);
    vinylGain.connect(dest);
    vinylSrc.start();
    this.activeSources.push(vinylSrc);
    this.activeNodes.push(vinylFilter, vinylGain);

    // 2. Shared warm low-pass bus for cozy Lo-Fi Rhodes & soft drums
    const musicBus = ctx.createBiquadFilter();
    musicBus.type = "lowpass";
    musicBus.frequency.value = 1050;
    musicBus.Q.value = 0.5;
    musicBus.connect(dest);
    this.activeNodes.push(musicBus);

    // Warm jazzy 4-bar chord progression (Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
    const chords: number[][] = [
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
      [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    ];

    const beatSec = 60 / 74; // Relaxed 74 BPM
    const barMs = beatSec * 4 * 1000;
    let barIndex = 0;

    const scheduleBar = () => {
      if (this.track !== "lofi" || !this.ctx) return;
      const start = ctx.currentTime + 0.05;
      const chord = chords[barIndex % chords.length];
      barIndex++;

      // Warm staggered Rhodes chord
      chord.forEach((freq, idx) => {
        const t = start + idx * 0.032;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = "triangle";
        osc2.type = "sine";
        // Subtle warm tape detune
        osc.frequency.setValueAtTime(freq, t);
        osc2.frequency.setValueAtTime(freq * 1.0025, t);

        const noteDur = beatSec * 3.85;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.052, t + 0.045);
        g.gain.exponentialRampToValueAtTime(0.018, t + noteDur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t + noteDur);

        osc.connect(g);
        osc2.connect(g);
        g.connect(musicBus);

        osc.start(t);
        osc2.start(t);
        osc.stop(t + noteDur + 0.05);
        osc2.stop(t + noteDur + 0.05);
      });

      // Soft muted lo-fi kick on beat 1 and syncopated 2.5
      [0, beatSec * 2.5].forEach((offset) => {
        const t = start + offset;
        const k = ctx.createOscillator();
        const kg = ctx.createGain();
        k.type = "sine";
        k.frequency.setValueAtTime(115, t);
        k.frequency.exponentialRampToValueAtTime(42, t + 0.14);

        kg.gain.setValueAtTime(0.0001, t);
        kg.gain.linearRampToValueAtTime(0.16, t + 0.008);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

        k.connect(kg);
        kg.connect(musicBus);
        k.start(t);
        k.stop(t + 0.25);
      });

      // Pillowy brushed snare on beats 2 and 4
      [beatSec, beatSec * 3].forEach((offset) => {
        const t = start + offset;
        const sLen = Math.floor(ctx.sampleRate * 0.12);
        const sBuf = ctx.createBuffer(1, sLen, ctx.sampleRate);
        const sd = sBuf.getChannelData(0);
        for (let i = 0; i < sLen; i++) {
          sd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sLen * 0.3));
        }
        const sSrc = ctx.createBufferSource();
        sSrc.buffer = sBuf;

        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.075, t);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

        sSrc.connect(sg);
        sg.connect(musicBus);
        sSrc.start(t);
      });
    };

    scheduleBar();
    this.lofiTimer = setInterval(scheduleBar, barMs);
  }
}

export const ambientAudio = new AmbientAudioEngine();
