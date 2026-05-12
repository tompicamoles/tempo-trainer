import { useState } from "react";
import { MicPermissionGate } from "./ui/MicPermissionGate";

export function App() {
  const [micReady, setMicReady] = useState(false);
  if (!micReady) return <MicPermissionGate onGranted={() => setMicReady(true)} />;
  return <div style={{ padding: 32 }}>Mic enabled. (Setup screen coming next.)</div>;
}
