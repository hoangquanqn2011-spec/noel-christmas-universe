import type { QualityMode, QualityTier } from './ids';

export interface Capabilities {
  readonly webgl2: boolean;
  readonly floatRenderTargets: boolean;
  readonly halfFloatRenderTargets: boolean;
  readonly maxTextureSize: number;
  readonly maxSamples: number;
  readonly gpuVendor: string | null;
  readonly gpuRenderer: string | null;
  readonly hardwareConcurrency: number;
  readonly deviceMemoryGb: number | null;
  readonly devicePixelRatio: number;
  readonly secureContext: boolean;
  readonly mediaDevices: boolean;
  readonly offscreenCanvas: boolean;
  readonly timerQuery: boolean;
  readonly prefersReducedMotion: boolean;
}

export interface QualityTierSpec {
  readonly id: QualityTier;
  readonly simulationWidth: number;
  readonly simulationHeight: number;
  readonly maxParticles: number;
  readonly dprCap: number;
  readonly bloomScale: number;
  readonly visionFps: number;
  readonly requiresFloatTargets: boolean;
}

export interface QualitySnapshot {
  readonly mode: QualityMode;
  readonly tier: QualityTier;
  readonly maxParticles: number;
}
