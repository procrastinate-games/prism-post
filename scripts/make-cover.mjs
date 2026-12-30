// Render public/cover.webp (960x600 WebP) from the built game.
//
// Zero dependencies beyond scripts/lib/cdp.mjs (Node built-ins + headless Chrome).
// The cover is a genuine frame of the game: a flawless mid-shift run on the
// deterministic seed 42, stopped at 28 seconds when Rainbow x2 is active and the
// pace has just stepped up to Brisk.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  ROOT,
  capture,
  installDiagnostics,
  launchHeadlessChrome,
  navigate,
  setViewport,
  sleep,
  startStaticServer,
} from './lib/cdp.mjs';

const WIDTH = 960;
const HEIGHT = 600;
const COVER_TARGET = 28; // seconds; rainbow active, brisk tier, ~1,400 points
const SETTLE_MS = 1900;
const QUALITY = 90;
const OUT_FILE = join(ROOT, 'public', 'cover.webp');
const DIST_INDEX = join(ROOT, 'dist', 'index.html');

/** Play a flawless run (rotate to match the next envelope) up to `targetElapsed`. */
function perfectUntilFn(pp, targetElapsed) {
  const sched = pp.getSchedule();
  let guard = 0;
  while (guard++ < 900) {
    const s = pp.getSnapshot();
    if (s.ended) return s;
    if (s.elapsed >= targetElapsed - 1e-9) return s;
    const next = sched.find((e) => e.arriveAt > s.elapsed + 1e-9);
    if (!next) {
      pp.advance(Math.max(1e-6, targetElapsed - s.elapsed));
      return pp.getSnapshot();
    }
    if (next.color !== s.intake) {
      pp.rotate();
      continue;
    }
    const target = Math.min(next.arriveAt, targetElapsed);
    pp.advance(Math.max(1e-6, target - s.elapsed));
  }
  return pp.getSnapshot();
}

/** Read the pixel dimensions from a WebP container (VP8 lossy, VP8L, or VP8X). */
function webpInfo(buf) {
  if (buf.length < 30) throw new Error(`cover.webp is too small (${buf.length} bytes)`);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('cover.webp is not a RIFF/WEBP file');
  }
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    // Frame tag (3 bytes) + start code 9d 01 2a, then 14-bit width/height.
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      throw new Error('cover.webp has an invalid VP8 frame start code');
    }
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, encoding: 'VP8 lossy' };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) throw new Error('cover.webp has an invalid VP8L signature');
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, encoding: 'VP8L lossless' };
  }
  if (chunk === 'VP8X') {
    const width = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1;
    const height = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1;
    return { width, height, encoding: 'VP8X extended' };
  }
  throw new Error(`cover.webp has an unknown chunk "${chunk}"`);
}

async function main() {
  if (!existsSync(DIST_INDEX)) {
    throw new Error('dist/index.html is missing; run `npm run cover` (it builds first)');
  }
  const server = await startStaticServer();
  const client = await launchHeadlessChrome({ windowSize: `${WIDTH},${HEIGHT + 100}` });
  const diagnostics = await installDiagnostics(client);
  try {
    await setViewport(client, WIDTH, HEIGHT);
    await navigate(client, `${server.baseUrl}/index.html`);
    await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
    await sleep(180);

    await client.evaluate(`window.__ppPerfectUntil = ${perfectUntilFn.toString()}; true`);
    const before = await client.evaluate(`(() => {
      const pp = window.__prismPost;
      pp.setManual(true);
      pp.setLocale('en');
      document.querySelector('[data-difficulty="easy"]').click();
      pp.startRun(42);
      window.__ppPerfectUntil(pp, ${COVER_TARGET});
      return { mode: pp.getMode(), locale: pp.getLocale(), snap: pp.getSnapshot(), layout: pp.getLayout() };
    })()`);

    // Let floating score labels, confetti and glow tweens settle into a frame
    // that shows the whole loop: envelope in the bay, sorter, sorted bins.
    await sleep(SETTLE_MS);

    const live = await client.evaluate(`(() => {
      const pp = window.__prismPost;
      return { mode: pp.getMode(), locale: pp.getLocale(), snap: pp.getSnapshot(), vis: pp.getVisuals(), canvas: pp.getCanvas(), layout: pp.getLayout() };
    })()`);

    const problems = [];
    if (before.mode !== 'playing' || live.mode !== 'playing') problems.push(`not in playing mode (${before.mode} -> ${live.mode})`);
    if (live.locale !== 'en') problems.push(`cover must be English, got ${live.locale}`);
    if (live.layout.cssW !== WIDTH || live.layout.cssH !== HEIGHT || live.layout.dpr !== 1) {
      problems.push(`unexpected layout ${JSON.stringify(live.layout)}`);
    }
    if (live.canvas.width !== WIDTH || live.canvas.height !== HEIGHT) problems.push(`unexpected canvas ${JSON.stringify(live.canvas)}`);
    if (!live.snap.rainbow || live.snap.streak < 5) problems.push(`rainbow not active (streak ${live.snap.streak})`);
    if (live.snap.tier !== 'brisk') problems.push(`expected brisk tier, got ${live.snap.tier}`);
    if (live.snap.ended || live.snap.score <= 0) problems.push(`run not in progress (score ${live.snap.score}, ended ${live.snap.ended})`);
    if (!live.vis || live.vis.envCount < 1) problems.push(`no envelope visible (envCount ${live.vis && live.vis.envCount})`);
    if (live.snap.elapsed < COVER_TARGET - 1e-6) problems.push(`elapsed ${live.snap.elapsed} is behind ${COVER_TARGET}s`);

    const buf = await capture(client, { format: 'webp', quality: QUALITY });
    const info = webpInfo(buf);
    if (info.width !== WIDTH || info.height !== HEIGHT) {
      problems.push(`cover is ${info.width}x${info.height}, expected ${WIDTH}x${HEIGHT}`);
    }
    if (diagnostics.consoleErrors.length || diagnostics.exceptions.length || diagnostics.logErrors.length) {
      problems.push(
        `browser errors: ${JSON.stringify({
          consoleErrors: diagnostics.consoleErrors,
          exceptions: diagnostics.exceptions,
          logErrors: diagnostics.logErrors,
        })}`,
      );
    }
    if (problems.length) {
      throw new Error(`Cover checks failed:\n - ${problems.join('\n - ')}`);
    }

    mkdirSync(dirname(OUT_FILE), { recursive: true });
    writeFileSync(OUT_FILE, buf);
    const displayed = join(ROOT, 'artifacts', 'cover-last.webp');
    mkdirSync(dirname(displayed), { recursive: true });
    writeFileSync(displayed, buf);
    const s = live.snap;
    console.log(
      `cover written: ${OUT_FILE}\n` +
        `  ${info.width}x${info.height} ${info.encoding}, ${(buf.length / 1024).toFixed(1)} KiB, ${QUALITY}% quality\n` +
        `  frame: seed 42 at ${s.elapsed.toFixed(2)}s, score ${s.score}, sorted ${s.sorted}, streak ${s.streak}, rainbow ${s.rainbowSorts}, tier ${s.tier}, envelopes visible ${live.vis.envCount}`,
    );
  } finally {
    await client.close();
    await server.close();
  }
}

main().catch((err) => {
  console.error(`make-cover failed: ${err.message}`);
  process.exitCode = 1;
});
