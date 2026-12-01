# Contributing

Thanks for caring about NOËL. The full operating contract is in
[`AGENTS.md`](AGENTS.md); this page is the short version.

## Before you start

1. Read the current phase gate in [`docs/P1-GATE.md`](docs/P1-GATE.md) and the
   roadmap in [`docs/ROADMAP.md`](docs/ROADMAP.md).
2. Check open issues and pull requests. Small, focused changes are preferred.
3. For visual work, describe the intended feeling and provide references. NOËL
   is art-directed: "make it pop" is not a brief.

## Local setup

```bash
npm ci
npm run dev
```

Run the full gate before opening a PR:

```bash
npm run verify
npm run test:browser
```

Local browser tests use the installed Chrome by default. CI uses Playwright
Chromium. If Chrome is unavailable, install Chromium:

```bash
npx playwright install chromium
```

## Pull requests

- Branch from `main` and use a conventional prefix (`feat/`, `fix/`, `docs/`).
- Keep one logical change per PR.
- Include evidence: commands, results, screenshots for visual changes and
  measurements for rendering changes. Particle changes should also run
  `npm run benchmark:particles` and attach the resulting JSON diff.
- Update tests, docs, both locales and `CHANGELOG.md` when relevant.
- Never claim performance that was not measured.
- Do not modify the sibling projects `10A14-INFINITE-PARTICLE` or
  `bloom-beyond`.

## Commit style

```text
feat: add aurora palette contract
fix: keep focus inside the intro dialog
docs: record P1 measurements
```

## Code style

- TypeScript strict, no `any`, no non-null assertions without a comment.
- Prefer pure functions in `src/shared` and explicit state in `src/app`.
- Dispose GPU resources and DOM listeners in the same module that created them.
- User-facing copy lives in `src/i18n/vi.ts` and `src/i18n/en.ts`.

## Privacy and assets

- No camera, microphone, analytics, cookies or remote calls without an approved
  phase and a privacy update.
- Run `npm run setup:assets` only when working on P3 gestures. Generated assets
  are ignored by git.
- Record the licence of any new dependency or binary asset in the PR.

## Questions

Open a discussion or an issue with the `question` label. For security issues,
follow [`SECURITY.md`](SECURITY.md).
