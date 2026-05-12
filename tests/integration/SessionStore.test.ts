import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { SessionStore } from "../../src/store/SessionStore";
import type { Preset } from "../../src/engine/types";

const samplePreset = (id: string): Preset => ({
  id,
  name: `Preset ${id}`,
  backtrackId: "blues-in-a",
  settings: {
    minTempo: 60,
    goalTempo: 120,
    stepUp: 5,
    stepDown: 5,
    missThresholdPct: 90,
    goalRunsRequired: 3,
    missCounterBehavior: "decrement",
    timingMode: "loose",
  },
  referenceMelody: { loopLengthBeats: 8, notes: [] },
  createdAt: Date.now(),
});

describe("SessionStore", () => {
  let store: SessionStore;

  beforeEach(async () => {
    if (store) store.close();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase("tempo-trainer");
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
    store = new SessionStore();
    await store.init();
  });

  it("saves and retrieves a preset", async () => {
    const p = samplePreset("a");
    await store.savePreset(p);
    const got = await store.getPreset("a");
    expect(got?.name).toBe("Preset a");
  });

  it("lists all presets", async () => {
    await store.savePreset(samplePreset("a"));
    await store.savePreset(samplePreset("b"));
    const all = await store.listPresets();
    expect(all).toHaveLength(2);
  });

  it("overwrites a preset on save with same id", async () => {
    await store.savePreset(samplePreset("a"));
    const updated = { ...samplePreset("a"), name: "Updated" };
    await store.savePreset(updated);
    const got = await store.getPreset("a");
    expect(got?.name).toBe("Updated");
  });

  it("deletes a preset", async () => {
    await store.savePreset(samplePreset("a"));
    await store.deletePreset("a");
    expect(await store.getPreset("a")).toBeUndefined();
  });

  it("returns undefined for missing preset", async () => {
    expect(await store.getPreset("nope")).toBeUndefined();
  });
});
