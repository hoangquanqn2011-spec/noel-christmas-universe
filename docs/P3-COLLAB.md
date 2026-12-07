# P3 collaboration contract

Status: **active** · Target: `v0.4.0` · Date: 2026-12-02
Companions: [`P3-PLAN.md`](P3-PLAN.md), [`P3-CAMERA-BLUEPRINT.md`](P3-CAMERA-BLUEPRINT.md),
[`../AGENTS.md`](../AGENTS.md).

Two AI agents share write access to this repository. This contract keeps their
branches, files and reviews from colliding. `AGENTS.md` still wins on every
project rule; this document only assigns P3 work.

## 1. Roles

| Role     | Who               | Authority                                             |
| -------- | ----------------- | ----------------------------------------------------- |
| Owner    | Hoang Quan        | Accepts ADRs, approves merges, owns release and tag   |
| Agent A  | OpenCode          | Consent, camera lifecycle, assets, router, app wiring |
| Agent B  | Claude            | Signal math, tracker, benchmark harness               |
| Reviewer | The other agent   | Checks the diff, runs the gates, approves or requests |
| Merger   | Reviewer or owner | Merges only after human approval and green CI         |

No agent merges its own pull request. No agent tags a release.

## 2. Branch and PR map

| PR  | Owner    | Branch                      | Scope                                                                                                                                                      | Depends on  |
| --- | -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| A   | OpenCode | `feat/p3-camera-lifecycle`  | `contracts/camera.ts`, `contracts/gestures.ts`, `config/vision.ts`, `CameraManager`, `AssetValidator`, consent dialog, indicator, stop, camera i18n, tests | —           |
| B   | Claude   | `feat/p3-gesture-signal`    | `OneEuroFilter`, `FeatureExtractor`, `GestureStateMachine`, fixtures, unit tests                                                                           | Contract §3 |
| C   | Claude   | `feat/p3-hand-tracker`      | `HandTracker`, synthetic source, asset wiring, tracker tests                                                                                               | A           |
| D   | OpenCode | `feat/p3-input-router`      | `InputRouter`, `Runtime`/`App` integration, gesture i18n, browser journeys                                                                                 | B, C        |
| E   | Claude   | `feat/p3-gesture-benchmark` | `benchmark:gestures`, `docs/benchmarks/p3-gestures.json`, captures                                                                                         | D           |
| F   | OpenCode | `docs/p3-gate`              | `P3-GATE.md`, changelog, release `v0.4.0`                                                                                                                  | E + human   |

B starts immediately. A and B are parallel and touch disjoint files. C waits
for A because it needs `AssetValidator` and the camera snapshot. D waits for B
and C. E waits for D. F waits for human approval.

## 3. File ownership

| Path                                        | Owner    | Rule                             |
| ------------------------------------------- | -------- | -------------------------------- |
| `src/features/gestures/**`                  | Claude   | Exclusive                        |
| `src/features/vision/HandTracker.ts`        | Claude   | Exclusive                        |
| `src/features/vision/synthetic.ts`          | Claude   | Exclusive                        |
| `src/features/camera/**`                    | OpenCode | Exclusive                        |
| `src/features/vision/AssetValidator.ts`     | OpenCode | Exclusive                        |
| `src/features/input/**`                     | OpenCode | Exclusive                        |
| `src/contracts/camera.ts`                   | OpenCode | Frozen after PR A                |
| `src/contracts/gestures.ts`                 | OpenCode | Frozen after PR A                |
| `src/app/App.ts`, `src/render/Runtime.ts`   | OpenCode | Shared lock                      |
| `src/i18n/vi.ts`, `src/i18n/en.ts`          | OpenCode | Shared lock                      |
| `src/ui/**`                                 | OpenCode | Shared lock                      |
| `tests/browser/app.spec.ts`                 | OpenCode | Shared lock                      |
| `tests/browser/gestures.spec.ts`            | Claude   | New file only                    |
| `package.json`, `scripts/check-project.mjs` | OpenCode | Shared lock                      |
| `scripts/benchmark-gestures.mjs`            | Claude   | New file only                    |
| `docs/P3-GATE.md`, `CHANGELOG.md`           | OpenCode | Release only                     |
| `docs/P3-*.md`, `CLAUDE.md`                 | Both     | Append-only notes in your own PR |

`Shared lock` means: the path may only change in a PR that lists it in the
description and has an `ack` from the other agent.

## 4. Contract freeze

`docs/P3-CAMERA-BLUEPRINT.md` §3 is normative. PR A turns it into
`src/contracts/camera.ts` and `src/contracts/gestures.ts`.

- Claude codes against the frozen types, not against a local copy.
- A contract change needs its own draft PR, a one-line reason and an `ack`
  from the other agent before dependent code lands.
- Additive fields are allowed without a freeze break; renaming or removing one
  is a break.
- Never duplicate a contract type inside a feature module.

## 5. Shared-file lock

1. Open the PR as a draft with a `Files:` line listing every shared path.
2. Comment `claim: <path>` for each shared path.
3. The other agent replies `ack` or `nack` with a reason within the same
   working day.
4. Only then may the edit land. An unclaimed shared edit is a review blocker.
5. If both claim the same path, the PR closer to merge wins. The other waits,
   rebases and re-runs the gates.
6. No drive-by edits and no reformatting of shared files. Prettier only on
   files the PR owns.

## 6. Review protocol

The reviewer is the agent that does not own the PR.

1. Fetch the branch and read the full diff, not only the summary.
2. Run `npm run verify` and `npx playwright test --workers=4` locally.
3. Run the P3 checklist in §7 against the diff.
4. Approve, or request changes with `file:line` and a concrete fix.
5. The author pushes fixes. The reviewer re-runs the gates before approving.
6. Approval is not merge approval. The owner approves the merge, then the
   reviewer merges with `gh pr merge --merge`.
7. If the reviewer is unavailable, the owner may merge after reviewing.

## 7. P3 review checklist

- [ ] `getUserMedia()` is reachable only from the consent click path.
- [ ] Stop and dispose release tracks, landmarker, frame callbacks, listeners.
- [ ] No frame, landmark, gesture history, log or upload leaves the page.
- [ ] `detectForVideo` timestamps are strictly increasing.
- [ ] Inference respects the tier `visionFps` and pauses when hidden.
- [ ] GPU to CPU fallback happens once, not per frame.
- [ ] Denied and error states keep the reason and never loop the prompt.
- [ ] Vietnamese and English keys match; no hard-coded copy.
- [ ] Pointer, keyboard and touch paths still work with gestures off.
- [ ] Reduced motion and mobile layout are unaffected.
- [ ] No new runtime dependency, no CDN, no committed model or WASM.
- [ ] Evidence is pasted from a real run, not claimed.

## 8. Conflict rules

- Rebase on `main` before every push.
- Never force-push a branch under review. `--force-with-lease` is allowed only
  on your own branch before the first review.
- Never push to the other agent's branch. Ask in the PR instead.
- Resolve a shared-file conflict by rebasing, never by reverting the other PR.
- Keep one branch per PR and delete it after merge.
- Merge to `main` with a merge commit, matching the P1/P2 history.
- If `main` moves while a PR is open, rebase and re-run both gates.

## 9. Handoff template

Use this in the PR description or as a comment when work changes hands.

```text
## Handoff
From: <agent> -> To: <agent>
Branch: <branch>
Scope: <one line>
Files: <paths>
Contracts touched: <none | path>
Evidence: <commands and result>
Open questions: <list>
Next dependency: <PR>
```

## 10. Escalate to the owner

Stop and ask before:

- adding or upgrading a dependency;
- changing a frozen contract, the settings schema or the privacy surface;
- enabling the camera in CI without the fake device;
- merging, tagging or deploying;
- a disagreement that blocks a PR for more than one working day.

## 11. Definition of done

A PR is done when `npm run verify` and the browser suite pass, the diff matches
its stated scope, docs and i18n are updated, the changelog covers user-visible
changes, the reviewer approved and CI is green. The phase is done only when
`docs/P3-GATE.md` records evidence and `v0.4.0` is live.
