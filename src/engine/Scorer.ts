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
  const percentage =
    totalCount === 0 ? 0 : Math.round((correctCount / totalCount) * 100);

  return { correctCount, totalCount, percentage, timingErrors };
}
