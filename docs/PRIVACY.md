# Privacy — P2 data inventory

Effective: 2026-12-02 · Version: 0.3.0 (P2)

NOËL is designed privacy-first. The P2 environment instrument has no backend,
no account system and no analytics. This page states exactly what the app
touches today and what will require explicit consent in later phases.

## 1. What P2 collects

| Data                                                                              | Where                                 | Why                                        | Retention                       |
| --------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------ | ------------------------------- |
| Language, quality, motion, environment, sound, volume, performance-HUD preference | `localStorage` key `noel.settings.v1` | Remember the user's choices on this device | Until the user clears site data |

That is the complete list. The values never leave the browser.

## 2. What P2 does not do

- No camera or microphone access. `getUserMedia()` is not called.
- No MediaPipe model download or inference. The dependency is installed for P3,
  but no asset is requested at runtime.
- No network requests after the page loads. Fonts are bundled, the favicon is
  local and there are no CDNs.
- No cookies, fingerprinting, telemetry, session replay, advertising or
  third-party scripts.
- No audio recording or synthesis in P2. The `sound` and `volume` fields are
  stored for the P4 audio phase but are inert.
- No personal data is sent to the project owner or any processor.

## 3. Local processing

The particle engine runs entirely on the GPU. Formation targets are generated
in a local module worker (or on the main thread when the worker is unavailable)
from a state id and a particle count. The worker receives no settings, no
device identifiers and no user input, and it makes no network requests.

Environment presets are compiled locally from a bundled data table. Switching a
world interpolates colours and shader weights in memory; it sends nothing and
writes only the selected id to local settings.

## 4. Local storage

The settings store writes one JSON object:

```json
{
  "version": 1,
  "locale": "vi",
  "quality": "auto",
  "motion": "system",
  "environment": "golden",
  "showPerf": false,
  "sound": false,
  "volume": 0.8
}
```

A missing `environment` field falls back to `golden`, so payloads written by
`v0.2.0` remain valid. If storage is blocked or throws, the app continues with
in-memory defaults and does not retry aggressively. There is no server-side
copy.

## 5. Hosting

The production build is served by GitHub Pages. GitHub may process standard
request metadata (such as IP address, user agent and timestamps) to deliver the
site and protect its infrastructure, under GitHub's own privacy statement. The
NOËL code does not receive or store those logs.

## 6. Future camera and gesture phase (P3)

Camera access is a **future, optional** capability. When it ships, the
following rules are binding:

1. The camera starts only after an explicit button press. Never on page load,
   never automatically after a previous session.
2. The consent screen explains what is processed, that inference happens
   locally in the browser, and how to stop.
3. Video frames are processed in memory and are never uploaded or recorded.
4. A persistent stop control ends the stream and releases the camera track.
5. Denying permission leaves pointer, keyboard and touch input fully usable.
6. No landmark data is stored or sent anywhere.
7. The privacy page and settings copy are updated in the same release.

## 7. Future audio phase (P4)

Audio will be synthesized with the Web Audio API. No microphone capture is
planned. Sound is off by default and starts only after a user gesture, with a
visible mute control.

## 8. Children and sensitive data

The experience is family-friendly and does not ask for a name, email, account,
location or any sensitive attribute. There is no chat or user-generated content.

## 9. User controls

- Change or clear preferences in **Settings**.
- Clear the site's storage in the browser to remove all local data.
- Deny camera permission if prompted in a future phase; the experience remains
  usable with pointer, keyboard and touch.

## 10. Changes to this policy

Material changes are recorded in `CHANGELOG.md` and require a version bump. A
change that adds a new data surface cannot merge without updating this document
and the project integrity checks.

## 11. Contact

Open an issue at
<https://github.com/hoangquanqn2011-spec/noel-christmas-universe/issues>.
Do not include personal or sensitive information in a public issue.
