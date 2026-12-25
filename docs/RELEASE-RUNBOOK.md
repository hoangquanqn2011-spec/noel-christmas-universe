# Release and rollback runbook

This is the operating procedure for shipping and recovering NOËL. It assumes
the repository is `hoangquanqn2011-spec/noel-christmas-universe` and the live
site is <https://hoangquanqn2011-spec.github.io/noel-christmas-universe/>.

## 1. Release flow

1. **Branch from `main`** with a conventional prefix (`feat/`, `fix/`, `docs/`,
   `chore/`). Keep one logical change per PR.
2. **Bump version in one commit** — `package.json`, `package-lock.json`,
   `src/config/app.ts` (`APP_VERSION`), `CHANGELOG.md` (`## [X.Y.Z]`) and any
   `docs/*-GATE.md` evidence must agree. `npm run check` and
   `npm run package:release` both fail when they do not.
3. **Local gate**:

   ```bash
   npm ci
   npm run verify
   npm run package:release
   npm run test:browser
   ```

   `npm run verify` runs typecheck, lint, format check, unit tests, the
   integrity contract and the production build. `npm run package:release` (or
   `node scripts/check-release.mjs --tag vX.Y.Z --out release/noel-vX.Y.Z-dist.zip`)
   packages `dist/` twice, fails if the two archives differ, writes the sibling
   `.sha256` and re-verifies both the checksum and a deterministic rebuild.

4. **Open a PR** with what changed, why, evidence (commands/results), risks and
   rollback. Wait for both CI jobs (Verify and Browser tests) to pass.
5. **Merge to `main`** through the PR. `main` is protected; never force-push and
   never rewrite a published tag.
6. **Wait for Deploy GitHub Pages** on the merge commit and verify the live
   bundle:

   ```bash
   gh run list --workflow=deploy-pages.yml --limit 5
   curl -fsSL https://hoangquanqn2011-spec.github.io/noel-christmas-universe/ | grep -o 'assets/index-[^"]*\.js'
   curl -fsSL "https://hoangquanqn2011-spec.github.io/noel-christmas-universe/<bundle>" | grep -o 'X.Y.Z'
   ```

   Also confirm the live page loads with no console errors and one gift passage
   opens and closes (see `docs/P6-GATE.md` for the recorded smoke journey).

7. **Create and push an annotated tag** from `main`:

   ```bash
   git checkout main
   git pull --ff-only
   git tag -a vX.Y.Z -m "NOËL vX.Y.Z"
   git push origin vX.Y.Z
   ```

   The tag must point at the merged release commit. See section 4 for tag
   signing status and how to enable it.

8. **Release workflow** (`v*` tag push): checks the tag is annotated, warns when
   it is not cryptographically signed, checks the tag matches `package.json`,
   installs, provisions MediaPipe assets and CC0 scenery with `--strict`, runs
   `npm run verify`, checks both asset sets in `dist/`, then runs
   `npm run package:release -- --tag "$TAG" --out "release/noel-${TAG}-dist.zip"`.
   It publishes a GitHub Release with two assets:
   - `noel-vX.Y.Z-dist.zip`
   - `noel-vX.Y.Z-dist.zip.sha256`

9. **Edit the release notes** with authored highlights, the archive SHA-256 and
   the not-measured list (the workflow opens with `--generate-notes`; the
   maintainer replaces it as done for previous releases). The archive checksum
   is also in the workflow log.

## 2. Verifying a downloaded artifact

The checksum file is in `sha256sum -c` format using the archive basename:

```bash
sha256sum -c noel-vX.Y.Z-dist.zip.sha256
# or without coreutils:
shasum -a 256 noel-vX.Y.Z-dist.zip
```

To verify a local checkout against a downloaded archive plus its checksum:

```bash
npm run setup:scenery -- --strict    # if the archive contains scenery
npm run build
node scripts/package-release.mjs --verify release/noel-vX.Y.Z-dist.zip --dist dist
```

The archive is deterministic: entries are sorted by path, timestamps are pinned
to `1980-01-01`, permissions to `0644`, UTF-8 names are flagged and deflate uses
a fixed level. Re-running the packager over the same `dist/` tree with the same
Node/zlib toolchain produces identical bytes. This is **not** a claim that a Vite
build is byte-identical across operating systems, Node versions or zlib builds;
the guarantee is reproducible packaging and a verifiable checksum for the
shipped artifact.

## 3. Rollback procedure

The fastest live rollback is redeploying a previous tag through a
`workflow_dispatch` of the existing Pages workflow. It rebuilds that tag from
source with its pinned assets; nothing is copied between branches and
`localStorage` schema `noel.settings.v1` is unchanged across P4–P7, so no data
migration is needed. `v7.0.0` adds the additive `noel.visits.v1` key; `v7.1.0`
and `v7.2.0` add no storage key and no server data surface; `v7.3.0` adds no
storage key either, and its only new data surface is the opt-in URL fragment
`#to=&from=&msg=` for greeting cards (documented in
[`PRIVACY.md`](PRIVACY.md) §8), which is ignored by older builds. `v7.3.1` adds
no data surface at all (greeting UX polish, docs screenshots, benchmark
archive). Each release changes the versioned cache name (`noel-shell-7.3.1`): an
older build ignores extra keys or fragments, and the older service worker
replaces the newer cache on the next visit.

```bash
# 1. Open an incident record from docs/templates/INCIDENT.md.
# 2. Redeploy the last known-good tag:
gh workflow run deploy-pages.yml --ref main -f ref=v6.2.0
gh run list --workflow=deploy-pages.yml --limit 3
gh run watch <run-id>
# After success, confirm the live bundle reports 6.2.0. If it is stale,
# re-dispatch once before changing anything else.
# 3. Verify the live bundle reports the rolled-back version, and the same-origin
#    MediaPipe and scenery assets answer non-HTML content types.
#    If the live bundle is stale after the run succeeds, re-dispatch once:
#    actions/deploy-pages stamps pages_build_version with the workflow run SHA
#    (main), and the 2026-12-17 drill observed one dispatch report success
#    without updating the live HTML until it was re-dispatched.
# 4. Restore forward with a fixed tag (or main once the fix is merged):
gh workflow run deploy-pages.yml --ref main -f ref=v7.0.0
```

If the problem is in a merged commit and a new tag is required, revert the merge
commit on a fix branch, run the normal release flow and deploy it. Do not
delete or move the failed tag and do not force-push `main`; record the incident
and postmortem with the templates in `docs/templates/`.

Rollback acceptance checklist:

- [ ] Incident report opened and severity assigned
- [ ] Target rollback tag exists, is annotated, and its version matches
      `package.json`
- [ ] `deploy-pages.yml` dispatched with `ref=<target>`; workflow build and
      deploy jobs succeeded
- [ ] Live HTML references the expected asset bundle and the bundle contains the
      expected `APP_VERSION`
- [ ] `mediapipe/wasm/vision_wasm_internal.js`,
      `mediapipe/models/hand_landmarker.task`, the HDRI and snow/bark textures
      return `200` with non-HTML content types; `manifest.webmanifest`, `sw.js`
      and the icons also return `200` same-origin (v7.0.0+)
- [ ] Smoke journey: enter, open gift `1`, press `Escape`, open Settings, no
      console errors
- [ ] Rollback record completed from `docs/templates/ROLLBACK.md`
- [ ] Postmortem opened from `docs/templates/POSTMORTEM.md`

## 4. Tag signing status and runbook

**Current status (v7.0.0):** release tags are annotated (`git tag -a`) but not
cryptographically signed. No signing key is configured for this repository and
the maintainer token available during P6/P7 could not manage or read signing
keys. The release workflow prints a warning when a tag has no `gpgsig` block; it
does not hide the gap or fail the release. No signed-tag claim is made in the
README, changelog or gate documents.

To enable signing later:

1. Create an SSH or GPG signing key on the release machine, add the public key
   to the maintainer's GitHub account as a signing key, and configure git:

   ```bash
   git config gpg.format ssh
   git config user.signingkey ~/.ssh/id_ed25519.pub
   git config tag.gpgSign true
   ```

2. Create signed annotated tags (`git tag -s vX.Y.Z -m "NOËL vX.Y.Z"`), push
   them, and verify locally with `git tag -v vX.Y.Z`.
3. Confirm the release workflow log reports "carries a GPG signature" and that
   GitHub shows the tag as Verified. Update this section and
   `docs/P7-GATE.md` with the first verified tag before claiming signed releases.

## 5. Incident response

1. **Detect and classify.** SEV-1: live site down, privacy/security issue or
   release artifact mismatch. SEV-2: a user-facing journey broken on live.
   SEV-3: degraded look or non-blocking defect. Open
   `docs/templates/INCIDENT.md` immediately; timestamps in UTC.
2. **Mitigate first.** For a bad deploy, dispatch the rollback in section 3; do
   not wait for a root cause. Never delete the failed tag or rewrite history.
3. **Verify** the live URL, bundle version, same-origin assets and a smoke
   journey after every rollback.
4. **Communicate** status and next update time in the incident record and on the
   PR/issue; do not claim a fix before it is live.
5. **Follow up.** Complete `docs/templates/ROLLBACK.md`, open a postmortem from
   `docs/templates/POSTMORTEM.md` within five working days, and link action
   items to issues.

The templates were exercised in the
[`2026-12-17 rollback drill`](incidents/2026-12-17-rollback-drill.md).
