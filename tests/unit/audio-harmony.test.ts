import { describe, expect, it } from 'vitest';
import { GIFT_IDS } from '@/contracts';
import {
  AUDIO_SCENE_IDS,
  BELL_PARTIALS,
  bellFrequencies,
  chordFrequencies,
  GIFT_CHORDS,
  midiToFrequency,
  REVERB_PROFILES,
  reverbProfile,
} from '@/features/audio/harmony';

describe('audio harmony', () => {
  it('gives every gift, the star and the intro its own chord', () => {
    expect(AUDIO_SCENE_IDS).toHaveLength(GIFT_IDS.length + 2);
    for (const gift of GIFT_IDS) expect(AUDIO_SCENE_IDS).toContain(gift);
    for (const scene of AUDIO_SCENE_IDS) {
      const chord = GIFT_CHORDS[scene];
      expect(chord.scene).toBe(scene);
      expect(chord.intervals[0]).toBe(0);
      expect(chord.intervals.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps every chord inside the audible pad range and sorted', () => {
    for (const scene of AUDIO_SCENE_IDS) {
      const frequencies = chordFrequencies(scene);
      expect(frequencies.length).toBe(GIFT_CHORDS[scene].intervals.length);
      for (const frequency of frequencies) {
        expect(frequency).toBeGreaterThan(60);
        expect(frequency).toBeLessThan(1200);
      }
      expect([...frequencies].sort((a, b) => a - b)).toEqual(frequencies);
    }
  });

  it('uses the intro chord as the neutral scene', () => {
    expect(chordFrequencies(null)).toEqual(chordFrequencies('intro'));
  });

  it('matches the mood of each chord', () => {
    for (const scene of AUDIO_SCENE_IDS) {
      const chord = GIFT_CHORDS[scene];
      if (chord.mood === 'minor') {
        expect(chord.intervals).toContain(3);
        expect(chord.intervals).not.toContain(4);
      } else {
        expect(chord.intervals).toContain(4);
        expect(chord.intervals).not.toContain(3);
      }
      // A fifth anchors every chord.
      expect(chord.intervals).toContain(7);
    }
  });

  it('is deterministic', () => {
    expect(chordFrequencies('ember')).toEqual(chordFrequencies('ember'));
  });

  it('tunes equal temperament from A4 = 440 Hz', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 6);
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3);
    expect(midiToFrequency(81)).toBeCloseTo(880, 6);
    expect(midiToFrequency(70)).toBeGreaterThan(midiToFrequency(69));
  });

  it('spreads bell partials above the fundamental', () => {
    expect(BELL_PARTIALS[0]).toBe(1);
    expect([...BELL_PARTIALS].sort((a, b) => a - b)).toEqual([...BELL_PARTIALS]);
    const partials = bellFrequencies(440);
    expect(partials[0]).toBe(440);
    for (const frequency of partials.slice(1)) expect(frequency).toBeGreaterThan(440);
  });

  it('gives every scene its own room within quiet bounds', () => {
    for (const scene of AUDIO_SCENE_IDS) {
      const profile = REVERB_PROFILES[scene];
      expect(profile.scene).toBe(scene);
      expect(profile.decay).toBeGreaterThanOrEqual(1);
      expect(profile.decay).toBeLessThanOrEqual(5);
      expect(profile.damping).toBeGreaterThanOrEqual(0);
      expect(profile.damping).toBeLessThanOrEqual(1);
      expect(profile.mix).toBeGreaterThan(0.1);
      expect(profile.mix).toBeLessThanOrEqual(0.4);
    }
  });

  it('uses the clearing room for the neutral scene', () => {
    expect(reverbProfile(null)).toBe(REVERB_PROFILES.intro);
    expect(REVERB_PROFILES.frost.decay).toBeGreaterThan(REVERB_PROFILES.ember.decay);
    expect(REVERB_PROFILES.star.decay).toBeGreaterThan(REVERB_PROFILES.frost.decay);
    expect(REVERB_PROFILES.frost.damping).toBeLessThan(REVERB_PROFILES.ember.damping);
  });
});
