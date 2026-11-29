import type { Capabilities } from '@/contracts';

const baseCapabilities: Capabilities = {
  webgl2: true,
  floatRenderTargets: true,
  halfFloatRenderTargets: true,
  maxTextureSize: 16_384,
  maxSamples: 8,
  gpuVendor: 'Test Vendor',
  gpuRenderer: 'Test Renderer',
  hardwareConcurrency: 16,
  deviceMemoryGb: 16,
  devicePixelRatio: 1,
  secureContext: true,
  mediaDevices: true,
  offscreenCanvas: true,
  timerQuery: true,
  prefersReducedMotion: false,
};

export const makeCapabilities = (overrides: Partial<Capabilities> = {}): Capabilities => ({
  ...baseCapabilities,
  ...overrides,
});
