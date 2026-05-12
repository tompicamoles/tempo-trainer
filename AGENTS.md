# AGENTS.md

Guide for agents (and humans) working on Tempo Trainer.

## What this is

A browser-only POC. Guitarist records a reference melody, app loops a backtrack and scores each pass; tempo speeds up on clean runs, slows down on misses, session ends after N clean runs at goal tempo.

Status: **proof-of-concept**. Single user (the author). Not deployed. No backend, no accounts, no analytics.

## Source of truth

- **Design spec:** `docs/superpowers/specs/2026-05-12-tempo-trainer-design.md` — what the app does and why.
- **Implementation plan:** `docs/superpowers/plans/2026-05-12-tempo-trainer.md` — the original 18-task build. Useful as a structural reference; some bugs in its prescribed code were fixed during execution (see commit history).
- **Manual testing:** `MANUAL_TESTING.md` — what to walk through with a real guitar before declaring a change "works."

When making changes, read the spec section the change touches before editing code.

## Commands

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 43 tests, all should pass
npm run build    # tsc --noEmit && vite build
```

CI is not configured. If you add it, gate on `npm test && npm run build`.

## Architecture in one breath

A React SPA + a framework-independent `AudioEngine` (plain TypeScript). React subscribes to engine state via a hook; it never touches WebAudio directly. The engine's pure modules (TempoController, Scorer, NoteSegmenter) carry the practice-loop logic and are exhaustively unit-tested. I/O modules (BacktrackPlayer, PitchDetector, MicInput) have narrow interfaces and are exercised through manual testing.

## File map

```
src/
  engine/                  Audio + practice-loop logic (no React)
    types.ts               Single source of truth for shared types
    TempoController.ts     Pure: next-tempo state machine
    Scorer.ts              Pure: played-notes vs reference
    NoteSegmenter.ts       Stateful pure: pitch frames → discrete notes
    MicInput.ts            getUserMedia wrapper, injectable for tests
    pitch-worklet.ts       AudioWorkletProcessor running Pitchy
    PitchDetector.ts       Main-thread wrapper around the worklet
    BacktrackPlayer.ts     Tone.js wrapper, emits loop boundaries
    AudioEngine.ts         Coordinator. Owns the pipeline. Headless mode for tests.
  store/
    SessionStore.ts        IndexedDB CRUD for presets (built, not yet wired)
  backtracks/
    library.ts             Catalog + getBacktrack(id)
    blues-in-a.ts          32-beat loop, Tone.js sequences
    pentatonic-vamp.ts     16-beat loop
  ui/
    MicPermissionGate.tsx  Gate before everything else
    SetupScreen.tsx        Pick backtrack, configure settings
    CaptureScreen.tsx      Record reference, review detected notes
    PracticeScreen.tsx     Main practice UI
    BetweenLoopFlash.tsx   Per-loop result overlay
    useEngine.ts           React hook subscribing to AudioEngine state
  App.tsx                  Screen routing, holds session state
  main.tsx                 React entry
tests/
  unit/                    TempoController, Scorer, NoteSegmenter
  integration/             AudioEngine (headless), SessionStore (fake-indexeddb)
```

## Conventions

- **TDD for new engine logic.** Write the failing test, run it, implement, run it. Pure modules (`TempoController`, `Scorer`, `NoteSegmenter`, future ones) live or die by tests — they have no manual fallback.
- **Pure modules stay pure.** No imports of `Tone`, `idb`, browser globals, or React. If you find yourself wanting to import them in `Scorer.ts` or `TempoController.ts`, the abstraction is breaking — pass data in, return data out.
- **Headless seam in `AudioEngine`.** New integration tests use `new AudioEngine({ headless: true })` and `injectFrame` / `simulateLoopBoundary`. Do not test through real WebAudio — there's no fake.
- **Comments:** default to none. Only write a comment for non-obvious *why* (a hidden constraint, a workaround for an actual bug, an invariant that's easy to break). Code that's clear on its own gets no comment.
- **Validation at boundaries, not inside.** User input (SetupScreen) validates. `TempoController` does not validate that `goalRunsRequired > 0` — that's the UI's job.
- **Strict TypeScript.** `noUncheckedIndexedAccess` is on. Don't silence it with `as`/`!` unless you've thought about why.
- **One commit per logical change.** The existing log uses `feat:` / `fix:` / `test:` / `docs:` / `chore:` prefixes; follow that.

## Known footguns (we've already hit these)

1. **Don't construct React-effect deps inside `render`.** `App.tsx` originally built `preset` fresh every render with `Date.now()`; `PracticeScreen`'s `useEffect([engine, preset])` reset the engine every loop. The current code memoizes preset (`useMemo` keyed on stable inputs + `sessionCreatedAt`). Don't break this — any new effect that depends on session-shaped state needs the same treatment.

2. **`AudioContext.currentTime` is absolute, not loop-relative.** Pitch frames carry absolute audio time. `AudioEngine` normalizes by subtracting `loopStartTime` before scoring or producing reference beats. Any new code that reads `n.onsetTime` for scoring/positioning must use the same convention — work in loop-relative seconds, then divide by `secondsPerBeat`.

3. **Tone.js v15 getter API.** Use `Tone.getTransport()`, `Tone.getDestination()`, `Tone.getDraw()`. The deprecated singletons (`Tone.Transport`, etc.) still exist but TypeScript flags them.

4. **AudioWorklet asset import:** `import workletUrl from "./pitch-worklet.ts?url"` — note `?url`, not `?worker&url`. Worklets are not Web Workers in Vite's eyes.

5. **`fake-indexeddb` blocks `deleteDatabase` while a connection is open.** `SessionStore.close()` exists for this reason; tests must call it before `indexedDB.deleteDatabase` in teardown.

6. **Scorer is greedy with a `used` set, not a single index.** Don't "simplify" it back to `playedIdx++`; that bug was caught and fixed (see commit `b2cc952`).

## Prioritized backlog

These are the next things worth doing, roughly in order:

1. **Real-mode integration test.** The bugs that broke the real-mic path (fixed in `55e74c6` and `a1c90b0`) were invisible to the headless test. A test with a stub `BacktrackPlayer` and a non-zero starting `AudioContext.currentTime` would have caught them. Add it before the next round of audio changes.
2. **Manual testing pass on a real guitar.** Walk `MANUAL_TESTING.md` end-to-end. The POC has never been used live. Expect tuning to be needed (timing windows, confidence threshold, between-loop flash duration).
3. **Wire `SessionStore` into `App`.** Persist presets across reloads; show a "recent presets" list on Setup. The store is built and tested — just unplugged.
4. **One-bar count-in during capture** (spec §5.1, not implemented). The first bar after "Start recording" should be silent for the user — give them time to grab the guitar. Frames during the count-in should be discarded.
5. **Mic-latency calibration knob.** Single "shift all played-note onsets by N ms" setting. Big real-world scoring improvement for USB interfaces.
6. **Tap-to-correct individual notes on CaptureScreen.** Currently the only recourse for a wrong transcription is re-record. Tap the note → pick a new MIDI value.
7. **Resume prompt on tab-blur return** (spec §10). Tone.js auto-pauses but doesn't ask before resuming.

Phase 2 (user-uploaded backtracks, shareable preset URLs, public landing page) is in the spec's §14 but not on this list — get the loop solid first.

## Things to NOT do

- Don't add SSR or a router. The app has three screens and zero remote data. Keep the SPA.
- Don't add a state management library. The state is small and lives at App.
- Don't restructure pure modules to share state. They're small and decoupled on purpose.
- Don't introduce a backend without a concrete reason. The whole POC works offline.
- Don't bypass the headless seam in tests — if a piece of logic needs real audio, document it as manual-only instead.

## Where to look first

- A bug in tempo progression → `TempoController.ts` + `tests/unit/TempoController.test.ts`.
- A bug in note matching/timing → `Scorer.ts` + `tests/unit/Scorer.test.ts`.
- "It detects two notes when I played one" / "wrong note detected" → `NoteSegmenter.ts` + worklet confidence threshold.
- "The backtrack glitches when tempo changes" → `BacktrackPlayer.ts`, specifically the loop-boundary scheduling.
- "The session resets randomly" → `App.tsx` preset-memoization or `PracticeScreen.tsx` effect deps.
- "Score is always 0%" → check timestamp normalization in `AudioEngine.handleLoopBoundary` and the worklet's `timestamp` field.
