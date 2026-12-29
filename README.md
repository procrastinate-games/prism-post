# Prism Post

Private playable draft for [Procrastinate Games](https://procrastinate.games/), [idea 59](https://github.com/procrastinate-games/pg-website/issues/59).

Match the top symbol on the wheel to the seal on each incoming envelope. Click, tap or press Space to turn the wheel one step. The first envelope is already lined up. A heart, a star and a crescent distinguish the three colors.

A correct delivery earns 100 points. Starting with the fifth in a row you earn 200 per delivery until a mistake. Ten in a row triggers a celebration. The pace increases twice. Last 90 seconds to finish the shift. Three mistakes close the post office early.

Use **P**, **Esc** or the pause button to take a break. The globe in the menu and on pause switches between English and Russian. A fresh profile starts in English. Your best shift and language stay in this browser when storage is available. The game is silent.

## Run locally

Use Node 22.12+ and npm in a clean checkout. Set `CHROME_PATH` to a Chrome executable outside the default macOS installation if necessary.

```sh
npm ci
npm test
npm run preview -- --host 127.0.0.1 --port 5178 --strictPort
```

- `npm run test:unit` checks the simulation, schedule, translations, formatting and storage.
- `npm run test:browser` builds the game and runs muted headless Chrome with an isolated profile. Inspect the screenshots under `artifacts/screenshots/`.
- `npm run cover` captures the game at 28 seconds with seed 42. Run `npm run build` afterwards to copy the new 960×600 WebP into `dist/`.
- `npm run build` produces a static, iframe-ready directory with relative URLs.

## Credits and release scope

OpenAI ImageGen produced the [original owl and canal town paintings](art/midnight-post/README.md) for this game. The wheel, mailboxes and letters are drawn in [the renderer](src/render/). The cover is a frame from this game. The build bundles [Phaser 3.90](public/licenses/phaser.txt) under MIT and [Nunito](public/licenses/nunito.txt) and [Pacifico](public/licenses/pacifico.txt) under SIL OFL 1.1. No remote fonts, trackers, music or backend.

The [manifest](public/game.json) stays in draft. Keep source, tests, internal notes and build private pending separate release approval. See [current checks](docs/STATE.md) and [rules](docs/gameplan.md).
