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
