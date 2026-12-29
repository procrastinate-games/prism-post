# Prism Post · 2026-12-29

Playable 0.1.0 draft for [pg-website 59](https://github.com/procrastinate-games/pg-website/issues/59) on `experiment/59-prism-post`. Template policy checked at `0f10bdc2cf1fc55cea4dfb803f6bc2d5cddc820d`. No release, no portal changes.

DeepSeek V4.1 Flash Free connected the simulation to Phaser, menus and input, corrected spawn timing, revised the layout and translations, added unit and Chrome checks and wrote the cover capture script. Zen reached its free usage limit before handoff. The parent finished draft metadata, credits, instructions, cover capture, symbol contrast/orientation and the wheel tween.

## Verification

- From the original checkpoint, Vite could not load main.js, 26 of 27 unit tests passed, and seed 42 emitted its first spawn at 3.8 s with a single four-second step. The new simulation reports 0.8 s with both step sizes.
- A clean install and build produced the same static files as the preview. Publisher v3 (pinned by the existing workflow) validated both copies of game.json as draft. Reconcile the requested v8 release path separately before any publication.
- 34 unit tests and 173 browser checks passed with npm test. The browser suite uses isolated muted Chrome with synthetic input and visibility changes. Full shifts use an accelerated simulation clock. Seed 42 sorted all 38 envelopes across three speeds, doubled points from five, reached the ten-sort celebration and ended once at 90 s. Three mistakes produced the other ending.
- English and Russian were checked for menu, pause, HUD, results, translation keys and plural agreement. Checked iframe views at 960×600, 360×640 and 640×360, storage denial, locale persistence and Canvas fallback. No external game requests or browser errors in the suite.
- A separate real-time input check used a Russian browser locale, confirmed English first launch, changed to Russian, used touch and Space through three restarts, scored 100, paused, rotated the viewport and resumed without losing the score. The seventh turn originally replayed previous revolutions. Its continuous angle now moves from −840° to −960° with a short spring effect.

The preview is for playtesting. Physical phones, Safari, Firefox and a full real-time human round remain unverified. Keep the game private. Rebuild any saved revision with npm ci and npm run build in a clean checkout. The previous checkpoint 0b73e6f is not playable.
