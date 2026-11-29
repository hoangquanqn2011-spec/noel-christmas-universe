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

## Open decisions

| Topic                  | Needed by | Notes                                              |
| ---------------------- | --------- | -------------------------------------------------- |
| License                | P1        | Public repo currently has no reuse grant           |
| TypeScript 7           | P1        | Major toolchain change; run a compatibility spike  |
| @types/node 26         | post-P1   | Keep aligned with the Node 22 LTS baseline for now |
| GPGPU technique        | P1        | Ping-pong float targets vs. transform feedback     |
| Bloom strategy         | P5        | Pass count vs. resolution trade-off                |
| Camera permission copy | P3        | Must be reviewed with the privacy document         |
| Custom domain          | post-P0   | Default Pages URL is intentional for now           |
