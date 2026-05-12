# Tempo Trainer — Design Spec

**Date:** 2026-05-12
**Status:** Approved for implementation planning
**Scope:** Personal proof-of-concept; designed so it can grow to an MVP for a handful of musicians, and eventually a real product if PMF emerges.

## 1. Problem and goal

Guitarists who want to play a melody at speed typically practice with a metronome or backtrack: start slow, gradually speed up. The discipline of *only* speeding up when you've played cleanly, and *slowing down* when you've slipped, is what makes practice efficient — but doing it manually with a metronome dial is friction-heavy and easy to fudge.

**Goal:** an app that automates this loop. The musician plays a melody over a backtrack; the app listens, scores each pass, and adjusts the backtrack tempo automatically. The session ends when the musician has played the melody cleanly a configurable number of times at their goal tempo.

## 2. Target user and scope

- **POC user:** the author (solo guitarist).
- **MVP audience:** a handful of musician friends, after the POC convinces the author.
- **Eventual audience:** a wider product if PMF is reachable.
- **Out of scope for this spec:** accounts, cloud sync, social features, marketing site, native mobile apps, polyphonic playing, multiple instruments.

## 3. Core design decisions

| Decision | Choice | Notes |
|---|---|---|
| Instrument | Monophonic guitar | Single-note lines only. No chords. |
| Melody source | Reference recording (primary) + built-in library | User plays the melody once at min tempo; that becomes the reference. Library is bundled examples. |
| Scoring dimension | Pitch + timing | Timing strictness is a per-preset toggle (strict / loose). |
| Session flow | Continuous loop with between-loop flash | Backtrack never stops mid-session; a brief overlay between loops shows the result and tempo change. |
| Platform | Web app (SPA) | Lowest install friction. Modern desktop and mobile browsers. |
| Backtrack source | Built-in tempo-flexible library (MIDI-driven) | User-uploaded backtracks deferred to Phase 2. |
| Tech stack | Vite + React + Tone.js + Pitchy | No SSR, no router for v1. Static hosting. |

## 4. Configurable practice parameters

All settings are per-preset and editable in the Setup screen. Defaults are the POC defaults; users can change any of them.

| Setting | Default | Notes |
|---|---|---|
| Min tempo (BPM) | user-provided | Tempo floor. No default; required at preset creation. |
| Goal tempo (BPM) | user-provided | Tempo ceiling. No default; required at preset creation. |
| Step up (BPM) | +5 | Added to current BPM after a clean run. |
| Step down (BPM) | -5 | Subtracted from current BPM after a missed run. |
| Miss threshold (%) | 90 | Run is clean if `correctNotes / totalNotes ≥ threshold`. Otherwise missed. |
| Goal runs required | 3 | Number of clean runs at goal tempo required to end the session. |
| Counter-on-miss behavior | Decrement by 1 | After the goal counter has started accumulating, what happens to it on a miss. Options: `reset` (back to 0), `stay` (unchanged), `decrement` (`max(0, c-1)`). |
| Timing mode | Loose | `strict` = tight onset window; `loose` = wide onset window. Window sizes are an empirical-tuning open question (see §15). |

## 5. User flow

### 5.1 First-time session

1. Boot → mic permission request → backtrack library shown.
2. **Setup screen:** pick a backtrack, set practice parameters, save as preset.
3. **Capture screen:** record reference. The backtrack starts at min tempo with a one-bar count-in. User plays the melody once. App detects notes and shows a transcription review with an option to re-record or tap-to-correct individual notes.
4. **Practice screen:** continuous loop. Each bar-cycle is scored. Between-loop flash overlay shows `clean ✓ +5 BPM` or `missed ✗ -5 BPM`. Goal counter visible. Session ends automatically when `goalCounter ≥ goalRunsRequired`, or user can stop manually.

### 5.2 Returning session

User picks an existing preset (which includes the reference melody and parameters) and goes straight to the Practice screen.

## 6. Architecture

Single-page React app + a headless audio engine that lives outside React state.

```
+----------------------------------------------------+
|  React UI                                          |
|  - SetupScreen                                     |
|  - CaptureScreen                                   |
|  - PracticeScreen                                  |
|  - useEngine() hook (subscribe to engine state)    |
+-----------------------+----------------------------+
                        |
                        | commands / state subscription
                        |
+-----------------------v----------------------------+
|  AudioEngine (singleton, plain TS)                 |
|  +----------------+   +---------------------+      |
|  | BacktrackPlayer|   | MicInput            |      |
|  | (Tone.js)      |   | (getUserMedia +     |      |
|  |                |   |  AudioWorklet)      |      |
|  +-------+--------+   +----------+----------+      |
|          |                       |                 |
|          | bar events            | float32 frames  |
|          |                       v                 |
|          |            +----------+----------+      |
|          |            | PitchDetector       |      |
|          |            | (Pitchy in worklet) |      |
|          |            +----------+----------+      |
|          |                       |                 |
|          |                       v                 |
|          |            +----------+----------+      |
|          +----------> | NoteSegmenter       |      |
|                       +----------+----------+      |
|                                  |                 |
|                                  v                 |
|       +---------+      +---------+---------+       |
|       | Scorer  | <----+ played notes /    |       |
|       |         |      | reference melody  |       |
|       +----+----+      +-------------------+       |
|            |                                       |
|            v                                       |
|       +----+----+                                  |
|       | TempoCtl|--+                               |
|       +---------+  |                               |
|                    | nextBpm, goalCounter, done    |
|                    v                               |
|           BacktrackPlayer.setBpm                   |
|           Emit "loopComplete" to UI                |
+----------------------------------------------------+
                        |
                        v
                  +-----+-----+
                  | SessionStore (IndexedDB)  presets + reference recordings
                  +-----------+
```

## 7. Components

### 7.1 React components
- `App` — boot, mic permission gate, screen routing, holds active preset in context.
- `SetupScreen` — backtrack picker, parameters form, "start practicing" button.
- `CaptureScreen` — record reference, transcription review, tap-to-correct individual notes, re-record.
- `PracticeScreen` — large BPM readout, current-loop progress, between-loop flash overlay (~800ms), goal counter, stop-session button.
- `useEngine()` — hook exposing engine state (current BPM, last loop result, goal counter) and commands (start, stop, recordReference).

### 7.2 Engine modules (plain TS, framework-free)
- `AudioEngine` — top-level coordinator; owns lifecycle; exposes a minimal command + observable-state API to React.
- `BacktrackPlayer` — Tone.js wrapper. Loads a MIDI-driven backtrack (drums + bass synth). Exposes `setBpm`, `start`, `stop`. Emits bar-boundary events.
- `MicInput` — `getUserMedia` + AudioWorklet pipeline. Provides float32 frames. Accepts a fake source in tests.
- `PitchDetector` — Pitchy inside an AudioWorklet. Emits `{ midiNote, confidence, timestamp }` at ~10ms cadence. Drops frames with confidence < 0.85.
- `NoteSegmenter` — turns the frame stream into discrete notes `{ midiNote, onsetTime, offsetTime }`. Uses median-of-N pitch over the sustain (not first frame) to resist octave errors. Tolerates ~80ms of sub-threshold frames inside a held note.
- `ReferenceMelody` — pure data: `[{ midiNote, beatPosition, duration }]`. Positions are stored relative to the bar grid, not in wall-clock time, so the reference is tempo-agnostic.
- `Scorer` — pure function `(played, reference, timingMode) → { correctCount, totalCount, percentage, timingErrors }`.
- `TempoController` — pure state machine; see Section 8.
- `SessionStore` — IndexedDB CRUD for presets and reference recordings. Falls back to in-memory when IndexedDB is blocked (private browsing).

**Why this split:** `Scorer` and `TempoController` are pure functions — exhaustively testable. `MicInput` and `PitchDetector` are I/O-heavy but have narrow interfaces, easily faked. React components stay dumb.

## 8. The TempoController state machine

This is the pure core of the practice logic. It is a single function with no side effects.

**Inputs:**
- `currentBpm`
- `goalCounter`
- `lastResult` = `{ percentage }`
- `settings` = `{ minTempo, goalTempo, stepUp, stepDown, missThresholdPct, goalRunsRequired, missCounterBehavior }`

**Logic:**

```
clean = lastResult.percentage >= settings.missThresholdPct

if clean:
    if currentBpm >= settings.goalTempo:
        goalCounter = goalCounter + 1
        nextBpm    = settings.goalTempo            // cap at goal, no overshoot
    else:
        nextBpm    = min(currentBpm + settings.stepUp, settings.goalTempo)
        // goalCounter unchanged until we are AT goal tempo
else:
    nextBpm = max(currentBpm - settings.stepDown, settings.minTempo)
    switch settings.missCounterBehavior:
        case "reset":     goalCounter = 0
        case "stay":      // no change
        case "decrement": goalCounter = max(0, goalCounter - 1)   // POC default

done = goalCounter >= settings.goalRunsRequired
return { nextBpm, goalCounter, done }
```

**Edge cases the function handles explicitly:**
- At `minTempo` and missed: stays at `minTempo` (no underflow).
- At `goalTempo` and clean: stays at `goalTempo` (no overshoot), counter advances.
- Step that would overshoot the goal: clamped to `goalTempo`.

## 9. Data flow — practice loop

**Definition: "one run" = one full pass through the backtrack's loop.** Each built-in backtrack has a fixed loop length (e.g., 8 bars) defined in its MIDI source. The reference melody is captured within one such loop, with each note's `beatPosition` stored relative to the start of the loop. Subsequent passes are scored against that reference.

Per-pass sequence:

1. `NoteSegmenter` accumulates the user's played notes since the last loop boundary.
2. `BacktrackPlayer` fires a `loopBoundary` event when its bar counter wraps back to bar 1 of the loop.
3. `AudioEngine` calls `NoteSegmenter.flush()` → `playedNotes`.
4. `AudioEngine` calls `Scorer.score(playedNotes, referenceMelody, timingMode)` → `result`.
5. `AudioEngine` calls `TempoController.update(currentBpm, goalCounter, result, settings)` → `{ nextBpm, goalCounter, done }`.
6. `AudioEngine` emits `loopComplete` event → React shows between-loop flash (~800ms).
7. If `done`: `BacktrackPlayer.stop()`, session ends. Else: `BacktrackPlayer.setBpm(nextBpm)` (takes effect at the start of the next loop, not mid-loop, to avoid audible glitches and to keep the next pass at a single consistent tempo).

## 10. Error handling and edge cases

### Hard failures (dedicated UI)
- Mic permission denied → re-request prompt.
- No audio input device → suggest checking the audio interface.
- AudioWorklet / WebAudio unsupported (very old browser) → version-too-old screen.
- IndexedDB blocked → fall back to in-memory; warn that presets won't persist this session.

### Soft failures (handled silently)
- Background noise → `PitchDetector` confidence threshold + minimum sustained duration (~50ms) filter spurious frames.
- Octave ambiguity → median-of-N pitch over the note's sustain, not first frame.
- Brief silence inside a held note → up to ~80ms of sub-threshold frames tolerated.
- User stops playing mid-loop → that loop scores 0%, counts as a miss, tempo drops normally.

### Explicit rules
- Stuck at `minTempo`, still missing → loop continues at `minTempo`, goal counter never advances. No "game over"; user bails via Stop.
- Tab loses focus → Tone.js Transport pauses automatically; on visibility return, prompt "resume practice?" rather than auto-resuming.
- Mic + speaker bleed → out of scope for POC. Recommend headphones; document this. Future toggle for "using audio interface" + echo cancellation.

## 11. Testing strategy

### Unit (Vitest, fast, exhaustive)
- `TempoController` — table-driven over: clean vs miss × below/at/above goal × every `missCounterBehavior` × step sizes that hit/exceed floors. ~30–40 cases.
- `Scorer` — fixture pairs covering perfect match, single wrong pitch, extra note, missing note, late notes at various offsets (strict and loose), all wrong, partial percentages around the threshold.
- `NoteSegmenter` — synthetic pitch-frame streams: clean sustained, brief dropout mid-note, noisy run-up, octave flip mid-note.

### Integration (medium speed)
- `AudioEngine` end-to-end with a fake `MicInput` source. Feed pre-recorded note sequences; assert the full pipeline (segmenter → scorer → controller) produces expected loop results.
- `SessionStore` with `fake-indexeddb`.

### Manual (documented in `MANUAL_TESTING.md`, not automated)
- Real guitar end-to-end session.
- Pitch detection latency check on Chrome desktop, Safari iOS, Chrome Android.
- Audible cleanness of mid-session tempo changes.
- Headphones vs laptop-speaker bleed comparison.

### Explicitly skipped
- Playwright/E2E. The valuable part would be real audio I/O, which Playwright can't drive. Integration tier covers UI ↔ engine wiring already.
- Visual regression. UI is utilitarian.

## 12. Persistence

IndexedDB via `idb` (small wrapper):
- `presets` — `{ id, name, backtrackId, settings, referenceMelody, createdAt }`
- `recentSessions` — optional; outcome of each session, for future progress tracking.

No remote backend in v1.

## 13. Deployment

- Static build (`vite build`) deployed to Vercel or Netlify on each push to `main`.
- HTTPS required (mic API). Both hosts handle this out of the box.

## 14. Phase 2 (out of scope for this spec, listed to anchor decisions)

- User-uploaded backtracks (requires JS time-stretch lib — SoundTouch-JS or Rubberband-WASM).
- Mic latency calibration screen.
- Shareable preset links (would justify adding a router).
- Public landing page (only this would justify SSR, and only for that page).
- Optional cloud sync of presets.
- Library of curated melodies bundled with the app.

## 15. Open questions to resolve during implementation

These are intentionally not pinned in the spec because they need empirical tuning:
- Exact onset timing window (ms) for `strict` vs `loose` timing modes.
- `PitchDetector` confidence threshold — `0.85` is a starting point; may need adjustment per pickup type.
- Between-loop flash duration — `~800ms` is a starting point; tune for "doesn't break flow but is readable."
- Initial set of MIDI-driven backtracks to bundle (key, style, length).
