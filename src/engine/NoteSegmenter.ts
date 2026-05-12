import type { PitchFrame, PlayedNote } from "./types";

const CONFIDENCE_THRESHOLD = 0.85;
const SILENCE_FRAMES_TO_END = 8;
const PITCH_SHIFT_THRESHOLD = 0.5;
const MIN_NOTE_DURATION_S = 0.05;
// How many consecutive frames at a shifted pitch are needed to confirm a split.
// This lets brief outlier frames (octave flips) be absorbed by the median
// while still splitting on a genuine sustained pitch change.
const PITCH_SHIFT_CONFIRM_FRAMES = 5;

type InProgress = {
  midiNotes: number[];
  onsetTime: number;
  lastQualifyingTime: number;
  silentRun: number;
  // Frames that are consistently shifted away from the running median.
  // Counts consecutive qualifying frames that differ by > PITCH_SHIFT_THRESHOLD.
  shiftRun: number;
  // The pitch being accumulated in shiftRun (reset when shiftRun resets).
  shiftMidi: number | null;
  // Timestamp of the first frame in the current shift run.
  shiftStartTime: number | null;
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
          shiftRun: 0,
          shiftMidi: null,
          shiftStartTime: null,
        };
        return;
      }
      // Reset silence counter since we have a qualifying frame.
      this.current.silentRun = 0;

      const runningMedian = median(this.current.midiNotes);
      if (Math.abs(midi - runningMedian) > PITCH_SHIFT_THRESHOLD) {
        // This frame differs from the current note's median.
        // Only confirm a split after PITCH_SHIFT_CONFIRM_FRAMES consecutive
        // shifted frames at the same new pitch — brief outliers are absorbed.
        if (
          this.current.shiftMidi !== null &&
          Math.abs(midi - this.current.shiftMidi) <= PITCH_SHIFT_THRESHOLD
        ) {
          // Continuing the same shifted pitch.
          this.current.shiftRun += 1;
        } else {
          // New shifted pitch (or first shifted frame after stable note).
          this.current.shiftRun = 1;
          this.current.shiftMidi = midi;
          this.current.shiftStartTime = frame.timestamp;
        }

        if (this.current.shiftRun >= PITCH_SHIFT_CONFIRM_FRAMES) {
          // Sustained pitch change confirmed — finalize current note and start new.
          const splitOnset = this.current.shiftStartTime ?? frame.timestamp;
          this.finalizeCurrent(this.current.lastQualifyingTime);
          this.current = {
            midiNotes: [midi],
            onsetTime: splitOnset,
            lastQualifyingTime: frame.timestamp,
            silentRun: 0,
            shiftRun: 0,
            shiftMidi: null,
            shiftStartTime: null,
          };
        }
        // Whether confirming or still accumulating shift frames, don't add this
        // midi to the current note's midiNotes (it's an outlier until confirmed).
        return;
      }

      // Frame is within range of the current note — absorb it.
      this.current.midiNotes.push(midi);
      this.current.lastQualifyingTime = frame.timestamp;
      this.current.shiftRun = 0;
      this.current.shiftMidi = null;
      this.current.shiftStartTime = null;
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
