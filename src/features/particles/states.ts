import type { ParticleStateId } from '../../contracts/ids';

export interface ParticlePalette {
  readonly primary: string;
  readonly secondary: string;
  readonly accent: string;
}

export interface ParticleMotionSpec {
  readonly stiffness: number;
  readonly damping: number;
  readonly gravity: number;
  readonly swirl: number;
  readonly turbulence: number;
  readonly wrap: boolean;
}

export interface ParticleStateSpec {
  readonly id: ParticleStateId;
  readonly palette: ParticlePalette;
  readonly motion: ParticleMotionSpec;
  readonly pointSize: number;
  readonly transitionSeconds: number;
  /** How many particles form the visible silhouette; the rest wait outside the frustum. */
  readonly visibleParticles: number;
  /** Per-state multiplier on top of the density-aware particle alpha. */
  readonly opacity: number;
  readonly wrapMin: readonly [number, number, number];
  readonly wrapSize: readonly [number, number, number];
}

/**
 * The art direction for each state lives in one table so the worker targets,
 * the simulation forces and the render palette cannot drift apart.
 */
export const PARTICLE_STATE_SPECS: Record<ParticleStateId, ParticleStateSpec> = {
  tree: {
    id: 'tree',
    palette: { primary: '#2fbf71', secondary: '#8fe8b4', accent: '#ffd27a' },
    motion: {
      stiffness: 3.6,
      damping: 4.0,
      gravity: 0,
      swirl: 0.22,
      turbulence: 0.025,
      wrap: false,
    },
    pointSize: 2.0,
    transitionSeconds: 1.7,
    visibleParticles: 72_000,
    opacity: 0.82,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
  explosion: {
    id: 'explosion',
    palette: { primary: '#ff9b4a', secondary: '#ff5f5f', accent: '#ffd9a0' },
    motion: {
      stiffness: 1.6,
      damping: 1.9,
      gravity: 0,
      swirl: 0.05,
      turbulence: 0.02,
      wrap: false,
    },
    pointSize: 2.4,
    transitionSeconds: 1.05,
    visibleParticles: 96_000,
    opacity: 0.86,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
  galaxy: {
    id: 'galaxy',
    palette: { primary: '#8d7dff', secondary: '#4fa8ff', accent: '#ffd9a0' },
    motion: {
      stiffness: 1.55,
      damping: 2.0,
      gravity: 0,
      swirl: 0.72,
      turbulence: 0.02,
      wrap: false,
    },
    pointSize: 1.8,
    transitionSeconds: 1.6,
    visibleParticles: 88_000,
    opacity: 0.8,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
  snowfall: {
    id: 'snowfall',
    palette: { primary: '#bfe8ff', secondary: '#7fc8ff', accent: '#ffffff' },
    motion: {
      stiffness: 0.18,
      damping: 0.42,
      gravity: -0.17,
      swirl: 0.05,
      turbulence: 0.045,
      wrap: true,
    },
    pointSize: 3.6,
    transitionSeconds: 1.8,
    visibleParticles: 96_000,
    opacity: 0.8,
    wrapMin: [-2.6, -1.8, -1.2],
    wrapSize: [5.2, 3.6, 2.4],
  },
  aurora: {
    id: 'aurora',
    palette: { primary: '#4dffb0', secondary: '#3fc4c0', accent: '#b18cff' },
    motion: {
      stiffness: 2.0,
      damping: 2.6,
      gravity: 0,
      swirl: 0.04,
      turbulence: 0.02,
      wrap: false,
    },
    pointSize: 2.2,
    transitionSeconds: 1.5,
    visibleParticles: 56_000,
    opacity: 0.76,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
  star: {
    id: 'star',
    palette: { primary: '#ffd27a', secondary: '#fff0c4', accent: '#ffffff' },
    motion: {
      stiffness: 2.8,
      damping: 3.2,
      gravity: 0,
      swirl: 0.3,
      turbulence: 0.015,
      wrap: false,
    },
    pointSize: 2.0,
    transitionSeconds: 1.25,
    visibleParticles: 52_000,
    opacity: 0.9,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
  gift: {
    id: 'gift',
    palette: { primary: '#ff5f6d', secondary: '#ffd27a', accent: '#fff5e0' },
    motion: {
      stiffness: 3.4,
      damping: 4.2,
      gravity: 0,
      swirl: 0.08,
      turbulence: 0.015,
      wrap: false,
    },
    pointSize: 2.0,
    transitionSeconds: 1.45,
    visibleParticles: 64_000,
    opacity: 0.88,
    wrapMin: [-1.8, -1.2, -1],
    wrapSize: [3.6, 2.4, 2],
  },
};

export const getParticleStateSpec = (state: ParticleStateId): ParticleStateSpec =>
  PARTICLE_STATE_SPECS[state];
