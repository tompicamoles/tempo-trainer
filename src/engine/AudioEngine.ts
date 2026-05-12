import { NoteSegmenter } from "./NoteSegmenter";
import { score } from "./Scorer";
import { updateTempo } from "./TempoController";
import type {
  PitchFrame,
  Preset,
  ReferenceMelody,
  LoopResult,
  PlayedNote,
} from "./types";
import { BacktrackPlayer } from "./BacktrackPlayer";
import { MicInput } from "./MicInput";
import { PitchDetector } from "./PitchDetector";

export type Phase = "idle" | "capturing" | "practicing" | "done";

export type EngineState = {
  phase: Phase;
  bpm: number;
  goalCounter: number;
  lastLoopResult: LoopResult | null;
  done: boolean;
};

type Listener = (state: EngineState) => void;

export type AudioEngineOptions = { headless?: boolean };

export class AudioEngine {
  private headless: boolean;
  private ctx: AudioContext | null = null;
  private mic: MicInput | null = null;
  private pitch: PitchDetector | null = null;
  private backtrack: BacktrackPlayer | null = null;
  private segmenter = new NoteSegmenter();
  private preset: Preset | null = null;
  private capturedReference: ReferenceMelody | null = null;
  private loopStartTime: number = 0;

  private _phase: Phase = "idle";
  private _bpm = 0;
  private _goalCounter = 0;
  private _lastLoopResult: LoopResult | null = null;
  private _done = false;
  private listeners: Listener[] = [];

  constructor(options: AudioEngineOptions = {}) {
    this.headless = options.headless ?? false;
  }

  get phase(): Phase { return this._phase; }
  get bpm(): number { return this._bpm; }
  get goalCounter(): number { return this._goalCounter; }
  get lastLoopResult(): LoopResult | null { return this._lastLoopResult; }
  get done(): boolean { return this._done; }

  subscribe(listener: Listener): () => void {
    this.listeners.push(listener);
    listener(this.snapshot());
    return () => { this.listeners = this.listeners.filter((l) => l !== listener); };
  }

  private snapshot(): EngineState {
    return {
      phase: this._phase,
      bpm: this._bpm,
      goalCounter: this._goalCounter,
      lastLoopResult: this._lastLoopResult,
      done: this._done,
    };
  }

  private emit(): void {
    const s = this.snapshot();
    for (const l of this.listeners) l(s);
  }

  private async ensureAudio(): Promise<void> {
    if (this.headless) return;
    if (this.ctx !== null) return;
    this.ctx = new AudioContext();
    this.mic = new MicInput(this.ctx);
    this.pitch = new PitchDetector(this.ctx);
    this.backtrack = new BacktrackPlayer();
    await this.pitch.init();
    await this.mic.startFromMicrophone();
    this.pitch.connect(this.mic.source);
    this.pitch.onFrame((f) => this.segmenter.push(f));
  }

  async startCapture(backtrackId: string, minTempo: number): Promise<void> {
    await this.ensureAudio();
    if (!this.headless && this.backtrack !== null) {
      await this.backtrack.load(backtrackId);
      await this.backtrack.start(minTempo);
      this.loopStartTime = this.ctx?.currentTime ?? 0;
    }
    this.segmenter = new NoteSegmenter();
    this._phase = "capturing";
    this._bpm = minTempo;
    this.emit();
  }

  stopCapture(): ReferenceMelody {
    if (!this.headless && this.backtrack !== null) this.backtrack.stop();
    const notes = this.segmenter.flush();
    const loopLengthBeats = this.backtrack?.loopLengthBeats ?? 8;
    const secondsPerBeat = 60 / this._bpm;
    const refNotes: ReferenceMelody["notes"] = notes.map((n: PlayedNote) => ({
      midiNote: n.midiNote,
      beatPosition: (n.onsetTime - this.loopStartTime) / secondsPerBeat,
      duration: (n.offsetTime - n.onsetTime) / secondsPerBeat,
    }));
    this.capturedReference = { notes: refNotes, loopLengthBeats };
    this._phase = "idle";
    this.emit();
    return this.capturedReference;
  }

  async startPractice(preset: Preset): Promise<void> {
    await this.ensureAudio();
    this.preset = preset;
    this._phase = "practicing";
    this._bpm = preset.settings.minTempo;
    this._goalCounter = 0;
    this._lastLoopResult = null;
    this._done = false;
    this.segmenter = new NoteSegmenter();

    if (!this.headless && this.backtrack !== null) {
      await this.backtrack.load(preset.backtrackId);
      this.backtrack.onLoopBoundary(() => this.handleLoopBoundary());
      await this.backtrack.start(this._bpm);
      this.loopStartTime = this.ctx?.currentTime ?? 0;
    }
    this.emit();
  }

  startPracticeHeadless(preset: Preset): void {
    if (!this.headless) throw new Error("Not in headless mode");
    this.preset = preset;
    this._phase = "practicing";
    this._bpm = preset.settings.minTempo;
    this._goalCounter = 0;
    this._lastLoopResult = null;
    this._done = false;
    this.segmenter = new NoteSegmenter();
    this.emit();
  }

  injectFrame(frame: PitchFrame): void {
    if (!this.headless) throw new Error("injectFrame is for headless mode only");
    this.segmenter.push(frame);
  }

  simulateLoopBoundary(): void {
    if (!this.headless) throw new Error("simulateLoopBoundary is for headless mode only");
    this.handleLoopBoundary();
  }

  private handleLoopBoundary(): void {
    if (this.preset === null) return;
    const playedAbs = this.segmenter.flush();
    // Normalize timestamps to be relative to the loop that just ended.
    const played: PlayedNote[] = playedAbs.map((n) => ({
      midiNote: n.midiNote,
      onsetTime: n.onsetTime - this.loopStartTime,
      offsetTime: n.offsetTime - this.loopStartTime,
    }));
    const result = score(played, this.preset.referenceMelody, this.preset.settings.timingMode, this._bpm);
    const update = updateTempo(this._bpm, this._goalCounter, result, this.preset.settings);

    this._lastLoopResult = {
      bpm: this._bpm,
      score: result,
      nextBpm: update.nextBpm,
      goalCounter: update.goalCounter,
      done: update.done,
    };
    this._goalCounter = update.goalCounter;
    this._done = update.done;
    this._bpm = update.nextBpm;

    if (!this.headless && this.backtrack !== null) {
      // Advance loopStartTime to the start of the next loop (now).
      this.loopStartTime = this.ctx?.currentTime ?? 0;
      if (update.done) {
        this.backtrack.stop();
        this._phase = "done";
      } else {
        this.backtrack.setBpm(update.nextBpm);
      }
    } else if (update.done) {
      this._phase = "done";
    }
    this.emit();
  }

  stop(): void {
    if (!this.headless && this.backtrack !== null) this.backtrack.stop();
    this._phase = "idle";
    this.emit();
  }
}
