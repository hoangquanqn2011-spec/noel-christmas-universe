# Rollback record

- **Date (UTC):**
- **Trigger:** bad deploy / broken journey / drill / other
- **Decision owner:**
- **From ref / version:**
- **Target ref / version:**
- **Reason target is known good:**

## Pre-checks

- [ ] Incident report opened (`docs/templates/INCIDENT.md`)
- [ ] Target tag exists, is annotated and matches `package.json`
- [ ] No `localStorage` schema migration is required (`noel.settings.v1` only)
- [ ] Rollback run uses `.github/workflows/deploy-pages.yml` with input `ref`

## Commands

```bash
gh workflow run deploy-pages.yml --ref main -f ref=<target>
gh run list --workflow=deploy-pages.yml --limit 3
gh run watch <run-id>
```

## Runs

| Step                       | Ref | Workflow run ID | Conclusion |
| -------------------------- | --- | --------------- | ---------- |
| Deploy rollback target     |     |                 |            |
| Restore forward / baseline |     |                 |            |

## Verification

- [ ] Live page returns `200` and the bundle reports `<target version>`
- [ ] `mediapipe/wasm/vision_wasm_internal.js` serves non-HTML
- [ ] `mediapipe/models/hand_landmarker.task` serves non-HTML
- [ ] Scenery HDRI and snow/bark textures serve non-HTML (when deployed build
      includes scenery)
- [ ] Smoke journey: enter, open gift `1`, `Escape`, open Settings, zero console
      errors
- [ ] Zero page errors recorded during the smoke journey

## Notes

What differed from the runbook, how long the workflow took, and what should be
updated.
