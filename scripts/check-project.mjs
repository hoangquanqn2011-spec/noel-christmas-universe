#!/usr/bin/env node
/**
 * Project integrity checks.
 *
 * This script is intentionally dependency-free so it can run before and after
 * a build. It validates the phase contract: required files, version
 * consistency, quality budgets, particle states, environment presets, i18n
 * parity, the privacy surface and the benchmark evidence.
 */
import { access, readdir, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(import.meta.dirname, '..');
const failures = [];
const passed = [];

const read = (file) => readFile(path.join(root, file), 'utf8');

const exists = async (file) => {
  try {
    await access(path.join(root, file), constants.F_OK);
    return true;
  } catch {
    return false;
  }
};

const check = async (name, task) => {
  try {
    await task();
    passed.push(name);
  } catch (error) {
    failures.push(`${name}\n    ${error instanceof Error ? error.message : String(error)}`);
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const REQUIRED_FILES = [
  '.editorconfig',
  '.gitattributes',
  '.gitignore',
  '.nvmrc',
  '.prettierrc.json',
  'AGENTS.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'README.md',
  'SECURITY.md',
  'docs/ARCHITECTURE.md',
  'docs/ASSETS.md',
  'docs/DECISIONS.md',
  'docs/DEVICE-MATRIX.md',
  'docs/GESTURE-CALIBRATION.md',
  'docs/GIFT-PASSAGES.md',
  'docs/HAND-CAMERA.md',
  'docs/HANDOVER.md',
  'docs/P0-GATE.md',
  'docs/P1-GATE.md',
  'docs/P2-GATE.md',
  'docs/P3-GATE.md',
  'docs/P4-GATE.md',
  'docs/P5-GATE.md',
  'docs/P6-GATE.md',
  'docs/P7-GATE.md',
  'docs/PRIVACY.md',
  'docs/RELEASE-RUNBOOK.md',
  'docs/ROADMAP.md',
  'docs/benchmarks/README.md',
  'docs/benchmarks/p1-particles.json',
  'docs/benchmarks/p2-environments.json',
  'docs/benchmarks/p3-gestures.json',
  'docs/benchmarks/p4-atelier.json',
  'docs/benchmarks/p4-hand-camera.json',
  'docs/benchmarks/p5-atelier-5.3.json',
  'docs/benchmarks/p6-atelier.json',
  'docs/benchmarks/p7-atelier-readiness.json',
  'docs/benchmarks/p7-atelier-hidpi.json',
  'docs/incidents/2026-12-17-rollback-drill.md',
  'docs/templates/INCIDENT.md',
  'docs/templates/POSTMORTEM.md',
  'docs/templates/ROLLBACK.md',
  'eslint.config.js',
  'index.html',
  'package-lock.json',
  'package.json',
  'playwright.config.ts',
  'public/favicon.svg',
  'public/icons/apple-touch-icon.png',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/maskable-512.png',
  'public/manifest.webmanifest',
  'public/sw.js',
  'scripts/benchmark-particles.mjs',
  'scripts/benchmark-environments.mjs',
  'scripts/benchmark-gestures.mjs',
  'scripts/benchmark-atelier.mjs',
  'scripts/benchmark-hand-camera.mjs',
  'scripts/measure-camera.mjs',
  'scripts/generate-icons.mjs',
  'scripts/package-release.mjs',
  'scripts/check-release.mjs',
  'scripts/scenery-manifest.mjs',
  'scripts/setup-assets.mjs',
  'scripts/setup-scenery.mjs',
  'scripts/check-scenery.mjs',
  'src/app/App.ts',
  'src/app/pwa.ts',
  'src/app/register-sw.ts',
  'src/config/app.ts',
  'src/config/environments.ts',
  'src/config/quality.ts',
  'src/config/vision.ts',
  'src/contracts/particles.ts',
  'src/contracts/governor.ts',
  'src/contracts/audio.ts',
  'src/contracts/pwa.ts',
  'src/features/atelier/handCamera.ts',
  'src/features/atelier/grab.ts',
  'src/features/atelier/hearth.ts',
  'src/features/atelier/worlds.ts',
  'src/features/atelier/motes.ts',
  'src/features/atelier/passages.ts',
  'src/features/atelier/ribbon.ts',
  'src/features/atelier/scenery.ts',
  'src/features/greeting/greeting.css',
  'src/features/greeting/greeting.ts',
  'src/features/environments/EnvironmentMixer.ts',
  'src/features/gestures/FeatureExtractor.ts',
  'src/features/gestures/GestureStateMachine.ts',
  'src/features/gestures/HandIdentity.ts',
  'src/features/gestures/OneEuroFilter.ts',
  'src/features/input/InputRouter.ts',
  'src/features/particles/ParticleEngine.ts',
  'src/features/particles/TargetGenerator.ts',
  'src/features/particles/shaders.ts',
  'src/features/particles/states.ts',
  'src/features/particles/target-worker.ts',
  'src/features/particles/targets.ts',
  'src/features/vision/HandTracker.ts',
  'src/i18n/en.ts',
  'src/i18n/vi.ts',
  'src/main.ts',
  'src/render/Backdrop.ts',
  'src/render/QualityGovernor.ts',
  'src/render/Runtime.ts',
  'src/features/audio/harmony.ts',
  'src/features/audio/AudioEngine.ts',
  'src/core/visit-store.ts',
  'src/ui/UI.ts',
  'src/ui/styles.css',
  'tests/browser/app.spec.ts',
  'tests/browser/gestures.spec.ts',
  'tests/browser/hand-camera.spec.ts',
  'tests/browser/offline.spec.ts',
  'tests/browser/pwa.spec.ts',
  'tests/fixtures/hands.ts',
  'tests/unit/environments.test.ts',
  'tests/unit/grab.test.ts',
  'tests/unit/greeting.test.ts',
  'tests/unit/ribbon.test.ts',
  'tests/unit/hand-camera.test.ts',
  'tests/unit/hearth.test.ts',
  'tests/unit/worlds.test.ts',
  'tests/unit/particles.test.ts',
  'tests/unit/passages.test.ts',
  'tests/unit/scenery.test.ts',
  'tests/unit/quality.test.ts',
  'tests/unit/quality-governor.test.ts',
  'tests/unit/release-package.test.ts',
  'tests/unit/audio-harmony.test.ts',
  'tests/unit/visit-store.test.ts',
  'tests/unit/gesture-state-machine.test.ts',
  'tests/unit/hand-tracker.test.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'vitest.config.ts',
  '.github/workflows/ci.yml',
  '.github/workflows/deploy-pages.yml',
  '.github/workflows/release.yml',
];

const REQUIRED_SCRIPTS = [
  'benchmark:particles',
  'benchmark:environments',
  'benchmark:gestures',
  'benchmark:atelier',
  'benchmark:hand-camera',
  'measure:camera',
  'build',
  'check',
  'dev',
  'docs:screenshots',
  'format:check',
  'icons:generate',
  'lint',
  'package:release',
  'preview',
  'setup:assets',
  'setup:scenery',
  'test',
  'test:browser',
  'typecheck',
  'verify',
];

const EXPECTED_BUDGETS = [16_384, 65_536, 262_144, 1_048_576, 2_097_152];

await check('required files exist', async () => {
  const missing = [];
  for (const file of REQUIRED_FILES) {
    if (!(await exists(file))) missing.push(file);
  }
  assert(missing.length === 0, `Missing required files:\n    - ${missing.join('\n    - ')}`);
});

const packageJson = JSON.parse(await read('package.json'));

await check('package metadata', async () => {
  assert(packageJson.name === 'noel-christmas-universe', 'Unexpected package name.');
  assert(packageJson.private === true, 'The package must stay private.');
  assert(packageJson.type === 'module', 'The package must use ESM.');
  assert(packageJson.engines?.node === '>=22.12.0', 'engines.node must remain >=22.12.0.');

  const missingScripts = REQUIRED_SCRIPTS.filter((script) => !packageJson.scripts?.[script]);
  assert(missingScripts.length === 0, `Missing npm scripts: ${missingScripts.join(', ')}`);
});

await check('version consistency', async () => {
  const appSource = await read('src/config/app.ts');
  const versionMatch = appSource.match(/APP_VERSION\s*=\s*'([^']+)'/);
  assert(versionMatch, 'APP_VERSION was not found in src/config/app.ts.');
  assert(
    versionMatch[1] === packageJson.version,
    `APP_VERSION ${versionMatch[1]} does not match package.json ${packageJson.version}.`,
  );

  const lock = JSON.parse(await read('package-lock.json'));
  assert(
    lock.version === packageJson.version && lock.packages?.['']?.version === packageJson.version,
    `package-lock.json versions (${lock.version}, ${lock.packages?.['']?.version}) do not match package.json ${packageJson.version}.`,
  );

  const changelog = await read('CHANGELOG.md');
  assert(
    changelog.includes(`## [${packageJson.version}]`),
    `CHANGELOG.md has no section for ${packageJson.version}.`,
  );

  const indexHtml = await read('index.html');
  assert(indexHtml.includes('NOËL'), 'index.html is missing the NOËL title.');
  assert(indexHtml.includes('lang="vi"'), 'index.html must default to Vietnamese.');

  const swSource = await read('public/sw.js');
  const swVersion = swSource.match(/CACHE_VERSION\s*=\s*'([^']+)'/);
  assert(swVersion, 'public/sw.js has no CACHE_VERSION.');
  assert(
    swVersion[1] === packageJson.version,
    `Service worker cache ${swVersion[1]} does not match package.json ${packageJson.version}.`,
  );
});

await check('quality budgets', async () => {
  const qualitySource = await read('src/config/quality.ts');
  const budgets = [...qualitySource.matchAll(/maxParticles:\s*([\d_]+)/g)].map((match) =>
    Number(match[1].replaceAll('_', '')),
  );

  assert(
    budgets.length === EXPECTED_BUDGETS.length,
    `Expected ${EXPECTED_BUDGETS.length} quality tiers, found ${budgets.length}.`,
  );
  assert(
    budgets.every((budget, index) => budget === EXPECTED_BUDGETS[index]),
    `Unexpected particle budgets: ${budgets.join(', ')}.`,
  );
  assert(
    budgets.every((budget, index) => index === 0 || budget > budgets[index - 1]),
    'Particle budgets must increase with each tier.',
  );
  assert(
    /AUTO_TIER_CAP(?::\s*\w+)?\s*=\s*'ultra'/.test(qualitySource),
    'AUTO_TIER_CAP must stay at ultra; CINEMATIC 2M is manual opt-in only.',
  );
  assert(budgets.at(-1) === 2_097_152, 'The cinematic budget must stay at 2,097,152 particles.');
});

const PARTICLE_STATES = ['tree', 'explosion', 'galaxy', 'snowfall', 'aurora', 'star', 'gift'];

await check('particle contract', async () => {
  const idsSource = await read('src/contracts/ids.ts');
  const idMatch = idsSource.match(/PARTICLE_STATE_IDS\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert(idMatch, 'PARTICLE_STATE_IDS was not found in src/contracts/ids.ts.');

  const ids = [...idMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert(ids.length === PARTICLE_STATES.length, `Expected 7 particle states, found ${ids.length}.`);
  assert(
    ids.every((id, index) => id === PARTICLE_STATES[index]),
    `Unexpected particle state order: ${ids.join(', ')}.`,
  );

  const statesSource = await read('src/features/particles/states.ts');
  for (const id of PARTICLE_STATES) {
    assert(
      new RegExp(`\\b${id}:\\s*\\{`).test(statesSource),
      `Missing particle state spec: ${id}.`,
    );
  }
  assert(
    (statesSource.match(/visibleParticles:\s*(?:[\d_]+|Number\.POSITIVE_INFINITY)/g) ?? [])
      .length === PARTICLE_STATES.length,
    'Every particle state needs a visibleParticles budget.',
  );
  assert(
    (statesSource.match(/transitionSeconds:\s*[\d.]+/g) ?? []).length === PARTICLE_STATES.length,
    'Every particle state needs a transition duration.',
  );

  const engineSource = await read('src/features/particles/ParticleEngine.ts');
  assert(
    engineSource.includes('THREE.AdditiveBlending'),
    'P1 particles must render with additive blending.',
  );
  assert(
    engineSource.includes('disposeSimulation()'),
    'ParticleEngine must dispose its simulation targets.',
  );
  assert(
    !engineSource.includes('EffectComposer'),
    'P1 must not add a post-processing chain; bloom belongs to P5.',
  );

  const eventsSource = await read('src/contracts/events.ts');
  assert(
    eventsSource.includes("'particle:state-changed'"),
    'The particle:state-changed event must remain in the app event map.',
  );
});

await check('environment and atelier scene contract', async () => {
  const ENVIRONMENTS = ['golden', 'frozen', 'classic', 'cyber'];
  const GIFT_IDS = ['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost'];
  const idsSource = await read('src/contracts/ids.ts');
  const idMatch = idsSource.match(/ENVIRONMENT_IDS\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert(idMatch, 'ENVIRONMENT_IDS was not found in src/contracts/ids.ts.');

  const ids = [...idMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert(
    ids.length === ENVIRONMENTS.length && ids.every((id, index) => id === ENVIRONMENTS[index]),
    `Unexpected environment order: ${ids.join(', ')}.`,
  );

  const presetsSource = await read('src/config/environments.ts');
  for (const id of ENVIRONMENTS) {
    assert(
      new RegExp(`\\b${id}:\\s*\\{`).test(presetsSource),
      `Missing environment preset: ${id}.`,
    );
    assert(
      new RegExp(`id:\\s*'${id}'`).test(presetsSource),
      `Environment ${id} must declare its own id.`,
    );
  }
  assert(
    (presetsSource.match(/transitionSeconds:\s*1\.2/g) ?? []).length === ENVIRONMENTS.length,
    'Every environment must crossfade in 1.2 seconds.',
  );
  assert(
    presetsSource.includes('environmentPresetSchema.parse'),
    'Environment presets must be validated at module load.',
  );

  const mixerSource = await read('src/features/environments/EnvironmentMixer.ts');
  assert(
    !mixerSource.includes('new THREE'),
    'Environment transitions must not rebuild renderer resources.',
  );
  assert(
    mixerSource.includes('performance.now'),
    'Environment transitions must be wall-clock based.',
  );

  const runtimeSource = await read('src/render/Runtime.ts');
  assert(
    runtimeSource.includes('new AtelierScene'),
    'Runtime must own the authored Atelier scene.',
  );
  assert(
    runtimeSource.includes('this.scene.update('),
    'Runtime must advance the Atelier scene every frame.',
  );

  const sceneSource = await read('src/features/atelier/AtelierScene.ts');
  assert(
    sceneSource.includes('new BokehPass'),
    'The Atelier scene must keep a depth-of-field focus pass.',
  );
  assert(
    sceneSource.includes('new UnrealBloomPass'),
    'The Atelier scene must keep its bloom pass.',
  );
  assert(
    sceneSource.includes('Raycaster'),
    'The Atelier scene must raycast the authored gift geometry.',
  );
  assert(
    sceneSource.includes('onAnchors'),
    'The Atelier scene must project accessible target anchors.',
  );
  assert(
    sceneSource.includes('stepGrab') && sceneSource.includes('grab:'),
    'The Atelier scene must step and expose the pinch-grab state machine.',
  );
  assert(
    sceneSource.includes('buildWorlds') &&
      sceneSource.includes('worldPosition') &&
      sceneSource.includes('updateWorld') &&
      sceneSource.includes('world:'),
    'The Atelier scene must build, place, step and expose the authored worlds.',
  );

  const giftsSource = await read('src/features/atelier/gifts.ts');
  assert(
    GIFT_IDS.every((id) => new RegExp(`\\bid:\\s*'${id}'`).test(giftsSource)),
    'Every gift id needs a hand-placed Atelier layout entry.',
  );

  const settingsSource = await read('src/config/settings.ts');
  assert(
    settingsSource.includes('environment: z.enum(ENVIRONMENT_IDS)'),
    'The legacy selected environment must stay persisted in settings.',
  );

  const eventsSource = await read('src/contracts/events.ts');
  assert(
    eventsSource.includes("'gift:selected'"),
    'The gift:selected event must stay in the app event map.',
  );

  const uiSource = await read('src/ui/UI.ts');
  assert(uiSource.includes("event.key >= '1' && event.key <= '7'"), 'Keys 1–7 must select gifts.');
  assert(uiSource.includes("event.key === '0'"), 'Key 0 must select the star.');
  assert(uiSource.includes('data-target'), 'The UI must expose projected gift targets.');
});

await check('benchmark evidence', async () => {
  const report = JSON.parse(await read('docs/benchmarks/p1-particles.json'));

  assert(report.schema === 1, 'Unexpected benchmark schema version.');
  assert(report.results?.length >= 9, 'The benchmark must cover at least 3 tiers × 3 states.');
  assert(report.environment?.capabilities?.webgl2 === true, 'Benchmark must run on WebGL2.');
  assert(report.environment?.viewport, 'Benchmark must record the viewport.');
  assert(report.environment?.browser, 'Benchmark must record the browser version.');

  const { before, afterStates, afterTiers } = report.leaks ?? {};
  assert(before && afterStates && afterTiers, 'Benchmark must include the leak cycles.');

  for (const key of ['textures', 'programs', 'geometries']) {
    assert(
      before[key] === afterStates[key],
      `GPU ${key} grew across state changes: ${before[key]} → ${afterStates[key]}.`,
    );
    assert(
      before[key] === afterTiers[key],
      `GPU ${key} grew across tier changes: ${before[key]} → ${afterTiers[key]}.`,
    );
  }

  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `Benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );
});

await check('environment benchmark evidence', async () => {
  const report = JSON.parse(await read('docs/benchmarks/p2-environments.json'));

  assert(report.schema === 1, 'Unexpected environment benchmark schema version.');
  assert(report.results?.length >= 8, 'The environment benchmark needs at least 8 transitions.');
  assert(
    report.summary?.samples === report.results.length,
    'The environment benchmark summary must match its samples.',
  );

  const targets = new Set(report.results.map((result) => result.to));
  for (const id of ['golden', 'frozen', 'classic', 'cyber']) {
    assert(targets.has(id), `The environment benchmark never measured ${id}.`);
  }

  const durations = report.results.map((result) => result.durationMs);
  assert(
    durations.every((duration) => duration > 900 && duration < 3000),
    `Transition durations are outside the expected wall-clock window: ${durations.join(', ')} ms.`,
  );
  assert(
    report.summary.averageMs > 1100 && report.summary.averageMs < 1500,
    `The average transition (${report.summary.averageMs} ms) is not near the authored 1.2 s.`,
  );

  const { before, after } = report.resources ?? {};
  assert(before && after, 'The environment benchmark must record resources before and after.');
  for (const key of ['textures', 'programs', 'geometries', 'drawCalls']) {
    assert(
      before[key] === after[key],
      `Renderer ${key} grew across environment switches: ${before[key]} → ${after[key]}.`,
    );
  }

  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `Environment benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );
});

await check('gesture benchmark evidence', async () => {
  const report = JSON.parse(await read('docs/benchmarks/p3-gestures.json'));

  assert(report.schema === 1, 'Unexpected gesture benchmark schema version.');
  assert(
    report.results?.length >= 2,
    'The gesture benchmark must cover the one-hand and two-hand paths.',
  );

  for (const result of report.results) {
    assert(result.frames >= 1000, `Scenario ${result.id} did not run enough frames.`);
    assert(result.samples >= 20, `Scenario ${result.id} did not record enough samples.`);
    for (const key of ['p50Ms', 'p95Ms', 'p99Ms']) {
      assert(
        Number.isFinite(result[key]) && result[key] >= 0,
        `Invalid ${key} for gesture scenario ${result.id}.`,
      );
    }
    assert(
      result.p95Ms <= 1000 / 30,
      `Gesture pipeline p95 ${result.p95Ms} ms exceeds the 30 fps budget in ${result.id}.`,
    );
  }

  assert(
    report.settings?.notes?.some((note) => note.includes('MediaPipe')),
    'The gesture benchmark must state that MediaPipe inference is excluded.',
  );
  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `Gesture benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );
});

await check('atelier benchmark evidence', async () => {
  const report = JSON.parse(await read('docs/benchmarks/p5-atelier.json'));

  assert(report.schema === 1, 'Unexpected atelier benchmark schema version.');
  assert(
    report.environment?.capabilities?.webgl2 === true,
    'The atelier benchmark must run on WebGL2.',
  );
  assert(report.environment?.viewport, 'The atelier benchmark must record the viewport.');
  assert(report.environment?.browser, 'The atelier benchmark must record the browser version.');
  assert(report.environment?.cpu, 'The atelier benchmark must record the CPU.');
  assert(report.environment?.glRenderer, 'The atelier benchmark must record the GPU.');
  assert(
    typeof report.environment?.realis?.hdri === 'boolean',
    'The atelier benchmark must record which image pipeline was active.',
  );
  assert(
    Number.isFinite(report.environment?.deviceScaleFactor),
    'The atelier benchmark must record the device scale factor.',
  );
  assert(
    report.results?.length >= 1,
    'The atelier benchmark must measure at least one quality tier.',
  );

  for (const result of report.results) {
    assert(
      Number.isFinite(result.fps) && result.fps > 0,
      `Invalid frame rate for tier ${result.requested}.`,
    );
    for (const key of ['medianMs', 'p95Ms', 'p99Ms']) {
      assert(
        Number.isFinite(result[key]) && result[key] > 0,
        `Invalid ${key} for tier ${result.requested}.`,
      );
    }
    assert(
      result.p95Ms >= result.medianMs,
      `The p95 frame time for ${result.requested} is below its median.`,
    );
    assert(result.frames >= 60, `Tier ${result.requested} recorded too few frames.`);
    assert(result.drawCalls > 0, `Tier ${result.requested} recorded no draw calls.`);
    assert(result.triangles > 0, `Tier ${result.requested} recorded no triangles.`);
  }

  assert(
    Number.isFinite(report.focusPull?.elapsedMs) && report.focusPull.elapsedMs > 0,
    'The atelier benchmark must record the focus-pull settle time.',
  );
  assert(
    report.focusPull.fromFocus !== report.focusPull.toFocus,
    'The focus pull did not change the depth-of-field focus distance.',
  );
  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `The atelier benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );

  const latest = JSON.parse(await read('docs/benchmarks/p5-atelier-5.3.json'));
  assert(latest.schema === 1, 'Unexpected v5.3.0 benchmark schema version.');
  assert(
    Array.isArray(latest.worlds) && latest.worlds.length === 7,
    'The v5.3.0 benchmark must measure all seven authored worlds.',
  );
  const worldIds = new Set(['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost']);
  for (const world of latest.worlds) {
    assert(worldIds.delete(world.id), `Unexpected or duplicated world ${world.id}.`);
    assert(world.mix >= 0.9, `${world.id} was not fully blended when measured.`);
    assert(world.props > 0, `${world.id} reported no props.`);
    assert(world.light > 0, `${world.id} reported no light.`);
    assert(world.drawCalls > 0 && world.triangles > 0, `${world.id} recorded no geometry.`);
    assert(world.frames >= 60, `${world.id} recorded too few frames.`);
    assert(Number.isFinite(world.p95Ms) && world.p95Ms > 0, `${world.id} has no p95 frame time.`);
  }
  assert(worldIds.size === 0, 'The v5.3.0 benchmark is missing an authored world.');
  assert(
    latest.world?.props > 0 && latest.world?.mix >= 0.9,
    'The v5.3.0 benchmark must keep the Ember Hearth `world` record.',
  );
  assert(
    Array.isArray(latest.consoleErrors) && latest.consoleErrors.length === 0,
    `The v5.3.0 benchmark recorded console errors: ${(latest.consoleErrors ?? []).join('; ')}`,
  );
});

await check('adaptive governor contract', async () => {
  const governor = await read('src/render/QualityGovernor.ts');
  assert(
    !/from\s+['"]three['"]|document\.|window\./.test(governor),
    'QualityGovernor must stay a pure module with no Three.js or DOM access.',
  );
  for (const token of [
    'RENDER_SCALE_STEPS',
    'AUTO_TIER_CAP',
    'ceilingTier',
    'warmupSamples',
    'cooldownSamples',
    'allowTierChange',
  ]) {
    assert(governor.includes(token), `QualityGovernor is missing ${token}.`);
  }
  assert(
    /RENDER_SCALE_STEPS\s*=\s*\[1,\s*0\.85,\s*0\.72,\s*0\.6,\s*0\.5\]/.test(governor),
    'The render-scale grid must stay 1 → 0.85 → 0.72 → 0.6 → 0.5.',
  );
  assert(
    /candidate\s*!==\s*'cinematic'/.test(governor),
    'The governor must never recommend CINEMATIC automatically.',
  );

  const runtime = await read('src/render/Runtime.ts');
  for (const token of ['new QualityGovernor', 'injectPerf', 'allowTierChange', 'onAutoTier']) {
    assert(runtime.includes(token), `Runtime is missing governor integration: ${token}.`);
  }

  const scene = await read('src/features/atelier/AtelierScene.ts');
  assert(
    scene.includes('setRenderScale') && scene.includes('basePixelRatio * this.renderScale'),
    'AtelierScene must apply the governor render scale to the tier DPR cap.',
  );

  const ui = await read('src/ui/UI.ts');
  assert(
    ui.includes('data-perf="governor"') && ui.includes("'perf.governor'"),
    'The performance HUD must show the governor row.',
  );

  const debug = await read('src/app/debug.ts');
  assert(
    debug.includes('injectPerf') && debug.includes('governor()'),
    'The debug API must expose governor() and injectPerf().',
  );

  const events = await read('src/contracts/events.ts');
  assert(
    events.includes("'governor:changed'") &&
      events.includes('readonly governor: GovernorSnapshot;'),
    'The app event map and debug snapshot must expose governor state.',
  );

  for (const locale of ['vi', 'en']) {
    const source = await read(`src/i18n/${locale}.ts`);
    assert(
      source.includes("'perf.governor'") && source.includes("'perf.modeAuto'"),
      `src/i18n/${locale}.ts is missing governor HUD strings.`,
    );
  }
});

await check('release packaging and P6 handover evidence', async () => {
  const packager = await read('scripts/package-release.mjs');
  for (const token of [
    'FIXED_DOS_DATE',
    'UTF8_FLAG',
    'FIXED_DOS_TIME = 0',
    'deflateRawSync',
    'verifyReleaseZip',
    '.sha256',
  ]) {
    assert(packager.includes(token), `package-release.mjs is missing ${token}.`);
  }
  assert(
    !packager.includes('new Date') && !packager.includes('Date.now'),
    'package-release.mjs must not embed wall-clock time in the archive.',
  );

  const preflight = await read('scripts/check-release.mjs');
  for (const token of ['packageDirectory', 'verifyReleaseZip', 'Reproducibility']) {
    assert(preflight.includes(token), `check-release.mjs is missing ${token}.`);
  }

  const p6 = await read('docs/P6-GATE.md');
  for (const token of ['v6.0.0', 'Not measured', 'rollback', 'QualityGovernor']) {
    assert(p6.includes(token), `docs/P6-GATE.md is missing ${token}.`);
  }

  const p7 = await read('docs/P7-GATE.md');
  for (const token of [
    'Release readiness',
    '7.0.0',
    'Not measured',
    'check:bundle',
    'WEBGL_lose_context',
    'Owner decision',
  ]) {
    assert(p7.includes(token), `docs/P7-GATE.md is missing ${token}.`);
  }

  const drill = await read('docs/incidents/2026-12-17-rollback-drill.md');
  for (const token of ['v6.0.0', 'v5.3.0', 'deploy-pages.yml', 'Run ID', 'Conclusion']) {
    assert(drill.includes(token), `The rollback drill record is missing ${token}.`);
  }
  assert(
    (drill.match(/\b\d{11}\b/g) ?? []).length >= 2,
    'The rollback drill record must include the workflow run IDs.',
  );
  const runbook = await read('docs/RELEASE-RUNBOOK.md');
  for (const token of [
    'workflow_dispatch',
    'gh workflow run deploy-pages.yml',
    'not cryptographically signed',
    'package:release',
    'docs/templates/POSTMORTEM.md',
  ]) {
    assert(runbook.includes(token), `docs/RELEASE-RUNBOOK.md is missing ${token}.`);
  }

  const matrix = await read('docs/DEVICE-MATRIX.md');
  assert(
    matrix.includes('Not measured') && matrix.includes('thermal'),
    'docs/DEVICE-MATRIX.md must keep the unmeasured rows and thermal protocol.',
  );

  const calibration = await read('docs/GESTURE-CALIBRATION.md');
  assert(
    calibration.includes('not measured') && calibration.includes('measure:camera'),
    'docs/GESTURE-CALIBRATION.md must state what is not measured and the command.',
  );

  const handover = await read('docs/HANDOVER.md');
  for (const token of ['npm ci', 'npm run verify', 'npm run package:release', 'Clean-clone']) {
    assert(handover.includes(token), `docs/HANDOVER.md is missing ${token}.`);
  }

  const archive = await read('docs/benchmarks/README.md');
  assert(
    archive.includes('p6-atelier.json') &&
      archive.includes('p7-atelier-readiness.json') &&
      archive.includes('p7-atelier-hidpi.json') &&
      archive.includes('Display cap'),
    'docs/benchmarks/README.md must index p6/p7 benchmarks and the display-cap caveat.',
  );

  const privacy = await read('docs/PRIVACY.md');
  assert(
    /Version: \d+\.\d+\.\d+/.test(privacy) &&
      privacy.includes('Adaptive governor (v6.0.0)') &&
      privacy.includes('Procedural audio (v6.1.0)') &&
      privacy.includes('Greeting links (v7.3.0)') &&
      privacy.includes('navigator.clipboard.writeText') &&
      privacy.includes('navigator.share'),
    'docs/PRIVACY.md must document the governor, audio and v7.3.0 greeting data surfaces.',
  );

  const architecture = await read('docs/ARCHITECTURE.md');
  assert(
    architecture.includes('Adaptive governor (v6.0.0)') &&
      architecture.includes('Procedural audio (v6.1.0)') &&
      architecture.includes('Greeting card and sky/lights additions (v7.3.0)') &&
      architecture.includes('RIBBON_COUNTS'),
    'docs/ARCHITECTURE.md must record the P6 governor, 6.1.0 audio and 7.3.0 greeting/ribbon architecture.',
  );

  const report = JSON.parse(await read('docs/benchmarks/p6-atelier.json'));
  assert(report.schema === 1, 'Unexpected P6 benchmark schema version.');
  assert(
    report.environment?.capabilities?.webgl2 === true && report.environment?.cpu,
    'The P6 benchmark must record WebGL2 and the reference CPU.',
  );
  assert(
    Array.isArray(report.results) && report.results.length >= 1,
    'The P6 benchmark must measure at least one tier.',
  );
  assert(
    Array.isArray(report.worlds) && report.worlds.length === 7,
    'The P6 benchmark must keep all seven authored worlds.',
  );
  for (const result of report.results) {
    assert(
      Number.isFinite(result.p95Ms) && result.p95Ms > 0 && result.frames >= 60,
      `Invalid P6 benchmark result for ${result.requested}.`,
    );
  }
  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `The P6 benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );

  const p7Report = JSON.parse(await read('docs/benchmarks/p7-atelier-readiness.json'));
  assert(p7Report.schema === 1, 'Unexpected P7 benchmark schema version.');
  assert(
    p7Report.environment?.capabilities?.webgl2 === true &&
      p7Report.environment?.cpu &&
      p7Report.environment?.browser,
    'The P7 benchmark must record WebGL2, the reference CPU and browser.',
  );
  assert(
    Array.isArray(p7Report.results) &&
      ['auto', 'high', 'ultra', 'cinematic'].every((tier) =>
        p7Report.results.some((result) => result.requested === tier && result.p95Ms > 0),
      ),
    'The P7 benchmark must measure auto, high, ultra and cinematic p95 frame time.',
  );
  assert(
    Array.isArray(p7Report.worlds) && p7Report.worlds.length === 7,
    'The P7 benchmark must measure all seven separate-stage worlds.',
  );
  assert(
    p7Report.worlds.every((world) => world.mix > 0.9 && world.p95Ms > 0 && world.drawCalls > 0),
    'Every P7 world measurement must arrive at mix 1 with frame and draw-call data.',
  );
  assert(
    Array.isArray(p7Report.consoleErrors) && p7Report.consoleErrors.length === 0,
    `The P7 benchmark recorded console errors: ${(p7Report.consoleErrors ?? []).join('; ')}`,
  );

  const hidpi = JSON.parse(await read('docs/benchmarks/p7-atelier-hidpi.json'));
  assert(hidpi.schema === 1, 'Unexpected high-DPR benchmark schema version.');
  assert(
    hidpi.environment?.capabilities?.webgl2 === true &&
      hidpi.environment?.viewport === '2560x1440' &&
      hidpi.environment?.deviceScaleFactor === 2 &&
      hidpi.environment?.cpu &&
      hidpi.environment?.browser,
    'The high-DPR benchmark must record WebGL2, 2560x1440 at DPR 2, CPU and browser.',
  );
  assert(
    Array.isArray(hidpi.results) &&
      ['auto', 'high', 'ultra', 'cinematic'].every((tier) =>
        hidpi.results.some((result) => result.requested === tier && result.p95Ms > 0),
      ),
    'The high-DPR benchmark must measure auto, high, ultra and cinematic p95 frame time.',
  );
  assert(
    Array.isArray(hidpi.worlds) &&
      hidpi.worlds.length === 7 &&
      hidpi.worlds.every((world) => world.mix > 0.9 && world.p95Ms > 0),
    'The high-DPR benchmark must measure all seven separate-stage worlds.',
  );
  assert(
    Array.isArray(hidpi.consoleErrors) && hidpi.consoleErrors.length === 0,
    `The high-DPR benchmark recorded console errors: ${(hidpi.consoleErrors ?? []).join('; ')}`,
  );
});

await check('audio contract', async () => {
  const engine = await read('src/features/audio/AudioEngine.ts');
  for (const token of [
    'new window.AudioContext',
    'createOscillator',
    'createBiquadFilter',
    'createConvolver',
    'createImpulse',
    'duckAmbient',
    'setPageVisible',
    'suspend',
    'dispose',
  ]) {
    assert(engine.includes(token), `AudioEngine is missing ${token}.`);
  }
  for (const forbidden of [
    'getUserMedia',
    'createMediaStreamSource',
    'MediaStreamAudioSourceNode',
    'MediaRecorder',
  ]) {
    assert(
      !engine.includes(forbidden),
      `AudioEngine must never capture audio (found ${forbidden}).`,
    );
  }

  const harmony = await read('src/features/audio/harmony.ts');
  for (const token of [
    'AUDIO_SCENE_IDS',
    'GIFT_CHORDS',
    'midiToFrequency',
    'BELL_PARTIALS',
    'REVERB_PROFILES',
    'reverbProfile',
  ]) {
    assert(harmony.includes(token), `harmony.ts is missing ${token}.`);
  }
  const profiles = [...harmony.matchAll(/^\s{2}\w+: \{ scene: '[^']+', decay:/gm)].length;
  assert(profiles === 9, `Expected 9 reverb profiles (7 gifts, star, intro), found ${profiles}.`);

  const audioContract = await read('src/contracts/audio.ts');
  for (const field of ['reverb', 'pageSuspended']) {
    assert(audioContract.includes(field), `AudioSnapshot is missing ${field}.`);
  }

  const settings = await read('src/config/settings.ts');
  assert(/sound:\s*false/.test(settings), 'Sound must default to off in DEFAULT_SETTINGS.');

  const ui = await read('src/ui/UI.ts');
  assert(
    ui.includes('data-sound-toggle') && ui.includes('data-volume'),
    'The settings sheet must expose the sound switch and volume control.',
  );

  for (const locale of ['vi', 'en']) {
    const source = await read(`src/i18n/${locale}.ts`);
    for (const key of ['settings.sound', 'settings.soundHint', 'settings.volume']) {
      assert(source.includes(`'${key}'`), `src/i18n/${locale}.ts is missing ${key}.`);
    }
  }

  const events = await read('src/contracts/events.ts');
  assert(
    events.includes('readonly audio: AudioSnapshot;'),
    'The debug snapshot must expose the audio state.',
  );

  const app = await read('src/app/App.ts');
  assert(
    app.includes('new AudioEngine') &&
      app.includes("this.bus.on('passage:changed'") &&
      app.includes("addEventListener('visibilitychange'") &&
      app.includes('setPageVisible'),
    'App must own the audio engine, react to passages and follow page visibility.',
  );
});

await check('completion loop contract', async () => {
  const appConfig = await read('src/config/app.ts');
  assert(
    appConfig.includes("VISITS_STORAGE_KEY = 'noel.visits.v1'"),
    'Visits must live under their own noel.visits.v1 key.',
  );

  const store = await read('src/core/visit-store.ts');
  for (const token of [
    'VISITS_STORAGE_KEY',
    'recordVisit',
    'recordStar',
    'isWorldComplete',
    'visitedWorlds',
    'VisitStore',
  ]) {
    assert(store.includes(token), `visit-store.ts is missing ${token}.`);
  }
  assert(
    !store.includes('noel.settings.v1'),
    'The visit record must never share the settings key.',
  );

  const app = await read('src/app/App.ts');
  for (const token of [
    'readDeepLink',
    'new VisitStore',
    'this.visits.visit',
    'syncUrl',
    'history.replaceState',
    'isWorldComplete',
  ]) {
    assert(app.includes(token), `App is missing the completion-loop token ${token}.`);
  }

  const ui = await read('src/ui/UI.ts');
  for (const token of [
    'data-atlas-list',
    'onAtlasSelect',
    'data-scene-progress',
    'renderAtlas',
    'finale',
  ]) {
    assert(ui.includes(token), `UI is missing the completion-loop token ${token}.`);
  }

  for (const locale of ['vi', 'en']) {
    const source = await read(`src/i18n/${locale}.ts`);
    for (const key of [
      'settings.atlasTitle',
      'settings.atlasProgress',
      'settings.creditsTitle',
      'atelier.star.finaleTitle',
      'atelier.scene.progress',
      'toast.atlasComplete',
    ]) {
      assert(source.includes(`'${key}'`), `src/i18n/${locale}.ts is missing ${key}.`);
    }
  }
});

await check('PWA and offline contract', async () => {
  const manifest = JSON.parse(await read('public/manifest.webmanifest'));
  assert(manifest.name?.includes('NOËL'), 'The manifest needs the NOËL name.');
  assert(manifest.short_name === 'NOËL', 'The manifest needs the NOËL short name.');
  assert(
    manifest.start_url === './' && manifest.scope === './',
    'The manifest must stay relative.',
  );
  assert(manifest.display === 'standalone', 'The manifest must declare a standalone display.');
  assert(manifest.lang === 'vi', 'The manifest must default to Vietnamese.');
  assert(
    manifest.background_color === '#04050a' && manifest.theme_color === '#04050a',
    'The manifest colours must match the app backdrop.',
  );
  assert(
    !JSON.stringify(manifest).includes('http'),
    'The manifest must not reference a remote URL.',
  );

  const sizes = new Set((manifest.icons ?? []).map((icon) => icon.sizes));
  assert(sizes.has('192x192') && sizes.has('512x512'), 'The manifest needs 192 and 512 icons.');
  assert(
    (manifest.icons ?? []).some((icon) => icon.purpose === 'maskable'),
    'The manifest needs a maskable icon.',
  );

  const sw = await read('public/sw.js');
  for (const token of [
    "CACHE_PREFIX = 'noel-'",
    'skipWaiting',
    'clients.claim',
    'self.location.origin',
    "request.method !== 'GET'",
    "'./index.html'",
  ]) {
    assert(sw.includes(token), `public/sw.js is missing ${token}.`);
  }
  assert(!/https?:\/\//.test(sw), 'The service worker must not contain a remote URL.');

  const register = await read('src/app/register-sw.ts');
  for (const token of [
    'import.meta.env.PROD',
    "'serviceWorker' in navigator",
    'updateViaCache',
    "addEventListener('controllerchange'",
    "'updatefound'",
    'onUpdateReady',
  ]) {
    assert(register.includes(token), `register-sw.ts is missing ${token}.`);
  }

  const pwa = await read('src/app/pwa.ts');
  for (const token of [
    "'beforeinstallprompt'",
    "'appinstalled'",
    "'online'",
    "'offline'",
    'display-mode: standalone',
    'registerServiceWorker',
    'async install()',
  ]) {
    assert(pwa.includes(token), `src/app/pwa.ts is missing ${token}.`);
  }

  const app = await read('src/app/App.ts');
  assert(
    app.includes('PwaController') &&
      app.includes('this.pwa.start()') &&
      app.includes("'pwa:changed'"),
    'App.ts must own and broadcast the PWA lifecycle.',
  );

  const ui = await read('src/ui/UI.ts');
  for (const token of [
    'data-pwa-status',
    'data-pwa-install',
    'data-pwa-reload',
    'data-pwa-update',
    'renderPwa',
  ]) {
    assert(ui.includes(token), `UI.ts is missing the PWA token ${token}.`);
  }
  for (const locale of ['vi', 'en']) {
    const source = await read(`src/i18n/${locale}.ts`);
    for (const key of [
      'settings.pwaTitle',
      'settings.pwaHint',
      'settings.pwaOfflineReady',
      'settings.pwaInstall',
      'settings.pwaReload',
      'toast.pwaInstalled',
      'toast.pwaUpdateReady',
    ]) {
      assert(source.includes(`'${key}'`), `src/i18n/${locale}.ts is missing ${key}.`);
    }
  }

  const pwaJourney = await read('tests/browser/pwa.spec.ts');
  for (const token of ['beforeinstallprompt', 'controllerchange', 'setOffline(true)']) {
    assert(pwaJourney.includes(token), `tests/browser/pwa.spec.ts is missing ${token}.`);
  }

  const html = await read('index.html');
  assert(html.includes('rel="manifest"'), 'index.html must link the web manifest.');
  assert(html.includes('apple-touch-icon'), 'index.html must link the Apple touch icon.');

  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const icon of [
    'public/icons/icon-192.png',
    'public/icons/icon-512.png',
    'public/icons/maskable-512.png',
    'public/icons/apple-touch-icon.png',
  ]) {
    const bytes = await readFile(path.join(root, icon));
    assert(bytes.subarray(0, 8).equals(PNG), `${icon} is not a PNG.`);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    const expected = icon.includes('192') ? 192 : icon.includes('apple') ? 180 : 512;
    assert(width === expected && height === expected, `${icon} is ${width}×${height}.`);
  }

  const offline = await read('tests/browser/offline.spec.ts');
  assert(
    offline.includes('setOffline(true)') && offline.includes('serviceWorker.ready'),
    'The offline journey must wait for the worker and then go offline.',
  );
  const playwright = await read('playwright.config.ts');
  assert(
    playwright.includes('4174') && playwright.includes('npm run build && npm run preview'),
    'Playwright must serve the production preview for the offline journey.',
  );
});

await check('passage contract', async () => {
  const passages = await read('src/features/atelier/passages.ts');
  assert(
    !passages.includes("from 'three'") && !passages.includes('document.'),
    'Passage data must stay free of Three.js and DOM access.',
  );
  const ids = ['ember', 'pine', 'ivory', 'midnight', 'gilded', 'plum', 'frost'];
  for (const id of ids) {
    assert(new RegExp(`^\\s{2}${id}: \\{`, 'm').test(passages), `Missing passage spec for ${id}.`);
  }
  assert(passages.includes('PASSAGE_OPENING_MS = 620'), 'The passage opening must stay 620 ms.');
  assert(passages.includes('PASSAGE_TRAVEL_MS = 1580'), 'The passage travel must stay 1580 ms.');
  assert(
    passages.includes('PASSAGE_ARRIVAL_MS = PASSAGE_OPENING_MS + PASSAGE_TRAVEL_MS'),
    'Passage arrival must be derived from opening + travel.',
  );
  assert(
    passages.includes('performance.now') === false,
    'Passages.ts must stay a pure data module; wall-clock lives in the scene.',
  );

  const scene = await read('src/features/atelier/AtelierScene.ts');
  assert(
    scene.includes('performance.now()') && scene.includes('updatePassage'),
    'The scene must drive passage phases from wall-clock time.',
  );
  assert(
    scene.includes('startPassage') && scene.includes('skipPassage'),
    'The scene must start and skip passages.',
  );

  const ui = await read('src/ui/UI.ts');
  assert(
    ui.includes('data-passage') && ui.includes('aria-live'),
    'The passage overlay needs a live status region.',
  );
  assert(ui.includes('onPassageSkip'), 'The UI must expose a skip action.');

  const detail = await read('src/features/atelier/detail.ts');
  assert(detail.includes('passageMotes'), 'Detail tiers must budget passage motes.');

  const motes = await read('src/features/atelier/motes.ts');
  assert(
    motes.includes('dispose') && motes.includes('setIntensity'),
    'Passage motes must be adjustable and disposable.',
  );
});

await check('hand camera benchmark evidence', async () => {
  const report = JSON.parse(await read('docs/benchmarks/p4-hand-camera.json'));

  assert(report.schema === 1, 'Unexpected hand-camera benchmark schema version.');
  assert(
    report.kind === 'synthetic-hand-camera',
    'The hand-camera benchmark must identify itself as synthetic.',
  );
  assert(
    typeof report.note === 'string' &&
      report.note.includes('MediaPipe') &&
      report.note.includes('not measured'),
    'The hand-camera benchmark must state what it does not measure.',
  );
  assert(
    report.environment?.capabilities?.webgl2 === true,
    'The hand-camera benchmark must run on WebGL2.',
  );
  for (const key of ['viewport', 'browser', 'cpu', 'glRenderer']) {
    assert(report.environment?.[key], `The hand-camera benchmark must record ${key}.`);
  }
  assert(report.results?.length >= 1, 'The hand-camera benchmark must measure at least one tier.');

  for (const result of report.results) {
    assert(result.requested && result.resolvedTier, 'Missing tier identity.');
    for (const mode of ['idle', 'hands']) {
      assert(result[mode]?.frames >= 60, `Tier ${result.requested} ${mode} has too few frames.`);
      for (const key of ['medianMs', 'p95Ms', 'p99Ms']) {
        assert(
          Number.isFinite(result[mode][key]) && result[mode][key] > 0,
          `Invalid ${mode}.${key} for tier ${result.requested}.`,
        );
      }
      assert(
        result[mode].p95Ms >= result[mode].medianMs,
        `The ${mode} p95 for ${result.requested} is below its median.`,
      );
    }
    assert(
      Number.isFinite(result.deltaP95Ms),
      `Missing hand-to-idle p95 delta for tier ${result.requested}.`,
    );
    assert(result.trackingHands >= 1, `Tier ${result.requested} did not track a synthetic hand.`);
    assert(
      result.focusSource === 'hand',
      `Tier ${result.requested} did not rack focus to the hand.`,
    );
  }

  assert(
    Array.isArray(report.consoleErrors) && report.consoleErrors.length === 0,
    `The hand-camera benchmark recorded console errors: ${(report.consoleErrors ?? []).join('; ')}`,
  );
});

await check('vision and gesture contract', async () => {
  const tracker = await read('src/features/vision/HandTracker.ts');
  assert(
    tracker.includes("import('@mediapipe/tasks-vision')"),
    'HandTracker must lazy-load the MediaPipe bundle after camera consent.',
  );
  assert(
    tracker.includes("'GPU'") && tracker.includes("'CPU'"),
    'HandTracker must keep the GPU delegate and the CPU fallback.',
  );

  const gestureContract = await read('src/contracts/gestures.ts');
  for (const field of ['pointer', 'strength', 'burst', 'scale', 'rotation', 'source']) {
    assert(
      gestureContract.includes(field),
      `The gesture contract is missing the ${field} channel.`,
    );
  }

  const sources = (await readdir(path.join(root, 'src'), { recursive: true }))
    .filter((file) => file.endsWith('.ts'))
    .map((file) => `src/${file.replaceAll('\\', '/')}`);
  const staticImports = [];
  for (const file of sources) {
    const source = await read(file);
    if (/from\s+['"]@mediapipe\/tasks-vision['"]/.test(source)) staticImports.push(file);
  }
  assert(
    staticImports.length === 0,
    `MediaPipe must stay out of the main bundle; static import found in: ${staticImports.join(', ')}`,
  );
});

await check('i18n parity', async () => {
  const keysOf = (source) => [...source.matchAll(/^ {2}'([^']+)':/gm)].map((match) => match[1]);
  const viKeys = keysOf(await read('src/i18n/vi.ts')).sort();
  const enKeys = keysOf(await read('src/i18n/en.ts')).sort();

  assert(viKeys.length > 0, 'No Vietnamese translation keys were found.');
  assert(
    viKeys.length === enKeys.length,
    `Locale key counts differ: vi=${viKeys.length}, en=${enKeys.length}.`,
  );

  const missingInEnglish = viKeys.filter((key) => !enKeys.includes(key));
  const missingInVietnamese = enKeys.filter((key) => !viKeys.includes(key));
  assert(
    missingInEnglish.length === 0 && missingInVietnamese.length === 0,
    `Locale keys are out of sync. Missing in en: ${missingInEnglish.join(', ') || 'none'}. Missing in vi: ${missingInVietnamese.join(', ') || 'none'}.`,
  );
});

await check('camera and network surface', async () => {
  const rules = [
    {
      pattern: /getUserMedia\s*\(/,
      allowed: ['src/features/camera/CameraManager.ts'],
      label: 'getUserMedia()',
    },
    {
      pattern: /\bfetch\s*\(/,
      allowed: ['src/features/vision/AssetValidator.ts', 'src/features/atelier/scenery.ts'],
      label: 'fetch()',
    },
    { pattern: /new\s+WebSocket\b/, allowed: [], label: 'WebSocket' },
    { pattern: /XMLHttpRequest/, allowed: [], label: 'XMLHttpRequest' },
    { pattern: /MediaRecorder/, allowed: [], label: 'MediaRecorder' },
    {
      pattern: /createMediaStreamSource\s*\(/,
      allowed: [],
      label: 'createMediaStreamSource()',
    },
    { pattern: /captureStream\s*\(/, allowed: [], label: 'captureStream()' },
    { pattern: /toDataURL\s*\(/, allowed: [], label: 'toDataURL()' },
  ];

  const files = (await readdir(path.join(root, 'src'), { recursive: true }))
    .filter((file) => file.endsWith('.ts'))
    .map((file) => `src/${file.replaceAll('\\', '/')}`);

  const offenders = [];

  for (const file of files) {
    const source = await read(file);

    for (const rule of rules) {
      if (rule.pattern.test(source) && !rule.allowed.includes(file)) {
        offenders.push(`${file}: ${rule.label}`);
      }
    }
  }

  assert(
    offenders.length === 0,
    `Camera and network access must stay inside the gated modules:\n    - ${offenders.join('\n    - ')}`,
  );
});

await check('repository boundaries', async () => {
  const sources = ['index.html', 'src/main.ts', 'src/app/App.ts', 'vite.config.ts'];
  const forbidden = ['10A14-INFINITE-PARTICLE', 'bloom-beyond'];
  const offenders = [];

  for (const file of sources) {
    const source = await read(file);
    for (const marker of forbidden) {
      if (source.includes(marker)) offenders.push(`${file}: ${marker}`);
    }
  }

  assert(
    offenders.length === 0,
    `NOËL must not reference sibling projects:\n    - ${offenders.join('\n    - ')}`,
  );
});

await check('realis contract', async () => {
  const detail = await read('src/features/atelier/detail.ts');
  for (const field of ['ibl', 'shadows', 'shadowMapSize', 'snowDetail', 'barkDetail']) {
    assert(detail.includes(`${field}:`), `AtelierDetail is missing ${field}.`);
  }

  const scene = await read('src/features/atelier/AtelierScene.ts');
  for (const token of ['loadScenery', 'ShadowMaterial', 'environmentRotation', 'setSnowMaps']) {
    assert(scene.includes(token), `AtelierScene is missing ${token}.`);
  }

  const runtime = await read('src/render/Runtime.ts');
  assert(
    runtime.includes('AgXToneMapping'),
    'The renderer must keep the AgX tone mapping for the P5 filmic target.',
  );

  const scenerySource = await read('src/features/atelier/scenery.ts');
  assert(
    !/https?:\/\//.test(scenerySource),
    'The runtime scenery loader must not contain a remote URL.',
  );

  const manifest = await import('../scripts/scenery-manifest.mjs');
  assert(
    manifest.SCENERY_ASSETS.length === 18,
    `Expected 18 scenery files, found ${manifest.SCENERY_ASSETS.length}.`,
  );
  assert(
    manifest.SCENERY_TOTAL_BYTES <= manifest.SCENERY_BUDGET_BYTES,
    `Scenery is ${manifest.SCENERY_TOTAL_BYTES} bytes, over the ${manifest.SCENERY_BUDGET_BYTES} budget.`,
  );

  for (const asset of manifest.SCENERY_ASSETS) {
    assert(asset.license === 'CC0-1.0', `${asset.dest} must stay CC0-1.0.`);
    assert(/^[a-f0-9]{64}$/.test(asset.sha256), `${asset.dest} needs a pinned SHA-256.`);
    assert(asset.bytes > 0, `${asset.dest} needs a pinned byte length.`);
  }

  const gate = await read('docs/P5-GATE.md');
  assert(gate.includes('v5.0.0'), 'docs/P5-GATE.md must record the v5.0.0 milestone.');
  assert(gate.includes('v5.1.0'), 'docs/P5-GATE.md must record the v5.1.0 milestone.');
  assert(gate.includes('v5.2.0'), 'docs/P5-GATE.md must record the v5.2.0 milestone.');
  assert(gate.includes('v5.3.0'), 'docs/P5-GATE.md must record the v5.3.0 milestone.');
  assert(gate.includes('CC0'), 'docs/P5-GATE.md must record the CC0 asset policy.');

  const assetDoc = await read('docs/ASSETS.md');
  assert(assetDoc.includes('CC0'), 'docs/ASSETS.md must record the CC0 licences.');

  for (const asset of manifest.SCENERY_ASSETS) {
    assert(
      asset.url.startsWith('https://dl.polyhaven.org/'),
      `${asset.dest} must come from the Poly Haven origin.`,
    );
  }
});

await check('workflow contract', async () => {
  const ci = await read('.github/workflows/ci.yml');
  for (const command of [
    'npm ci',
    'npm run verify',
    'npm run package:release',
    'npm run test:browser',
  ]) {
    assert(ci.includes(command), `CI workflow is missing "${command}".`);
  }

  const deploy = await read('.github/workflows/deploy-pages.yml');
  for (const action of ['actions/upload-pages-artifact', 'actions/deploy-pages']) {
    assert(deploy.includes(action), `Pages workflow is missing ${action}.`);
  }
  for (const command of [
    'npm run setup:assets -- --download-model --strict',
    'npm run setup:scenery -- --strict',
    'node scripts/check-gesture-assets.mjs dist',
    'node scripts/check-scenery.mjs dist',
    'mediapipe/models/hand_landmarker.task',
    'scenery/hdri/winter_evening_2k.hdr',
  ]) {
    assert(deploy.includes(command), `Pages workflow is missing "${command}".`);
  }

  const release = await read('.github/workflows/release.yml');
  for (const command of [
    'npm run setup:assets -- --download-model --strict',
    'npm run setup:scenery -- --strict',
    'node scripts/check-gesture-assets.mjs dist',
    'node scripts/check-scenery.mjs dist',
    'Check tag provenance',
    'git cat-file -t',
    'npm run package:release',
    '--tag "${TAG}"',
    '--out "release/noel-${TAG}-dist.zip"',
    'noel-${GITHUB_REF_NAME}-dist.zip.sha256',
  ]) {
    assert(release.includes(command), `Release workflow is missing "${command}".`);
  }
  assert(
    !/\bzip\s+-r\b/.test(release),
    'Release workflow must use scripts/package-release.mjs instead of zip -r.',
  );
});

const summary = [
  `NOËL project check — ${packageJson.name}@${packageJson.version}`,
  `Root: ${root}`,
  '',
  ...passed.map((name) => `  ✓ ${name}`),
  ...(failures.length > 0 ? ['', ...failures.map((failure) => `  ✗ ${failure}`)] : []),
  '',
  failures.length === 0
    ? `All ${passed.length} checks passed.`
    : `${failures.length} check(s) failed.`,
];

console.info(summary.join('\n'));
process.exit(failures.length === 0 ? 0 : 1);
