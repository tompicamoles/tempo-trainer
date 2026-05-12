import { useState } from "react";

type Props = { onGranted: () => void };

export function MicPermissionGate({ onGranted }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);

  const request = async () => {
    setRequesting(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      onGranted();
    } catch (e) {
      setError(
        e instanceof Error && e.name === "NotAllowedError"
          ? "Microphone access denied. Please allow it in your browser settings and retry."
          : "Could not access the microphone. Check your audio device and retry."
      );
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div style={{ padding: 32, maxWidth: 540, margin: "0 auto" }}>
      <h1>Tempo Trainer</h1>
      <p>This app listens to you play. We need microphone access to score each pass.</p>
      <button onClick={request} disabled={requesting}>
        {requesting ? "Requesting…" : "Enable microphone"}
      </button>
      {error !== null && <p style={{ color: "crimson", marginTop: 16 }}>{error}</p>}
    </div>
  );
}
