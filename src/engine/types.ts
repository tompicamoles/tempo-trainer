export type MidiNote = number;

export type ReferenceNote = {
  midiNote: MidiNote;
  beatPosition: number;
  duration: number;
};

export type ReferenceMelody = {
  notes: ReferenceNote[];
  loopLengthBeats: number;
};

export type PlayedNote = {
  midiNote: MidiNote;
  onsetTime: number;
  offsetTime: number;
};

export type TimingMode = "strict" | "loose";

export type MissCounterBehavior = "reset" | "stay" | "decrement";

export type PracticeSettings = {
  minTempo: number;
  goalTempo: number;
  stepUp: number;
  stepDown: number;
  missThresholdPct: number;
  goalRunsRequired: number;
  missCounterBehavior: MissCounterBehavior;
  timingMode: TimingMode;
};

export type ScoreResult = {
  correctCount: number;
  totalCount: number;
  percentage: number;
  timingErrors: number[];
};

export type TempoUpdate = {
  nextBpm: number;
  goalCounter: number;
  done: boolean;
};

export type Preset = {
  id: string;
  name: string;
  backtrackId: string;
  settings: PracticeSettings;
  referenceMelody: ReferenceMelody;
  createdAt: number;
};

export type LoopResult = {
  bpm: number;
  score: ScoreResult;
  nextBpm: number;
  goalCounter: number;
  done: boolean;
};

export type PitchFrame = {
  midiNote: MidiNote | null;
  confidence: number;
  timestamp: number;
};
