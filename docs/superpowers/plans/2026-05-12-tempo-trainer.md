# Tempo Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web app where a guitarist plays a captured reference melody over a built-in backtrack; tempo automatically increases on clean runs and decreases on misses; session ends after a configurable number of clean runs at goal tempo.

**Architecture:** A single-page React app with a framework-independent `AudioEngine` (plain TypeScript). React subscribes to the engine via a hook but never touches WebAudio directly. The engine is composed of small, single-purpose modules — pure logic (Scorer, TempoController, NoteSegmenter) is exhaustively unit-tested; I/O modules (MicInput, BacktrackPlayer) have narrow interfaces and accept fakes in tests.

**Tech Stack:** Vite + React 18 + TypeScript, Tone.js (backtrack scheduling), Pitchy (pitch detection in an AudioWorklet), `idb` (IndexedDB wrapper), Vitest + `fake-indexeddb` for tests.

**Spec:** `docs/superpowers/specs/2026-05-12-tempo-trainer-design.md` — read before starting; this plan implements it.

---

## File map

```
tempo-trainer/
├── package.json, tsconfig.json, vite.config.ts, vitest.config.ts, .gitignore
├── index.html
├── README.md, MANUAL_TESTING.md
├── src/
│   ├── main.tsx, App.tsx
│   ├── ui/
│   │   ├── MicPermissionGate.tsx
│   │   ├── SetupScreen.tsx
│   │   ├── CaptureScreen.tsx
│   │   ├── PracticeScreen.tsx
│   │   ├── BetweenLoopFlash.tsx
│   │   └── useEngine.ts
│   ├── engine/
│   │   ├── types.ts                 (shared types)
│   │   ├── TempoController.ts       (pure state machine)
│   │   ├── Scorer.ts                (pure scoring)
│   │   ├── NoteSegmenter.ts         (pure frame→note stream)
│   │   ├── MicInput.ts              (getUserMedia wrapper, fakeable)
│   │   ├── PitchDetector.ts         (worklet glue)
│   │   ├── pitch-worklet.ts         (AudioWorkletProcessor + Pitchy)
│   │   ├── BacktrackPlayer.ts       (Tone.js wrapper)
│   │   └── AudioEngine.ts           (coordinator)
│   ├── store/
│   │   └── SessionStore.ts          (IndexedDB)
│   └── backtracks/
│       ├── library.ts               (catalog)
│       ├── blues-in-a.ts            (Tone.js sequence)
│       └── pentatonic-vamp.ts
└── tests/
    ├── unit/
    │   ├── TempoController.test.ts
    │   ├── Scorer.test.ts
    │   └── NoteSegmenter.test.ts
    └── integration/
        ├── AudioEngine.test.ts
        └── SessionStore.test.ts
```

**Build order rationale:** pure modules first (testable without audio), then I/O modules (testable with fakes), then integration, then UI. UI is built last because it depends on a working engine.

---

## Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `index.html`, `src/main.tsx`, `src/App.tsx`

- [ ] **Step 1: Initialize npm and install deps**

Run (from `/Users/tompicamoles/Documents/projects/tempo-trainer`):
```bash
npm init -y
npm install react react-dom tone pitchy idb
npm install -D typescript @types/react @types/react-dom vite @vitejs/plugin-react vitest jsdom fake-indexeddb @types/node
```

- [ ] **Step 2: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "types": ["vite/client", "vitest/globals"]
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 3: Write `vite.config.ts`**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
```

- [ ] **Step 4: Write `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "jsdom",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
```

- [ ] **Step 5: Write `.gitignore`**

```
node_modules
dist
.DS_Store
*.log
.vite
coverage
```

- [ ] **Step 6: Write `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Tempo Trainer</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 7: Write `src/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 8: Write `src/App.tsx`** (placeholder)

```tsx
export function App() {
  return <div>Tempo Trainer — scaffold</div>;
}
```

- [ ] **Step 9: Add npm scripts to `package.json`**

Edit `package.json` to include:
```json
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 10: Verify build and dev**

Run: `npm run build`
Expected: exits 0, produces `dist/`.

Run: `npm run dev` (then Ctrl-C after seeing the URL in stdout). Expected: prints `Local: http://localhost:5173/`.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "feat: project scaffold (Vite + React + TS + Vitest)"
```

---

## Task 2: Shared types

**Files:**
- Create: `src/engine/types.ts`

- [ ] **Step 1: Write `src/engine/types.ts`**

```ts
export type MidiNote = number;

export type ReferenceNote = {
  midiNote: MidiNote;
  beatPosition: number;
  duration: number;
};

export type ReferenceMelody = {
  notes: ReferenceNote[];
  loopLengthBeats: number;
};

export type PlayedNote = {
  midiNote: MidiNote;
  onsetTime: number;
  offsetTime: number;
};

export type TimingMode = "strict" | "loose";

export type MissCounterBehavior = "reset" | "stay" | "decrement";

export type PracticeSettings = {
  minTempo: number;
  goalTempo: number;
  stepUp: number;
  stepDown: number;
  missThresholdPct: number;
  goalRunsRequired: number;
  missCounterBehavior: MissCounterBehavior;
  timingMode: TimingMode;
};

export type ScoreResult = {
  correctCount: number;
  totalCount: number;
  percentage: number;
  timingErrors: number[];
};

export type TempoUpdate = {
  nextBpm: number;
  goalCounter: number;
  done: boolean;
};

export type Preset = {
  id: string;
  name: string;
  backtrackId: string;
  settings: PracticeSettings;
  referenceMelody: ReferenceMelody;
  createdAt: number;
};

export type LoopResult = {
  bpm: number;
  score: ScoreResult;
  nextBpm: number;
  goalCounter: number;
  done: boolean;
};

export type PitchFrame = {
  midiNote: MidiNote | null;
  confidence: number;
  timestamp: number;
};
```

- [ ] **Step 2: Commit**

```bash
git add src/engine/types.ts
git commit -m "feat: shared engine types"
```

---

## Task 3: TempoController (pure state machine)

**Files:**
- Create: `src/engine/TempoController.ts`
- Test: `tests/unit/TempoController.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/TempoController.test.ts`:

```ts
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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/TempoController.test.ts`
Expected: all tests fail with `updateTempo is not defined` or import error.

- [ ] **Step 3: Implement `TempoController`**

Create `src/engine/TempoController.ts`:

```ts
import type { PracticeSettings, ScoreResult, TempoUpdate } from "./types";

export function updateTempo(
  currentBpm: number,
  goalCounter: number,
  lastResult: ScoreResult,
  settings: PracticeSettings
): TempoUpdate {
  const clean = lastResult.percentage >= settings.missThresholdPct;
  let nextBpm: number;
  let nextCounter = goalCounter;

  if (clean) {
    if (currentBpm >= settings.goalTempo) {
      nextBpm = settings.goalTempo;
      nextCounter = goalCounter + 1;
    } else {
      nextBpm = Math.min(currentBpm + settings.stepUp, settings.goalTempo);
    }
  } else {
    nextBpm = Math.max(currentBpm - settings.stepDown, settings.minTempo);
    switch (settings.missCounterBehavior) {
      case "reset":
        nextCounter = 0;
        break;
      case "stay":
        break;
      case "decrement":
        nextCounter = Math.max(0, goalCounter - 1);
        break;
    }
  }

  return {
    nextBpm,
    goalCounter: nextCounter,
    done: nextCounter >= settings.goalRunsRequired,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/TempoController.test.ts`
Expected: all 12 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/engine/TempoController.ts tests/unit/TempoController.test.ts
git commit -m "feat: TempoController pure state machine with tests"
```

---

## Task 4: Scorer (pure note-vs-reference scoring)

**Files:**
- Create: `src/engine/Scorer.ts`
- Test: `tests/unit/Scorer.test.ts`

**Design notes:**
- Scoring is greedy left-to-right matching of `playedNotes` against `referenceMelody.notes` in order.
- A played note matches a reference note if `midiNote` matches AND onset falls within the timing window.
- Timing window: `strict` = ±0.15 beats around the reference's `beatPosition`; `loose` = ±0.50 beats. (These are starting values — see spec §15.)
- Played `onsetTime` is in seconds; we convert to beat position using the current BPM.
- Extra played notes (not matching any reference) are ignored for `percentage` calc but recorded for future feedback.
- Missing reference notes count against `percentage`.

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/Scorer.test.ts`:

```ts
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

const bpm = 60; // 1 beat = 1 second, convenient for tests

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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/Scorer.test.ts`
Expected: fail with `score is not defined`.

- [ ] **Step 3: Implement `Scorer`**

Create `src/engine/Scorer.ts`:

```ts
import type {
  ReferenceMelody,
  PlayedNote,
  ScoreResult,
  TimingMode,
} from "./types";

const WINDOW: Record<TimingMode, number> = {
  strict: 0.15,
  loose: 0.5,
};

export function score(
  played: PlayedNote[],
  reference: ReferenceMelody,
  mode: TimingMode,
  bpm: number
): ScoreResult {
  const window = WINDOW[mode];
  const secondsPerBeat = 60 / bpm;
  const timingErrors: number[] = [];

  let correctCount = 0;
  let playedIdx = 0;

  for (const refNote of reference.notes) {
    while (playedIdx < played.length) {
      const candidate = played[playedIdx]!;
      const candidateBeat = candidate.onsetTime / secondsPerBeat;
      const error = candidateBeat - refNote.beatPosition;

      if (error < -window) {
        playedIdx += 1;
        continue;
      }
      if (error > window) {
        break;
      }
      if (candidate.midiNote === refNote.midiNote) {
        correctCount += 1;
        timingErrors.push(error);
        playedIdx += 1;
        break;
      }
      playedIdx += 1;
    }
  }

  const totalCount = reference.notes.length;
  const percentage = totalCount === 0 ? 0 : Math.round((correctCount / totalCount) * 100);

  return { correctCount, totalCount, percentage, timingErrors };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/Scorer.test.ts`
Expected: all 10 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/engine/Scorer.ts tests/unit/Scorer.test.ts
git commit -m "feat: Scorer with strict/loose timing and tests"
```

---

## Task 5: NoteSegmenter (pure frame stream → discrete notes)

**Files:**
- Create: `src/engine/NoteSegmenter.ts`
- Test: `tests/unit/NoteSegmenter.test.ts`

**Design notes:**
- Input: a stream of `PitchFrame { midiNote | null, confidence, timestamp }` arriving at ~10ms.
- A frame contributes to a note if `confidence ≥ 0.85` AND `midiNote !== null`.
- A note begins on the first qualifying frame after silence.
- A note's `midiNote` is the **median** of all qualifying frames within the note (resists octave flips and bend wobble).
- A note ends when there are ≥ `silenceFramesToEnd` (default: 8 frames = ~80ms) of non-qualifying frames in a row, OR when the qualifying pitch shifts by more than 0.5 semitones from the running median (treat as a new note).
- A note's minimum duration to be emitted is `minNoteDurationMs` (default: 50ms). Shorter "notes" are discarded as spurious.
- The segmenter is stateful but encapsulated; `flush()` ends any in-progress note and returns all completed notes since last flush.

- [ ] **Step 1: Write the failing tests**

Create `tests/unit/NoteSegmenter.test.ts`:

```ts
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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/NoteSegmenter.test.ts`
Expected: fail with `NoteSegmenter is not defined`.

- [ ] **Step 3: Implement `NoteSegmenter`**

Create `src/engine/NoteSegmenter.ts`:

```ts
import type { PitchFrame, PlayedNote } from "./types";

const CONFIDENCE_THRESHOLD = 0.85;
const SILENCE_FRAMES_TO_END = 8;
const PITCH_SHIFT_THRESHOLD = 0.5;
const MIN_NOTE_DURATION_S = 0.05;

type InProgress = {
  midiNotes: number[];
  onsetTime: number;
  lastQualifyingTime: number;
  silentRun: number;
};

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
};

export class NoteSegmenter {
  private current: InProgress | null = null;
  private completed: PlayedNote[] = [];

  push(frame: PitchFrame): void {
    const qualifies =
      frame.midiNote !== null && frame.confidence >= CONFIDENCE_THRESHOLD;

    if (qualifies) {
      const midi = frame.midiNote!;
      if (this.current === null) {
        this.current = {
          midiNotes: [midi],
          onsetTime: frame.timestamp,
          lastQualifyingTime: frame.timestamp,
          silentRun: 0,
        };
        return;
      }
      const runningMedian = median(this.current.midiNotes);
      if (Math.abs(midi - runningMedian) > PITCH_SHIFT_THRESHOLD) {
        this.finalizeCurrent(this.current.lastQualifyingTime);
        this.current = {
          midiNotes: [midi],
          onsetTime: frame.timestamp,
          lastQualifyingTime: frame.timestamp,
          silentRun: 0,
        };
        return;
      }
      this.current.midiNotes.push(midi);
      this.current.lastQualifyingTime = frame.timestamp;
      this.current.silentRun = 0;
    } else {
      if (this.current === null) return;
      this.current.silentRun += 1;
      if (this.current.silentRun >= SILENCE_FRAMES_TO_END) {
        this.finalizeCurrent(this.current.lastQualifyingTime);
        this.current = null;
      }
    }
  }

  flush(): PlayedNote[] {
    if (this.current !== null) {
      this.finalizeCurrent(this.current.lastQualifyingTime);
      this.current = null;
    }
    const out = this.completed;
    this.completed = [];
    return out;
  }

  private finalizeCurrent(endTime: number): void {
    if (this.current === null) return;
    const duration = endTime - this.current.onsetTime;
    if (duration < MIN_NOTE_DURATION_S) return;
    this.completed.push({
      midiNote: median(this.current.midiNotes),
      onsetTime: this.current.onsetTime,
      offsetTime: endTime,
    });
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/unit/NoteSegmenter.test.ts`
Expected: all 9 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/engine/NoteSegmenter.ts tests/unit/NoteSegmenter.test.ts
git commit -m "feat: NoteSegmenter with median pitch and tests"
```

---

## Task 6: SessionStore (IndexedDB persistence)

**Files:**
- Create: `src/store/SessionStore.ts`
- Test: `tests/integration/SessionStore.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `tests/integration/SessionStore.test.ts`:

```ts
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
    indexedDB.deleteDatabase("tempo-trainer");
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/integration/SessionStore.test.ts`
Expected: fail with `SessionStore is not defined`.

- [ ] **Step 3: Implement `SessionStore`**

Create `src/store/SessionStore.ts`:

```ts
import { openDB, type IDBPDatabase } from "idb";
import type { Preset } from "../engine/types";

const DB_NAME = "tempo-trainer";
const DB_VERSION = 1;
const STORE = "presets";

export class SessionStore {
  private db: IDBPDatabase | null = null;

  async init(): Promise<void> {
    this.db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      },
    });
  }

  private require(): IDBPDatabase {
    if (this.db === null) throw new Error("SessionStore not initialized");
    return this.db;
  }

  async savePreset(preset: Preset): Promise<void> {
    await this.require().put(STORE, preset);
  }

  async getPreset(id: string): Promise<Preset | undefined> {
    return this.require().get(STORE, id);
  }

  async listPresets(): Promise<Preset[]> {
    return this.require().getAll(STORE);
  }

  async deletePreset(id: string): Promise<void> {
    await this.require().delete(STORE, id);
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/integration/SessionStore.test.ts`
Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/store/SessionStore.ts tests/integration/SessionStore.test.ts
git commit -m "feat: SessionStore IndexedDB persistence with tests"
```

---

## Task 7: BacktrackPlayer (Tone.js wrapper)

**Files:**
- Create: `src/engine/BacktrackPlayer.ts`
- Create: `src/backtracks/library.ts`
- Create: `src/backtracks/blues-in-a.ts`
- Create: `src/backtracks/pentatonic-vamp.ts`

**Design notes:**
- Each backtrack is a module exporting `{ id, name, loopLengthBeats, build(ctx: BacktrackContext): BacktrackInstance }`.
- `BacktrackContext` provides Tone.js Transport access; `BacktrackInstance` has `start`, `stop`, `dispose`.
- `BacktrackPlayer` selects a backtrack from the catalog, owns the Tone.js Transport, exposes `setBpm`, `start`, `stop`, and emits `loopBoundary` events at the start of each full pass.
- This module is hard to unit-test in isolation (Tone.js + WebAudio). It's exercised in Task 10's integration test via the engine's fake mode, and in manual testing.

- [ ] **Step 1: Write `src/backtracks/library.ts` skeleton**

```ts
import * as Tone from "tone";

export type BacktrackContext = {
  transport: typeof Tone.Transport;
  destination: Tone.ToneAudioNode;
};

export type BacktrackInstance = {
  start(): void;
  stop(): void;
  dispose(): void;
};

export type BacktrackDefinition = {
  id: string;
  name: string;
  loopLengthBeats: number;
  build(ctx: BacktrackContext): BacktrackInstance;
};

import { bluesInA } from "./blues-in-a";
import { pentatonicVamp } from "./pentatonic-vamp";

export const BACKTRACK_LIBRARY: BacktrackDefinition[] = [bluesInA, pentatonicVamp];

export function getBacktrack(id: string): BacktrackDefinition {
  const found = BACKTRACK_LIBRARY.find((b) => b.id === id);
  if (!found) throw new Error(`Unknown backtrack: ${id}`);
  return found;
}
```

- [ ] **Step 2: Write `src/backtracks/blues-in-a.ts`**

```ts
import * as Tone from "tone";
import type { BacktrackDefinition } from "./library";

export const bluesInA: BacktrackDefinition = {
  id: "blues-in-a",
  name: "Blues in A (8 bars)",
  loopLengthBeats: 32,

  build({ destination }) {
    const kick = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 6 }).connect(destination);
    const snare = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.15, sustain: 0 },
    }).connect(destination);
    const bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.2 },
      filterEnvelope: { attack: 0.01, decay: 0.2, baseFrequency: 200, octaves: 2 },
    }).connect(destination);
    bass.volume.value = -8;

    const drums = new Tone.Loop((time) => {
      kick.triggerAttackRelease("C1", "8n", time);
    }, "4n");

    const snareLoop = new Tone.Loop((time) => {
      snare.triggerAttackRelease("8n", time);
    }, "2n").start("4n");

    const bassPattern = ["A1", "A1", "C2", "D2", "D2", "C2", "A1", "G1"];
    const bassLoop = new Tone.Sequence((time, note) => {
      bass.triggerAttackRelease(note, "8n", time);
    }, bassPattern, "4n");

    return {
      start() { drums.start(0); bassLoop.start(0); },
      stop() { drums.stop(); snareLoop.stop(); bassLoop.stop(); },
      dispose() {
        drums.dispose(); snareLoop.dispose(); bassLoop.dispose();
        kick.dispose(); snare.dispose(); bass.dispose();
      },
    };
  },
};
```

- [ ] **Step 3: Write `src/backtracks/pentatonic-vamp.ts`**

```ts
import * as Tone from "tone";
import type { BacktrackDefinition } from "./library";

export const pentatonicVamp: BacktrackDefinition = {
  id: "pentatonic-vamp",
  name: "Pentatonic Vamp (4 bars)",
  loopLengthBeats: 16,

  build({ destination }) {
    const kick = new Tone.MembraneSynth().connect(destination);
    const bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.2 },
    }).connect(destination);
    bass.volume.value = -10;

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease("C1", "8n", time);
    }, "4n");

    const bassPattern = ["E1", "E1", "G1", "A1", "E1", "E1", "G1", "B1"];
    const bassLoop = new Tone.Sequence((time, note) => {
      bass.triggerAttackRelease(note, "8n", time);
    }, bassPattern, "2n");

    return {
      start() { kickLoop.start(0); bassLoop.start(0); },
      stop() { kickLoop.stop(); bassLoop.stop(); },
      dispose() {
        kickLoop.dispose(); bassLoop.dispose();
        kick.dispose(); bass.dispose();
      },
    };
  },
};
```

- [ ] **Step 4: Write `src/engine/BacktrackPlayer.ts`**

```ts
import * as Tone from "tone";
import { getBacktrack, type BacktrackInstance, type BacktrackDefinition } from "../backtracks/library";

export type LoopBoundaryListener = () => void;

export class BacktrackPlayer {
  private definition: BacktrackDefinition | null = null;
  private instance: BacktrackInstance | null = null;
  private loopBoundaryId: number | null = null;
  private listeners: LoopBoundaryListener[] = [];

  async load(backtrackId: string): Promise<void> {
    this.disposeCurrent();
    this.definition = getBacktrack(backtrackId);
    this.instance = this.definition.build({
      transport: Tone.Transport,
      destination: Tone.Destination,
    });
  }

  get loopLengthBeats(): number {
    if (this.definition === null) throw new Error("BacktrackPlayer.load() not called");
    return this.definition.loopLengthBeats;
  }

  setBpm(bpm: number): void {
    Tone.Transport.bpm.value = bpm;
  }

  async start(initialBpm: number): Promise<void> {
    if (this.instance === null) throw new Error("BacktrackPlayer.load() not called");
    await Tone.start();
    Tone.Transport.bpm.value = initialBpm;
    Tone.Transport.position = 0;
    this.instance.start();
    Tone.Transport.start();
    this.scheduleLoopBoundary();
  }

  stop(): void {
    if (this.loopBoundaryId !== null) {
      Tone.Transport.clear(this.loopBoundaryId);
      this.loopBoundaryId = null;
    }
    Tone.Transport.stop();
    if (this.instance !== null) this.instance.stop();
  }

  onLoopBoundary(listener: LoopBoundaryListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private scheduleLoopBoundary(): void {
    const beats = this.loopLengthBeats;
    const bars = Math.floor(beats / 4);
    const remainder = beats % 4;
    const interval = `${bars}:${remainder}:0`;
    this.loopBoundaryId = Tone.Transport.scheduleRepeat((time) => {
      Tone.Draw.schedule(() => {
        for (const l of this.listeners) l();
      }, time);
    }, interval, interval);
  }

  private disposeCurrent(): void {
    if (this.loopBoundaryId !== null) {
      Tone.Transport.clear(this.loopBoundaryId);
      this.loopBoundaryId = null;
    }
    if (this.instance !== null) {
      this.instance.dispose();
      this.instance = null;
    }
    this.definition = null;
    this.listeners = [];
  }
}
```

- [ ] **Step 5: Verify it builds**

Run: `npm run build`
Expected: builds cleanly. (No automated test — covered by Task 10 integration and manual testing.)

- [ ] **Step 6: Commit**

```bash
git add src/engine/BacktrackPlayer.ts src/backtracks/
git commit -m "feat: BacktrackPlayer + initial backtrack library"
```

---

## Task 8: PitchDetector + AudioWorklet

**Files:**
- Create: `src/engine/pitch-worklet.ts`
- Create: `src/engine/PitchDetector.ts`

**Design notes:**
- The worklet runs on the audio thread; it receives raw PCM frames and emits `PitchFrame` messages via `port.postMessage`.
- Pitchy is bundled into the worklet via a Vite import (`?worker&url` pattern for worklet asset).
- We need to compile the worklet as a separate entry. Easiest: use Vite's `import worklet from './pitch-worklet.ts?worker&url'`. For TS support in worklets we use the pattern of bundling Pitchy inline.

Practical approach used here: ship the worklet as a TS module, register it via `audioContext.audioWorklet.addModule(url)`. Vite handles bundling with the `?worker&url` import.

- [ ] **Step 1: Write `src/engine/pitch-worklet.ts`**

```ts
import { PitchDetector } from "pitchy";

const FRAME_SIZE = 2048;

class PitchProcessor extends AudioWorkletProcessor {
  private detector = PitchDetector.forFloat32Array(FRAME_SIZE);
  private buffer = new Float32Array(FRAME_SIZE);
  private bufferIdx = 0;

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0]?.[0];
    if (!input) return true;

    for (let i = 0; i < input.length; i++) {
      this.buffer[this.bufferIdx++] = input[i]!;
      if (this.bufferIdx >= FRAME_SIZE) {
        const [freq, clarity] = this.detector.findPitch(this.buffer, sampleRate);
        const midi = freq > 0 ? Math.round(69 + 12 * Math.log2(freq / 440)) : null;
        this.port.postMessage({
          midiNote: midi,
          confidence: clarity,
          timestamp: currentTime,
        });
        this.bufferIdx = 0;
      }
    }
    return true;
  }
}

registerProcessor("pitch-processor", PitchProcessor);
```

- [ ] **Step 2: Write `src/engine/PitchDetector.ts`**

```ts
import type { PitchFrame } from "./types";
import workletUrl from "./pitch-worklet.ts?worker&url";

export type PitchFrameListener = (frame: PitchFrame) => void;

export class PitchDetector {
  private ctx: AudioContext;
  private node: AudioWorkletNode | null = null;
  private listeners: PitchFrameListener[] = [];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  async init(): Promise<void> {
    await this.ctx.audioWorklet.addModule(workletUrl);
    this.node = new AudioWorkletNode(this.ctx, "pitch-processor");
    this.node.port.onmessage = (e: MessageEvent<PitchFrame>) => {
      for (const l of this.listeners) l(e.data);
    };
  }

  connect(source: AudioNode): void {
    if (this.node === null) throw new Error("PitchDetector.init() not called");
    source.connect(this.node);
  }

  onFrame(listener: PitchFrameListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  dispose(): void {
    if (this.node !== null) {
      this.node.disconnect();
      this.node.port.onmessage = null;
      this.node = null;
    }
    this.listeners = [];
  }
}
```

- [ ] **Step 3: Verify it builds**

Run: `npm run build`
Expected: builds cleanly (no test — exercised manually in Task 17 and via integration in Task 10).

- [ ] **Step 4: Commit**

```bash
git add src/engine/pitch-worklet.ts src/engine/PitchDetector.ts
git commit -m "feat: PitchDetector with Pitchy in AudioWorklet"
```

---

## Task 9: MicInput (getUserMedia + fake source)

**Files:**
- Create: `src/engine/MicInput.ts`

**Design notes:**
- Production: wraps `getUserMedia` + `MediaStreamAudioSourceNode`.
- Test: accepts an injected `AudioNode` (e.g., an `OscillatorNode` driven by a test fixture) so the same code path works without a real mic.
- Exposes a single `source: AudioNode | null` getter; consumers (PitchDetector) connect to it.

- [ ] **Step 1: Write `src/engine/MicInput.ts`**

```ts
export class MicInput {
  private ctx: AudioContext;
  private stream: MediaStream | null = null;
  private node: AudioNode | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  async startFromMicrophone(): Promise<void> {
    if (this.node !== null) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.node = this.ctx.createMediaStreamSource(this.stream);
  }

  startFromNode(node: AudioNode): void {
    this.node = node;
  }

  get source(): AudioNode {
    if (this.node === null) throw new Error("MicInput not started");
    return this.node;
  }

  stop(): void {
    if (this.stream !== null) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.node = null;
  }
}
```

- [ ] **Step 2: Verify it builds**

Run: `npm run build`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add src/engine/MicInput.ts
git commit -m "feat: MicInput wrapper with injectable source"
```

---

## Task 10: AudioEngine + integration test

**Files:**
- Create: `src/engine/AudioEngine.ts`
- Test: `tests/integration/AudioEngine.test.ts`

**Design notes:**
- `AudioEngine` is the coordinator. It owns the AudioContext, BacktrackPlayer, MicInput, PitchDetector, NoteSegmenter, and runs the practice loop.
- It exposes a small command surface (`startCapture`, `stopCapture`, `startPractice`, `stop`) and an observable state (`bpm`, `goalCounter`, `lastLoopResult`, `phase`).
- For integration testing, the engine accepts an injection seam: `injectPitchFrames(frames)` directly feeds the segmenter, bypassing mic+detector. This lets us test the practice-loop logic end-to-end without any real audio.

- [ ] **Step 1: Write the failing integration test**

Create `tests/integration/AudioEngine.test.ts`:

```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/integration/AudioEngine.test.ts`
Expected: fail with `AudioEngine is not defined`.

- [ ] **Step 3: Implement `AudioEngine`**

Create `src/engine/AudioEngine.ts`:

```ts
import { NoteSegmenter } from "./NoteSegmenter";
import { score } from "./Scorer";
import { updateTempo } from "./TempoController";
import type {
  PitchFrame,
  Preset,
  ReferenceMelody,
  LoopResult,
  PlayedNote,
} from "./types";
import { BacktrackPlayer } from "./BacktrackPlayer";
import { MicInput } from "./MicInput";
import { PitchDetector } from "./PitchDetector";

export type Phase = "idle" | "capturing" | "practicing" | "done";

export type EngineState = {
  phase: Phase;
  bpm: number;
  goalCounter: number;
  lastLoopResult: LoopResult | null;
  done: boolean;
};

type Listener = (state: EngineState) => void;

export type AudioEngineOptions = { headless?: boolean };

export class AudioEngine {
  private headless: boolean;
  private ctx: AudioContext | null = null;
  private mic: MicInput | null = null;
  private pitch: PitchDetector | null = null;
  private backtrack: BacktrackPlayer | null = null;
  private segmenter = new NoteSegmenter();
  private preset: Preset | null = null;
  private capturedReference: ReferenceMelody | null = null;

  private _phase: Phase = "idle";
  private _bpm = 0;
  private _goalCounter = 0;
  private _lastLoopResult: LoopResult | null = null;
  private _done = false;
  private listeners: Listener[] = [];

  constructor(options: AudioEngineOptions = {}) {
    this.headless = options.headless ?? false;
  }

  get phase(): Phase { return this._phase; }
  get bpm(): number { return this._bpm; }
  get goalCounter(): number { return this._goalCounter; }
  get lastLoopResult(): LoopResult | null { return this._lastLoopResult; }
  get done(): boolean { return this._done; }

  subscribe(listener: Listener): () => void {
    this.listeners.push(listener);
    listener(this.snapshot());
    return () => { this.listeners = this.listeners.filter((l) => l !== listener); };
  }

  private snapshot(): EngineState {
    return {
      phase: this._phase,
      bpm: this._bpm,
      goalCounter: this._goalCounter,
      lastLoopResult: this._lastLoopResult,
      done: this._done,
    };
  }

  private emit(): void {
    const s = this.snapshot();
    for (const l of this.listeners) l(s);
  }

  // ---------- real-audio init ----------

  private async ensureAudio(): Promise<void> {
    if (this.headless) return;
    if (this.ctx !== null) return;
    this.ctx = new AudioContext();
    this.mic = new MicInput(this.ctx);
    this.pitch = new PitchDetector(this.ctx);
    this.backtrack = new BacktrackPlayer();
    await this.pitch.init();
    await this.mic.startFromMicrophone();
    this.pitch.connect(this.mic.source);
    this.pitch.onFrame((f) => this.segmenter.push(f));
  }

  // ---------- capture flow ----------

  async startCapture(backtrackId: string, minTempo: number): Promise<void> {
    await this.ensureAudio();
    if (!this.headless && this.backtrack !== null) {
      await this.backtrack.load(backtrackId);
      await this.backtrack.start(minTempo);
    }
    this.segmenter = new NoteSegmenter();
    this._phase = "capturing";
    this._bpm = minTempo;
    this.emit();
  }

  stopCapture(): ReferenceMelody {
    if (!this.headless && this.backtrack !== null) this.backtrack.stop();
    const notes = this.segmenter.flush();
    const loopLengthBeats = this.backtrack?.loopLengthBeats ?? 8;
    const secondsPerBeat = 60 / this._bpm;
    const refNotes: ReferenceMelody["notes"] = notes.map((n: PlayedNote) => ({
      midiNote: n.midiNote,
      beatPosition: n.onsetTime / secondsPerBeat,
      duration: (n.offsetTime - n.onsetTime) / secondsPerBeat,
    }));
    this.capturedReference = { notes: refNotes, loopLengthBeats };
    this._phase = "idle";
    this.emit();
    return this.capturedReference;
  }

  // ---------- practice flow ----------

  async startPractice(preset: Preset): Promise<void> {
    await this.ensureAudio();
    this.preset = preset;
    this._phase = "practicing";
    this._bpm = preset.settings.minTempo;
    this._goalCounter = 0;
    this._lastLoopResult = null;
    this._done = false;
    this.segmenter = new NoteSegmenter();

    if (!this.headless && this.backtrack !== null) {
      await this.backtrack.load(preset.backtrackId);
      this.backtrack.onLoopBoundary(() => this.handleLoopBoundary());
      await this.backtrack.start(this._bpm);
    }
    this.emit();
  }

  // headless variant for integration testing
  startPracticeHeadless(preset: Preset): void {
    if (!this.headless) throw new Error("Not in headless mode");
    this.preset = preset;
    this._phase = "practicing";
    this._bpm = preset.settings.minTempo;
    this._goalCounter = 0;
    this._lastLoopResult = null;
    this._done = false;
    this.segmenter = new NoteSegmenter();
    this.emit();
  }

  injectFrame(frame: PitchFrame): void {
    if (!this.headless) throw new Error("injectFrame is for headless mode only");
    this.segmenter.push(frame);
  }

  simulateLoopBoundary(): void {
    if (!this.headless) throw new Error("simulateLoopBoundary is for headless mode only");
    this.handleLoopBoundary();
  }

  private handleLoopBoundary(): void {
    if (this.preset === null) return;
    const played = this.segmenter.flush();
    const result = score(played, this.preset.referenceMelody, this.preset.settings.timingMode, this._bpm);
    const update = updateTempo(this._bpm, this._goalCounter, result, this.preset.settings);

    this._lastLoopResult = {
      bpm: this._bpm,
      score: result,
      nextBpm: update.nextBpm,
      goalCounter: update.goalCounter,
      done: update.done,
    };
    this._goalCounter = update.goalCounter;
    this._done = update.done;
    this._bpm = update.nextBpm;

    if (!this.headless && this.backtrack !== null) {
      if (update.done) {
        this.backtrack.stop();
        this._phase = "done";
      } else {
        this.backtrack.setBpm(update.nextBpm);
      }
    } else if (update.done) {
      this._phase = "done";
    }
    this.emit();
  }

  stop(): void {
    if (!this.headless && this.backtrack !== null) this.backtrack.stop();
    this._phase = "idle";
    this.emit();
  }
}
```

- [ ] **Step 4: Run integration tests**

Run: `npx vitest run tests/integration/AudioEngine.test.ts`
Expected: 3 tests pass.

- [ ] **Step 5: Run the full test suite to verify nothing regressed**

Run: `npm test`
Expected: all tests pass (~39 tests across all suites).

- [ ] **Step 6: Commit**

```bash
git add src/engine/AudioEngine.ts tests/integration/AudioEngine.test.ts
git commit -m "feat: AudioEngine coordinator with headless integration tests"
```

---

## Task 11: Mic permission gate UI

**Files:**
- Create: `src/ui/MicPermissionGate.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Write `src/ui/MicPermissionGate.tsx`**

```tsx
import { useState } from "react";

type Props = { onGranted: () => void };

export function MicPermissionGate({ onGranted }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);

  const request = async () => {
    setRequesting(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      onGranted();
    } catch (e) {
      setError(
        e instanceof Error && e.name === "NotAllowedError"
          ? "Microphone access denied. Please allow it in your browser settings and retry."
          : "Could not access the microphone. Check your audio device and retry."
      );
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Tempo Trainer</h1>
      <p>This app listens to you play. We need microphone access to score each pass.</p>
      <button onClick={request} disabled={requesting}>
        {requesting ? "Requesting…" : "Enable microphone"}
      </button>
      {error !== null && <p style={{ color: "crimson", marginTop: 16 }}>{error}</p>}
    </div>
  );
}
```

- [ ] **Step 2: Modify `src/App.tsx`** to use the gate

```tsx
import { useState } from "react";
import { MicPermissionGate } from "./ui/MicPermissionGate";

export function App() {
  const [micReady, setMicReady] = useState(false);
  if (!micReady) return <MicPermissionGate onGranted={() => setMicReady(true)} />;
  return <div style={{ padding: 32 }}>Mic enabled. (Setup screen coming next.)</div>;
}
```

- [ ] **Step 3: Verify it runs**

Run: `npm run dev` (Ctrl-C after confirming the page loads at the printed URL). Manually open the URL: the page should show the gate; clicking the button should request mic access (real browser prompt).

- [ ] **Step 4: Commit**

```bash
git add src/ui/MicPermissionGate.tsx src/App.tsx
git commit -m "feat: mic permission gate"
```

---

## Task 12: useEngine hook

**Files:**
- Create: `src/ui/useEngine.ts`

- [ ] **Step 1: Write `src/ui/useEngine.ts`**

```ts
import { useEffect, useRef, useState } from "react";
import { AudioEngine, type EngineState } from "../engine/AudioEngine";

export function useEngine(): { engine: AudioEngine; state: EngineState } {
  const engineRef = useRef<AudioEngine | null>(null);
  if (engineRef.current === null) engineRef.current = new AudioEngine();
  const engine = engineRef.current;

  const [state, setState] = useState<EngineState>({
    phase: "idle",
    bpm: 0,
    goalCounter: 0,
    lastLoopResult: null,
    done: false,
  });

  useEffect(() => engine.subscribe(setState), [engine]);

  return { engine, state };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/useEngine.ts
git commit -m "feat: useEngine React hook"
```

---

## Task 13: SetupScreen

**Files:**
- Create: `src/ui/SetupScreen.tsx`

- [ ] **Step 1: Write `src/ui/SetupScreen.tsx`**

```tsx
import { useState } from "react";
import { BACKTRACK_LIBRARY } from "../backtracks/library";
import type { PracticeSettings } from "../engine/types";

type Props = {
  onContinue: (backtrackId: string, settings: PracticeSettings) => void;
};

const defaults: PracticeSettings = {
  minTempo: 60,
  goalTempo: 120,
  stepUp: 5,
  stepDown: 5,
  missThresholdPct: 90,
  goalRunsRequired: 3,
  missCounterBehavior: "decrement",
  timingMode: "loose",
};

export function SetupScreen({ onContinue }: Props) {
  const [backtrackId, setBacktrackId] = useState(BACKTRACK_LIBRARY[0]!.id);
  const [s, setS] = useState<PracticeSettings>(defaults);

  const num = (key: keyof PracticeSettings) =>
    (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [key]: Number(e.target.value) });

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Setup</h1>

      <label>Backtrack
        <select value={backtrackId} onChange={(e) => setBacktrackId(e.target.value)}>
          {BACKTRACK_LIBRARY.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </label>

      <fieldset style={{ marginTop: 16 }}>
        <legend>Tempo</legend>
        <label>Min BPM <input type="number" value={s.minTempo} onChange={num("minTempo")} /></label>
        <label>Goal BPM <input type="number" value={s.goalTempo} onChange={num("goalTempo")} /></label>
        <label>Step up <input type="number" value={s.stepUp} onChange={num("stepUp")} /></label>
        <label>Step down <input type="number" value={s.stepDown} onChange={num("stepDown")} /></label>
      </fieldset>

      <fieldset style={{ marginTop: 16 }}>
        <legend>Scoring</legend>
        <label>Miss threshold (%) <input type="number" value={s.missThresholdPct} onChange={num("missThresholdPct")} /></label>
        <label>Clean runs at goal <input type="number" value={s.goalRunsRequired} onChange={num("goalRunsRequired")} /></label>
        <label>Counter on miss
          <select value={s.missCounterBehavior} onChange={(e) => setS({ ...s, missCounterBehavior: e.target.value as PracticeSettings["missCounterBehavior"] })}>
            <option value="reset">Reset to 0</option>
            <option value="stay">Stay</option>
            <option value="decrement">Decrement by 1</option>
          </select>
        </label>
        <label>Timing
          <select value={s.timingMode} onChange={(e) => setS({ ...s, timingMode: e.target.value as PracticeSettings["timingMode"] })}>
            <option value="loose">Loose</option>
            <option value="strict">Strict</option>
          </select>
        </label>
      </fieldset>

      <button
        style={{ marginTop: 24 }}
        disabled={s.minTempo >= s.goalTempo || s.minTempo <= 0}
        onClick={() => onContinue(backtrackId, s)}
      >
        Continue to capture
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/SetupScreen.tsx
git commit -m "feat: SetupScreen with backtrack picker and settings"
```

---

## Task 14: CaptureScreen

**Files:**
- Create: `src/ui/CaptureScreen.tsx`

- [ ] **Step 1: Write `src/ui/CaptureScreen.tsx`**

```tsx
import { useState } from "react";
import type { AudioEngine } from "../engine/AudioEngine";
import type { ReferenceMelody, PracticeSettings } from "../engine/types";

type Props = {
  engine: AudioEngine;
  backtrackId: string;
  settings: PracticeSettings;
  onCaptured: (reference: ReferenceMelody) => void;
};

const midiToName = (n: number): string => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const octave = Math.floor(n / 12) - 1;
  return `${names[n % 12]}${octave}`;
};

export function CaptureScreen({ engine, backtrackId, settings, onCaptured }: Props) {
  const [recording, setRecording] = useState(false);
  const [reference, setReference] = useState<ReferenceMelody | null>(null);

  const startRecording = async () => {
    setReference(null);
    setRecording(true);
    await engine.startCapture(backtrackId, settings.minTempo);
  };

  const stopRecording = () => {
    const ref = engine.stopCapture();
    setReference(ref);
    setRecording(false);
  };

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Capture your melody</h1>
      <p>Backtrack plays at {settings.minTempo} BPM. Play your melody once, cleanly.</p>

      {recording ? (
        <button onClick={stopRecording}>Stop recording</button>
      ) : (
        <button onClick={startRecording}>Start recording</button>
      )}

      {reference !== null && (
        <div style={{ marginTop: 24 }}>
          <h2>Detected notes ({reference.notes.length})</h2>
          <ol>
            {reference.notes.map((n, i) => (
              <li key={i}>
                {midiToName(n.midiNote)} @ beat {n.beatPosition.toFixed(2)} (dur {n.duration.toFixed(2)})
              </li>
            ))}
          </ol>
          <button onClick={startRecording}>Re-record</button>
          <button
            style={{ marginLeft: 8 }}
            disabled={reference.notes.length === 0}
            onClick={() => onCaptured(reference)}
          >
            Looks good — start practice
          </button>
        </div>
      )}
    </div>
  );
}
```

**Note:** Tap-to-correct individual notes (mentioned in the spec) is deferred to a follow-up; this initial CaptureScreen offers re-record only. Add a TODO comment in the file is *not* allowed per project conventions; instead, this deferral is documented in §15 of the spec.

- [ ] **Step 2: Commit**

```bash
git add src/ui/CaptureScreen.tsx
git commit -m "feat: CaptureScreen with reference recording and review"
```

---

## Task 15: BetweenLoopFlash + PracticeScreen

**Files:**
- Create: `src/ui/BetweenLoopFlash.tsx`
- Create: `src/ui/PracticeScreen.tsx`

- [ ] **Step 1: Write `src/ui/BetweenLoopFlash.tsx`**

```tsx
import { useEffect, useState } from "react";
import type { LoopResult } from "../engine/types";

type Props = { result: LoopResult | null };

export function BetweenLoopFlash({ result }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (result === null) return;
    setVisible(true);
    const id = setTimeout(() => setVisible(false), 800);
    return () => clearTimeout(id);
  }, [result]);

  if (!visible || result === null) return null;

  const clean = result.score.percentage >= 90;
  const delta = result.nextBpm - result.bpm;
  return (
    <div style={{
      position: "fixed", inset: 0, display: "flex",
      alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.45)", color: "white",
      fontSize: 48, pointerEvents: "none",
    }}>
      <div style={{ textAlign: "center" }}>
        <div>{clean ? "✓" : "✗"} {result.score.percentage}%</div>
        <div style={{ fontSize: 28, marginTop: 8 }}>
          {delta >= 0 ? "+" : ""}{delta} BPM → {result.nextBpm}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Write `src/ui/PracticeScreen.tsx`**

```tsx
import { useEffect } from "react";
import type { AudioEngine, EngineState } from "../engine/AudioEngine";
import type { Preset } from "../engine/types";
import { BetweenLoopFlash } from "./BetweenLoopFlash";

type Props = {
  engine: AudioEngine;
  state: EngineState;
  preset: Preset;
  onExit: () => void;
};

export function PracticeScreen({ engine, state, preset, onExit }: Props) {
  useEffect(() => {
    engine.startPractice(preset);
    return () => engine.stop();
  }, [engine, preset]);

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Practice</h1>
      <div style={{ fontSize: 72, fontWeight: "bold" }}>{state.bpm} BPM</div>
      <div>
        Goal runs at {preset.settings.goalTempo} BPM: {state.goalCounter} / {preset.settings.goalRunsRequired}
      </div>
      <button style={{ marginTop: 24 }} onClick={onExit}>
        {state.done ? "Done — back to setup" : "Stop session"}
      </button>
      <BetweenLoopFlash result={state.lastLoopResult} />
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/ui/BetweenLoopFlash.tsx src/ui/PracticeScreen.tsx
git commit -m "feat: PracticeScreen with between-loop flash overlay"
```

---

## Task 16: App routing — wire it all together

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Rewrite `src/App.tsx`**

```tsx
import { useState } from "react";
import { MicPermissionGate } from "./ui/MicPermissionGate";
import { SetupScreen } from "./ui/SetupScreen";
import { CaptureScreen } from "./ui/CaptureScreen";
import { PracticeScreen } from "./ui/PracticeScreen";
import { useEngine } from "./ui/useEngine";
import type { Preset, PracticeSettings, ReferenceMelody } from "./engine/types";

type Screen = "mic" | "setup" | "capture" | "practice";

export function App() {
  const { engine, state } = useEngine();
  const [screen, setScreen] = useState<Screen>("mic");
  const [backtrackId, setBacktrackId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PracticeSettings | null>(null);
  const [reference, setReference] = useState<ReferenceMelody | null>(null);

  if (screen === "mic") {
    return <MicPermissionGate onGranted={() => setScreen("setup")} />;
  }

  if (screen === "setup") {
    return (
      <SetupScreen
        onContinue={(bId, s) => {
          setBacktrackId(bId);
          setSettings(s);
          setScreen("capture");
        }}
      />
    );
  }

  if (screen === "capture" && backtrackId !== null && settings !== null) {
    return (
      <CaptureScreen
        engine={engine}
        backtrackId={backtrackId}
        settings={settings}
        onCaptured={(ref) => {
          setReference(ref);
          setScreen("practice");
        }}
      />
    );
  }

  if (screen === "practice" && backtrackId !== null && settings !== null && reference !== null) {
    const preset: Preset = {
      id: "session",
      name: "Session",
      backtrackId,
      settings,
      referenceMelody: reference,
      createdAt: Date.now(),
    };
    return (
      <PracticeScreen
        engine={engine}
        state={state}
        preset={preset}
        onExit={() => setScreen("setup")}
      />
    );
  }

  return null;
}
```

- [ ] **Step 2: Verify build**

Run: `npm run build`
Expected: clean.

- [ ] **Step 3: Run dev server and walk the flow manually**

Run: `npm run dev`

Open the printed URL. Confirm:
- Mic gate appears; "Enable microphone" prompts the browser.
- After grant, Setup appears.
- "Continue to capture" goes to Capture; Start/Stop recording works; detected notes list appears.
- "Looks good — start practice" goes to Practice; BPM readout shows the current tempo.

(Audio quality assessment is in MANUAL_TESTING.md in the next task.)

- [ ] **Step 4: Commit**

```bash
git add src/App.tsx
git commit -m "feat: wire all screens through App routing"
```

---

## Task 17: Manual testing checklist + README

**Files:**
- Create: `MANUAL_TESTING.md`
- Create: `README.md`

- [ ] **Step 1: Write `MANUAL_TESTING.md`**

```markdown
# Manual Testing

Automated tests cover pure logic and integration with fake audio. The items below need a real browser, a real guitar, and real ears.

## Setup
- Plug guitar into an audio interface (or use built-in mic on a quiet acoustic).
- **Use headphones** to avoid backtrack bleed into the mic.
- Browser: Chrome 120+, Firefox 120+, or Safari 16+.

## Smoke test (every release)
- [ ] Page loads, mic gate appears.
- [ ] Granting mic moves to Setup.
- [ ] Each backtrack in the library plays without glitches at 60, 100, and 140 BPM.
- [ ] Capture: playing 4 distinct notes is detected as 4 notes (no doubles, no drops).
- [ ] Capture: playing the same note 4 times in a row is detected as 4 notes (not 1 long note).
- [ ] Practice: 3 clean passes in a row advance the goal counter.
- [ ] Practice: a sloppy pass drops the tempo by `stepDown`.
- [ ] At goal tempo with goal-runs-required clean passes, session ends.

## Pitch detection sanity
- [ ] Open low E (E2, MIDI 40) detects as 40, not 52 (octave-off).
- [ ] String bends within a half-step do not split into two notes.
- [ ] Background noise (talking nearby) does not trigger spurious notes when not playing.

## Timing
- [ ] In Loose mode, playing ±0.4 beats off scores correct.
- [ ] In Strict mode, playing ±0.2 beats off scores wrong.

## Latency feel
- [ ] On Chrome desktop with USB interface, the between-loop flash arrives within ~1s of the loop boundary (no perceived hang).
- [ ] Tempo change at loop boundary is audibly clean (no click/glitch).

## Browser matrix
- [ ] Chrome desktop (macOS)
- [ ] Safari iOS — only required before MVP ship; expect higher mic latency
- [ ] Chrome Android — only required before MVP ship

## Known limitations (not bugs)
- Octave-off detection on very low notes (E2 fundamental ambiguity) — mitigated by median pitch but not eliminated.
- Mic + speaker bleed will cause false notes; headphones required.
- No reference-note-by-note correction yet; re-record if transcription is off.
```

- [ ] **Step 2: Write `README.md`**

```markdown
# Tempo Trainer

A web app that helps guitarists build playing speed by automating the slow-then-faster practice loop. You record a reference melody once, then practice over a built-in backtrack; tempo speeds up on clean passes and slows down on misses. Session ends after a configurable number of clean runs at your goal tempo.

## Status
Proof-of-concept. Single-user, browser-only, no backend.

## Development

```bash
npm install
npm run dev    # http://localhost:5173
npm test       # unit + integration
npm run build  # production build into dist/
```

## Spec
`docs/superpowers/specs/2026-05-12-tempo-trainer-design.md`

## Manual testing
`MANUAL_TESTING.md`
```

- [ ] **Step 3: Commit**

```bash
git add MANUAL_TESTING.md README.md
git commit -m "docs: manual testing checklist and README"
```

---

## Task 18: Final verification

**Files:** (none — verification only)

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 2: Run the production build**

Run: `npm run build`
Expected: clean build, `dist/` directory produced, no TypeScript errors.

- [ ] **Step 3: Run the dev server and walk the manual smoke test**

Run: `npm run dev`. Walk through the smoke-test items in `MANUAL_TESTING.md`. Note any deviations.

- [ ] **Step 4: Final commit (if anything was tweaked)**

```bash
git status
# If anything is dirty:
git add -A
git commit -m "chore: final verification fixes"
```

---

## Self-review

**Spec coverage** — each spec section maps to a task:
- §3 Decisions: implemented across Tasks 7 (backtrack library), 8 (PitchDetector), 9 (MicInput), 13 (settings UI).
- §4 Configurable params: Task 3 (controller), Task 13 (Setup UI).
- §5 User flow: Tasks 11, 13, 14, 15, 16.
- §6 Architecture: structure of `src/` follows the spec exactly.
- §7 Components: each React component is a task; each engine module is a task.
- §8 TempoController: Task 3, with exhaustive tests covering every spec rule.
- §9 Data flow: Task 10 implements it end-to-end and the integration test exercises it.
- §10 Error handling: mic permission denial (Task 11), confidence/median in segmenter (Task 5).
- §11 Testing strategy: Tasks 3-6, 10 (automated); Task 17 (manual).
- §12 Persistence: Task 6 (SessionStore). Note: the App in Task 16 doesn't yet wire SessionStore to load/save presets — it builds the preset in-memory each session. Persisting presets across reloads is a follow-up; this matches the POC's "use it yourself first" scope.
- §13 Deployment: README.md mentions build; explicit Vercel/Netlify config is deferred until first deploy.

**Gaps explicitly accepted:**
- Tap-to-correct individual reference notes (Task 14 supports re-record only).
- Preset save/load UI (SessionStore is implemented and tested, but not yet plumbed to the App).
- Visibility-pause / resume prompt (spec §10) — Tone.js auto-pauses on tab hide; the resume prompt is a follow-up.

These are noted here so the engineer doesn't add them mid-execution; they're scoped as follow-up tasks after the core loop is validated end-to-end.

**Placeholder scan:** no TBDs, no "implement later" in steps. Empirical-tuning open questions (timing windows, confidence threshold, flash duration) are exposed as named constants that can be adjusted.

**Type consistency:** `ReferenceMelody`, `PlayedNote`, `PitchFrame`, `PracticeSettings`, `Preset`, `LoopResult` are defined once in `types.ts` and used identically downstream. The `score()` and `updateTempo()` signatures match between definition and call sites in Task 10.
