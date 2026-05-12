import * as Tone from "tone";
import type { BacktrackDefinition } from "./library";

export const bluesInA: BacktrackDefinition = {
  id: "blues-in-a",
  name: "Blues in A (8 bars)",
  loopLengthBeats: 32,

  build({ destination }) {
    const kick = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 6 }).connect(destination);
    const snare = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.15, sustain: 0 },
    }).connect(destination);
    const bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.2 },
      filterEnvelope: { attack: 0.01, decay: 0.2, baseFrequency: 200, octaves: 2 },
    }).connect(destination);
    bass.volume.value = -8;

    const drums = new Tone.Loop((time) => {
      kick.triggerAttackRelease("C1", "8n", time);
    }, "4n");

    const snareLoop = new Tone.Loop((time) => {
      snare.triggerAttackRelease("8n", time);
    }, "2n").start("4n");

    const bassPattern = ["A1", "A1", "C2", "D2", "D2", "C2", "A1", "G1"];
    const bassLoop = new Tone.Sequence((time, note) => {
      bass.triggerAttackRelease(note, "8n", time);
    }, bassPattern, "4n");

    return {
      start() { drums.start(0); bassLoop.start(0); },
      stop() { drums.stop(); snareLoop.stop(); bassLoop.stop(); },
      dispose() {
        drums.dispose(); snareLoop.dispose(); bassLoop.dispose();
        kick.dispose(); snare.dispose(); bass.dispose();
      },
    };
  },
};
