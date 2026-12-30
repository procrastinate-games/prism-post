# Prism Post · 2026-12-30

Release **1.0.0** for [Procrastinate Games](https://procrastinate.games/) ([pg-website 59](https://github.com/procrastinate-games/pg-website/issues/59)). Template policy checked at `0f10bdc2cf1fc55cea4dfb803f6bc2d5cddc820d`. Published via `game-publisher@v8` (`status: "published"`, `useCustomDomain: true`, `showSource: false`).

## Release 1.0.0 · Pace modes, match confirmation and sound

[Milestone notes](milestones/03-pace-and-sound.md). Added Easy / Normal / Pro pace modes with separate records (preserving legacy best on Easy, defaulting to Normal), early cyan match confirmation with a check mark on all tiers including Express/Rainbow, an original 90-second instrumental track (`public/audio/night-shift.mp3`, Git LFS) and Web Audio sound effects with independent menu/pause toggles.

41 unit tests and 205 browser checks passed on desktop, mobile (360×640, 640×360, DPR 2), iframe embeds, Canvas fallback, storage denial and both languages.

## Night mail redesign (previous milestone)

[Visual brief](milestones/02-midnight-post.md) and [paintings](../art/midnight-post/README.md). GPT prepared the design and original artwork through ImageGen. Flint 1.1 Free implemented the first visual pass. The parent corrected the backdrop dimensions, label contrast, seal placement and wheel pointer, refined the layout, polished the postboxes, added the courier to wide playfields and captured a new cover. No gameplay, controls, storage or translation changes.

36 unit tests and 182 browser checks passed. The clean build matched the local preview byte for byte and Publisher v3 validated the draft. A separate deterministic Chrome comparison against ab1d64c matched 39 snapshots for seed 42, including all 38 arrivals and the 90-second finish with 7,200 points. Checks used simulated time for entire rounds and emulated mobile viewports. No physical phone, Safari, Firefox or human playtest yet. Rebuild ab1d64c to see the earlier look. No production release.

## Original playable draft · ab1d64c

DeepSeek V4.1 Flash Free connected the simulation to Phaser, menus and input, corrected spawn timing, revised the layout and translations, added unit and Chrome checks and wrote the cover capture script. Zen reached its free usage limit before handoff. The parent finished draft metadata, credits, instructions, cover capture, symbol contrast/orientation and the wheel tween.

## Verification

- From the original checkpoint, Vite could not load main.js, 26 of 27 unit tests passed, and seed 42 emitted its first spawn at 3.8 s with a single four-second step. The new simulation reports 0.8 s with both step sizes.
- A clean install and build produced the same static files as the preview. Publisher v3 (pinned by the existing workflow) validated both copies of game.json as draft. Reconcile the requested v8 release path separately before any publication.
- 36 unit tests and 176 browser checks passed with npm test. The browser suite uses isolated muted Chrome with synthetic input and visibility changes. Full shifts use an accelerated simulation clock. Seed 42 sorted all 38 envelopes across three speeds, doubled points from five, reached the ten-sort celebration and ended once at 90 s. Three mistakes produced the other ending.
- English and Russian were checked for menu, pause, HUD, results, translation keys and plural agreement. Checked iframe views at 960×600, 360×640 and 640×360, storage denial, locale persistence and Canvas fallback. No external game requests or browser errors in the suite.
- A separate real-time input check used a Russian browser locale, confirmed English first launch, changed to Russian, used touch and Space through three restarts, scored 100, paused, rotated the viewport and resumed without losing the score. The seventh turn originally replayed previous revolutions. Its continuous angle now moves from −840° to −960° with a short spring effect.

The preview is for playtesting. Physical phones, Safari, Firefox and a full real-time human round remain unverified. Keep the game private. Rebuild any saved revision with npm ci and npm run build in a clean checkout. The previous checkpoint 0b73e6f is not playable.

## Independent QA follow-up

Gemini Neon reviewed 91331c8 and checked 1,000 schedules. All three speeds and the five- and ten-sort milestones worked. The parent reproduced four defects and verified these fixes on the rebuilt draft.

- After a language selection by pointer, Space starts, resumes or replays. Keyboard activation and Escape still return focus to the globe. Removed the test's forced blur that masked the bug.
- During the final animation the timer now reaches 0:00 or the last seal cracks, and the warning clears before the results appear.
- At 640×360 and 568×320 the instruction card clears the globe. The pause icon no longer shows behind the globe.
- At 320×480, 400×400 and 360×360 the pause buttons have separate touch targets at least 44 CSS pixels high. The results buttons use the same height rule.
