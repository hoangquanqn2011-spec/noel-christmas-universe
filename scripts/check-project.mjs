#!/usr/bin/env node
/**
 * Project integrity checks.
 *
 * This script is intentionally dependency-free so it can run before and after
 * a build. It validates the phase contract: required files, version
 * consistency, quality budgets, particle states, environment presets, i18n
 * parity, the privacy surface and the benchmark evidence.
 */
import { access, readFile } from 'node:fs/promises';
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
  'CLAUDE.md',
  'CONTRIBUTING.md',
  'README.md',
  'SECURITY.md',
  'docs/ARCHITECTURE.md',
  'docs/DECISIONS.md',
  'docs/P0-GATE.md',
  'docs/P1-GATE.md',
  'docs/P2-GATE.md',
  'docs/P3-PLAN.md',
  'docs/P3-CAMERA-BLUEPRINT.md',
  'docs/P3-COLLAB.md',
  'docs/PRIVACY.md',
  'docs/ROADMAP.md',
  'docs/benchmarks/p1-particles.json',
  'docs/benchmarks/p2-environments.json',
  'eslint.config.js',
  'index.html',
  'package-lock.json',
  'package.json',
  'playwright.config.ts',
  'public/favicon.svg',
  'scripts/benchmark-particles.mjs',
  'scripts/benchmark-environments.mjs',
  'src/app/App.ts',
  'src/config/app.ts',
  'src/config/environments.ts',
  'src/config/quality.ts',
  'src/contracts/particles.ts',
  'src/features/environments/EnvironmentMixer.ts',
  'src/features/particles/ParticleEngine.ts',
  'src/features/particles/TargetGenerator.ts',
  'src/features/particles/shaders.ts',
  'src/features/particles/states.ts',
  'src/features/particles/target-worker.ts',
  'src/features/particles/targets.ts',
  'src/i18n/en.ts',
  'src/i18n/vi.ts',
  'src/main.ts',
  'src/render/Backdrop.ts',
  'src/render/Runtime.ts',
  'src/ui/UI.ts',
  'src/ui/styles.css',
  'tests/browser/app.spec.ts',
  'tests/unit/environments.test.ts',
  'tests/unit/particles.test.ts',
  'tests/unit/quality.test.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'vitest.config.ts',
  '.github/workflows/ci.yml',
  '.github/workflows/deploy-pages.yml',
];

const REQUIRED_SCRIPTS = [
  'benchmark:particles',
  'benchmark:environments',
  'build',
  'check',
  'dev',
  'docs:screenshots',
  'format:check',
  'lint',
  'preview',
  'setup:assets',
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

  const changelog = await read('CHANGELOG.md');
  assert(
    changelog.includes(`## [${packageJson.version}]`),
    `CHANGELOG.md has no section for ${packageJson.version}.`,
  );

  const indexHtml = await read('index.html');
  assert(indexHtml.includes('NOËL'), 'index.html is missing the NOËL title.');
  assert(indexHtml.includes('lang="vi"'), 'index.html must default to Vietnamese.');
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

await check('environment contract', async () => {
  const ENVIRONMENTS = ['golden', 'frozen', 'classic', 'cyber'];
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
    runtimeSource.includes('this.environment.update()'),
    'Runtime must advance the environment mixer every frame.',
  );
  assert(
    runtimeSource.includes('setEnvironmentGrade'),
    'Runtime must forward the particle grade to the engine.',
  );

  const settingsSource = await read('src/config/settings.ts');
  assert(
    settingsSource.includes('environment: z.enum(ENVIRONMENT_IDS)'),
    'The selected environment must be persisted in settings.',
  );

  const eventsSource = await read('src/contracts/events.ts');
  assert(
    eventsSource.includes("'environment:changed'"),
    'The environment:changed event must remain in the app event map.',
  );

  const uiSource = await read('src/ui/UI.ts');
  assert(
    uiSource.includes("event.key.toLowerCase() === 'e'"),
    'The E key must cycle environments.',
  );
  assert(
    uiSource.includes('dataset.environment = preset.id'),
    'The UI must expose the active environment on the document.',
  );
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

await check('privacy surface', async () => {
  const forbidden = [
    { pattern: /getUserMedia\s*\(/, label: 'getUserMedia()' },
    { pattern: /new\s+HandLandmarker\b/, label: 'HandLandmarker' },
    { pattern: /\bfetch\s*\(/, label: 'fetch()' },
    { pattern: /new\s+WebSocket\b/, label: 'WebSocket' },
    { pattern: /XMLHttpRequest/, label: 'XMLHttpRequest' },
  ];

  const offenders = [];
  const sources = [
    'src/app/App.ts',
    'src/main.ts',
    'src/ui/UI.ts',
    'src/render/Runtime.ts',
    'src/render/Backdrop.ts',
    'src/core/capabilities.ts',
    'src/core/settings-store.ts',
    'src/config/environments.ts',
    'src/features/environments/EnvironmentMixer.ts',
    'src/features/particles/ParticleEngine.ts',
    'src/features/particles/TargetGenerator.ts',
    'src/features/particles/target-worker.ts',
    'src/features/particles/targets.ts',
  ];

  for (const file of sources) {
    const source = await read(file);
    for (const rule of forbidden) {
      if (rule.pattern.test(source)) offenders.push(`${file}: ${rule.label}`);
    }
  }

  assert(
    offenders.length === 0,
    `NOËL must not access the camera, network or analytics:\n    - ${offenders.join('\n    - ')}`,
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

await check('workflow contract', async () => {
  const ci = await read('.github/workflows/ci.yml');
  for (const command of ['npm ci', 'npm run verify', 'npm run test:browser']) {
    assert(ci.includes(command), `CI workflow is missing "${command}".`);
  }

  const deploy = await read('.github/workflows/deploy-pages.yml');
  for (const action of ['actions/upload-pages-artifact', 'actions/deploy-pages']) {
    assert(deploy.includes(action), `Pages workflow is missing ${action}.`);
  }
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
