import { describe, it, expect } from "vitest";
import { updateTempo } from "../../src/engine/TempoController";
import type { PracticeSettings } from "../../src/engine/types";

const baseSettings = (overrides: Partial<PracticeSettings> = {}): PracticeSettings => ({
  minTempo: 60,
  goalTempo: 120,
  stepUp: 5,
  stepDown: 5,
  missThresholdPct: 90,
  goalRunsRequired: 3,
  missCounterBehavior: "decrement",
  timingMode: "loose",
  ...overrides,
});

describe("TempoController.updateTempo", () => {
  it("steps up after clean run below goal", () => {
    const r = updateTempo(100, 0, { percentage: 95 } as any, baseSettings());
    expect(r.nextBpm).toBe(105);
    expect(r.goalCounter).toBe(0);
    expect(r.done).toBe(false);
  });

  it("clamps step-up at goal tempo", () => {
    const r = updateTempo(118, 0, { percentage: 100 } as any, baseSettings());
    expect(r.nextBpm).toBe(120);
    expect(r.goalCounter).toBe(0);
  });

  it("advances goal counter when clean at goal tempo", () => {
    const r = updateTempo(120, 0, { percentage: 100 } as any, baseSettings());
    expect(r.nextBpm).toBe(120);
    expect(r.goalCounter).toBe(1);
    expect(r.done).toBe(false);
  });

  it("declares done when goal counter reaches required", () => {
    const r = updateTempo(120, 2, { percentage: 100 } as any, baseSettings());
    expect(r.goalCounter).toBe(3);
    expect(r.done).toBe(true);
  });

  it("steps down on miss", () => {
    const r = updateTempo(100, 0, { percentage: 80 } as any, baseSettings());
    expect(r.nextBpm).toBe(95);
    expect(r.goalCounter).toBe(0);
  });

  it("clamps step-down at min tempo", () => {
    const r = updateTempo(62, 0, { percentage: 50 } as any, baseSettings());
    expect(r.nextBpm).toBe(60);
  });

  it("does not underflow at min tempo on miss", () => {
    const r = updateTempo(60, 0, { percentage: 0 } as any, baseSettings());
    expect(r.nextBpm).toBe(60);
  });

  it("decrements goal counter on miss (default behavior)", () => {
    const r = updateTempo(120, 2, { percentage: 80 } as any, baseSettings());
    expect(r.goalCounter).toBe(1);
    expect(r.nextBpm).toBe(115);
  });

  it("never decrements goal counter below zero", () => {
    const r = updateTempo(120, 0, { percentage: 0 } as any, baseSettings());
    expect(r.goalCounter).toBe(0);
  });

  it("resets goal counter on miss when behavior is reset", () => {
    const r = updateTempo(120, 2, { percentage: 0 } as any, baseSettings({ missCounterBehavior: "reset" }));
    expect(r.goalCounter).toBe(0);
  });

  it("keeps goal counter on miss when behavior is stay", () => {
    const r = updateTempo(120, 2, { percentage: 0 } as any, baseSettings({ missCounterBehavior: "stay" }));
    expect(r.goalCounter).toBe(2);
  });

  it("treats percentage exactly at threshold as clean", () => {
    const r = updateTempo(100, 0, { percentage: 90 } as any, baseSettings());
    expect(r.nextBpm).toBe(105);
  });

  it("treats percentage just below threshold as missed", () => {
    const r = updateTempo(100, 0, { percentage: 89 } as any, baseSettings());
    expect(r.nextBpm).toBe(95);
  });
});
