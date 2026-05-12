import { useMemo, useState } from "react";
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
  const [sessionCreatedAt, setSessionCreatedAt] = useState<number>(0);

  const preset = useMemo<Preset | null>(() => {
    if (backtrackId === null || settings === null || reference === null) return null;
    return {
      id: "session",
      name: "Session",
      backtrackId,
      settings,
      referenceMelody: reference,
      createdAt: sessionCreatedAt,
    };
  }, [backtrackId, settings, reference, sessionCreatedAt]);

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
          setSessionCreatedAt(Date.now());
          setScreen("practice");
        }}
      />
    );
  }

  if (screen === "practice" && preset !== null) {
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
