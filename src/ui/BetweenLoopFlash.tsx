import { useEffect, useState } from "react";
import type { LoopResult } from "../engine/types";

type Props = { result: LoopResult | null };

export function BetweenLoopFlash({ result }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (result === null) return;
    setVisible(true);
    const id = setTimeout(() => setVisible(false), 800);
    return () => clearTimeout(id);
  }, [result]);

  if (!visible || result === null) return null;

  const clean = result.score.percentage >= 90;
  const delta = result.nextBpm - result.bpm;
  return (
    <div style={{
      position: "fixed", inset: 0, display: "flex",
      alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.45)", color: "white",
      fontSize: 48, pointerEvents: "none",
    }}>
      <div style={{ textAlign: "center" }}>
        <div>{clean ? "✓" : "✗"} {result.score.percentage}%</div>
        <div style={{ fontSize: 28, marginTop: 8 }}>
          {delta >= 0 ? "+" : ""}{delta} BPM → {result.nextBpm}
        </div>
      </div>
    </div>
  );
}
