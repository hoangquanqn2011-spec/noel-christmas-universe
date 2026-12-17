# Gift passages — v4.2.0

Status: **shipped in v4.2.0 (P4 line)**. Opening any of the seven gifts now
carries the clearing into that gift's own small world before the message card
appears. The journey is authored, timed and reversible; it is not a loading
screen and it does not gate the star.

This document records what was built, how it behaves, and what has not been
measured. It does not replace the released [P4 gate](P4-GATE.md).

## 1. What changed

- `passages.ts` is a pure-data record of seven `GiftPassageSpec` entries. Each
  one carries a DOM accent, an atmosphere palette, a tree palette, three light
  colours, a film grade, a bloom multiplier, an ambient mote signature and a
  camera move. It imports no Three.js and no DOM, so unit tests and integrity
  checks validate it without a browser.
- `motes.ts` builds one reusable additive `Points` cloud. Its shader reads a
  size, rise/fall direction, swirl, spread and height per passage. The emitter
  origin follows the open gift.
- `gifts.ts` splits every gift into body, lid, ribbon, bow and open beam. The
  lid lifts and the beam fades in during `opening`; `opened` eases the resting
  state after the journey.
- `AtelierScene` blends the base clearing toward the passage palette, tree
  lights, light colours, grade and bloom. It also applies an authored camera
  dolly, height, azimuth, look-target lift and roll, and opens the bokeh
  aperture slightly while travelling.
- `UI` draws a passage overlay above the scene: the gift number and world name,
  a one-line chapter, a seven-step rail and a visible skip button. The overlay
  is not the message card; the card stays hidden until arrival.
- `App`, `Runtime` and the debug API carry `PassageSnapshot` and the
  `passage:changed` event.

## 2. Timing

Timing is wall-clock based (`performance.now()`), not accumulated frame delta,
so a slow tab still completes the journey in the authored time.

| Phase        | Window           | What happens                                                         |
| ------------ | ---------------- | -------------------------------------------------------------------- |
| `opening`    | `0 – 620 ms`     | Lid lifts, beam grows, the world begins to bloom                     |
| `travelling` | `620 – 2200 ms`  | Palette, motes, grade and the camera move blend toward the passage   |
| `arrived`    | from `2200 ms`   | Message card is revealed; the world holds with slightly calmer motes |
| `idle`       | no gift selected | Base clearing, no overlay                                            |

`PASSAGE_OPENING_MS = 620`, `PASSAGE_TRAVEL_MS = 1580` and
`PASSAGE_ARRIVAL_MS = 2200`. The lid uses a cubic ease-out; the world and camera
use smoothstep windows offset from each other so the veil opens before the
camera commits.

When a `v5.1.0` hand grab commits, the passage begins at the lid aperture the
hand left behind (`grabHandoff`), and the authored opening continues from that
height instead of restarting at zero. A pointer, keyboard or touch selection has
no handoff and starts at zero as before.

## 3. The seven worlds

| Gift       | World (vi / en)                      | Accent    | Signature                                          |
| ---------- | ------------------------------------ | --------- | -------------------------------------------------- |
| `ember`    | Lò sưởi than hồng / The Ember Hearth | `#f0a35e` | Warm rising sparks, closer dolly, low amber grade  |
| `pine`     | Rừng thông tĩnh / The Quiet Pines    | `#a9c98b` | Slow drifting needles, lateral orbit, green maples |
| `ivory`    | Phòng khách ngà / The Ivory Parlour  | `#eadbc7` | Pale dust, lifted look target, desaturated calm    |
| `midnight` | Đêm sao băng / The Midnight Sky      | `#9db7ff` | Still star motes, high camera, wide cool sky       |
| `gilded`   | Giờ vàng / The Gilded Hour           | `#f2cf82` | Golden swirl, warm grade, gentle roll              |
| `plum`     | Vườn mận / The Plum Garden           | `#d795b7` | Rose motes, intimate dolly, plum shadows           |
| `frost`    | Cửa kính băng / The Frosted Glass    | `#a9e2f2` | Falling ice dust, cool grade, slight counter-roll  |

Copy lives in both dictionaries under `atelier.<id>.world` and
`atelier.<id>.line`; the overlay labels are `atelier.passage.*`. No user-facing
string is hard-coded in the UI.

### 3.1 Authored worlds (v5.2.0–v5.3.0)

Every passage now brings its own set. `hearth.ts` builds the Ember Hearth;
`worlds.ts` builds the other six from shared geometry and generated materials:

| Gift       | Authored set                                                                |
| ---------- | --------------------------------------------------------------------------- |
| `ember`    | Fieldstone fireplace, coal bed, flame planes, mantel garland and warm light |
| `pine`     | Three snow-capped firs, snow mounds and a lit lantern                       |
| `ivory`    | Stone arch with a wreath, a side table and a candle                         |
| `midnight` | Brass telescope on a tripod, stone dais and a ring of low stones            |
| `gilded`   | Five-candle gold candelabra with a soft flame flicker                       |
| `plum`     | Blossom-covered plum tree and a stone bench                                 |
| `frost`    | Ice door, a frozen glass pane and hanging icicles                           |

Each set is built once at scene start and stays invisible until its gift is
selected. `worldPosition(id, giftX, giftZ, aspect)` puts the six new sets just
behind the gift row and to one side of the journey panel, so the title card never
covers the whole set; `hearthPosition` keeps the original fireplace placement.
`AtelierScene.updateWorld` maps the wall-clock passage progress to the active
set, fades the outgoing set over `520 ms`, and never leaves a half-dressed set
standing. Only one set is visible at a time, apart from that short cross-fade.

No set adds a binary, a texture download or a network request.
`detail.worldProps` scales the instanced stones, blossoms and icicles per tier.
`snapshot().world` reports `{ id, mix, props, light }`, and the benchmark records
each world separately.

## 4. Input and accessibility

- Pressing `1`–`7`, clicking a gift or activating its projected control starts
  the passage. Pressing the skip button, `Escape`, or `__NOEL__.skipPassage()`
  jumps to `arrived` and reveals the card.
- The overlay is a labelled `section` (`Hành trình món quà` / `Gift passage`).
  The world heading is real text; the rail is `aria-hidden` decoration. A
  visually hidden `aria-live="polite"` status announces opening and travel once
  per phase, not every frame.
- Focus is not trapped: the skip button is a normal tab stop, and the message
  card takes focus only when it actually opens.
- The projected target buttons, the scene caption and the hand frames are hidden
  with CSS during `opening` and `travelling`; the overlay is the only surface.
- `prefers-reduced-motion` (or the in-app motion setting) skips the journey
  immediately: the scene jumps to `arrived`, the palette is applied, motes run
  at reduced intensity and the authored camera move is not applied.
- Selecting the star never starts a passage; its message remains immediate.
- Changing quality rebuilds the scene without replaying a journey the viewer
  already finished.

## 5. Quality and rendering

- Motes are one additive `Points` draw. Per-tier budgets are `60 / 80 / 110 /
140 / 170` particles across the five tiers; the cloud is disposed with the
  scene.
- Passage colours are blended into the existing sky, ground, tree, light, grade
  and bloom uniforms. No texture, model or network request is added.
- `CINEMATIC 2M` remains manual opt-in and keeps its visible warning. No passage
  claims a frame rate.
- The overlay uses `color-mix()` and `hidden`; it is skipped entirely when no
  journey is active.

## 6. Debug and QA

```js
window.__NOEL__.passage();
// { gift: 'ember', phase: 'travelling', progress: 0.42 }

window.__NOEL__.skipPassage();
// { gift: 'ember', phase: 'arrived', progress: 1 }

window.__NOEL__.holdPassage(true);
// Freeze the passage wall clock. When no journey is active this arms the next
// one, so a selection and the hold can be issued in the same task.

window.__NOEL__.holdPassage(false);
// Resume from the held age; skipPassage() also releases the hold.
```

Playwright arms the hold before selecting a gift so the 2.2 s timeline cannot
outrun the assertions on software WebGL.

Coverage:

| Check                                                        | Command                                      | Result                            |
| ------------------------------------------------------------ | -------------------------------------------- | --------------------------------- |
| Seven passages, palette ranges, phase/progress/easing bounds | `npx vitest run tests/unit/passages.test.ts` | 7 passed                          |
| All unit tests                                               | `npm test`                                   | 184 passed                        |
| Gift journeys, skip, Escape, reduced motion, axe             | `npm run test:browser`                       | 30 passed                         |
| Full local gate                                              | `npm run verify`                             | 17 checks passed, build succeeded |
| Browser gate                                                 | `npm run test:browser`                       | 30 passed                         |

## 7. Not measured

- **Per-passage frame cost.** The motes add one small draw and the palette work
  reuses existing uniforms, but the seven worlds have not been benchmarked
  separately. `p4-atelier.json` and `p4-hand-camera.json` describe the base
  clearing, not each passage.
- **A real-webcam session.** Hand tracking evidence remains synthetic; see
  [`HAND-CAMERA.md`](HAND-CAMERA.md).
- **Subjective pacing on low-end phones.** The timings are authored, not
  calibrated against a device study.
