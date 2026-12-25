# Architectural decisions

Short ADR log. Each decision is dated, reversible and linked to the phase that
owns it. Supersede rather than rewrite.

## ADR-001 — Standalone repository

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** NOËL lives in its own repository, `noel-christmas-universe`,
separate from `10A14-INFINITE-PARTICLE` and `bloom-beyond`.

**Why:** independent release cadence, Pages deployment, CI and tags; no risk to
the sibling projects; the codebase can evolve without inheriting their history.

**Consequences:** assets and utilities are copied deliberately, never imported
across repositories. The sibling projects are read-only.

## ADR-002 — TypeScript + Vite + Three.js, vanilla UI

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** strict TypeScript, Vite, Three.js and a hand-written DOM UI. No
React, no CSS framework, no state library.

**Why:** the experience is a canvas-first instrument with a small UI surface.
A framework adds reconciliation cost and visual opinion without solving a real
problem. Vanilla DOM keeps the shell light, accessible and easy to inspect.

**Consequences:** the UI layer owns its DOM contract and must be tested in the
browser. A framework requires a new ADR.

## ADR-003 — WebGL2 baseline, no WebGL1 path

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** require WebGL2. Devices without it receive an accessible fallback
panel, not a degraded WebGL1 renderer.

**Why:** float render targets, timer queries and the planned GPGPU simulation
need WebGL2. Maintaining two renderers would slow every phase.

**Consequences:** capability detection is a first-class module; fallback copy
and settings remain usable without WebGL2.

## ADR-004 — Five explicit particle budgets

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** fixed budgets: 16,384 / 65,536 / 262,144 / 1,048,576 / 2,097,152.

**Why:** predictable memory, testable contracts and a clear upgrade path. Powers
of two map cleanly to simulation textures and worker chunks.

**Consequences:** budgets are caps, not promises. `CINEMATIC 2M` is manual and
experimental. The simulation texture sizes live in the tier spec.

## ADR-005 — AUTO is capped at ULTRA

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** automatic selection never chooses `CINEMATIC 2M`.

**Why:** 2M is the highest-risk budget; it should be an informed choice with a
visible warning, not a surprise on a shared or thermally constrained device.

**Consequences:** `recommendTier()` tops out at `ULTRA`; the UI requires a manual
selection for 2M; the warning stays visible while selected.

## ADR-006 — Settings in localStorage, Zod-validated

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** persist one versioned JSON object under `noel.settings.v1`, parse
with Zod, merge over defaults and strip unknown keys.

**Why:** no backend, no account, no cookies. Zod gives a safe migration seam and
prevents corrupt payloads from breaking the shell.

**Consequences:** clearing site data resets preferences. Future schema changes
bump `version` and add a migration.

## ADR-007 — Procedural visuals and audio only

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0 (audio in P4)

**Decision:** no video, no audio files, no stock imagery. Visuals come from
shaders and particles; audio will come from the Web Audio API.

**Why:** smaller payload, sharper art direction, no licensing drag and no
network dependency at runtime.

**Consequences:** asset setup is limited to the optional MediaPipe model/WASM
for P3. Any binary asset needs a licence and a size review.

## ADR-008 — Privacy by design, no analytics

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** P0 makes no network requests, uses no camera or microphone, and
ships no analytics. Camera access in P3 is explicit, local and revocable.

**Why:** trust is part of the premium experience; a Christmas toy should not
need a data footprint.

**Consequences:** performance and errors are measured locally during development
and in CI, not in production. Any future telemetry needs a new ADR and an opt-in
surface.

## ADR-009 — GitHub Pages and tag-driven releases

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** deploy `main` to GitHub Pages through Actions; publish annotated
tags and GitHub Releases; support redeploying a previous tag.

**Why:** zero infrastructure, a real public URL and a simple rollback story that
an AI agent or a human can execute.

**Consequences:** the site is static and relative-path based (`base: './'`). No
server-side secrets or APIs. A custom domain is deferred.

## ADR-010 — Vietnamese first, English at parity

**Date:** 2026-11-28 · **Status:** accepted · **Phase:** P0

**Decision:** Vietnamese is the default and fallback locale. English must have
the same key set, enforced by tests and `npm run check`.

**Why:** the primary audience is Vietnamese; parity prevents the English
experience from becoming an afterthought.

**Consequences:** new copy lands in both dictionaries in the same PR. Locale
formatting uses `Intl.NumberFormat`.

## ADR-011 — GPGPU ping-pong over transform feedback

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** simulate particles with fragment shaders writing into two
ping-pong `RGBA32F`/`RGBA16F` render targets (position and velocity), then read
them in one instanced `Points` draw with `gl_InstanceID` and `texelFetch`.

**Why:** the technique works on the WebGL2 baseline, keeps the simulation and
render paths separable, and makes quality changes a matter of reallocating
textures. Transform feedback would need a second buffer layout and does not
simplify the render path.

**Consequences:** the engine depends on float or half-float color attachments.
Without them it hides the particle field and shows a localized toast instead of
falling back to a CPU simulation. A tier change disposes and rebuilds all seven
targets.

## ADR-012 — Target generation in a worker, with a main-thread fallback

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** generate formation targets in a module worker using pure,
deterministic functions and transferable buffers. If the worker fails, run the
same functions on the main thread.

**Why:** 2M targets are a large allocation and a measurable pause. The worker
keeps the first frame of a state responsive, and the fallback keeps the
experience usable in environments where module workers are blocked.

**Consequences:** every state generator must be pure and deterministic. Requests
carry a token so a late response cannot overwrite a newer state. The worker
never receives settings or user data.

## ADR-013 — Additive particles only; bloom is deferred to P5

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** render particles with additive blending and a bounded soft sprite.
Do not add a bloom chain, tone mapping or depth of field in P1.

**Why:** the P1 gate is about stable frame pacing and the seven formations. A
bloom chain changes the resolution and pass budget, and should be designed
against measured headroom rather than guessed.

**Consequences:** the glow is local to each particle. A future bloom pass must
include its own before/after measurement and respect `bloomScale`.

## ADR-014 — Visible-particle budgets, surplus parked outside the frustum

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** each state declares how many particles form its silhouette. The
rest are written to `z = 4`, behind the orthographic camera at `z = 2`, and
still participate in the simulation.

**Why:** a fixed 1M-particle budget makes a 52k star as dense as a 96k firework.
Separating the budget from the silhouette keeps every state legible while
preserving one simulation and one draw call.

**Consequences:** `visibleParticles` is an art-direction value, not a
performance claim. Snowfall uses its own visible budget; its wrap volume is only
slightly larger than the camera view, and the position pass skips wrapping for
particles whose target is parked behind the camera. A future state with a larger
volume needs a range review for the half-float clamp.

## ADR-015 — Software rasterisers are capped at LOW

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** when the unmasked renderer string identifies a software rasteriser
(SwiftShader, llvmpipe, softpipe, swrast), only `LOW` is offered and `AUTO`
resolves to it. Hardware tiers are unchanged.

**Why:** a software renderer can present the page but cannot sustain a large
particle field. During CI it made a 1.8 s morph take far longer than its authored
duration and starved the UI. A small, responsive field is more honest than a
large one that cannot be interacted with.

**Consequences:** the cap is a conservative safety rule, not a measured support
claim or an FPS promise. The renderer string is a heuristic; a browser that hides
it keeps the normal capability path. CI therefore exercises the engine at `LOW`.

## ADR-016 — Morph progress is wall-clock, simulation delta stays clamped

**Date:** 2026-12-01 · **Status:** accepted · **Phase:** P1

**Decision:** measure morph progress from `performance.now()` at target
application. Keep the simulation delta clamped to 50 ms.

**Why:** accumulated clamped delta ties transition duration to frame rate. On a
slow renderer a 1.8 s blend could stretch to tens of seconds and leave the debug
API reporting a morph that never settles.

**Consequences:** a suspended tab completes the blend on return, and the spring
then converges over the following frames. Tests can wait on `morph = 0` without
depending on frame rate. The simulation itself remains frame-rate independent
within its clamp.

## ADR-017 — Environments are one validated preset table

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P2

**Decision:** define Golden, Frozen, Classic and Cyber as entries in one
Zod-validated table of backdrop weights, particle grade values and UI tokens.
Crossfade by interpolating those values into a reusable frame every frame; never
rebuild the scene, the simulation or the renderer for an environment change.
Keep the particle mix bounded at `0.34`.

**Why:** a new world should be an art-direction data change, not an engine
branch. Interpolating uniforms keeps the 1.2 s transition allocation-free and
preserves particle identity. A full per-environment palette would flatten the
seven states into one look and undo P1's state legibility.

**Consequences:** every preset must fit the same shader layer model; a
structurally different world would need a new shader path and a new decision.
Preset changes are reviewed through desktop and mobile captures. The particle
grade can tint and glow but cannot replace a state palette.

## ADR-018 — Additive settings fields do not bump the schema version

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P2

**Decision:** add `environment` to the version `1` settings payload. Missing
values fall back to `golden`; unknown values are rejected by Zod and replaced by
defaults. Do not add a migration for P2.

**Why:** the field is optional and additive. A P1 payload without it remains
valid, and a P1 build reading a P2 payload simply ignores the extra key. Bumping
the version would require a migration for no behavioural gain.

**Consequences:** a future change that removes or renames a field must bump the
version and ship a migration. Stored environment values are advisory: an older
build ignores them, and an invalid value falls back to `golden`.

## ADR-019 — CSS accent tokens interpolate with @property and color-mix

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P2

**Decision:** register `--gold`, `--gold-bright`, `--teal`, `--bg` and
`--bg-soft` as typed `<color>` custom properties, transition them over 1.2 s,
and express translucent accent surfaces with `color-mix()`. Disable the
transition under reduced motion.

**Why:** the canvas crossfades over 1.2 s; an accent that jumps in one frame
breaks the illusion. Registering the tokens lets the browser interpolate them
without a JavaScript colour loop or a second animation clock.

**Consequences:** browsers without `@property`/`color-mix()` still switch worlds
and update every token, but the accent changes instantly. Palette contrast is
guarded by unit tests so a new preset cannot ship unreadable UI text.

## ADR-020 — The camera is a consent-gated state machine

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P3

**Decision:** `CameraManager` is the only module allowed to call
`getUserMedia()`. It exposes a seven-state lifecycle (`idle`, `consent`,
`requesting`, `active`, `denied`, `error`, `stopped`) and refuses `start()`
unless the current state is `consent`, which only an explicit user action can
set. The stream stops on the user's stop button, on `visibilitychange` to
hidden, on `pagehide` and on WebGL context loss.

**Why:** a boolean `enabled` flag makes it too easy to start the camera on load,
on restore or from a retry path. An explicit state machine gives the UI one
truth to render and gives the tests one gate to attack. Stopping on hidden and
pagehide releases the device when the user leaves, without relying on unload.

**Consequences:** every entry point must go through `requestConsent()` first.
A stream that resolves after the user stopped is discarded and its tracks are
stopped immediately. Camera access is never restored automatically across
reloads.

## ADR-021 — Vision assets are validated locally, never bundled

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P3

**Decision:** MediaPipe WASM and the hand model stay out of git and are
generated by `npm run setup:assets`. Before the consent dialog opens,
`AssetValidator` sends same-origin `HEAD` requests for the three files and
rejects HTML responses, because GitHub Pages answers a missing path with
`index.html` and status 200.

**Why:** committing tens of megabytes of binaries bloats every clone and the
Pages artifact. A plain `response.ok` check would report missing assets as
present on Pages and fail later inside the landmarker with a confusing error.

**Consequences:** the only runtime network requests are three same-origin HEAD
checks, made after the user asks for gestures. The app still builds and runs
without the assets; the camera flow explains how to generate them. A future
mirror must preserve the file names and content types.

## ADR-022 — The renderer consumes one `GestureControl`, not raw hands

**Date:** 2026-12-02 · **Status:** accepted · **Phase:** P3

**Decision:** `HandFrame`/`HandFeatures` stay inside the vision pipeline. The
runtime reads a single `GestureControl` with pointer, strength, burst, scale,
rotation, confidence and source. Explicit pointer, keyboard and touch input
lock gesture output for 800 ms, except `pointermove`, which must stay immediate.

**Why:** the renderer should not know about handedness, landmark indices or
filter state. One control object keeps the render path independent of the input
source and lets the fallback take over without a shader or simulation change.

**Consequences:** gesture work lands behind the contract in
`src/contracts/gestures.ts`. Changing the control shape requires updating the
runtime and the input router together. The contract is frozen for the P3
collaboration window.

## ADR-023 — Gesture features are metric, filtered per hand, and arbitrated with pointer input

**Date:** 2026-12-03 · **Status:** accepted · **Phase:** P3

**Decision:** The vision pipeline converts MediaPipe's 21 landmarks into a small
`HandFeatures` record: normalized palm centre, metric hand span from world
landmarks, pinch ratio (thumb tip to index tip divided by the span), openness,
velocity and confidence. Each hand gets a stable local id, its own one-euro
filters and pinch hysteresis. `GestureStateMachine` maps the features to one
`GestureControl`; `InputRouter` arbitrates it with pointer, keyboard and touch.
Explicit input locks gestures for 800 ms, `pointermove` never locks, and a hand
takes over after 350 ms without pointer movement.

**Why:** normalized screen distances change with camera distance and hand size;
ratios against a metric span are stable. Frame-based smoothing would add latency
that depends on the frame rate; timestamp-based one-euro filtering keeps the
response tied to wall-clock time. A single control object keeps the renderer
independent of the sensor, and the arbitration rules keep the mouse usable
without asking the user to toggle a mode.

**Consequences:** pinch, openness and push thresholds are provisional until the
real-camera calibration in the P3 gate. The pointer path is deliberately short:
one-euro at `minCutoff 2.2 / beta 0.7`, a light 55/s damp and a 25 ms velocity
lead clamped to 0.03, because stacking heavy low-pass filters is what makes a
tracked hand feel late. The pipeline is deterministic and testable with
synthetic landmarks through `__NOEL__.injectHands()`. MediaPipe stays
lazy-loaded and out of the main bundle; a tracker failure must never stop the
camera or the fallback inputs. Hand ids are local counters, not person or device
identifiers.

## ADR-024 — One authored clearing replaces the particle instrument

**Date:** 2026-12-07 · **Status:** accepted · **Phase:** P4

**Decision:** The shipped hero experience is a single procedural 3D Christmas
clearing: one fir, seven gifts, one star, a snow field and a night sky. The
particle stage, state rail, world rail and Journey overlay are no longer
constructed. Their modules, tests and contracts remain in the repository but are
unused by the shipped runtime.

**Why:** the brief asks for a super-realistic sculpted tree, hand-placed gifts,
depth-of-field focus and premium messages. A GPGPU particle field is a different
aesthetic: it cannot carry branch geometry, satin ribbons or a readable star.
One scene can be art-directed to a finished level; four worlds and seven states
would each remain half-finished at this scope.

**Consequences:** `Runtime` owns one `AtelierScene`; the UI exposes eight
projected targets instead of rails; settings quality now maps to atelier detail
budgets. Legacy events (`particle:state-changed`, `environment:changed`) stay in
`AppEventMap` so the archived modules still type-check. A revert to `v0.3.0`
restores the previous experience without a settings migration. The particle
engine is not deleted, but it is not part of the shipped bundle path.

## ADR-025 — Depth of field uses a layer-filtered depth camera

**Date:** 2026-12-07 · **Status:** accepted · **Phase:** P4

**Decision:** `BokehPass` receives a second camera that shares the main camera's
transform and projection but sets `layers.set(0)`. Emissive and additive
objects — fairy lights, snowfall, glows and contact shadows — live on layer 1.
Focus is a positive view-space distance driven by a spring toward the selected
gift, the star, or the tree.

**Why:** `BokehPass` renders scene depth with `scene.overrideMaterial`, so every
object in the scene writes depth unless it is filtered out. Additive sprites
would otherwise occlude the background and produce dark halos around lights.
A layer split keeps the depth buffer geometric and the glow additive.

**Consequences:** every new scene object must choose a layer deliberately.
`LOW` skips depth effects entirely; `BALANCED` and above use the tier's aperture
and max blur. The benchmark records the focus distance and the spring settle
time, and `npm run check` asserts that the depth camera and Bokeh pass exist.

## ADR-026 — Projected DOM anchors, not canvas hit-testing

**Date:** 2026-12-07 · **Status:** accepted · **Phase:** P4

**Decision:** Every gift and the star is a real `<button>` positioned over the
canvas from a projected 3D anchor. Raycasting still runs for the hover lift and
for pointer selection, but keyboard order, focus, screen-reader names, touch
targets and `aria-pressed` come from the DOM.

**Why:** a canvas-only interaction cannot be tabbed to, announced or inspected
by axe. Projecting anchors keeps the visual and the accessible target in sync
without duplicating the layout by hand.

**Consequences:** anchors update every 60 ms and hide when behind the camera or
outside the viewport. Visible names appear on hover, focus and selection, not by
default, so the gift row stays quiet. A future scene change must keep the anchor
ids stable.

## ADR-027 — Hand tracking frames the camera instead of cloning the pointer

**Date:** 2026-12-08 · **Status:** accepted · **Phase:** P4 (v4.1.0)

**Decision:** tracked hands drive a bounded camera language — orbit, height,
look-target shift, spread dolly and a pinch aperture — and rack focus by
raycasting the hand midpoint against the tree, gifts and star. They do not move
a second pointer or duplicate the projected target buttons. Two `aria-hidden`
frames follow the palms; they are decoration, not controls.

**Why:** the Atelier already has an accessible pointer/keyboard/touch path and
projected buttons. Adding a second pointer would compete with those targets and
make the camera feel like a cursor. Using hands as a camera operator keeps the
interaction cinematic, preserves selection priority and makes the focus rack
legible without new UI.

**Consequences:** the mapping lives in a pure module and is unit-tested; the
camera offsets are subtle by design and ease back when hands leave. Selection
always wins focus. A real-webcam calibration session remains P5 work; the
synthetic frame-cost benchmark shipped in v4.2.0. Reduced motion keeps the P3
policy (inference stops), and the offset mapping has a second guard that cancels
movement if synthetic hands ever reach it in that mode.

## ADR-028 — Gift passages are timed, skippable, and gated before the message

**Date:** 2026-12-10 · **Status:** accepted · **Phase:** P4 (v4.2.0)

**Decision:** opening a gift starts a 2.2-second authored passage — lid lift,
palette/light/grade/bloom blend, ambient motes and a camera move — and the
message card appears only at `arrived`. The star stays immediate. A visible skip
button, `Escape` and the debug API jump to arrival; reduced motion jumps there
immediately while still applying the palette. Passage data is pure and
wall-clock driven.

**Why:** the seven gifts needed distinct art worlds, not seven copies of one
lift animation. A timed passage gives each world room to read without turning
the interaction into a modal or a loading state. Wall-clock timing keeps the
journey consistent when frames are slow; gating the card prevents the copy from
covering the world it describes.

**Consequences:** the overlay is a real labelled section with a live status and
a keyboard skip, and the projected targets are hidden only while travelling.
Quality changes reuse the current passage phase rather than replaying it. Each
passage adds one small `Points` draw and reuses existing uniforms; per-passage
frame cost is not yet benchmarked.

## ADR-029 — The hand camera shows a constellation and aims with the fingertip

**Date:** 2026-12-11 · **Status:** accepted · **Phase:** P4 (v4.2.1)

**Decision:** carry 21 filtered landmarks through `HandTrack`, draw them as a
fine gold constellation on an `aria-hidden` canvas, and aim the focus ray at the
index fingertip. A single pinch aims the thumb-index tether midpoint; two hands
average their index tips. Selection and the star keep priority. The palm anchor
still drives orbit/height and the corner-frame label.

**Why:** the palm midpoint was a stable camera anchor but a vague pointing tool.
The fingertip is where a person reads their own intent, and the constellation
makes that aim visible without adding a second pointer or a debug dashboard. The
same landmarks are filtered once in the feature pipeline, so the skeleton, palm
and focus ray cannot disagree.

**Consequences:** landmarks now reach the renderer/UI as in-memory decoration;
they remain absent from storage, the network and the debug API. The constellation
draws only at tracker rate and is capped at DPR 2. The reticle stays palm-sized
while the constellation may extend past it, which keeps the overlay quiet. Real
webcam feel, accuracy and latency are still unmeasured; the browser evidence is
synthetic.

## ADR-030 — Tracking survives dropouts; pinch is continuous and presence-aware

**Date:** 2026-12-13 · **Status:** accepted · **Phase:** P4 (v4.2.2)

**Decision:** a hand that drops out of inference keeps its last filtered pose for
up to `180 ms` with a linearly fading `presence`; the focus aims stop below half
presence, while the bokeh aperture follows the last filtered pinch through the
fade. `HandTrack.pinch` is the filtered thumb-index ratio (lower is tighter), and
the continuous aperture maps that ratio across the hysteresis band. The identity
matcher adds a time-scaled jump allowance so a fast swipe at 15 fps keeps its id.

**Why:** a single missed inference frame should not blink the constellation or
snap the camera to neutral, and a fading pose should not keep aiming at a stale
gift after the live hand has moved. A ratio-driven aperture makes a pinch read as
an easing gesture rather than a step. At the low tier a real swipe can cross more
than one fixed matching radius between frames; resetting the filters there was
the most visible remaining tracking artifact.

**Consequences:** the hand layer holds a pose for at most `180 ms` after the
tracker stops reporting it, then drops it. Focus holds the last hit for an
additional `220 ms` and then returns to the tree unless a gift or the star is
selected. The aperture is intentionally not multiplied by presence, so the bokeh
does not pump during the coast; this is codified in unit tests. Landmark and
world-coordinate guards are lossy by design: a non-finite frame is dropped before
it reaches the filters. Real-webcam thresholds and end-to-end latency remain
unmeasured P5 work.

## ADR-031 — Gesture assets are provisioned at build time and pinned by checksum

**Date:** 2026-12-13 · **Status:** accepted · **Phase:** P4 (v4.2.3)

**Decision:** the Deploy and Release workflows run
`npm run setup:assets -- --download-model --strict` before `npm run verify`. The
script copies the MediaPipe wasm from the locked `@mediapipe/tasks-vision`
package and downloads Google's official float16 Hand Landmarker v1 model,
refusing anything other than `7,819,105` bytes with SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Both
workflows then run `node scripts/check-gesture-assets.mjs dist`, and the Release
workflow publishes `noel-vX.Y.Z-dist.zip` directly.

**Why:** `public/mediapipe/` is generated and gitignored, but the Pages workflow
never generated it. The live site therefore returned 404 for the wasm loader,
the wasm and the model, and the camera ended in the missing-assets toast — a
deployment gap that dated from P3 and survived v4.2.1 and v4.2.2. Committing the
37 MB runtime plus model would make every clone and diff carry generated
binaries; serving them from a CDN would violate the same-origin, no-runtime
third-party rule.

**Consequences:** a deployment build needs network access to
`storage.googleapis.com` once, at build time. Offline development can still pass
`--model`, set `NOEL_HAND_MODEL` or place the file at
`public/models/hand_landmarker.task`. A changed upstream file fails the build
loudly instead of silently shipping a different model. The browser still loads
the loader, wasm and model from the same origin; no runtime network surface,
storage or telemetry is added. The v4.2.3 release archive is self-contained.

## ADR-032 — Scenery is CC0, provisioned at build time and pinned by checksum

**Date:** 2026-12-14 · **Status:** accepted · **Phase:** P5 (v5.0.0)

**Decision:** the Atelier's image-based lighting and surface detail come from
seven CC0 files — a Winter Evening HDRI plus Snow 02 and Willow Bark albedo,
normal and roughness maps — downloaded by `npm run setup:scenery` into
`public/scenery/`, which is gitignored. Each file is pinned by byte length and
SHA-256 in `scripts/scenery-manifest.mjs`; the setup script refuses anything
else, the Deploy and Release workflows run it with `--strict`, and
`node scripts/check-scenery.mjs dist` proves the built site carries them. The
runtime loader probes the files with same-origin `HEAD` requests and falls back
to the procedural environment when they are absent.

**Why:** P4 looked clean but not physical: one canvas PMREM, no image-based
lighting, no cast shadow, no surface grain. Building convincing snow, bark and
paper from shader noise alone was the expensive path, and public CC0 libraries
exist precisely for this. Poly Haven releases under CC0 1.0, so the files can be
redistributed and need no attribution; unlicensed or "free for personal use"
material was rejected. Bundling 9.57 MB of binaries in git would bloat every
clone, and serving them from a CDN would break the same-origin, no-runtime
third-party rule. This mirrors ADR-031 for the MediaPipe assets.

**Consequences:** deployment builds need `dl.polyhaven.org` once. A changed
upstream file fails the build instead of silently altering the art direction.
Local development works without the files, but then the scene shows the P4
procedural look and `snapshot().realis.hdri` stays `false` — which is how a
silent fallback becomes visible. The measured frame time at `1440 × 900` did not
change, but draw calls per frame rose from `99` to `222` because of the shadow
pass; that cost is recorded in `docs/P5-GATE.md` instead of being claimed away.
Adding a file means updating the manifest, the post-build check and
`docs/ASSETS.md` in the same pull request.

## ADR-033 — A pinch grabs a lid; the passage inherits its aperture

**Date:** 2026-12-15 · **Status:** accepted · **Phase:** P5 (v5.1.0)

**Decision:** hand input opens gifts through a pure state machine in
`src/features/atelier/grab.ts`, not through a synthesised click. A pinch inside
`0.16` normalized screen units of a projected lid acquires that gift; upward
travel over `0.2` is the pull. Releasing at `0.38` or holding past `0.82`
commits, which calls the existing `select(gift)`. Below `0.38` the lid settles
back over `220 ms` with a `220 ms` retry cooldown; a commit applies `600 ms`.
The preview lifts the lid to `62%` of the pull, and the scene saves it as
`grabHandoff`, so the passage opens from the height the hand left behind.
Pointer, keyboard and touch keep the direct `select(gift)` path and never enter
the state machine.

**Why:** the hand camera already owned an aim (`handFocusPoint`) and a pinch
bit, and the passage already owned the lid during `opening`. Turning the grab
into a second lid animation would have created two owners and a visible snap at
the handoff. Reusing `select()` also reuses the focus pull, the message card,
`aria-pressed`, Escape, reduced-motion arrival and every axe-covered surface.
Keeping the thresholds in a module with no Three.js or DOM dependency makes
them testable in milliseconds instead of through a browser and a camera.

**Consequences:** the gesture has two commit paths, so a lingering pinch cannot
hold a lid at 90% forever; the `600 ms` cooldown covers the moment after a
commit. Real-webcam reliability is unknown: the evidence is synthetic
MediaPipe-shaped frames, and the thresholds may need retuning against real
hands. Two tracked hands share one averaged aim, so the pinch bit is global
while the aim is combined; this is acceptable for a single-user scene but is
the first place to revisit if a two-hand grab feels ambiguous. The grab adds no
focusable element, storage, network request or camera permission.

## ADR-034 — Authored worlds are procedural sets blended by the passage

**Date:** 2026-12-16 · **Status:** accepted · **Phase:** P5 (v5.2.0–v5.3.0)

**Decision:** each gift's art world is a procedural set built once at scene
start, not a scene swap and not a binary asset. The Ember Hearth lives in
`src/features/atelier/hearth.ts`: instanced fieldstones, a dark firebox, an
instanced coal bed, three crossed additive flame planes, a glow plane, a
flickering point light and a mantel garland. `AtelierScene` positions it with
`hearthPosition(giftX, giftZ, aspect)`, re-runs that on `resize()`, and blends
it with the existing passage progress through `hearthReveal(mix)`, which
drives opacity, light intensity and flame scale. The
world reports `{ id, mix, props, light }` through `snapshot().world` and owns
its own disposal.

**Why:** the `v4.2.0` passage already had the one thing a world needs — a
timeline that carries the camera, palette and grade toward a gift. Introducing a
second timeline, a loading step or a scene replacement would have created a
visible cut and a second owner of the frame. Building the set procedurally keeps
the asset budget and the privacy surface untouched (no download, no licence, no
CDN), and keeping the geometry shared and instanced keeps it inside a modest
draw-call budget. Pure layout functions (`hearthStoneLayout`, `hearthCoalLayout`,
`hearthFlicker`, `hearthReveal`, `hearthPosition`) make the set testable in
milliseconds without a browser.

**Consequences:** the world is additive scenery; input, focus, the message card,
`aria-pressed`, Escape and reduced motion are unchanged. The scene builds the
hearth even when the ember gift is never opened, so a hidden set costs memory but
no draw calls. `world.props` is a stable count, not a draw-call guarantee.
`v5.3.0` extends the pattern to the other six gifts in `worlds.ts`; the ember set
keeps its flame-specific reveal. Frame evidence at `1440 × 900` records `+34`
draw calls and `+61,216` triangles on `CINEMATIC` for the hearth, and a
`250–312` draw-call range across all seven sets with no dropped frames; the cost
on mobile and larger viewports is not measured.

## ADR-035 — Authored sets flank the journey panel and share one fade

**Date:** 2026-12-16 · **Status:** accepted · **Phase:** P5 (v5.3.0)

**Decision:** the six new sets are placed by `worldPosition(id, giftX, giftZ,
aspect)` on the left or right flank of the clearing, not directly under the
centred journey title: the hearth, ivory, midnight and plum on the left; the
pines, candelabra and frost door on the right. The lateral step shrinks with the
aspect ratio, but the set stays behind the gift row. `AtelierScene.updateWorld`
keeps exactly one set active, drives it with the wall-clock passage mix, and
cross-fades the outgoing set over `520 ms` before hiding it.

**Why:** the `v4.2.0` overlay is a centred, translucent card. A set placed
directly behind it loses its silhouette, which is what happened when the first
ivory arch and midnight telescope were authored at the gift's centre. Flanking
the card keeps each set readable during the `2.2 s` journey without moving the
card or changing the copy. A single active set keeps the light count and draw
calls bounded; the wall-clock fade avoids the slow-tab bug where a frame-damped
mix left the hearth at `0.6–0.7`.

**Consequences:** each set is authored for a side, so moving a gift means
re-checking its stage. The sets may overlap in screen space with gifts and the
tree; depth separation and the `0.95 m` back step keep them behind the gift row.
The hidden groups cost memory but no draw calls; the benchmark measures each set
separately. The placement is a pure function, so the flanking and narrow-frame
squeeze are unit-tested without a renderer.

## ADR-036 — The adaptive governor is pure, scale-first and auto-only for tiers

**Date:** 2026-12-17 · **Status:** accepted · **Phase:** P6 (v6.0.0)

**Decision:** `QualityGovernor` is a pure class with no Three.js or DOM
dependency. `Runtime` feeds it the `{ fps, p95FrameMs }` pair from the `0.5 s`
`FrameMonitor` flush and applies decisions: `scale-down`/`scale-up` call
`AtelierScene.setRenderScale()`, which multiplies the tier's `dprCap` on fixed
steps `1 → 0.85 → 0.72 → 0.6 → 0.5` and resizes the renderer, composer, grade
pass and point shaders; `tier-down`/`tier-up` happen only in `auto` mode, rebuild
the scene at the new tier and never exceed the starting tier or `AUTO_TIER_CAP`
(`ULTRA`). The thresholds are `4` warm-up samples, `p95 > 22 ms` for `3` samples
to lower scale, `≥ 4` at the scale floor to lower a tier, `p95 ≤ 18 ms` for `8`
samples to raise scale, `12` to raise a tier, and an `8`-sample cooldown after
every action. Tier changes are vetoed during an in-flight passage. A quality or
mode change resets the governor; manual tiers are never rewritten and the stored
setting is never touched.

**Why:** the P5 evidence showed a display-capped reference machine and a wide
gap of unmeasured devices. A governor gives slow devices a graceful path without
pretending those devices were benchmarked. Scaling resolution before changing
tier preserves the authored composition and avoids rebuilding geometry and
shaders on the first slow moment; stepping tiers only in `auto` keeps a manual
`HIGH` or `CINEMATIC` choice from silently becoming another tier. Keeping the
module pure makes the timing rules unit-testable in milliseconds and lets the
browser test inject synthetic samples through the real runtime path.

**Consequences:** on a device that cannot keep up even at `LOW` and `0.5×` the
governor stops adjusting instead of hiding the problem; that state is observable
in `snapshot().governor` and the HUD. Resolution scaling lowers GPU and fill-rate
work but not geometry or draw calls; tier steps (auto only) address those. The
governor has synthetic evidence only — no physical mobile or low-end measurement
exists yet, so it is a safety mechanism, not a performance claim. `CINEMATIC`
stays manual opt-in with its warning.

## ADR-037 — Deterministic release ZIPs, checksum assets and a documented signing gap

**Date:** 2026-12-17 · **Status:** accepted · **Phase:** P6 (v6.0.0)

**Decision:** `scripts/package-release.mjs` writes a ZIP32 archive with sorted
UTF-8 entries, fixed timestamps (`1980-01-01`), fixed permissions (`0644`) and
fixed deflate level, plus a sibling `.sha256` in `sha256sum -c` format.
`scripts/check-release.mjs` (`npm run package:release`) checks tag/version/app/
changelog agreement, packages `dist/` twice to prove byte equality, and verifies
the checksum and a deterministic rebuild. CI runs it on every PR; the Release
workflow runs it on the tag, checks the tag is annotated, warns when it is not
cryptographically signed, and uploads both the ZIP and `.sha256` to the GitHub
Release. Rollback is a `workflow_dispatch` of `deploy-pages.yml` with the `ref`
input pointing at the last known-good tag.

**Why:** the previous release workflow used `zip -r` over `dist`, which embeds
file timestamps and filesystem order, and published no checksum. A deterministic
archive makes the artifact verifiable and repeatable for a given `dist/` tree and
Node/zlib toolchain without adding a dependency. Publishing the checksum lets a
user detect a truncated or altered download. Documenting rollback as a dispatch
input turns the existing Pages workflow into a real rollback mechanism.

**Consequences:** the guarantee is reproducible packaging, not cross-platform
byte-identical Vite builds; zlib versions may differ between Node builds, so the
checksum in each workflow log is authoritative for that artifact. No signing key
is configured for this repository, so tags remain annotated but unsigned and
the workflow logs a warning; the signing steps are documented in
`docs/RELEASE-RUNBOOK.md` and must be verified before any "signed release" claim.
Rollback rebuilds the target tag and does not need data migration because
`localStorage` key/version is unchanged.

## ADR-038 — Procedural Web Audio is output-only, gesture-gated and per-world

**Date:** 2026-12-18 · **Status:** accepted · **Phase:** post-P6 maintenance (v6.1.0)

**Decision:** the clearing's sound is synthesized at runtime by
`src/features/audio/AudioEngine.ts` from oscillators and a generated noise
buffer; `src/features/audio/harmony.ts` (pure) maps every gift, the star and the
intro to a chord and derives frequencies from A4 = 440 Hz. The `AudioContext` is
created lazily inside a user gesture and only when the `sound` setting is on.
The pad glides to the selected gift's chord, short bell/whoosh transients mark
events, disabling fades out and suspends the context, and everything is disposed
with the app. The `sound` and `volume` fields already present in
`noel.settings.v1` are now exposed in settings and persisted unchanged. No
sample, model, audio asset or network request is added, and no audio input is
ever opened.

**Why:** audio was the largest deferred user-facing item, and the settings
contract already reserved its fields. Generating it keeps the privacy surface
and the bundle small: there is nothing to download, license or cache, and the
engine cannot capture sound. Tying chords to the authored worlds makes the
passage feel intentional without a sample library. Gating on a gesture is
required by browser autoplay rules and keeps the default experience silent.

**Consequences:** the harmony is fixed in code and is an art choice, not a
measured acoustic result; changing it means editing `GIFT_CHORDS` and the unit
tests. Browsers without Web Audio simply stay silent (`context: unavailable`).
The pad is CPU-cheap but not free, so it is suspended when disabled. No
real-device loudness or speaker measurement exists; volume is a conservative
master gain, not a calibrated level. Audio remains an enhancement: pointer,
keyboard, touch and the visual experience never depend on it.

## ADR-039 — Each gift opens onto its own stage on a ring around the clearing

**Date:** 2026-12-20 · **Status:** accepted · **Phase:** post-P6 maintenance

**Decision:** each of the seven authored sets lives on its own `PassageStage`
declared in `passages.ts` and placed on a ring of radius ≈ 21 around the
clearing (minimum spacing ≈ 12.6 units). `worldPosition(id)` returns the stage
centre and `passageStageYaw(stage) = atan2(-stage.x, -stage.z)` turns each
group's open side toward the clearing. `passageArrivalPose(stage, camera,
aspect)` lands the camera on the clearing-facing side looking outward at the
set, so the tree and gift row are behind the camera; narrow frames pull back up
to `1.4×` and wide frames (aspect ≥ `1.45`) shift the aim `1.15` units along
the stage's right so the centrepiece sits left of the message card. The flight
path is a polar arc around the clearing with a small vertical lift; a direct
gift-to-gift switch captures the live camera pose and orbits from there.
Mote emission, the snowfall field, the ground shader's snow detail and warm
pool (`atmosphere.setCenter`) follow the active stage, distant silhouette
pines fade (`setPineFade`), and the gift row dims behind the active world.
`endPassage` keeps the stage spec so the return camera orbit still clamps to
the clearing instead of crossing the tree.

**Why:** the `v5.3.0` placements (ADR-034, ADR-035) flanked the journey panel
so the sets stayed visible behind the gift row. That made all seven worlds read
as variations on the same clearing frame — palette changes with a prop cluster
at the edge — instead of seven places. A separate stage per gift lets the
arrival frame contain only that world's set and sky, while keeping the single
scene, procedural geometry and passage timeline intact. The ring keeps all
seven worlds far from the clearing and from each other without a second scene
or GPU rebuild.

**Consequences:** this supersedes the placement helpers and near-gift layout
described in ADR-034 and ADR-035 (`hearthPosition` and the
`worldPosition(id, giftX, giftZ, aspect)` signature are removed); the shared
fade, light envelope and `{ id, mix, props, light }` snapshot are unchanged.
Stage coordinates and scales are authored data in `passages.ts` and unit-tested.
A stage sits outside the base clearing camera's framing, so the clearing view is
unchanged when no gift is open. The far silhouette pines and snowfield now
interpolate with the stage mix; headless rendering cannot be used to claim
frame rates for the new view, and no physical-device performance claim is made.
The stage world was verified with unit tests, the 40 Playwright journeys and
captured arrival screenshots for all seven gifts at desktop and mobile
viewports.

## ADR-040 — World depth is a one-shot arrival beat, parallax and portrait framing

**Date:** 2026-12-22 · **Status:** accepted · **Phase:** P7 (v7.0.0)

**Decision:** each `GiftPassageSpec` carries a `PassageBeat` (`push`, `rise`,
`bloom`, `motes`, `seconds`). `passageBeatAt(elapsedMs, seconds)` returns a
single `sin²` envelope after `PASSAGE_ARRIVAL_MS`; the scene adds the push/rise
to the arrived camera and multiplies bloom and passage-mote intensity by the
beat, once, never looping while the card is open. Foreground parallax shifts the
arrived camera up to `0.34`/`0.12` units with pointer input while a passage is
visible, and both effects are skipped under reduced motion.
`passageArrivalPose(stage, camera, aspect)` adds a portrait blend below aspect
`0.92` (camera lift `0.32`, aim lift `0.1`) so a narrow screen reads the set
above the stacked message card; it is re-evaluated on resize without moving the
stage.

**Why:** the separate stage ring made each world a place, but the arrival frame
was static and cropped awkwardly behind the card on phones. A single gentle
breath and a little depth response add life without a timeline, asset or
allocation, and keeping the beat in pure data makes it unit-testable.

**Consequences:** the beat is wall-clock and pauses with the passage; no new
GPU resource is created. The values are art choices, not measured motion
preferences; unit tests bound every beat and check portrait framing. Capture
remains a future idea and is not implemented.

## ADR-041 — The completion record is local, separate and keyed by arrival

**Date:** 2026-12-22 · **Status:** accepted · **Phase:** P7 (v7.0.0)

**Decision:** `src/core/visit-store.ts` persists `{ version: 1, worlds, star }`
under its own `localStorage` key, `noel.visits.v1`. A world is recorded when its
passage reaches `arrived` (not on key press); the star is recorded when its card
opens. Reads are defensive (unknown/duplicate ids dropped, canonical gift order,
corrupt payload resets, storage errors fall back to memory) and writes are
quota-safe. Settings gains a world atlas with visited state that jumps through
the existing `selectGift` path; the scene shows `n/7` progress; opening the
seventh world toasts and switches the star to finale copy. `?gift=<id>` (or a
matching hash) opens a world directly at boot, and the app mirrors the open
world into the address bar with `history.replaceState`, leaving other query
parameters untouched.

**Why:** completion gives the seven worlds a destination without a backend or
account, and keying it to arrival prevents a quick key sweep from completing the
journey. A separate key means resetting settings never erases the journey, and
the same URL surface makes a world shareable with no server state.

**Consequences:** two local keys now exist and both are documented in
`PRIVACY.md`; existing settings payloads are untouched. The URL update uses
`replaceState` so the Back button is not polluted; malformed or unsupported
`gift` values are ignored. No timestamp, device id or message content is
stored.

## ADR-042 — Reverb is procedural, output-only and follows the tab

**Date:** 2026-12-22 · **Status:** accepted · **Phase:** P7 (v7.0.0)

**Decision:** `REVERB_PROFILES` in `harmony.ts` maps every `AudioSceneId` (the
seven gifts, star and intro) to `{ scene, decay, damping, mix }`.
`AudioEngine` builds one convolver path from an ambient send, generates a
deterministic decaying-noise impulse per scene on demand (cached in memory, no
asset fetched), and ramps the wet gain over `0.6 s` on scene changes. Each
chime ducks the pad by a per-kind amount/hold. `setPageVisible(false)` fades and
suspends the context after `260 ms`; returning fades in the same room.
`AudioSnapshot` adds `reverb` and `pageSuspended`.

**Why:** a fixed dry synth pad sounded the same in every world. A generated
impulse gives each world a distinct room while keeping the output-only privacy
surface, the zero-asset bundle and offline behaviour.

**Consequences:** impulse generation costs a few milliseconds per scene on
first use and is bounded to `6 s`; rooms are cached until disposal. Convolver
CPU cost on physical devices is unmeasured; the engine remains default-off and
gesture-gated, and no microphone or media-capture API is touched.

## ADR-043 — The offline shell is same-origin, versioned and production-only

**Date:** 2026-12-22 · **Status:** accepted · **Phase:** P7 (v7.0.0)

**Decision:** `public/sw.js` precaches the app shell, uses network-first
navigation with a cached shell fallback, cache-first static assets with a
background refresh, ignores non-GET and cross-origin requests, calls
`skipWaiting()`/`clients.claim()`, and deletes older `noel-*` caches. Its
`CACHE_VERSION` must equal `package.json` (enforced by `scripts/check-project.mjs`).
`src/app/register-sw.ts` registers it on `load`, only for production builds in a
secure context, and swallows registration failures. `public/manifest.webmanifest`
and generated PNG icons/social preview (drawn by `scripts/generate-icons.mjs` with
Node `zlib`, committed) complete the installable surface. The offline journey
runs against a second `vite preview` server (port 4174) because the dev server
never registers a worker.

**Why:** a Christmas clearing should reopen without a network after the first
visit, and a built app served from GitHub Pages is a static same-origin site.
Generating icons with built-ins avoids adding an image dependency or runtime
request, and versioning the cache prevents a stale shell across deploys.

**Consequences:** caching only same-origin GETs keeps the no-third-party rule
intact; there is no push, background sync or periodic fetch. Users clear the
cache through site data. Navigation is network-first so a fresh deploy wins
online. A failed worker leaves the online app unaffected.

## ADR-044 — Source is MIT; v7.0.0 tags remain annotated and unsigned

**Date:** 2026-12-22 · **Status:** accepted · **Phase:** P7 (v7.0.0)

**Decision:** the owner chose MIT for the NOËL source and procedural artwork:
`LICENSE` and `"license": "MIT"` ship in `v7.0.0`, and the credits panel lists
the project and its third-party licences (Three.js MIT, MediaPipe Tasks Vision
Apache-2.0, Poly Haven CC0 1.0, Playfair Display and Be Vietnam Pro SIL OFL
1.1). The owner accepted annotated unsigned tags with the existing release
workflow warning; no signing key is configured.

**Why:** a public repository without a reuse grant blocks reuse and is a release
blocker; the owner settled the licence before tagging `7.0.0`. Signing
infrastructure is outside the repository environment, so pretending it exists
would violate the honesty rules.

**Consequences:** MIT applies to project code and procedural artwork only;
third-party assets keep their own terms recorded in `ASSETS.md` and the credits
panel. Tags through `v7.0.0` are never described as signed; enabling signing
remains an open follow-up in `RELEASE-RUNBOOK.md` and `HANDOVER.md`.

## ADR-045 — PWA lifecycle UI is explicit, in-memory and production-only

**Date:** 2026-12-23 · **Status:** accepted · **Maintenance:** v7.1.0

**Decision:** `PwaController` (`src/app/pwa.ts`) owns install/offline/update
state for Settings. It subscribes to `beforeinstallprompt`, `appinstalled`,
`online`, `offline` and standalone display mode, registers the existing
same-origin service worker only in production secure contexts, and reports
`PwaSnapshot` through `UIState.pwa`, `snapshot().pwa`, `window.__NOEL__.pwa()`
and the `pwa:changed` event. Installation runs only from an explicit button
click, consumes the deferred prompt once, and an available update shows a
notice and reload button rather than swapping the scene automatically.

**Why:** users asked for a clear way to install and to understand offline and
update state, while the P7 shell already existed. Keeping the state in memory
avoids a new storage key or privacy surface; making the update reload explicit
protects a visitor who is mid-passage or mid-message.

**Consequences:** no new permission, storage, network request or runtime
dependency. Real-device install prompts and storage quotas remain explicitly
unmeasured; browser coverage uses synthetic `beforeinstallprompt` and
`controllerchange` events against the production preview.

## ADR-046 — Luminous Atelier graphics overhaul as maintenance release 7.2.0

**Date:** 2026-12-24 · **Status:** accepted · **Maintenance:** v7.2.0

**Decision:** the owner's directive for a comprehensive graphics redesign is
delivered as maintenance release `7.2.0` ("Luminous Atelier"), documented in
`docs/GRAPHICS-OVERHAUL.md`, rather than opening a new numbered phase. The
overhaul is procedural-first inside the existing `AtelierScene` pipeline:
blue-hour sky with an in-frame aurora curtain and low moon, mountain ridge
ring, richer snow ground with a frozen pond and mist, frosted tree with snow
clumps and gold-capped ornaments, star flare, patterned wrap with wax seals,
layered snowfall, multi-tap halation and dithering, and richer seven-world
sets. No runtime dependency, remote request, analytics, storage key or audio
capture is added.

**Why:** the owner asked to complete the design plan on the same day while the
repository is in maintenance mode; a maintenance release keeps the P0–P7 gate
history intact, ships through the same verified PR/tag/release flow and avoids
inventing a phase without a separate gate. Procedural content keeps the
offline shell, privacy surface and bundle budgets unchanged.

**Consequences:** tier budgets in `detail.ts` gate the new detail (clumps,
garland, mist, wrap patterns); low tier keeps the cheap procedural fallback.
Evidence is archived as before/after benchmarks (`graphics-7.2-before.json`,
`graphics-7.2-after.json`) and refreshed screenshots. Performance on mobile,
thermal/battery and true 4K remains explicitly unmeasured.

## ADR-047 — Greeting card, native share and sky/lights polish as maintenance release 7.3.0

**Date:** 2026-12-25 · **Status:** accepted · **Maintenance:** v7.3.0

**Decision:** integrate the owner's four-commit upgrade patch as maintenance
release `7.3.0` ("Greeting & Aurora") rather than opening a new phase. The
release adds the shareable greeting card dialog with `#to=&from=&msg=` links,
countdown, reply prefill, native Web Share when available and clipboard/manual
copy fallback; a tier-gated additive light ribbon around the fir; and shooting
stars in the existing blue-hour sky shader. The patch's older aurora/moon hunk
is not applied: the tuned 7.2.0 two-curtain aurora, moon and palette stay in
place, and the shooting star is gated by `uMotion` and `uAurora`.

**Why:** the greeting/countdown work is a user-facing feature the owner asked to
ship, and the tree/sky additions fit the Luminous Atelier direction without
reopening the P4–P7 gates. Merging selectively preserves the 7.2.0 art
direction, the procedural fallback and the no-new-storage/no-new-dependency
constraints. The URL fragment is a new documented data surface, so
`docs/PRIVACY.md` is updated in the same PR.

**Consequences:** the greeting fields exist only in the URL fragment a visitor
chooses to copy or share (browsers do not send fragments to the server); the app
never reads the clipboard and invokes Web Share only from a click. There is no
new storage key, dependency, remote request or analytics. The only budget change
is the initial-JS raw/gzip ceiling (+10 kB / +2 kB); initial CSS stays inside its
original 40 kB raw / 9 kB gzip budget. The ribbon count scales with tier and all
new strings exist in Vietnamese and English. Performance on mobile, thermal and
battery remain unmeasured as recorded in `DEVICE-MATRIX.md`.

## Open decisions

| Topic                   | Needed by   | Notes                                                                                                                      |
| ----------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| License                 | decided     | MIT chosen by the owner for `v7.0.0`; see ADR-044 and `LICENSE`                                                            |
| Tag signing key         | post-v7.0.0 | Annotated tags are unsigned; configure a signing key and verify one tag before claiming signed                             |
| TypeScript 7            | post-v7.0.0 | Major toolchain change; run a compatibility spike                                                                          |
| @types/node 26          | post-P7     | Keep aligned with the Node 22 LTS baseline for now                                                                         |
| Mobile performance      | post-v7.0.0 | Protocol in `DEVICE-MATRIX.md`; physical devices, thermal and battery still unmeasured                                     |
| Real webcam calibration | post-v7.0.0 | Protocol in `GESTURE-CALIBRATION.md`; pinch/openness/push/grab thresholds still provisional                                |
| Audio richness          | post-v7.0.0 | Procedural pad, chimes and per-world reverb shipped in `7.0.0`; samples, spatial mix or sequencer would need a new phase   |
| PWA install prompts     | decided     | Install/update/offline UI shipped in `7.1.0` (ADR-045); physical-device install flows and storage quotas remain unmeasured |
| Custom domain           | post-v7.0.0 | Default Pages URL is intentional for now                                                                                   |
