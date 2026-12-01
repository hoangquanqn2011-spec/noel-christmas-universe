import type {
  Capabilities,
  QualityMode,
  QualitySnapshot,
  QualityTier,
  QualityTierSpec,
} from '@/contracts';

export const QUALITY_TIERS: readonly QualityTierSpec[] = [
  {
    id: 'low',
    simulationWidth: 128,
    simulationHeight: 128,
    maxParticles: 16_384,
    dprCap: 1,
    bloomScale: 0.25,
    visionFps: 15,
    requiresFloatTargets: false,
  },
  {
    id: 'balanced',
    simulationWidth: 256,
    simulationHeight: 256,
    maxParticles: 65_536,
    dprCap: 1.25,
    bloomScale: 0.5,
    visionFps: 24,
    requiresFloatTargets: false,
  },
  {
    id: 'high',
    simulationWidth: 512,
    simulationHeight: 512,
    maxParticles: 262_144,
    dprCap: 1.5,
    bloomScale: 0.75,
    visionFps: 30,
    requiresFloatTargets: false,
  },
  {
    id: 'ultra',
    simulationWidth: 1024,
    simulationHeight: 1024,
    maxParticles: 1_048_576,
    dprCap: 2,
    bloomScale: 1,
    visionFps: 30,
    requiresFloatTargets: true,
  },
  {
    id: 'cinematic',
    simulationWidth: 2048,
    simulationHeight: 1024,
    maxParticles: 2_097_152,
    dprCap: 2,
    bloomScale: 1,
    visionFps: 30,
    requiresFloatTargets: true,
  },
] as const;

export const AUTO_TIER_CAP: QualityTier = 'ultra';

// Software rasterisers (SwiftShader, llvmpipe, remote desktops) can present the
// page, but they cannot simulate a large particle field at an interactive rate.
// The cap is deliberately conservative and is not a hardware-support claim.
export const SOFTWARE_TIER_CAP: QualityTier = 'low';
const SOFTWARE_RENDERER_PATTERN = /swiftshader|llvmpipe|softpipe|software|swrast/i;

export const isSoftwareRenderer = (capabilities: Capabilities): boolean =>
  capabilities.gpuRenderer !== null && SOFTWARE_RENDERER_PATTERN.test(capabilities.gpuRenderer);

export const QUALITY_LABELS: Record<QualityTier, string> = {
  low: 'LOW',
  balanced: 'BALANCED',
  high: 'HIGH',
  ultra: 'ULTRA',
  cinematic: 'CINEMATIC 2M',
};

export const getQualityTier = (tier: QualityTier): QualityTierSpec => {
  const spec = QUALITY_TIERS.find((candidate) => candidate.id === tier);

  if (!spec) {
    throw new Error(`Unknown quality tier: ${tier}`);
  }

  return spec;
};

export const supportsFloatTargets = (capabilities: Capabilities): boolean =>
  capabilities.floatRenderTargets || capabilities.halfFloatRenderTargets;

export const isTierSupported = (tier: QualityTier, capabilities: Capabilities): boolean => {
  if (!capabilities.webgl2) return false;

  if (isSoftwareRenderer(capabilities)) {
    return getQualityTier(tier).maxParticles <= getQualityTier(SOFTWARE_TIER_CAP).maxParticles;
  }

  const spec = getQualityTier(tier);

  if (spec.requiresFloatTargets && !supportsFloatTargets(capabilities)) {
    return false;
  }

  return (
    capabilities.maxTextureSize >= spec.simulationWidth &&
    capabilities.maxTextureSize >= spec.simulationHeight
  );
};

export const availableTiers = (capabilities: Capabilities): readonly QualityTier[] =>
  QUALITY_TIERS.filter((spec) => isTierSupported(spec.id, capabilities)).map((spec) => spec.id);

export const recommendTier = (capabilities: Capabilities): QualityTier => {
  if (!capabilities.webgl2) return 'low';
  if (isSoftwareRenderer(capabilities)) return SOFTWARE_TIER_CAP;

  const cores = capabilities.hardwareConcurrency;
  const memory = capabilities.deviceMemoryGb;
  const weak =
    cores <= 4 ||
    (memory !== null && memory <= 4) ||
    capabilities.maxTextureSize < 4096 ||
    capabilities.devicePixelRatio > 2.5;

  if (weak) return 'low';

  const strong =
    cores >= 12 &&
    supportsFloatTargets(capabilities) &&
    capabilities.maxTextureSize >= 8192 &&
    (memory === null || memory >= 8);

  if (!strong) return 'balanced';

  // AUTO is allowed to reach ULTRA, but the recommendation stays conservative
  // until more devices are calibrated. CINEMATIC is never automatic.
  return AUTO_TIER_CAP === 'ultra' ? 'high' : AUTO_TIER_CAP;
};

export const resolveQuality = (mode: QualityMode, capabilities: Capabilities): QualitySnapshot => {
  const requested = mode === 'auto' ? recommendTier(capabilities) : mode;
  const supported = availableTiers(capabilities);

  const tier = supported.includes(requested)
    ? requested
    : (supported[supported.length - 1] ?? 'low');

  return {
    mode,
    tier,
    maxParticles: getQualityTier(tier).maxParticles,
  };
};
