import * as Tone from "tone";

export type BacktrackContext = {
  transport: ReturnType<typeof Tone.getTransport>;
  destination: ReturnType<typeof Tone.getDestination>;
};

export type BacktrackInstance = {
  start(): void;
  stop(): void;
  dispose(): void;
};

export type BacktrackDefinition = {
  id: string;
  name: string;
  loopLengthBeats: number;
  build(ctx: BacktrackContext): BacktrackInstance;
};

import { bluesInA } from "./blues-in-a";
import { pentatonicVamp } from "./pentatonic-vamp";

export const BACKTRACK_LIBRARY: BacktrackDefinition[] = [bluesInA, pentatonicVamp];

export function getBacktrack(id: string): BacktrackDefinition {
  const found = BACKTRACK_LIBRARY.find((b) => b.id === id);
  if (!found) throw new Error(`Unknown backtrack: ${id}`);
  return found;
}
