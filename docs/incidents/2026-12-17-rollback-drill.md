# Rollback drill — 2026-12-17

A planned drill of the rollback procedure in [`../RELEASE-RUNBOOK.md`](../RELEASE-RUNBOOK.md)
using the workflow dispatch path of `.github/workflows/deploy-pages.yml`. No
production incident occurred; this record follows the incident, rollback and
postmortem templates so the flow is exercised before it is needed.

- **Date (UTC):** 2026-12-17
- **Trigger:** planned drill ahead of the `v6.0.0` release
- **Decision owner:** repository maintainer
- **Release candidate:** `feat/p6-release-hardening` (`v6.0.0`)
- **Known-good rollback target:** annotated tag `v5.3.0` (version `5.3.0`)
- **Workflow:** `.github/workflows/deploy-pages.yml` (`workflow_dispatch`, input `ref`)

## Plan

1. Dispatch `deploy-pages.yml` for the `v6.0.0` release candidate and verify the
   live page and bundle version.
2. Dispatch `deploy-pages.yml` with `ref=v5.3.0`, wait for the build and deploy
   jobs to succeed and verify the live page, bundle version and same-origin
   MediaPipe/scenery assets.
3. Dispatch `deploy-pages.yml` again for the candidate, verify live `6.0.0` and
   the same-origin assets.

## Runs

| Step                         | Ref                         | Run ID          | Conclusion |
| ---------------------------- | --------------------------- | --------------- | ---------- |
| Deploy release candidate     | `feat/p6-release-hardening` | _pending drill_ | _pending_  |
| Roll back to last known-good | `v5.3.0`                    | _pending drill_ | _pending_  |
| Restore release candidate    | `feat/p6-release-hardening` | _pending drill_ | _pending_  |

## Live verification

| Check                                                     | Candidate deploy | Rollback to v5.3.0 | Restore candidate |
| --------------------------------------------------------- | ---------------- | ------------------ | ----------------- |
| Live page returns `200`                                   | pending          | pending            | pending           |
| Bundle reports expected `APP_VERSION` (`6.0.0` / `5.3.0`) | pending          | pending            | pending           |
| `mediapipe/wasm/vision_wasm_internal.js` non-HTML         | pending          | pending            | pending           |
| `mediapipe/models/hand_landmarker.task` non-HTML          | pending          | pending            | pending           |
| HDRI and snow/bark textures non-HTML                      | pending          | pending            | pending           |
| Smoke journey: enter, open gift `1`, `Escape`, Settings   | pending          | pending            | pending           |
| Console/page errors during smoke journey                  | pending          | pending            | pending           |

## Notes

To be completed from the workflow logs and live checks after the drill runs.
The final `main` deploy after the release PR merges is verified separately as
the release acceptance check.
