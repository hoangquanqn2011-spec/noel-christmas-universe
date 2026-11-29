import type { Capabilities } from '@/contracts';

type NavigatorWithMemory = Navigator & { readonly deviceMemory?: number };

interface DebugRendererInfo {
  readonly UNMASKED_VENDOR_WEBGL: number;
  readonly UNMASKED_RENDERER_WEBGL: number;
}

const readGpuString = (
  gl: WebGL2RenderingContext,
  info: DebugRendererInfo | null,
  parameter: number,
): string | null => {
  if (!info) return null;

  try {
    const value: unknown = gl.getParameter(parameter);
    return typeof value === 'string' && value.length > 0 ? value : null;
  } catch {
    return null;
  }
};

const readMaxSamples = (gl: WebGL2RenderingContext): number => {
  try {
    const value: unknown = gl.getParameter(gl.MAX_SAMPLES);
    return typeof value === 'number' ? value : 0;
  } catch {
    return 0;
  }
};

const probeWebGl2 = (): WebGL2RenderingContext | null => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;

    return canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      failIfMajorPerformanceCaveat: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
  } catch {
    return null;
  }
};

export const detectCapabilities = (): Capabilities => {
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const base: Capabilities = {
    webgl2: false,
    floatRenderTargets: false,
    halfFloatRenderTargets: false,
    maxTextureSize: 0,
    maxSamples: 0,
    gpuVendor: null,
    gpuRenderer: null,
    hardwareConcurrency: navigator.hardwareConcurrency || 1,
    deviceMemoryGb:
      typeof (navigator as NavigatorWithMemory).deviceMemory === 'number'
        ? ((navigator as NavigatorWithMemory).deviceMemory ?? null)
        : null,
    devicePixelRatio: window.devicePixelRatio || 1,
    secureContext: window.isSecureContext,
    mediaDevices: typeof navigator.mediaDevices !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    timerQuery: false,
    prefersReducedMotion,
  };

  const gl = probeWebGl2();
  if (!gl) return base;

  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info') as DebugRendererInfo | null;

    const capabilities: Capabilities = {
      ...base,
      webgl2: true,
      floatRenderTargets: gl.getExtension('EXT_color_buffer_float') !== null,
      halfFloatRenderTargets: gl.getExtension('EXT_color_buffer_half_float') !== null,
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
      maxSamples: readMaxSamples(gl),
      gpuVendor: readGpuString(gl, debugInfo, debugInfo?.UNMASKED_VENDOR_WEBGL ?? 0),
      gpuRenderer: readGpuString(gl, debugInfo, debugInfo?.UNMASKED_RENDERER_WEBGL ?? 0),
      timerQuery: gl.getExtension('EXT_disjoint_timer_query_webgl2') !== null,
    };

    return capabilities;
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
};
