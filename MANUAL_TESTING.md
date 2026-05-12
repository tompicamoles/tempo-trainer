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
