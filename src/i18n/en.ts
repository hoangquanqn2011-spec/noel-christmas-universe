import type { TranslationKey } from './vi';

export const en: Record<TranslationKey, string> = {
  'brand.name': 'NOËL',
  'brand.tagline': 'Christmas Interactive Universe',

  'intro.eyebrow': 'NOËL · CHRISTMAS UNIVERSE',
  'intro.title': 'A Christmas universe',
  'intro.subtitle': 'Light, particles and motion — a cinematic Christmas experience shaped by you.',
  'intro.enter': 'Enter the universe',
  'intro.hint': 'No camera needed. Mouse, keyboard and touch all work.',
  'intro.privacy': 'No recording. No uploads. No analytics.',
  'intro.phase': 'P0 preview · Foundation',
  'intro.language': 'Language',

  'stage.title': 'The universe is waking',
  'stage.subtitle': 'Phase 0 is ready. The first particles of light arrive in the next phase.',
  'stage.phase': 'PHASE 0 · FOUNDATION',
  'stage.status': 'WebGL2 · {tier}',
  'stage.pointerHint': 'Move the mouse or touch to feel the space.',

  'topbar.settings': 'Settings',
  'topbar.language': 'Change language',
  'topbar.skip': 'Skip to main content',

  'settings.title': 'Settings',
  'settings.close': 'Close settings',
  'settings.language': 'Language',
  'settings.languageVi': 'Tiếng Việt',
  'settings.languageEn': 'English',
  'settings.motion': 'Motion',
  'settings.motionSystem': 'Follow system',
  'settings.motionReduce': 'Reduce motion',
  'settings.motionFull': 'Full motion',
  'settings.motionHint': 'Reduced motion turns off ambient effects and transitions.',
  'settings.quality': 'Quality',
  'settings.qualityAuto': 'Auto',
  'settings.qualityHint': 'Auto caps at ULTRA. CINEMATIC 2M is manual opt-in only.',
  'settings.qualityUnsupported': 'Not supported on this device',
  'settings.qualityOption': '{tier} · {count} particles',
  'settings.qualityAutoOption': 'Auto · {tier}',
  'settings.qualityBudget': 'Current budget: {count} particles max',
  'settings.cinematicWarning':
    'CINEMATIC 2M is an experimental budget. No FPS measurement on target hardware yet.',
  'settings.perf': 'Show performance',
  'settings.perfHint': 'FPS, p95 frame time and draw calls.',
  'settings.privacyTitle': 'Privacy',
  'settings.privacyBody':
    'P0 uses no camera, no recording and no data uploads. Settings stay on this device.',
  'settings.version': 'Version {version}',
  'settings.languageChanged': 'Language changed to English.',

  'perf.title': 'Performance',
  'perf.fps': 'FPS',
  'perf.frame': 'Frame',
  'perf.p95': 'p95',
  'perf.drawCalls': 'Draw calls',
  'perf.tier': 'Tier',
  'perf.budget': 'Budget',
  'perf.dpr': 'DPR',

  'fallback.title': 'This device is not ready for the universe',
  'fallback.body':
    'NOËL needs WebGL2 to paint light. Try the latest Chrome, Edge or Firefox, and enable hardware acceleration.',
  'fallback.settings': 'Open settings',

  'toast.qualityFallback':
    'Switched to {tier} because this device does not support the previous choice.',
  'toast.contextLost': 'Graphics connection lost. Trying to restore…',
  'toast.contextRestored': 'Graphics connection restored.',

  'a11y.canvas': 'Interactive Christmas light space',
};
