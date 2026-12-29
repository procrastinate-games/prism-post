# First playable shift · portal issue 59

Resume the private draft at 0b73e6f. Scope is one complete silent round, no deployment.
The repository has no replacement release or issue implementation. Use the existing
[Phaser 3 Scene API](https://github.com/phaserjs/phaser/blob/v3.90.0/src/scene/Scene.js)
with the simulation and render helpers in this branch. The [platform template](https://github.com/procrastinate-games/game-template/tree/0f10bdc2cf1fc55cea4dfb803f6bc2d5cddc820d)
provides the publication contract only. GitHub MCP supplies the issue. No connected Phaser MCP for scene authoring.
Use the game's headless test runner for reproducible, muted tests in an isolated profile.

- [x] Build a relative static draft, playable in an iframe. Baseline fails on missing main.js and catalog usage.
- [x] Rotate once per input with keyboard, click or tap. Match seals, warn on mismatch, show three speeds, ×2 at five, ten-sort celebration. Test deterministic timing.
- [x] Play through both outcomes, pause on tab hide, resume and restart three times without duplicate events.
- [x] Check English and Russian, selection in menu and pause, saved locale and record, unavailable storage.
- [x] Verify desktop, 360×640 and 640×360. Check legibility and 44px targets.
- [x] Keep source, tests, cover from game, attribution and run instructions together.

See [verification notes](../STATE.md) for test scope and limitations.
