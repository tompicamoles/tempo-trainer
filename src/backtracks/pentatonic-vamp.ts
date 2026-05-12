import * as Tone from "tone";
import type { BacktrackDefinition } from "./library";

export const pentatonicVamp: BacktrackDefinition = {
  id: "pentatonic-vamp",
  name: "Pentatonic Vamp (4 bars)",
  loopLengthBeats: 16,

  build({ destination }) {
    const kick = new Tone.MembraneSynth().connect(destination);
    const bass = new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.2 },
    }).connect(destination);
    bass.volume.value = -10;

    const kickLoop = new Tone.Loop((time) => {
      kick.triggerAttackRelease("C1", "8n", time);
    }, "4n");

    const bassPattern = ["E1", "E1", "G1", "A1", "E1", "E1", "G1", "B1"];
    const bassLoop = new Tone.Sequence((time, note) => {
      bass.triggerAttackRelease(note, "8n", time);
    }, bassPattern, "2n");

    return {
      start() { kickLoop.start(0); bassLoop.start(0); },
      stop() { kickLoop.stop(); bassLoop.stop(); },
      dispose() {
        kickLoop.dispose(); bassLoop.dispose();
        kick.dispose(); bass.dispose();
      },
    };
  },
};
