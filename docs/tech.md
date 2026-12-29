# Tech stack

## Engine / runtime

- **Engine:** Phaser 3.90.0 (MIT) — WebGL renderer with Canvas fallback.
- **Language(s):** JavaScript (ES modules), no TypeScript build step.
- **Target platforms:** modern desktop and mobile browsers, iframe-embedded, static hosting (Cloudflare Workers static assets through the shared game-publisher).

## Libraries / frameworks

| Library | Version | Purpose |
|---------|---------|---------|
| phaser | 3.90.0 | Rendering, input, tweens, scaling, scene lifecycle |
| @fontsource/nunito | 5.x | Bundled OFL UI/display font (Latin + Cyrillic) |
| @fontsource/pacifico | 5.x | Bundled OFL script logo/postcard font (Latin + Cyrillic) |
| vite | 7.x | Dev server and relative-path production build (`base: './'`) |

Dev-only (not shipped): none besides Vite. Browser tests use a zero-dependency Chrome DevTools Protocol script (`scripts/browser-smoke.mjs`) driving the locally installed headless Chrome; no Playwright/Puppeteer dependency.

## Tooling

- **Package manager:** npm (`package-lock.json` committed, `npm ci` works).
- **Build:** Vite → `dist/` with relative asset URLs and `public/` copied (including `public/game.json` and `public/cover.webp`).
- **Testing:** `node --test` for pure logic/i18n/storage tests; `scripts/browser-smoke.mjs` for headless Chrome smoke, responsive screenshots, persistence and full-round checks. `npm test` runs both.
- **Linting / formatting:** none configured; code style is consistent ES modules with JSDoc comments on public functions.
- **Asset / binary storage:** regular git files, no LFS. The [original art and export commands](../art/midnight-post/README.md) are kept separately from the runtime `public/art/*.webp` and `public/cover.webp`.

## Project layout

```
index.html                 entry; mounts #app
public/game.json           catalog manifest (status: draft)
public/cover.webp          original 960x600 cover rendered from the game
src/main.js                bootstrap: fonts, Phaser game, DOM overlay, controller
src/style.css              page/canvas/overlay styles
src/version.js             build version (VITE_GAME_VERSION fallback package.json)
src/game/constants.js      colors, symbols, timings, scoring constants
src/game/rng.js            seeded PRNG helpers
src/game/sequence.js       run schedule generator + validator + reference solver
src/game/sim.js            pure deterministic round simulation
src/game/storage.js        safe localStorage wrapper for best score + locale
src/game/format.js         locale-aware number/time formatting
src/i18n/{index,en,ru}.js  catalogs, interpolation, plural rules, locale state
src/render/layout.js       pure responsive layout for portrait/landscape stages
src/render/textures.js     procedural canvas textures (glows, grain, postcards)
src/render/art.js          symbols, wheel, envelopes and mailboxes
src/render/draw.js         night sky, city and paper backdrop
src/render/scene.js        single Phaser scene: background, machine, HUD, overlays, FX
src/ui/domOverlay.js       accessible DOM buttons + globe language popover
scripts/browser-smoke.mjs  headless Chrome (CDP) end-to-end checks + screenshots
scripts/make-cover.mjs     renders public/cover.webp from the running game
tests/unit/*.test.mjs      node:test unit suites
docs/                      gameplan, tech, ADRs, milestone and verification notes
```

## Conventions

- **Code naming:** camelCase functions/variables, PascalCase classes (only where needed), SCREAMING_SNAKE_CASE constants, kebab-case files.
- **State machines:** app view mode lives in `src/game/app-state.js` (`menu | playing | paused | result`); the round itself is a pure state object in `src/game/sim.js` mutated only by `stepSim` and `rotateSim`. Phaser only renders state and forwards input.
- **Gameplay IDs vs. display text:** internal IDs are `rose|amber|teal`, `heart|star|moon`, `calm|brisk|express`; all player-facing text lives in `src/i18n/en.js` / `ru.js`.
- **Asset naming:** procedural textures use `pp-` prefix (`pp-glow`, `pp-grain`, ...). Canvas/WebGL rendering resolution follows `devicePixelRatio` (capped at 2.5) via camera zoom over design-unit coordinates; text resolution follows the same factor.
- **File-per-system:** pure simulation never imports Phaser; rendering never contains scoring rules.
- **Responsive:** design units with base safe areas 360×640 (portrait) and 640×360 (landscape); layout is recomputed on resize with progress preserved.

## Out-of-scope dependencies

- No Phaser plugins, UI frameworks, state libraries, physics engines, particle libraries or CSS frameworks.
- No audio library / audio assets (silent v1, no music).
- No runtime external fonts, CDNs, analytics, trackers or backend calls.
