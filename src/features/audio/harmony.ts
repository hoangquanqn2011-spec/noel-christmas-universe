import { GIFT_IDS } from '@/contracts';

/**
 * Harmonic identity of the clearing.
 *
 * Every gift world and the star has a chord. The audio engine glides the
 * ambient pad to the selected chord, so the sound follows the journey without
 * any asset or sample. The module is pure (no Web Audio) so the tables and the
 * frequency math are unit-testable.
 */
export const AUDIO_SCENE_IDS = [...GIFT_IDS, 'star', 'intro'] as const;

export type AudioSceneId = (typeof AUDIO_SCENE_IDS)[number];

export interface ChordSpec {
  readonly scene: AudioSceneId;
  /** MIDI note of the root. */
  readonly rootMidi: number;
  /** Semitone offsets above the root. The first is always 0. */
  readonly intervals: readonly number[];
  readonly mood: 'major' | 'minor';
}

export const GIFT_CHORDS: Record<AudioSceneId, ChordSpec> = {
  // Warm hearth: a D minor ninth that sits low and close.
  ember: { scene: 'ember', rootMidi: 50, intervals: [0, 3, 7, 12, 14], mood: 'minor' },
  // Open pine air: G major with an added ninth.
  pine: { scene: 'pine', rootMidi: 55, intervals: [0, 4, 7, 12, 14], mood: 'major' },
  // Ivory room: a clean C major triad with the octave.
  ivory: { scene: 'ivory', rootMidi: 60, intervals: [0, 4, 7, 12], mood: 'major' },
  // Midnight sky: A minor, wide and unresolved.
  midnight: { scene: 'midnight', rootMidi: 57, intervals: [0, 3, 7, 10, 12], mood: 'minor' },
  // Gilded hour: E major, bright but soft.
  gilded: { scene: 'gilded', rootMidi: 52, intervals: [0, 4, 7, 12, 16], mood: 'major' },
  // Plum garden: F major with a sixth.
  plum: { scene: 'plum', rootMidi: 53, intervals: [0, 4, 7, 9, 12], mood: 'major' },
  // Frost door: B minor, glassy and high.
  frost: { scene: 'frost', rootMidi: 59, intervals: [0, 3, 7, 12], mood: 'minor' },
  // Star: a suspended, shimmering D add9.
  star: { scene: 'star', rootMidi: 62, intervals: [0, 4, 7, 12, 14, 19], mood: 'major' },
  // Intro / neutral clearing: D major add9, the home of the whole piece.
  intro: { scene: 'intro', rootMidi: 50, intervals: [0, 4, 7, 12, 14], mood: 'major' },
};

/** Equal-tempered MIDI note to frequency in Hz (A4 = 440). */
export const midiToFrequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Chord tones in Hz, ascending, for a scene (or the neutral pad for null). */
export const chordFrequencies = (scene: AudioSceneId | null): number[] =>
  GIFT_CHORDS[scene ?? 'intro'].intervals
    .map((interval) => GIFT_CHORDS[scene ?? 'intro'].rootMidi + interval)
    .map(midiToFrequency)
    .sort((a, b) => a - b);

/** Inharmonic partial ratios that read as a small struck bell. */
export const BELL_PARTIALS = [1, 2.01, 2.99] as const;

/** Frequencies of the bell partials above a fundamental. */
export const bellFrequencies = (fundamental: number): number[] =>
  BELL_PARTIALS.map((ratio) => fundamental * ratio);

/**
 * The room each world is heard in. The engine synthesizes a decaying noise
 * impulse from these numbers, so the reverb follows the stage without shipping
 * an impulse response file. Values are intentionally small: the room is a
 * quiet concert hall, never a cathedral plugin.
 */
export interface ReverbProfile {
  readonly scene: AudioSceneId;
  /** Length of the generated impulse in seconds. */
  readonly decay: number;
  /** One-pole low-pass on the tail, 0 = bright, 1 = fully dark. */
  readonly damping: number;
  /** Wet send level in [0, 1]. */
  readonly mix: number;
}

export const REVERB_PROFILES: Record<AudioSceneId, ReverbProfile> = {
  // Close, warm and dry: the hearth absorbs the high end.
  ember: { scene: 'ember', decay: 1.5, damping: 0.82, mix: 0.14 },
  // Open air between the pines.
  pine: { scene: 'pine', decay: 2.6, damping: 0.55, mix: 0.24 },
  // A plastered parlour with a short, bright reflection.
  ivory: { scene: 'ivory', decay: 1.1, damping: 0.35, mix: 0.16 },
  // The widest, darkest room of the seven.
  midnight: { scene: 'midnight', decay: 4.2, damping: 0.68, mix: 0.34 },
  // Gilded wood and glass, medium and warm.
  gilded: { scene: 'gilded', decay: 1.9, damping: 0.6, mix: 0.2 },
  // A garden: soft, damped, a little longer than the hearth.
  plum: { scene: 'plum', decay: 2.3, damping: 0.72, mix: 0.22 },
  // Ice: long, glassy and bright.
  frost: { scene: 'frost', decay: 3.4, damping: 0.28, mix: 0.3 },
  // The finale hangs in the longest air.
  star: { scene: 'star', decay: 4.6, damping: 0.4, mix: 0.38 },
  // The neutral clearing sits between the hearth and the pines.
  intro: { scene: 'intro', decay: 2.4, damping: 0.5, mix: 0.2 },
};

/** The reverb profile for a scene, or the clearing's profile for null. */
export const reverbProfile = (scene: AudioSceneId | null): ReverbProfile =>
  REVERB_PROFILES[scene ?? 'intro'];
