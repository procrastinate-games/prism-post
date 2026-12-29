# ADR 0001: Engine, stack and art pipeline

## Status

Accepted. The [night mail design](../milestones/02-midnight-post.md) supersedes the original procedural-only art decision on 2026-12-29. The draft at ab1d64c lacked a recognizable setting. A pair of local WebP backgrounds and a transparent courier add a sense of place for 296,624 bytes. Interactive elements still use live Phaser graphics. Original paintings and prompts stay in the private [art directory](../../art/midnight-post/README.md), outside the web root. The engine, rules and control architecture are unchanged.

## Date

2026-12-28

## Context

Prism Post is a 90-second, one-button arcade sorter for the Procrastinate Games platform. It must run as a static browser build with relative URLs, work inside an iframe at desktop, 360×640 portrait and 640×360 landscape sizes, ship English and Russian with an accessible globe switch, and contain only original assets. The platform owner selected Phaser 3.90 (MIT) + Vite + npm for this experiment; the template at policy commit `0f10bdc` is codeless.

## Decision

Build Prism Post as a **Phaser 3.90.0 + Vite 7 vanilla JavaScript** static app. Gameplay is a **pure, deterministic simulation** (`src/game/sim.js`, `sequence.js`) with no Phaser imports, rendered by a single responsive Phaser scene that maps design-unit coordinates through camera zoom for crisp high-DPI output. All graphics are **procedural and original** (Phaser Graphics vector art plus runtime canvas textures for glows, grain and art); only OFL fonts (Nunito, Pacifico) are bundled as third-party assets. Accessible controls (globe, language options, primary/pause buttons) are real DOM buttons overlaid on the canvas, synchronized with the scene layout. Art direction is "tactile paper postcards under soft neon": cream paper textures, folded envelopes, wax seals and airmail stripes over midnight indigo with rose/amber/teal neon, every color paired with a heart/star/moon symbol.

## Consequences

### Positive

- Pure simulation is trivially unit-testable (`node --test`): sequence solvability, scoring, streak/rainbow rules, pause-safe determinism, 90 s round.
- No external art or network dependencies; bundle stays small; everything scales crisply.
- Real DOM buttons give keyboard focus, `aria-label`s, touch targets ≥44 px and reliable localization tests, while the canvas stays visually rich.
- Single scene with layout recomputation preserves run progress across resize, orientation change and language switches.

### Negative

- Custom camera-zoom/DPR handling and a custom CDP smoke script carry some maintenance cost.
- Procedural artwork takes more drawing code than a sprite sheet; complex decorative elements are recreated per layout rebuild.
- No audio in v1 (owner scope says no music; SFX deferred to backlog).

## Alternatives considered

- **Phaser 4:** newer but the owner specified Phaser 3.90; 3.90 has the mature API used here.
- **Plain Canvas 2D / DOM:** lighter, but Phaser 3.90 was requested and provides tweens, input normalization, scenes and WebGL glow blending out of the box.
- **Sprite sheets / generated raster art:** unnecessary; procedural vector + canvas textures stay original, sharp on high-DPI, and small in the repository.
- **Playwright/Puppeteer for smoke tests:** adds a large dependency and browser download; a zero-dependency CDP script over system Chrome keeps `npm ci` light and CI-friendly.

## Related

- [gameplan.md](../gameplan.md)
- [tech.md](../tech.md)
- Milestone 01 — complete game (`../milestones/01-complete-game.md`)
