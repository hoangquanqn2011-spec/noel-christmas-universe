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
