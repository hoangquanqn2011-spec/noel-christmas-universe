# Rollback drill — 2026-12-17

A planned drill of the rollback procedure in [`../RELEASE-RUNBOOK.md`](../RELEASE-RUNBOOK.md)
using the workflow dispatch path of `.github/workflows/deploy-pages.yml`. No
production incident occurred; this record follows the incident, rollback and
postmortem templates so the flow is exercised before it is needed.

- **Date (UTC):** 2026-12-17
- **Trigger:** planned drill ahead of the `v6.0.0` release
- **Decision owner:** repository maintainer
- **Release candidate:** `feat/p6-release-hardening` at `450f6ea` (`v6.0.0`)
- **Known-good rollback target:** annotated tag `v5.3.0` (version `5.3.0`)
- **Workflow:** `.github/workflows/deploy-pages.yml` (`workflow_dispatch` from
  `main` with input `ref` = target branch/tag; the deploy job uses the
  `github-pages` environment)
- **Staging note:** the candidate was deployed from the release branch because
  the repository's `github-pages` environment policy rejects direct branch
  dispatch (`feat/p6-release-hardening` is not allowed to deploy); dispatching
  the workflow from `main` with `-f ref=<target>` is the supported path and is
  exactly how rollback works.

## Runs

| Step                              | Checked-out ref             | Run ID        | Conclusion                                                                  |
| --------------------------------- | --------------------------- | ------------- | --------------------------------------------------------------------------- |
| Deploy release candidate          | `feat/p6-release-hardening` | `50008668576` | Success — live `6.0.0`                                                      |
| Roll back to last known-good      | `v5.3.0`                    | `50008979268` | Success — live `5.3.0`                                                      |
| Restore release candidate (1st)   | `feat/p6-release-hardening` | `50009295009` | Workflow success, **live bundle stale** (`5.3.0` still served after ~4 min) |
| Restore release candidate (retry) | `feat/p6-release-hardening` | `50010436372` | Success — live `6.0.0`                                                      |

An earlier branch dispatch (`50008068605`) was rejected by the environment
protection rule before any deployment happened; its Build job passed and its
Deploy job failed with "Branch `feat/p6-release-hardening` is not allowed to
deploy to github-pages". It is kept in the history as the reason the workflow is
always dispatched from `main`.

## Live verification

All checks were run from the machine that performed the drill against
<https://hoangquanqn2011-spec.github.io/noel-christmas-universe/>. "Smoke"
means a scripted browser journey: enter from the intro, open gift `1` (Ember
Hearth), press `Escape` to show the message, press `Escape` to close it, open
Settings and confirm the dialog is visible, with console and page errors
collected.

| Check                                              | Candidate `50008668576`                   | Rollback `50008979268`                   | Restore retry `50010436372`               |
| -------------------------------------------------- | ----------------------------------------- | ---------------------------------------- | ----------------------------------------- |
| Live page returns `200`                            | Pass                                      | Pass                                     | Pass                                      |
| Bundle hash in `index.html`                        | `assets/index-BhagFs3F.js`                | `assets/index-CgXaoV_q.js`               | `assets/index-BhagFs3F.js`                |
| Bundle contains expected `APP_VERSION`             | `6.0.0`                                   | `5.3.0`                                  | `6.0.0`                                   |
| `mediapipe/wasm/vision_wasm_internal.js` non-HTML  | `application/javascript`                  | `application/javascript`                 | `application/javascript`                  |
| `mediapipe/models/hand_landmarker.task` non-HTML   | `application/octet-stream`                | `application/octet-stream`               | `application/octet-stream`                |
| HDRI and snow/bark textures non-HTML               | `application/octet-stream`, `image/jpeg`  | `application/octet-stream`, `image/jpeg` | `application/octet-stream`, `image/jpeg`  |
| Smoke journey (enter → gift 1 → Escape → Settings) | Pass                                      | Pass                                     | Pass                                      |
| Console/page errors during smoke journey           | `0`                                       | `0`                                      | `0`                                       |
| Governor row present in debug snapshot             | Yes (scale `1`, tier `high`, mode `auto`) | Not present (expected for `5.3.0`)       | Yes (scale `1`, tier `high`, mode `auto`) |
| `realis` HDRI / snow / bark / shadows / AgX        | all `true`                                | all `true`                               | all `true`                                |

For restore attempt `50009295009` the Build job verified and built the candidate
bundle and the Deploy job reported success, yet the live origin still served
the `5.3.0` `index.html` (`Last-Modified: 08:20:54 GMT`) several minutes later.
Re-dispatching the identical workflow input (`50010436372`) updated the live
site (`Last-Modified: 08:29:34 GMT`, bundle `index-BhagFs3F.js`).
`deploy-pages` always reports `pages_build_version = GITHUB_SHA` (the `main`
SHA for every dispatch), so a dispatch can succeed without the live bundle
changing; the runbook now requires verifying the live bundle after every
rollback/restore and re-dispatching once if it is stale.

## What differed from the runbook

- Direct branch dispatch is blocked by the `github-pages` environment policy;
  the drill used `--ref main -f ref=<target>`, which is the documented rollback
  command shape. This worked for both the candidate and `v5.3.0`.
- One restore dispatch reported success while the live bundle stayed on the
  previous version; a retry fixed it. The runbook now includes this check and
  retry step.
- No `localStorage` migration was required (`noel.settings.v1` unchanged across
  P4–P6).
- After the release PR merges, the normal `main` deploy is verified live at
  `6.0.0` as the final acceptance check; this is not part of the drill runs
  above.

## Follow-ups

- [x] Incident/rollback/postmortem templates used for this record
- [x] Runbook updated with the live-bundle verification/retry note
- [x] Rollback target tag `v5.3.0` annotated and version-consistent
- [x] Release PR merged (#44, `defd90b`) and final `main` deploy verified live
      at `6.0.0` (deploy run `50015666120`, bundle `assets/index-BhagFs3F.js`,
      same-origin assets non-HTML)
