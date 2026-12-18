import type { AudioContextState, AudioSnapshot } from '@/contracts';
import { chordFrequencies, GIFT_CHORDS, type AudioSceneId } from './harmony';

export type ChimeKind = 'enter' | 'select' | 'passage' | 'arrive' | 'close' | 'star';

export interface AudioEngineOptions {
  readonly enabled?: boolean;
  readonly volume?: number;
}

/**
 * Output-only level of the whole instrument. The pad and the chimes are mixed
 * well below it, and the user's volume multiplies it, so even volume 1 stays a
 * quiet room rather than a concert.
 */
const MASTER_LEVEL = 0.25;
const AMBIENT_LEVEL = 0.6;
const VOICE_LEVEL = 0.045;
const AIR_LEVEL = 0.02;
const FADE_IN_SECONDS = 1.6;
const FADE_OUT_SECONDS = 0.7;
const SUSPEND_DELAY_MS = 900;

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/**
 * Procedural soundscape built from oscillators and generated noise.
 *
 * Nothing is sampled and nothing is captured: the engine only writes to the
 * speakers. The AudioContext is created lazily inside a user gesture
 * (`unlock()`), because browsers refuse to start audio otherwise. The ambient
 * pad follows the selected gift's chord, and short bell/whoosh transients mark
 * selections and passages. Disabling sound fades out and suspends the context
 * to stop burning CPU and battery.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private readonly voices: OscillatorNode[] = [];
  private readonly voiceGains: GainNode[] = [];
  private lfo: OscillatorNode | null = null;
  private air: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled: boolean;
  private volume: number;
  private scene: AudioSceneId | null = null;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(options: AudioEngineOptions = {}) {
    this.enabled = options.enabled ?? false;
    this.volume = clamp01(options.volume ?? 0.65);
  }

  get snapshot(): AudioSnapshot {
    return {
      enabled: this.enabled,
      context: this.contextState(),
      volume: this.volume,
      scene: this.scene,
    };
  }

  /**
   * Creates or resumes the context and starts the pad. Must be called from a
   * user gesture; safe to call repeatedly. Does nothing while sound is off, so
   * no AudioContext exists unless the user asked for audio.
   */
  unlock(): void {
    if (this.disposed || !this.enabled) return;

    const context = this.ensureContext();
    if (!context) return;

    if (context.state === 'suspended') {
      void context.resume();
    }
    this.startAmbient();
  }

  setEnabled(enabled: boolean): void {
    if (this.disposed || this.enabled === enabled) return;
    this.enabled = enabled;

    if (enabled) {
      this.clearSuspendTimer();
      this.unlock();
      this.rampMaster(this.targetLevel(), FADE_IN_SECONDS);
      return;
    }

    this.rampMaster(0, FADE_OUT_SECONDS);
    this.scheduleSuspend();
  }

  setVolume(volume: number): void {
    const next = clamp01(volume);
    if (next === this.volume) return;
    this.volume = next;
    if (this.enabled && this.context) {
      this.rampMaster(this.targetLevel(), 0.25);
    }
  }

  /** Glides the pad to a gift's chord, or back to the neutral clearing. */
  setScene(scene: AudioSceneId | null): void {
    if (this.scene === scene) return;
    this.scene = scene;
    this.applyChord();
  }

  /** Short bell or whoosh layered over the pad. */
  chime(kind: ChimeKind): void {
    if (!this.enabled || this.disposed) return;
    // Only an already-unlocked context can play; never create one outside a
    // user gesture.
    const context = this.context;
    if (!context || context.state === 'closed') return;

    const root = GIFT_CHORDS[this.scene ?? 'intro'].rootMidi;
    const rootFrequency = 440 * 2 ** ((root - 69) / 12);

    switch (kind) {
      case 'enter':
        this.bell(rootFrequency, 0.7, 0.05);
        this.bell(rootFrequency * 1.5, 0.9, 0.035, 0.12);
        break;
      case 'select':
        this.bell(rootFrequency * 2, 0.8, 0.05);
        this.bell(rootFrequency * 3, 0.5, 0.02, 0.04);
        break;
      case 'passage':
        this.whoosh();
        break;
      case 'arrive':
        this.bell(rootFrequency * 2, 1.1, 0.045);
        this.bell(rootFrequency * 2.5, 0.9, 0.03, 0.1);
        break;
      case 'close':
        this.bell(rootFrequency * 0.5, 0.9, 0.04);
        break;
      case 'star':
        this.bell(rootFrequency * 3, 0.7, 0.03);
        this.bell(rootFrequency * 4, 0.6, 0.025, 0.09);
        this.bell(rootFrequency * 5, 0.5, 0.02, 0.18);
        break;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearSuspendTimer();

    for (const voice of this.voices) {
      voice.onended = null;
      voice.stop();
      voice.disconnect();
    }
    this.voices.length = 0;
    for (const gain of this.voiceGains) gain.disconnect();
    this.voiceGains.length = 0;
    this.lfo?.stop();
    this.lfo?.disconnect();
    this.lfo = null;
    this.air?.stop();
    this.air?.disconnect();
    this.air = null;
    this.noiseBuffer = null;
    this.filter?.disconnect();
    this.filter = null;
    this.ambient?.disconnect();
    this.ambient = null;
    this.master?.disconnect();
    this.master = null;

    const context = this.context;
    this.context = null;
    if (context && context.state !== 'closed') void context.close();
  }

  private contextState(): AudioContextState {
    if (!this.context) return 'unavailable';
    if (this.context.state === 'running') return 'running';
    if (this.context.state === 'suspended') return 'suspended';
    return 'closed';
  }

  private targetLevel(): number {
    return this.volume * MASTER_LEVEL;
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') {
      return null;
    }

    const context = new window.AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    this.context = context;
    this.master = master;
    this.noiseBuffer = this.createNoiseBuffer(context);
    return context;
  }

  private startAmbient(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master || this.ambient) {
      this.rampMaster(this.targetLevel(), FADE_IN_SECONDS);
      return;
    }

    const ambient = context.createGain();
    ambient.gain.value = AMBIENT_LEVEL;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;
    filter.connect(ambient);
    ambient.connect(master);

    const frequencies = chordFrequencies(this.scene).slice(0, 4);
    for (const frequency of frequencies) {
      const gain = context.createGain();
      gain.gain.value = VOICE_LEVEL;
      gain.connect(filter);

      const sine = context.createOscillator();
      sine.type = 'sine';
      sine.frequency.value = frequency;
      sine.connect(gain);

      const shimmer = context.createOscillator();
      shimmer.type = 'triangle';
      shimmer.frequency.value = frequency * 1.005;
      shimmer.detune.value = 4;
      shimmer.connect(gain);

      sine.start();
      shimmer.start();
      this.voices.push(sine, shimmer);
      this.voiceGains.push(gain);
    }

    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 240;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.lfo = lfo;

    if (this.noiseBuffer) {
      const air = context.createBufferSource();
      air.buffer = this.noiseBuffer;
      air.loop = true;
      const airFilter = context.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.value = 1800;
      airFilter.Q.value = 0.5;
      const airGain = context.createGain();
      airGain.gain.value = AIR_LEVEL;
      air.connect(airFilter).connect(airGain).connect(ambient);
      air.start();
      this.air = air;
    }

    this.ambient = ambient;
    this.filter = filter;
    this.applyChord();
    this.rampMaster(this.targetLevel(), FADE_IN_SECONDS);
  }

  private applyChord(): void {
    const context = this.context;
    if (!context || this.voices.length === 0) return;

    const frequencies = chordFrequencies(this.scene).slice(0, 4);
    const now = context.currentTime;

    for (let index = 0; index < frequencies.length; index += 1) {
      const frequency = frequencies[index]!;
      const sine = this.voices[index * 2];
      const shimmer = this.voices[index * 2 + 1];
      sine?.frequency.setTargetAtTime(frequency, now, 0.35);
      shimmer?.frequency.setTargetAtTime(frequency * 1.005, now, 0.35);
    }
  }

  private rampMaster(level: number, seconds: number): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;

    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(level, now + seconds);
  }

  private scheduleSuspend(): void {
    this.clearSuspendTimer();
    this.suspendTimer = setTimeout(() => {
      this.suspendTimer = null;
      const context = this.context;
      if (!context || this.enabled || context.state !== 'running') return;
      void context.suspend();
    }, SUSPEND_DELAY_MS);
  }

  private clearSuspendTimer(): void {
    if (this.suspendTimer === null) return;
    clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
  }

  private bell(fundamental: number, decay: number, level: number, delay = 0): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;

    const start = context.currentTime + delay;
    const partials: ReadonlyArray<readonly [number, number]> = [
      [1, level],
      [2.01, level * 0.45],
      [2.99, level * 0.22],
    ];

    for (const [ratio, gainValue] of partials) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = fundamental * ratio;

      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(gainValue, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      oscillator.connect(envelope).connect(master);
      oscillator.start(start);
      oscillator.stop(start + decay + 0.05);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
    }
  }

  private whoosh(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.noiseBuffer) return;

    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;

    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(280, start);
    band.frequency.exponentialRampToValueAtTime(1600, start + 0.55);

    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(0.05, start + 0.16);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);

    source.connect(band).connect(envelope).connect(master);
    source.start(start);
    source.stop(start + 0.9);
    source.onended = () => {
      source.disconnect();
      band.disconnect();
      envelope.disconnect();
    };
  }

  private createNoiseBuffer(context: AudioContext): AudioBuffer {
    const seconds = 2;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const channel = buffer.getChannelData(0);
    // Deterministic brown-ish noise: a fixed seed keeps the texture identical
    // between sessions without shipping a sample.
    let seed = 0x126f3a;
    let value = 0;
    for (let index = 0; index < channel.length; index += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      value = (value + white * 0.04) * 0.995;
      channel[index] = value;
    }
    return buffer;
  }
}
