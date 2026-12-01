# Security policy

NOËL is a static, client-side experience. It has no backend, accounts, database
or authentication.

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.2.x   | yes       |
| < 0.2   | no        |

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting:

<https://github.com/hoangquanqn2011-spec/noel-christmas-universe/security/advisories/new>

Do not open a public issue for a vulnerability. Include the affected version,
browser, reproduction steps and impact. You can expect an acknowledgement within
seven days.

## Scope

In scope: cross-site scripting in the UI, dependency vulnerabilities, unsafe
handling of camera or audio permissions, and privacy leaks in the current
surface.

Out of scope: denial of service against GitHub Pages, social engineering, and
issues that require a compromised browser or operating system.

## Current guarantees

- No network requests after the page loads.
- No camera, microphone, analytics or cookies.
- Settings are the only persisted data, stored in `localStorage`.
- Particle targets are generated locally; the worker receives no user data.

See [`docs/PRIVACY.md`](docs/PRIVACY.md) for the full data inventory.
