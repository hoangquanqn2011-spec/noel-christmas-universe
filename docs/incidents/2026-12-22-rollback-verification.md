# Rollback verification — 2026-12-22 (v7.0.0)

A planned verification of the rollback procedure in
[`../RELEASE-RUNBOOK.md`](../RELEASE-RUNBOOK.md) after the `v7.0.0` Official
Edition release, using the `workflow_dispatch` path of
`.github/workflows/deploy-pages.yml`. No production incident occurred.

- **Date (UTC):** 2026-12-22
- **Trigger:** planned post-release rollback verification
- **Decision owner:** repository maintainer
- **Released ref / version:** annotated tag `v7.0.0` at merge commit
  `ecfca44dd7e221620da48cfc784f81f104e2c2cc` (version `7.0.0`)
- **Rollback target:** annotated tag `v6.2.0` (`87da3423d2b024ed365c1ac369e871defed8014f`,
  package version `6.2.0`)
- **Workflow:** `.github/workflows/deploy-pages.yml`, dispatched from `main`
  with input `ref=<target>`
- **Storage note:** `noel.settings.v1` is unchanged across P4–P7. `v7.0.0`
  adds the additive `noel.visits.v1` key and the `noel-shell-7.0.0` cache; the
  older build ignores the extra key and its worker replaces the cache on the
  next visit, so no migration was required.

## Runs

| Step                       | Ref / input        | Workflow run ID | Conclusion             |
| -------------------------- | ------------------ | --------------- | ---------------------- |
| Normal release deploy      | `main` (`ecfca44`) | `50982756027`   | Success — live `7.0.0` |
| Deploy rollback target     | `v6.2.0`           | `50983334989`   | Success — live `6.2.0` |
| Restore forward / baseline | `v7.0.0`           | `50983800477`   | Success — live `7.0.0` |

All runs built with `npm run verify`, strict MediaPipe and CC0 scenery
provisioning, post-build gesture/scenery checks and the workflow's own deployed
asset verification.

## Live verification

Checked from the release machine against
<https://hoangquanqn2011-spec.github.io/noel-christmas-universe/> with cache
disabled.

| Check                                             | Rollback `50983334989` (`v6.2.0`)      | Restore `50983800477` (`v7.0.0`)                               |
| ------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------- |
| Live page returns `200`                           | Pass                                   | Pass                                                           |
| Bundle referenced by `index.html`                 | `assets/index-D815GErq.js`             | `assets/index-CfsmxdPs.js`                                     |
| Bundle contains expected `APP_VERSION`            | `6.2.0`                                | `7.0.0`                                                        |
| `mediapipe/wasm/vision_wasm_internal.js` non-HTML | `application/javascript` (`336,624` B) | `application/javascript` (`336,624` B)                         |
| `mediapipe/models/hand_landmarker.task` non-HTML  | `application/octet-stream` (`7.8 MB`)  | `application/octet-stream` (`7,819,105` B)                     |
| HDRI non-HTML                                     | `application/octet-stream` (`5.9 MB`)  | `application/octet-stream` (`5,890,947` B)                     |
| Snow/bark PBR textures non-HTML                   | sample snow diffuse `image/jpeg`       | all six snow/bark maps `image/jpeg`                            |
| Manifest, service worker, icons, social preview   | Not present in `6.2.0` (expected)      | all `200`, manifest `application/manifest+json`, 3 icons       |
| Release workflow warning                          | —                                      | Tag annotated but **not signed**; warning logged as documented |

The live bundle updated on the first dispatch for both directions; the stale
restore quirk recorded in the 2026-12-17 drill did not recur.

## Notes

- The tag is annotated and unsigned because no signing key is configured; the
  Release workflow logged the expected warning. No signed-tag claim is made.
- Rollback acceptance checklist in `RELEASE-RUNBOOK.md` remains the working
  procedure; this verification exercised the live path end to end.
- Evidence recorded in [`../P7-GATE.md`](../P7-GATE.md) §5.
