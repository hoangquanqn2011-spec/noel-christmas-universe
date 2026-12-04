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
  'intro.phase': 'P2 preview · Four worlds',
  'intro.language': 'Language',

  'stage.title': 'Seven states of light',
  'stage.phase': 'PHASE 2 · {environment}',
  'stage.status': 'WebGL2 · {tier}',
  'stage.pointerHint': 'Move the mouse or touch to feel the space.',

  'environment.golden': 'Golden Christmas',
  'environment.frozen': 'Frozen Christmas',
  'environment.classic': 'Classic Christmas',
  'environment.cyber': 'Cyber Christmas',
  'environment.description.golden':
    'Amber candlelight, suspended gold dust and cathedral-like shafts of warmth.',
  'environment.description.frozen':
    'Ice blue, silver and frost — an evening so quiet you can hear the light.',
  'environment.description.classic':
    'Evergreen, deep crimson and candle gold — Christmas held like a memory.',
  'environment.description.cyber':
    'Midnight, cyan and magenta, precise pulses like a city from the future.',
  'environment.rail': 'Four Christmas worlds',
  'environment.hint': 'Choose a world · key E',

  'state.tree': 'Tree',
  'state.explosion': 'Firework',
  'state.galaxy': 'Galaxy',
  'state.snowfall': 'Snow',
  'state.aurora': 'Aurora',
  'state.star': 'Star',
  'state.gift': 'Gift',
  'state.title.tree': 'Tree of light',
  'state.title.explosion': 'Burst of light',
  'state.title.galaxy': 'Winter galaxy',
  'state.title.snowfall': 'Quiet snowfall',
  'state.title.aurora': 'Northern aurora',
  'state.title.star': 'Guiding star',
  'state.title.gift': 'Christmas gift',
  'state.hint': 'Choose a state · keys 1–7',
  'state.rail': 'Seven particle states',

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
  'settings.perfHint': 'FPS, p95 frame time, particle count and draw calls.',
  'settings.privacyTitle': 'Privacy',
  'settings.privacyBody':
    'The camera is optional and starts only when you click. Frames are processed on this device, never recorded or uploaded. Your settings and chosen world stay on this machine.',
  'settings.version': 'Version {version}',
  'settings.languageChanged': 'Language changed to English.',

  'camera.title': 'Camera gestures',
  'camera.hint':
    'Optional. The camera starts only when you click, is processed on this device and stops the moment you ask.',
  'camera.enable': 'Enable gestures',
  'camera.disable': 'Turn camera off',
  'camera.retry': 'Try again',
  'camera.requesting': 'Requesting permission…',
  'camera.status.idle': 'Camera off',
  'camera.status.consent': 'Waiting for your consent',
  'camera.status.requesting': 'Requesting permission…',
  'camera.status.active': 'Camera active',
  'camera.status.denied': 'Camera permission denied',
  'camera.status.error': 'Camera unavailable',
  'camera.status.stopped': 'Camera stopped',
  'camera.eyebrow': 'PRIVACY',
  'camera.consentTitle': 'Turn on the camera to control with your hands?',
  'camera.consentBody':
    'NOËL uses the camera to find your hands and turn their movement into light.',
  'camera.pointLocal':
    'Every frame is processed inside this browser. No server receives the video.',
  'camera.pointNoRecord': 'No recording, no saved frames, no stored landmarks and no uploads.',
  'camera.pointStop':
    'You can stop at any time with the Stop button. The camera also stops when you leave the page.',
  'camera.allow': 'Allow camera',
  'camera.cancel': 'Cancel',
  'camera.close': 'Close camera dialog',
  'camera.active': 'Camera active',
  'camera.tracking': 'Tracking hands',
  'camera.waiting': 'Show your hands',
  'camera.trackerLoading': 'Loading hand model…',
  'camera.trackerError': 'Hand tracking unavailable',
  'camera.stop': 'Stop',
  'camera.assetsMissing':
    'The hand model is not available on this host. Run npm run setup:assets and try again.',
  'camera.error.unsupported': 'This browser does not support a camera.',
  'camera.error.insecureContext': 'The camera only works on HTTPS or localhost.',
  'camera.error.assetsMissing': 'The hand model is missing. Run npm run setup:assets.',
  'camera.error.denied':
    'Camera permission was denied. Re-enable it in the browser settings, then try again.',
  'camera.error.notFound': 'No camera was found on this device.',
  'camera.error.notReadable': 'Another app is using the camera, or it cannot be read.',
  'camera.error.overconstrained': 'The camera does not support the requested video settings.',
  'camera.error.aborted': 'The camera request was cancelled.',
  'camera.error.unknown': 'The camera could not start. Please try again.',

  'perf.title': 'Performance',
  'perf.fps': 'FPS',
  'perf.frame': 'Frame',
  'perf.p95': 'p95',
  'perf.drawCalls': 'Draw calls',
  'perf.particles': 'Particles',
  'perf.state': 'State',
  'perf.environment': 'World',
  'perf.tier': 'Tier',
  'perf.budget': 'Budget',
  'perf.dpr': 'DPR',

  'fallback.title': 'This device is not ready for the universe',
  'fallback.body':
    'NOËL needs WebGL2 to paint light. Try the latest Chrome, Edge or Firefox, and enable hardware acceleration.',
  'fallback.settings': 'Open settings',

  'toast.qualityFallback':
    'Switched to {tier} because this device does not support the previous choice.',
  'toast.particlesUnsupported':
    'This device does not support float render targets, so the particle light stays hidden.',
  'toast.contextLost': 'Graphics connection lost. Trying to restore…',
  'toast.contextRestored': 'Graphics connection restored.',

  'a11y.canvas': 'Interactive Christmas light space',
};
