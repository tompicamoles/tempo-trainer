import { describe, it, expect } from "vitest";
import { AudioEngine } from "../../src/engine/AudioEngine";
import type { Preset, PitchFrame } from "../../src/engine/types";

const sustainedNote = (midi: number, startSec: number, durationMs: number): PitchFrame[] => {
  const out: PitchFrame[] = [];
  for (let t = startSec; t < startSec + durationMs / 1000; t += 0.01) {
    out.push({ midiNote: midi, confidence: 0.95, timestamp: t });
  }
  return out;
};

const silence = (startSec: number, durationMs: number): PitchFrame[] => {
  const out: PitchFrame[] = [];
  for (let t = startSec; t < startSec + durationMs / 1000; t += 0.01) {
    out.push({ midiNote: null, confidence: 0, timestamp: t });
  }
  return out;
};

const cleanPass = (bpm: number): PitchFrame[] => {
  const sec = 60 / bpm;
  return [
    ...sustainedNote(64, 0, 400),
    ...silence(0.4, 100),
    ...sustainedNote(66, sec * 1, 400),
    ...silence(sec * 1 + 0.4, 100),
    ...sustainedNote(67, sec * 2, 400),
    ...silence(sec * 2 + 0.4, 100),
    ...sustainedNote(69, sec * 3, 400),
    ...silence(sec * 3 + 0.4, 100),
  ];
};

const preset: Preset = {
  id: "test",
  name: "Test",
  backtrackId: "blues-in-a",
  settings: {
    minTempo: 60,
    goalTempo: 80,
    stepUp: 10,
    stepDown: 10,
    missThresholdPct: 90,
    goalRunsRequired: 2,
    missCounterBehavior: "decrement",
    timingMode: "loose",
  },
  referenceMelody: {
    loopLengthBeats: 4,
    notes: [
      { midiNote: 64, beatPosition: 0, duration: 1 },
      { midiNote: 66, beatPosition: 1, duration: 1 },
      { midiNote: 67, beatPosition: 2, duration: 1 },
      { midiNote: 69, beatPosition: 3, duration: 1 },
    ],
  },
  createdAt: 0,
};

describe("AudioEngine practice loop (headless)", () => {
  it("advances tempo on clean passes", () => {
    const engine = new AudioEngine({ headless: true });
    engine.startPracticeHeadless(preset);

    expect(engine.bpm).toBe(60);

    for (const frame of cleanPass(60)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.bpm).toBe(70);
    expect(engine.lastLoopResult?.score.percentage).toBe(100);

    for (const frame of cleanPass(70)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.bpm).toBe(80);
  });

  it("declares done after required clean passes at goal tempo", () => {
    const engine = new AudioEngine({ headless: true });
    engine.startPracticeHeadless(preset);

    for (const frame of cleanPass(60)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    for (const frame of cleanPass(70)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.bpm).toBe(80);
    expect(engine.goalCounter).toBe(0);

    for (const frame of cleanPass(80)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.goalCounter).toBe(1);
    expect(engine.done).toBe(false);

    for (const frame of cleanPass(80)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.goalCounter).toBe(2);
    expect(engine.done).toBe(true);
    expect(engine.phase).toBe("done");
  });

  it("steps down on a missed pass", () => {
    const engine = new AudioEngine({ headless: true });
    engine.startPracticeHeadless(preset);
    for (const frame of cleanPass(60)) engine.injectFrame(frame);
    engine.simulateLoopBoundary();
    expect(engine.bpm).toBe(70);

    engine.simulateLoopBoundary();
    expect(engine.bpm).toBe(60);
  });
});
