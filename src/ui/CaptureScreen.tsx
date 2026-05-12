import { useState } from "react";
import type { AudioEngine } from "../engine/AudioEngine";
import type { ReferenceMelody, PracticeSettings } from "../engine/types";

type Props = {
  engine: AudioEngine;
  backtrackId: string;
  settings: PracticeSettings;
  onCaptured: (reference: ReferenceMelody) => void;
};

const midiToName = (n: number): string => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const octave = Math.floor(n / 12) - 1;
  return `${names[n % 12]}${octave}`;
};

export function CaptureScreen({ engine, backtrackId, settings, onCaptured }: Props) {
  const [recording, setRecording] = useState(false);
  const [reference, setReference] = useState<ReferenceMelody | null>(null);

  const startRecording = async () => {
    setReference(null);
    setRecording(true);
    await engine.startCapture(backtrackId, settings.minTempo);
  };

  const stopRecording = () => {
    const ref = engine.stopCapture();
    setReference(ref);
    setRecording(false);
  };

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Capture your melody</h1>
      <p>Backtrack plays at {settings.minTempo} BPM. Play your melody once, cleanly.</p>

      {recording ? (
        <button onClick={stopRecording}>Stop recording</button>
      ) : (
        <button onClick={startRecording}>Start recording</button>
      )}

      {reference !== null && (
        <div style={{ marginTop: 24 }}>
          <h2>Detected notes ({reference.notes.length})</h2>
          <ol>
            {reference.notes.map((n, i) => (
              <li key={i}>
                {midiToName(n.midiNote)} @ beat {n.beatPosition.toFixed(2)} (dur {n.duration.toFixed(2)})
              </li>
            ))}
          </ol>
          <button onClick={startRecording}>Re-record</button>
          <button
            style={{ marginLeft: 8 }}
            disabled={reference.notes.length === 0}
            onClick={() => onCaptured(reference)}
          >
            Looks good — start practice
          </button>
        </div>
      )}
    </div>
  );
}
