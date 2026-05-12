import * as Tone from "tone";
import { getBacktrack, type BacktrackInstance, type BacktrackDefinition } from "../backtracks/library";

export type LoopBoundaryListener = () => void;

export class BacktrackPlayer {
  private definition: BacktrackDefinition | null = null;
  private instance: BacktrackInstance | null = null;
  private loopBoundaryId: number | null = null;
  private listeners: LoopBoundaryListener[] = [];

  async load(backtrackId: string): Promise<void> {
    this.disposeCurrent();
    this.definition = getBacktrack(backtrackId);
    this.instance = this.definition.build({
      transport: Tone.getTransport(),
      destination: Tone.getDestination(),
    });
  }

  get loopLengthBeats(): number {
    if (this.definition === null) throw new Error("BacktrackPlayer.load() not called");
    return this.definition.loopLengthBeats;
  }

  setBpm(bpm: number): void {
    Tone.getTransport().bpm.value = bpm;
  }

  async start(initialBpm: number): Promise<void> {
    if (this.instance === null) throw new Error("BacktrackPlayer.load() not called");
    await Tone.start();
    Tone.getTransport().bpm.value = initialBpm;
    Tone.getTransport().position = 0;
    this.instance.start();
    Tone.getTransport().start();
    this.scheduleLoopBoundary();
  }

  stop(): void {
    if (this.loopBoundaryId !== null) {
      Tone.getTransport().clear(this.loopBoundaryId);
      this.loopBoundaryId = null;
    }
    Tone.getTransport().stop();
    if (this.instance !== null) this.instance.stop();
  }

  onLoopBoundary(listener: LoopBoundaryListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private scheduleLoopBoundary(): void {
    const beats = this.loopLengthBeats;
    const bars = Math.floor(beats / 4);
    const remainder = beats % 4;
    const interval = `${bars}:${remainder}:0`;
    this.loopBoundaryId = Tone.getTransport().scheduleRepeat((time) => {
      Tone.getDraw().schedule(() => {
        for (const l of this.listeners) l();
      }, time);
    }, interval, interval);
  }

  private disposeCurrent(): void {
    if (this.loopBoundaryId !== null) {
      Tone.getTransport().clear(this.loopBoundaryId);
      this.loopBoundaryId = null;
    }
    if (this.instance !== null) {
      this.instance.dispose();
      this.instance = null;
    }
    this.definition = null;
    this.listeners = [];
  }
}
