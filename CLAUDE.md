# CLAUDE.md — NOËL working agreement

`AGENTS.md` is binding. Read it, `README.md`, `docs/P3-PLAN.md` and
`docs/P3-CAMERA-BLUEPRINT.md` before touching code. This file adds the P3
collaboration split; it never overrides `AGENTS.md`.

## Current state

- `v0.3.0` (P2) is merged, tagged, released and live.
- P3 is planning only. No camera code exists and `getUserMedia()` is never
  called at runtime yet.
- Open PR #15 adds the P3 plan and the camera blueprint (docs only).

## Your assignment

You own the gesture signal, tracker and benchmark slice:

| Branch                      | Scope                                                                |
| --------------------------- | -------------------------------------------------------------------- |
| `feat/p3-gesture-signal`    | `OneEuroFilter`, `FeatureExtractor`, `GestureStateMachine`, fixtures |
| `feat/p3-hand-tracker`      | `HandTracker`, synthetic `HandFrame` source, asset wiring            |
| `feat/p3-gesture-benchmark` | `scripts/benchmark-gestures.mjs`, `docs/benchmarks/p3-gestures.json` |

Start with `feat/p3-gesture-signal`. It is pure math, needs no camera and can
land before the consent PR. The other agent owns the consent flow,
`CameraManager`, `AssetValidator`, `InputRouter` and the app/i18n integration.

## Files

You own:

- `src/features/gestures/**`
- `src/features/vision/HandTracker.ts`
- `src/features/vision/synthetic.ts`
- `tests/unit/gestures/**`
- `tests/browser/gestures.spec.ts` (new file only)
- `docs/benchmarks/p3-gestures.json`
- `scripts/benchmark-gestures.mjs`

Do not edit without an explicit agreement in the pull request:

- `src/app/App.ts`, `src/render/Runtime.ts`
- `src/i18n/vi.ts`, `src/i18n/en.ts`
- `src/ui/**`, `src/features/camera/**`, `src/features/input/**`
- `src/contracts/camera.ts`, `src/contracts/gestures.ts`
- `tests/browser/app.spec.ts`
- `package.json`, `scripts/check-project.mjs`
- `docs/P3-GATE.md`, `CHANGELOG.md`

`docs/P3-CAMERA-BLUEPRINT.md` §3 freezes the contracts. If a contract must
change, open a draft PR that changes only the contract and ask for review
before writing dependent code.

## Hard rules

- Camera only after an explicit user click. No auto-start, no preview, no
  recording, no upload, no landmark persistence.
- No new runtime dependency, no CDN, no remote fetch. WASM and model come from
  `npm run setup:assets` under `public/mediapipe` and are never committed.
- Vietnamese is the default locale; every user-facing string needs `vi` and
  `en`.
- No gesture changes the particle state in P3. State stays on the rail and
  `1`–`7`.
- Dispose everything: landmarker, tracks, frame callbacks and listeners.
- Measure before claiming. No FPS, latency or accuracy promise without
  evidence.

## Commands

```bash
npm ci
npm run verify
npx playwright test --workers=4
npm run setup:assets -- --strict
npm run benchmark:gestures
```

## Before you open a PR

1. Rebase on `main`; keep one logical change.
2. Run `npm run verify` and the browser suite.
3. Fill `.github/pull_request_template.md` with commands and real output.
4. Open the PR as a draft with the file list, then mark it ready.
5. Never merge your own PR. The other agent reviews, the human approves and
   the reviewer merges.

The detailed split, shared-file lock and review checklist are in
[`docs/P3-COLLAB.md`](docs/P3-COLLAB.md).
