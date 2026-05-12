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
