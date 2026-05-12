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
