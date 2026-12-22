// Calm, offline-only Web Audio API sound presets (zero external audio files).
import type { SoundSettings, SoundTone } from "../types/models";

export interface ToneOption {
  id: SoundTone;
  label: string;
  description: string;
}

export const TONE_OPTIONS: ToneOption[] = [
  {
    id: "bell",
    label: "Warm Bell",
    description: "Peaceful 3-note harmonic chord",
  },
  {
    id: "chime",
    label: "Wind Chime",
    description: "Light airy pentatonic sparkle",
  },
  {
    id: "singing_bowl",
    label: "Singing Bowl",
    description: "Deep meditative resonant fade",
  },
  {
    id: "digital",
    label: "Soft Digital",
    description: "Clean, minimal modern pulse",
  },
  {
    id: "woodblock",
    label: "Wood Tap",
    description: "Subtle acoustic marimba knock",
  },
  {
    id: "lofi",
    label: "Lo-Fi Rhodes",
    description: "Warm mellow lo-fi piano chord",
  },
];

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function volumeScale(volume: number): number {
  return Math.max(0, Math.min(100, volume)) / 100;
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = "sine"
) {
  if (peakGain <= 0.0005) return;
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.03);
}

function playPresetComplete(
  ctx: AudioContext,
  tone: SoundTone,
  scale: number,
  isBreak: boolean
) {
  switch (tone) {
    case "bell":
      if (isBreak) {
        playTone(ctx, 392.0, 0, 0.45, 0.16 * scale, "sine"); // G4
        playTone(ctx, 523.25, 0.18, 0.7, 0.18 * scale, "sine"); // C5
      } else {
        playTone(ctx, 523.25, 0, 0.65, 0.18 * scale, "sine"); // C5
        playTone(ctx, 659.25, 0.16, 0.7, 0.16 * scale, "sine"); // E5
        playTone(ctx, 783.99, 0.32, 0.95, 0.17 * scale, "triangle"); // G5
      }
      break;

    case "chime":
      if (isBreak) {
        playTone(ctx, 659.25, 0, 0.4, 0.13 * scale, "sine"); // E5
        playTone(ctx, 987.77, 0.12, 0.55, 0.12 * scale, "sine"); // B5
      } else {
        playTone(ctx, 659.25, 0, 0.5, 0.13 * scale, "sine"); // E5
        playTone(ctx, 830.61, 0.1, 0.55, 0.12 * scale, "sine"); // G#5
        playTone(ctx, 987.77, 0.2, 0.6, 0.12 * scale, "sine"); // B5
        playTone(ctx, 1318.51, 0.32, 0.85, 0.11 * scale, "sine"); // E6
      }
      break;

    case "singing_bowl":
      if (isBreak) {
        playTone(ctx, 261.63, 0, 1.2, 0.18 * scale, "sine"); // C4
        playTone(ctx, 263.5, 0, 1.2, 0.08 * scale, "sine"); // gentle shimmer
      } else {
        playTone(ctx, 220.0, 0, 1.7, 0.2 * scale, "sine"); // A3
        playTone(ctx, 222.2, 0, 1.7, 0.1 * scale, "sine"); // gentle beat
        playTone(ctx, 440.0, 0.04, 1.4, 0.09 * scale, "sine"); // A4 overtone
        playTone(ctx, 659.25, 0.08, 1.1, 0.05 * scale, "triangle"); // E5 overtone
      }
      break;

    case "digital":
      if (isBreak) {
        playTone(ctx, 783.99, 0, 0.14, 0.12 * scale, "triangle");
        playTone(ctx, 1046.5, 0.16, 0.22, 0.13 * scale, "triangle");
      } else {
        playTone(ctx, 880.0, 0, 0.13, 0.13 * scale, "triangle"); // A5
        playTone(ctx, 1174.66, 0.15, 0.15, 0.13 * scale, "triangle"); // D6
        playTone(ctx, 1318.51, 0.32, 0.28, 0.14 * scale, "triangle"); // E6
      }
      break;

    case "woodblock":
      if (isBreak) {
        playTone(ctx, 520, 0, 0.09, 0.18 * scale, "triangle");
        playTone(ctx, 680, 0.14, 0.11, 0.18 * scale, "triangle");
      } else {
        playTone(ctx, 480, 0, 0.08, 0.19 * scale, "triangle");
        playTone(ctx, 640, 0.13, 0.09, 0.19 * scale, "triangle");
        playTone(ctx, 820, 0.26, 0.13, 0.2 * scale, "triangle");
      }
      break;

    case "lofi":
      if (isBreak) {
        // Gentle Cmaj7 strum
        playTone(ctx, 261.63, 0, 0.75, 0.13 * scale, "triangle");
        playTone(ctx, 329.63, 0.05, 0.75, 0.11 * scale, "sine");
        playTone(ctx, 493.88, 0.1, 0.85, 0.11 * scale, "sine");
      } else {
        // Warm nostalgic Fmaj9 lo-fi Rhodes chord
        playTone(ctx, 349.23, 0, 1.1, 0.13 * scale, "triangle"); // F4
        playTone(ctx, 440.0, 0.05, 1.15, 0.12 * scale, "sine"); // A4
        playTone(ctx, 523.25, 0.1, 1.2, 0.11 * scale, "sine"); // C5
        playTone(ctx, 659.25, 0.16, 1.3, 0.1 * scale, "triangle"); // E5
      }
      break;
  }
}

export const sounds = {
  unlock() {
    try {
      getAudioContext();
    } catch {
      // Ignore if audio device unavailable
    }
  },

  preview(tone: SoundTone, volume = 70) {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      playPresetComplete(ctx, tone, volumeScale(volume), false);
    } catch {
      // Ignore audio errors
    }
  },

  sessionStart(settings: SoundSettings) {
    if (!settings.enabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const scale = volumeScale(settings.volume);
      if (settings.tone === "woodblock") {
        playTone(ctx, 560, 0, 0.08, 0.14 * scale, "triangle");
      } else if (settings.tone === "singing_bowl") {
        playTone(ctx, 293.66, 0, 0.55, 0.12 * scale, "sine");
      } else {
        playTone(ctx, 440, 0, 0.2, 0.1 * scale, "sine");
        playTone(ctx, 554.37, 0.09, 0.28, 0.11 * scale, "sine");
      }
    } catch {
      // Ignore audio errors
    }
  },

  workComplete(settings: SoundSettings) {
    if (!settings.enabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      playPresetComplete(ctx, settings.tone, volumeScale(settings.volume), false);
    } catch {
      // Ignore audio errors
    }
  },

  breakComplete(settings: SoundSettings) {
    if (!settings.enabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      playPresetComplete(ctx, settings.tone, volumeScale(settings.volume), true);
    } catch {
      // Ignore audio errors
    }
  },

  taskComplete(settings: SoundSettings) {
    if (!settings.enabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const scale = volumeScale(settings.volume);
      playTone(ctx, 587.33, 0, 0.14, 0.1 * scale, "sine");
      playTone(ctx, 880.0, 0.07, 0.24, 0.11 * scale, "sine");
    } catch {
      // Ignore audio errors
    }
  },
};
