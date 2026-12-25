# Benchmark evidence archive

Every benchmark in `docs/benchmarks/` is a historical measurement on a stated
machine, browser and viewport. None is a performance guarantee for another
device. New runs add a new file instead of overwriting old evidence, so a phase
can always be compared against what shipped before it.

## Index

| File                        | Version / phase             | Measures                                                                                                                                                                                                    | Machine / environment                                           |
| --------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `p1-particles.json`         | P1 legacy particle engine   | Per-tier, per-state frame pacing and GPU resource leak cycles                                                                                                                                               | Reference desktop, headed Chrome, `1440 × 900`                  |
| `p2-environments.json`      | P2 legacy environment mixer | Transition duration and renderer resource counts across four presets                                                                                                                                        | Reference desktop                                               |
| `p3-gestures.json`          | P3 gesture pipeline         | Synthetic landmark → `GestureControl` CPU cost; excludes MediaPipe inference                                                                                                                                | Reference desktop, synthetic fixtures                           |
| `p4-atelier.json`           | P4 Atelier                  | Per-tier frame pacing, draw calls, triangles, focus-pull settle                                                                                                                                             | Reference desktop, Chrome, `1440 × 900`, DPR `1`                |
| `p4-hand-camera.json`       | P4 hand camera              | Synthetic-hand frame cost against idle                                                                                                                                                                      | Reference desktop, synthetic landmarks; MediaPipe not measured  |
| `p5-atelier.json`           | P5 v5.0.0                   | Frame pacing per tier with CC0 scenery / IBL / shadows                                                                                                                                                      | Reference desktop, `1440 × 900`, DPR `1`                        |
| `p5-atelier-5.1.json`       | P5 v5.1.0                   | Same harness with pinch-grab                                                                                                                                                                                | Reference desktop                                               |
| `p5-atelier-5.2.json`       | P5 v5.2.0                   | Base tiers plus Ember Hearth `world` block                                                                                                                                                                  | Reference desktop                                               |
| `p5-atelier-5.3.json`       | P5 v5.3.0                   | Base tiers plus all seven authored worlds                                                                                                                                                                   | Reference desktop, `1440 × 900`, DPR `1`                        |
| `p6-atelier.json`           | P6 v6.0.0                   | Regression check of the P5 seven-world scene after the adaptive governor integration                                                                                                                        | Reference desktop, `1440 × 900`, DPR `1`                        |
| `p7-atelier-readiness.json` | P7 readiness, v6.2.0        | Tier frame pacing plus all seven separate-stage worlds after the stage-ring change                                                                                                                          | Reference desktop, `1440 × 900`, DPR `1`, Chrome 159.0.8154.108 |
| `p7-atelier-hidpi.json`     | v7.0.0, 2026-12-23          | High-DPR tier frame pacing and all seven separate-stage worlds at `2560 × 1440`, DPR `2`                                                                                                                    | Reference desktop, Chrome 159.0.8154.113, HDRI loaded           |
| `graphics-7.2-before.json`  | v7.2.0 before, 2026-12-23   | Baseline tier frame pacing, draw calls, triangles, focus pull and seven worlds                                                                                                                              | Reference desktop, Chrome 159.0.8154.113, `1440 × 900`, DPR `1` |
| `graphics-7.2-after.json`   | v7.2.0 after, 2026-12-24    | Same harness after the Luminous Atelier overhaul: p95 `16.9–17 ms`, `292` clearing draws, seven worlds `159–214` draws, no console errors                                                                   | Reference desktop, Chrome 159.0.8154.113, `1440 × 900`, DPR `1` |
| `graphics-7.3-after.json`   | v7.3.x, 2026-12-25          | Same harness after Greeting & Aurora: p95 `16.9 ms` across `auto`/`high`/`ultra`/`cinematic`, `293` clearing draws (one ribbon draw), seven worlds `177–215` draws, focus pull `3266 ms`, no console errors | Reference desktop, Chrome 159.0.8154.113, `1440 × 900`, DPR `1` |

Reference machine for P4–P7 runs: Windows 11 Home (`win32 x64`), 13th Gen Intel
Core i7-13650HX (20 logical cores), 15.7 GB RAM, NVIDIA GeForce RTX 5060 Laptop
GPU via ANGLE/D3D11; headless; device scale factor `1` except the high-DPR run
(`2`); Chrome `158.0.8127.108` for the P5 runs, Chrome `159.0.8154.107` for
the P6 run, Chrome `159.0.8154.108` for the P7 readiness run and Chrome
`159.0.8154.113` for the high-DPR, 7.2 and 7.3 runs; Node recorded in each file
(`v26.13.1` for the P6, P7, high-DPR and 7.2/7.3 runs). Exact values are inside
each JSON file under `environment`.

## How to run

```bash
npm run benchmark:atelier -- --out=p6-atelier.json
npm run benchmark:hand-camera -- --out=p6-hand-camera.json
npm run measure:camera -- --output=docs/benchmarks/p6-camera-calibration.json
```

Most benchmark scripts build the production bundle first unless `--no-build` is
passed. `measure:camera` needs a physical camera and generated
`public/mediapipe/` assets and is not a CI test. Only commit a camera output
file after following [`GESTURE-CALIBRATION.md`](../GESTURE-CALIBRATION.md).

## Archived benchmarks that are not present

- **P6 real-webcam calibration** (`p6-camera-calibration.json`): not run.
  All gesture evidence is synthetic.
- **P6 mobile / low-end / thermal / battery runs**: not run. See
  [`DEVICE-MATRIX.md`](../DEVICE-MATRIX.md).
- **P5 4K / DPR 2 desktop run**: attempted during P5 and abandoned because
  repeated runs were unstable (`33 ms` to `2283 ms` p95); see
  [`P5-GATE.md`](../P5-GATE.md). A later `2560 × 1440` DPR `2` run on the same
  reference host produced a stable archive,
  [`p7-atelier-hidpi.json`](p7-atelier-hidpi.json): p95 `16.9 ms` for
  `auto`/`high`, `17 ms` for `ultra`, `33.2 ms` for `cinematic` and
  `17–17.1 ms` across the seven stages, with no console errors. It is still one
  desktop GPU at the `60 Hz` cap; true 4K, mobile and integrated GPUs remain
  unmeasured.

## Known limitations of the evidence

1. **Display cap.** The reference machine sits at a `60 Hz` cap. Frame times of
   `16.9–17.1 ms` prove no dropped frames on that machine; they cannot resolve a
   per-frame cost smaller than one frame.
2. **One machine.** Every timing table comes from a single Windows desktop.
   Mobile, tablet, integrated GPU and Apple hardware are unmeasured.
3. **Synthetic hands.** The gesture and hand-camera benchmarks use synthetic
   landmarks and exclude MediaPipe model inference. They do not measure accuracy
   or latency on a real camera.
4. **Legacy engines.** `p1-particles.json`, `p2-environments.json` and
   `p3-gestures.json` describe retained modules that the shipped Atelier does
   not construct.
5. **Not a promise.** The numbers are measurements, not budgets offered to
   users. The UI, README and release notes must quote them with the machine and
   conditions, and must keep `CINEMATIC 2M` labelled manual and experimental.
6. **Archive reproducibility.** `docs/benchmarks/p6-atelier.json` repeats the P5
   harness after the governor code landed; the governor itself is verified by
   unit and synthetic browser tests, not by an on-device benchmark.
7. **Separate-stage worlds.** `docs/benchmarks/p7-atelier-readiness.json` runs
   after each world moved to its own stage ring. It measures frame pacing while
   one stage is open; it does not measure the passage flight itself on physical
   devices.
8. **High-DPR scope.** `docs/benchmarks/p7-atelier-hidpi.json` is a single
   `2560 × 1440`, DPR `2` run on the reference RTX 5060 Laptop host with the
   HDRI loaded. At the same `60 Hz` cap it shows no dropped frames there for
   `auto`/`high`/`ultra` and the seven stages; `cinematic` reached `33.2 ms` p95
   and stays manual opt-in. It does not establish performance on 4K displays,
   phones, tablets or integrated GPUs.
9. **7.3 scope.** `docs/benchmarks/graphics-7.3-after.json` was captured on the
   `7.3.0` tree; `7.3.1` changes only the greeting UI, documentation and version
   metadata, not scene code. Compared with `graphics-7.2-after.json`, the light
   ribbon adds one draw call (`292 → 293` clearing draws, `159–214 → 177–215`
   per world) and `620` extra rendered points at `high`/`cinematic` (`2940` vs
   `2320`, `6080` vs `5160`); triangles are unchanged and p95 stays `16.9 ms`
   at the `60 Hz` cap. It does not measure the ribbon on mobile, low-end GPUs or
   under sustained thermal load.
