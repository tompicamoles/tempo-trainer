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
