export class MicInput {
  private ctx: AudioContext;
  private stream: MediaStream | null = null;
  private node: AudioNode | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  async startFromMicrophone(): Promise<void> {
    if (this.node !== null) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.node = this.ctx.createMediaStreamSource(this.stream);
  }

  startFromNode(node: AudioNode): void {
    this.node = node;
  }

  get source(): AudioNode {
    if (this.node === null) throw new Error("MicInput not started");
    return this.node;
  }

  stop(): void {
    if (this.stream !== null) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.node = null;
  }
}
