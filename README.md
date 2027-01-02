# Prism Post

A 90-second one-tap sorting arcade game for [Procrastinate Games](https://procrastinate.games/) ([idea 59](https://github.com/procrastinate-games/pg-website/issues/59)).

Match the top symbol on the brass wheel to the seal on each incoming envelope. Click, tap or press Space to turn the wheel one step. A heart, a star and a crescent distinguish the three colors, and an early cyan check mark confirms a correct alignment before the envelope reaches the gate.

Choose **Easy**, **Normal** or **Pro** pace in the menu, each with its own saved best score. A correct delivery earns 100 points. Starting with the fifth in a row you earn 200 per delivery until a mistake, and ten in a row triggers a prism celebration. The pace increases twice during the 90-second shift; three mistakes close the post office early.

Use **P**, **Esc** or the pause button to take a break. Toggle music and sound effects independently in the menu or pause screen, and switch between English and Russian with the globe button. A fresh profile starts in English on Normal pace.

## Run locally

Use Node 22.12+ and npm in a clean checkout. Set `CHROME_PATH` to a Chrome executable if it is not installed in a standard macOS or Linux location.

```sh
npm ci
npm test
npm run preview -- --host 127.0.0.1 --port 5178 --strictPort
```

- `npm run test:unit` checks the simulation, schedules across all three difficulties, translations, formatting and storage.
- `npm run test:browser` builds the game and runs muted headless Chrome with an isolated profile. Inspect screenshots under `artifacts/screenshots/`.
- `npm run cover` captures the game at 28 seconds with seed 42. Run `npm run build` afterwards to copy the new 960×600 WebP into `dist/`.
- `npm run build` produces a static, iframe-ready directory with relative URLs.

## Credits and release scope

OpenAI ImageGen produced the [original owl and canal town paintings](art/midnight-post/README.md) for this game. OpenAI Sound generated the original 90-second instrumental track (`art/audio/music-90s-fbd913e85ed4.wav`, exported to `public/audio/night-shift.mp3`), and Web Audio synthesizes the interactive effects (`src/audio.js`). The wheel, mailboxes and letters are drawn in [the renderer](src/render/). The cover is a frame from this game. The build bundles [Phaser 3.90](public/licenses/phaser.txt) under MIT and [Nunito](public/licenses/nunito.txt) and [Pacifico](public/licenses/pacifico.txt) under SIL OFL 1.1. No remote fonts, trackers or backend.

Pushes to `main` publish the built game to `https://prism-post.procrastinate.games/` and [itch.io](https://gamestoprocrastinateto.itch.io/prism-post) via `game-publisher@v9`. See [current checks](docs/STATE.md), [changelog](CHANGELOG.md) and [rules](docs/gameplan.md).
