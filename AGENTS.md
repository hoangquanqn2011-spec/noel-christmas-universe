# AGENTS.md — operating manual for AI and human contributors

This file is the contract for anyone — human or AI — changing NOËL. Read it
before opening a branch. If a request conflicts with this file, stop and ask.

## 1. Mission and boundaries

NOËL is a cinematic, gesture-reactive Christmas light instrument. It must feel
art-directed, quiet and premium — never like a cartoon, a template or a
dashboard.

Hard boundaries:

- Work only inside `christmas-universe/`. Never modify the sibling projects
  `10A14-INFINITE-PARTICLE` or `bloom-beyond`.
- Do not add a camera, microphone, analytics, cookies or remote API calls
  before the phase that explicitly owns them.
- Do not claim measured FPS, particle counts or device support that has not been
  measured on the stated hardware.
- Keep Vietnamese as the default locale. Every user-facing string needs a
  matching English key.
- Keep `AUTO` capped at `ULTRA`. `CINEMATIC 2M` is manual opt-in only.

## 2. Phase gates

The project ships in seven gated phases. A phase is done only when its acceptance
document is updated with evidence and the version tag exists.

| Phase | Owns                                            |
| ----- | ----------------------------------------------- |
| P0    | Foundation, runtime shell, delivery pipeline    |
| P1    | Particle engine and the seven states            |
 ## 2. Phase gates

The project ships in seven gated phases. (Note: Experimental narrative features like the Multiverse Journey and Grand Finale are explicitly permitted in parallel with P3/P4 without waiting for P3 camera gate closure).

| P3    | Two-hand MediaPipe gestures plus input fallback |
| P4    | Procedural Web Audio and interaction design     |
| P5    | Performance, accessibility and polish           |
| P6    | Release hardening, documentation and handover   |

Do not start the next phase while the current gate is red.

## 3. Branch, commit and PR rules

 
