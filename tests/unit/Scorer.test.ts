import { describe, it, expect } from "vitest";
import { score } from "../../src/engine/Scorer";
import type { ReferenceMelody, PlayedNote } from "../../src/engine/types";

const ref: ReferenceMelody = {
  loopLengthBeats: 8,
  notes: [
    { midiNote: 64, beatPosition: 0, duration: 1 },
    { midiNote: 66, beatPosition: 1, duration: 1 },
    { midiNote: 67, beatPosition: 2, duration: 1 },
    { midiNote: 69, beatPosition: 3, duration: 1 },
  ],
};

const bpm = 60;

const onBeat = (midi: number, beat: number): PlayedNote => ({
  midiNote: midi,
  onsetTime: beat * (60 / bpm),
  offsetTime: (beat + 0.9) * (60 / bpm),
});

describe("Scorer.score", () => {
  it("scores a perfect run as 100%", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0), onBeat(66, 1), onBeat(67, 2), onBeat(69, 3),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(4);
    expect(r.totalCount).toBe(4);
    expect(r.percentage).toBe(100);
  });

  it("counts one wrong pitch as missed", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0), onBeat(65, 1), onBeat(67, 2), onBeat(69, 3),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(3);
    expect(r.percentage).toBe(75);
  });

  it("counts missing notes as wrong", () => {
    const played: PlayedNote[] = [onBeat(64, 0), onBeat(66, 1)];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(2);
    expect(r.totalCount).toBe(4);
    expect(r.percentage).toBe(50);
  });

  it("ignores extra played notes that do not match the next reference", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0),
      onBeat(99, 0.4),
      onBeat(66, 1), onBeat(67, 2), onBeat(69, 3),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(4);
    expect(r.percentage).toBe(100);
  });

  it("loose timing accepts notes within ±0.5 beats", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0.4), onBeat(66, 1.4), onBeat(67, 2.4), onBeat(69, 3.4),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(4);
  });

  it("loose timing rejects notes beyond ±0.5 beats", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0.6),
      onBeat(66, 1), onBeat(67, 2), onBeat(69, 3),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.correctCount).toBe(3);
  });

  it("strict timing accepts notes within ±0.15 beats", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0.1), onBeat(66, 1.1), onBeat(67, 2.1), onBeat(69, 3.1),
    ];
    const r = score(played, ref, "strict", bpm);
    expect(r.correctCount).toBe(4);
  });

  it("strict timing rejects notes at ±0.2 beats", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0.2),
      onBeat(66, 1), onBeat(67, 2), onBeat(69, 3),
    ];
    const r = score(played, ref, "strict", bpm);
    expect(r.correctCount).toBe(3);
  });

  it("records timing errors of matched notes", () => {
    const played: PlayedNote[] = [
      onBeat(64, 0.2), onBeat(66, 1), onBeat(67, 2.1), onBeat(69, 3),
    ];
    const r = score(played, ref, "loose", bpm);
    expect(r.timingErrors.length).toBe(4);
    expect(r.timingErrors[0]).toBeCloseTo(0.2, 5);
    expect(r.timingErrors[2]).toBeCloseTo(0.1, 5);
  });

  it("scores an empty played-notes array as 0%", () => {
    const r = score([], ref, "loose", bpm);
    expect(r.correctCount).toBe(0);
    expect(r.percentage).toBe(0);
  });

  it("matches a played note with a later reference when an earlier reference shares its window but not its pitch", () => {
    const refClose: ReferenceMelody = {
      loopLengthBeats: 8,
      notes: [
        { midiNote: 64, beatPosition: 0, duration: 0.4 },
        { midiNote: 65, beatPosition: 0.4, duration: 0.4 },
      ],
    };
    const played: PlayedNote[] = [onBeat(65, 0.3)];
    const r = score(played, refClose, "loose", bpm);
    expect(r.correctCount).toBe(1);
    expect(r.totalCount).toBe(2);
  });

  it("scores a flubbed-then-corrected attempt within the same window", () => {
    const refSimple: ReferenceMelody = {
      loopLengthBeats: 8,
      notes: [
        { midiNote: 64, beatPosition: 0, duration: 1 },
        { midiNote: 66, beatPosition: 1, duration: 1 },
      ],
    };
    const played: PlayedNote[] = [onBeat(99, 0.05), onBeat(64, 0.1), onBeat(66, 1)];
    const r = score(played, refSimple, "loose", bpm);
    expect(r.correctCount).toBe(2);
    expect(r.percentage).toBe(100);
  });
});
