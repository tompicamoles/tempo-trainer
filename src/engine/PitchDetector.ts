import type { PitchFrame } from "./types";
import workletUrl from "./pitch-worklet.ts?url";

export type PitchFrameListener = (frame: PitchFrame) => void;

export class PitchDetector {
  private ctx: AudioContext;
  private node: AudioWorkletNode | null = null;
  private listeners: PitchFrameListener[] = [];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  async init(): Promise<void> {
    await this.ctx.audioWorklet.addModule(workletUrl);
    this.node = new AudioWorkletNode(this.ctx, "pitch-processor");
    this.node.port.onmessage = (e: MessageEvent<PitchFrame>) => {
      for (const l of this.listeners) l(e.data);
    };
  }

  connect(source: AudioNode): void {
    if (this.node === null) throw new Error("PitchDetector.init() not called");
    source.connect(this.node);
  }

  onFrame(listener: PitchFrameListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  dispose(): void {
    if (this.node !== null) {
      this.node.disconnect();
      this.node.port.onmessage = null;
      this.node = null;
    }
    this.listeners = [];
  }
}
