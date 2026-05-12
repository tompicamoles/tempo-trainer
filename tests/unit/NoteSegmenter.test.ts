import { describe, it, expect, beforeEach } from "vitest";
import { NoteSegmenter } from "../../src/engine/NoteSegmenter";
import type { PitchFrame } from "../../src/engine/types";

const frame = (midi: number | null, conf: number, t: number): PitchFrame => ({
  midiNote: midi,
  confidence: conf,
  timestamp: t,
});

const stream = (start: number, durationMs: number, midi: number, conf = 0.95): PitchFrame[] => {
  const frames: PitchFrame[] = [];
  for (let t = start; t < start + durationMs / 1000; t += 0.01) {
    frames.push(frame(midi, conf, t));
  }
  return frames;
};

const silence = (start: number, durationMs: number): PitchFrame[] => {
  const frames: PitchFrame[] = [];
  for (let t = start; t < start + durationMs / 1000; t += 0.01) {
    frames.push(frame(null, 0.0, t));
  }
  return frames;
};

describe("NoteSegmenter", () => {
  let seg: NoteSegmenter;

  beforeEach(() => {
    seg = new NoteSegmenter();
  });

  it("emits one note for a clean sustained pitch", () => {
    [...stream(0, 500, 64), ...silence(0.5, 200)].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.midiNote).toBe(64);
    expect(notes[0]!.onsetTime).toBeCloseTo(0, 2);
    expect(notes[0]!.offsetTime).toBeCloseTo(0.5, 1);
  });

  it("ignores frames below confidence threshold", () => {
    [...stream(0, 500, 64, 0.5), ...silence(0.5, 200)].forEach((f) => seg.push(f));
    expect(seg.flush()).toHaveLength(0);
  });

  it("emits two notes separated by silence", () => {
    [
      ...stream(0, 300, 64),
      ...silence(0.3, 200),
      ...stream(0.5, 300, 67),
      ...silence(0.8, 200),
    ].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(2);
    expect(notes[0]!.midiNote).toBe(64);
    expect(notes[1]!.midiNote).toBe(67);
  });

  it("tolerates brief sub-threshold gaps inside a held note (<80ms)", () => {
    [
      ...stream(0, 200, 64),
      ...silence(0.2, 50),
      ...stream(0.25, 200, 64),
      ...silence(0.45, 200),
    ].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.offsetTime).toBeGreaterThan(0.4);
  });

  it("splits when pitch shifts by more than 0.5 semitones mid-stream", () => {
    [
      ...stream(0, 200, 64),
      ...stream(0.2, 200, 66),
      ...silence(0.4, 200),
    ].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(2);
    expect(notes[0]!.midiNote).toBe(64);
    expect(notes[1]!.midiNote).toBe(66);
  });

  it("uses median to resist a brief octave flip mid-note", () => {
    [
      ...stream(0, 100, 64),
      ...stream(0.1, 30, 76),
      ...stream(0.13, 200, 64),
      ...silence(0.33, 200),
    ].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.midiNote).toBe(64);
  });

  it("discards spurious notes shorter than minNoteDurationMs", () => {
    [
      ...stream(0, 30, 64),
      ...silence(0.03, 200),
    ].forEach((f) => seg.push(f));
    expect(seg.flush()).toHaveLength(0);
  });

  it("flush ends an in-progress note", () => {
    stream(0, 300, 64).forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.offsetTime).toBeGreaterThan(0);
  });

  it("flush clears state so subsequent calls return only new notes", () => {
    [...stream(0, 300, 64), ...silence(0.3, 200)].forEach((f) => seg.push(f));
    seg.flush();
    [...stream(0.5, 300, 67), ...silence(0.8, 200)].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.midiNote).toBe(67);
  });

  it("uses the first shift frame as the new note's onset when splitting", () => {
    [
      ...stream(0, 200, 64),
      ...stream(0.2, 200, 66),
      ...silence(0.4, 200),
    ].forEach((f) => seg.push(f));
    const notes = seg.flush();
    expect(notes).toHaveLength(2);
    // Second note's onset should be ~0.2, not ~0.2 + 5*0.01 = ~0.25.
    expect(notes[1]!.onsetTime).toBeCloseTo(0.2, 2);
  });
});
