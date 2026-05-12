import { useState } from "react";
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
          setScreen("practice");
        }}
      />
    );
  }

  if (screen === "practice" && backtrackId !== null && settings !== null && reference !== null) {
    const preset: Preset = {
      id: "session",
      name: "Session",
      backtrackId,
      settings,
      referenceMelody: reference,
      createdAt: Date.now(),
    };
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
