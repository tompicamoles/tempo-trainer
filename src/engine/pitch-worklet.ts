/// <reference types="@types/audioworklet" />

import { PitchDetector } from "pitchy";

const FRAME_SIZE = 2048;

class PitchProcessor extends AudioWorkletProcessor {
  private detector = PitchDetector.forFloat32Array(FRAME_SIZE);
  private buffer = new Float32Array(FRAME_SIZE);
  private bufferIdx = 0;

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0]?.[0];
    if (!input) return true;

    for (let i = 0; i < input.length; i++) {
      this.buffer[this.bufferIdx++] = input[i]!;
      if (this.bufferIdx >= FRAME_SIZE) {
        const [freq, clarity] = this.detector.findPitch(this.buffer, sampleRate);
        const midi = freq > 0 ? Math.round(69 + 12 * Math.log2(freq / 440)) : null;
        this.port.postMessage({
          midiNote: midi,
          confidence: clarity,
          timestamp: currentTime,
        });
        this.bufferIdx = 0;
      }
    }
    return true;
  }
}

registerProcessor("pitch-processor", PitchProcessor);
