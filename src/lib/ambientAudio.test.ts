import { describe, expect, it } from "vitest";
import {
  computeNextScheduleTimes,
  createEqualPowerSeamlessLoop,
  nextLoFiBarPlan,
} from "./ambientAudio";

describe("createEqualPowerSeamlessLoop", () => {
  it("preserves continuity across both the wrap boundary and crossfade exit", () => {
    const loopLen = 4000;
    const fadeLen = 400;
    // Smooth continuous waveform to inspect boundary continuity directly
    const raw = new Float32Array(loopLen + fadeLen);
    for (let i = 0; i < raw.length; i++) {
      raw[i] = Math.sin(i * 0.05);
    }

    const looped = createEqualPowerSeamlessLoop(raw, loopLen, fadeLen);
    expect(looped.length).toBe(loopLen);

    // At wrap boundary, looped[loopLen - 1] wraps directly into looped[0] === raw[loopLen]
    expect(looped[0]).toBeCloseTo(raw[loopLen], 6);
    expect(looped[loopLen - 1]).toBeCloseTo(raw[loopLen - 1], 6);
    expect(Math.abs(looped[0] - looped[loopLen - 1])).toBeLessThan(0.06);

    // At crossfade exit, looped[fadeLen - 1] transitions smoothly into looped[fadeLen] === raw[fadeLen]
    expect(looped[fadeLen]).toBeCloseTo(raw[fadeLen], 6);
    expect(Math.abs(looped[fadeLen] - looped[fadeLen - 1])).toBeLessThan(0.07);
  });

  it("maintains constant RMS power across the crossfade zone (no -3 dB dip)", () => {
    const loopLen = 20000;
    const fadeLen = 4000;
    // Deterministic pseudo-random stationary uncorrelated white noise
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };

    const raw = new Float32Array(loopLen + fadeLen);
    for (let i = 0; i < raw.length; i++) {
      raw[i] = rand();
    }

    const looped = createEqualPowerSeamlessLoop(raw, loopLen, fadeLen);

    const rms = (arr: Float32Array, start: number, end: number) => {
      let sum = 0;
      for (let i = start; i < end; i++) sum += arr[i] * arr[i];
      return Math.sqrt(sum / (end - start));
    };

    const fadeRms = rms(looped, 0, fadeLen);
    const bodyRms = rms(looped, fadeLen, loopLen);
    // Equal-power sin/cos crossfade preserves RMS within statistical noise (~5%)
    expect(Math.abs(fadeRms - bodyRms) / bodyRms).toBeLessThan(0.05);
  });
});

describe("computeNextScheduleTimes", () => {
  it("schedules clock-locked bar times within the lookahead window without drift", () => {
    const barSec = (60 / 72) * 4; // 3.3333...
    const first = computeNextScheduleTimes(10.0, 10.05, barSec, 0.35);
    expect(first.scheduled).toEqual([10.05]);
    expect(first.nextBarTime).toBeCloseTo(10.05 + barSec, 6);

    // Next tick still before horizon -> nothing scheduled yet
    const mid = computeNextScheduleTimes(11.0, first.nextBarTime, barSec, 0.35);
    expect(mid.scheduled).toEqual([]);
    expect(mid.nextBarTime).toBeCloseTo(10.05 + barSec, 6);

    // Tick entering lookahead -> exact bar boundary scheduled
    const second = computeNextScheduleTimes(
      10.05 + barSec - 0.2,
      mid.nextBarTime,
      barSec,
      0.35
    );
    expect(second.scheduled.length).toBe(1);
    expect(second.scheduled[0]).toBeCloseTo(10.05 + barSec, 6);
  });

  it("recovers cleanly after system sleep without bursting missed bars", () => {
    const barSec = 3.2;
    // Laptop slept 60 seconds: currentTime jumped far ahead of nextBarTime
    const res = computeNextScheduleTimes(120.0, 60.0, barSec, 0.35);
    expect(res.scheduled.length).toBe(1);
    expect(res.scheduled[0]).toBeCloseTo(120.06, 6);
    expect(res.nextBarTime).toBeCloseTo(120.06 + barSec, 6);
  });
});

describe("nextLoFiBarPlan", () => {
  it("rotates across multiple harmonic progressions over 16 bars with valid timings", () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    const seenProgressions = new Set<number>();
    for (let bar = 0; bar < 16; bar++) {
      const plan = nextLoFiBarPlan(bar, rng);
      seenProgressions.add(plan.progressionIndex);
      expect(plan.chord.length).toBeGreaterThanOrEqual(4);
      for (const freq of plan.chord) {
        expect(freq).toBeGreaterThan(80);
      }
      for (const hit of [...plan.kicks, ...plan.snares, ...plan.hats]) {
        expect(hit.beatOffset).toBeGreaterThanOrEqual(0);
        expect(hit.beatOffset).toBeLessThan(4);
        expect(hit.velocity).toBeGreaterThan(0);
      }
    }

    // Must visit all 3 distinct progressions (A, B, C) instead of one static 4-bar loop
    expect(seenProgressions.size).toBe(3);
  });
});
