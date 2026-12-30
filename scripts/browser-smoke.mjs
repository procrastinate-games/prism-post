// Headless Chrome smoke test for the built Prism Post draft.
//
// Zero dependencies: launches an isolated, muted headless Chrome through the
// Chrome DevTools Protocol (scripts/lib/cdp.mjs), serves dist/ on loopback and
// drives real keyboard/mouse/touch input plus the window.__prismPost bridge.
//
//   npm run test:browser   (builds first, then runs this file)
//
// Screenshots are written to artifacts/screenshots/ (git-ignored).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT,
  SCREENSHOT_DIR,
  ARTIFACTS,
  ensureDir,
  sleep,
  startStaticServer,
  launchHeadlessChrome,
  installDiagnostics,
  setViewport,
  navigate,
  capture,
  pressSpace,
  pressEscape,
  pressP,
  clickAt,
  tapAt,
} from './lib/cdp.mjs';

// ---------------------------------------------------------------------------
// Tiny check framework
// ---------------------------------------------------------------------------

let failures = 0;
let passes = 0;
const failureLog = [];

function check(name, cond, detail = '') {
  if (cond) {
    passes += 1;
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    const msg = typeof detail === 'string' ? detail : JSON.stringify(detail);
    failureLog.push(`${name}${msg ? ` — ${msg}` : ''}`);
    console.log(`FAIL ${name}${msg ? ` — ${msg}` : ''}`);
  }
}

function section(title) {
  console.log(`\n# ${title}`);
}

function approx(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

function computeBoxOverlaps(a, b) {
  return Boolean(
    a &&
      b &&
      a.x < b.x + b.w - 0.5 &&
      a.x + a.w > b.x + 0.5 &&
      a.y < b.y + b.h - 0.5 &&
      a.y + a.h > b.y + 0.5,
  );
}

// Functions serialized into the page (must be self-contained).
function overlapFn(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
}

function hudOverlapsFn(b) {
  if (!b) return ['no-hud-bounds'];
  const items = [
    ['scoreLabel', b.scoreLabel],
    ['scoreValue', b.scoreValue],
    ['best', b.best],
    ['streak', b.streakRect],
    ['tier', b.tierRect],
    ['timer', b.timerRect],
    ['pause', b.pauseRect],
    ['seals', b.seals],
  ];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (window.__ppOverlap(items[i][1], items[j][1])) out.push(`${items[i][0]} x ${items[j][0]}`);
    }
  }
  return out;
}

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

function perfectSummaryFn(pp, stopAfterStreak) {
  const sched = pp.getSchedule();
  const events = [];
  const tiersSeen = {};
  let guard = 0;
  let bannerAtStop = '';
  let particlesAtStop = 0;
  let visualsAtStop = null;
  while (guard++ < 1200) {
    const s = pp.getSnapshot();
    tiersSeen[s.tier] = true;
    if (s.ended) break;
    if (stopAfterStreak && s.streak >= stopAfterStreak) break;
    const next = sched.find((e) => e.arriveAt > s.elapsed + 1e-9);
    if (!next) {
      // Past the last arrival: keep advancing until the clock runs out so the
      // 'ended' event is captured too.
      events.push(...pp.advance(0.25));
      continue;
    }
    if (next.color !== s.intake) {
      events.push(...pp.rotate());
      continue;
    }
    events.push(...pp.advance(Math.max(1e-6, next.arriveAt - s.elapsed)));
    const after = pp.getSnapshot();
    tiersSeen[after.tier] = true;
    if (stopAfterStreak && after.streak >= stopAfterStreak) {
      bannerAtStop = pp.getVisuals().bannerText;
      particlesAtStop = pp.getVisuals().particles;
      visualsAtStop = pp.getVisuals();
      break;
    }
  }
  return {
    events: events.map((e) => ({
      type: e.type,
      at: e.at || 0,
      elapsed: e.elapsed,
      correct: e.correct,
      sorted: e.sorted,
      misses: e.misses,
      streak: e.streak,
      points: e.points,
      rainbow: e.rainbow,
      rainbowStarted: e.rainbowStarted,
      isPrismMilestone: e.isPrismMilestone,
      milestone: e.milestone,
      tier: e.tier,
      previous: e.previous,
      seals: e.seals,
      reason: e.reason,
      score: e.score,
      color: e.envelope ? e.envelope.color : null,
      id: e.envelope ? e.envelope.id : null,
    })),
    tiersSeen: Object.keys(tiersSeen),
    snapshot: pp.getSnapshot(),
    state: pp.getState(),
    bannerAtStop,
    particlesAtStop,
    visualsAtStop,
    stats: pp.getStats(),
  };
}

// Deliberately miss deliveries until `maxMisses` mistakes (or the end of the shift).
// The warm-up envelope always matches the starting lobe, so idle play alone does
// not lose; rotating away right before an arrival is what cracks a seal.
function forceMissesFn(pp, maxMisses) {
  const sched = pp.getSchedule();
  const events = [];
  let guard = 0;
  while (guard++ < 80) {
    const s = pp.getSnapshot();
    if (s.ended || s.misses >= maxMisses) break;
    const next = sched.find((e) => e.arriveAt > s.elapsed + 1e-9);
    if (!next) break;
    if (next.color === s.intake) {
      events.push(...pp.rotate());
      continue;
    }
    events.push(...pp.advance(Math.max(1e-6, next.arriveAt - s.elapsed)));
  }
  return {
    events: events.map((e) => ({
      type: e.type,
      at: e.at,
      elapsed: e.elapsed,
      reason: e.reason,
      seals: e.seals,
      correct: e.correct,
      score: e.score,
      sorted: e.sorted,
      id: e.envelope ? e.envelope.id : null,
    })),
    snapshot: pp.getSnapshot(),
    state: pp.getState(),
    stats: pp.getStats(),
  };
}

const HELPERS_SRC = `
window.__ppOverlap = ${overlapFn.toString()};
window.__ppHudOverlaps = ${hudOverlapsFn.toString()};
window.__ppPerfectUntil = ${perfectUntilFn.toString()};
window.__ppPerfectSummary = ${perfectSummaryFn.toString()};
window.__ppForceMisses = ${forceMissesFn.toString()};
`;

// ---------------------------------------------------------------------------
// Page evaluation helpers
// ---------------------------------------------------------------------------

async function evalInFrame(client, code) {
  return client.evaluate(
    `(() => { const W = document.getElementById('game').contentWindow; const D = W.document; const pp = W.__prismPost; return (${code}); })()`,
  );
}

async function injectHelpers(client) {
  await client.evaluate(HELPERS_SRC);
}

async function injectFrameHelpers(client) {
  await client.evaluate(
    `(() => { const W = document.getElementById('game').contentWindow; W.eval(${JSON.stringify(HELPERS_SRC)}); return true; })()`,
  );
}

/** Rectangles of every interactive DOM control currently visible. */
async function domControlRects(client, inFrame = false) {
  const expr = `(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const toRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const hits = Array.from(document.querySelectorAll('.pp-hit')).map((el) => ({ kind: 'hit', id: el.dataset.action, rect: toRect(el), aria: el.getAttribute('aria-label') }));
    const settings = Array.from(document.querySelectorAll('[data-difficulty], [data-sound]')).filter(vis)
      .map(el => ({ kind: 'setting', id: el.dataset.difficulty || el.dataset.sound, rect: toRect(el) }));
    const globeEl = document.querySelector('#pp-globe');
    const globe = globeEl && !globeEl.hidden ? [{ kind: 'globe', id: 'globe', rect: toRect(globeEl), aria: globeEl.getAttribute('aria-label') }] : [];
    const opts = Array.from(document.querySelectorAll('.pp-lang-opt')).filter(vis).map((el) => ({ kind: 'lang-opt', id: el.dataset.locale, rect: toRect(el) }));
    return { width: window.innerWidth, height: window.innerHeight, controls: [...hits, ...globe, ...opts, ...settings] };
  })()`;
  if (!inFrame) return client.evaluate(expr);
  return client.evaluate(
    `(() => { const W = document.getElementById('game').contentWindow; const D = W.document; return (${expr.replace(/document\.querySelectorAll/g, 'D.querySelectorAll').replace(/document\.querySelector/g, 'D.querySelector').replace(/window\.innerWidth/g, 'W.innerWidth').replace(/window\.innerHeight/g, 'W.innerHeight')}); })()`,
  );
}

function checkTargets(label, rects, viewW, viewH, problems) {
  for (const c of rects.controls) {
    const r = c.rect;
    if (r.w < 44 - 0.01 || r.h < 44 - 0.01) {
      problems.push(`${label}: ${c.kind} ${c.id} is ${r.w.toFixed(1)}x${r.h.toFixed(1)} (<44)`);
    }
    if (r.x < -0.01 || r.y < -0.01 || r.x + r.w > viewW + 0.01 || r.y + r.h > viewH + 0.01) {
      problems.push(
        `${label}: ${c.kind} ${c.id} outside viewport (${r.x.toFixed(1)},${r.y.toFixed(1)} ${r.w.toFixed(1)}x${r.h.toFixed(1)} in ${viewW}x${viewH})`,
      );
    }
  }
}

async function clickOverlayControl(client, selector, inFrame = false) {
  const rectExpr = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`;
  let rect;
  if (inFrame) {
    rect = await client.evaluate(
      `(() => { const D = document.getElementById('game').contentWindow.document; const el = D.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`,
    );
  } else {
    rect = await client.evaluate(rectExpr);
  }
  if (!rect) throw new Error(`Control not found: ${selector}`);
  await clickAt(client, rect.x, rect.y);
  return rect;
}

async function waitFrames(client, count = 2) {
  const start = await client.evaluate('window.__prismPost.getStats().frames');
  await client.waitFor(`window.__prismPost.getStats().frames >= ${start + count}`, { timeout: 20000 });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  ensureDir(SCREENSHOT_DIR);
  // Fresh artifacts for this run.
  const server = await startStaticServer(join(ROOT, 'dist'));
  const client = await launchHeadlessChrome();
  const diag = await installDiagnostics(client);
  await client.send('Network.enable');
  const networkUrls = [];
  client.on('Network.requestWillBeSent', (p) => {
    if (p.request?.url) networkUrls.push(p.request.url);
  });
  const shot = async (name) => {
    const buf = await capture(client, { format: 'png' });
    const file = join(SCREENSHOT_DIR, `${name}.png`);
    writeFileSync(file, buf);
    return file;
  };

  try {
    // -----------------------------------------------------------------------
    section('Boot and menu (960x600 desktop viewport)');
    // -----------------------------------------------------------------------
    await setViewport(client, 960, 600);
    await navigate(client, `${server.baseUrl}/index.html`);
    await client.evaluate(`localStorage.clear()`);
    await navigate(client, `${server.baseUrl}/index.html?fresh=1`);
    await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
    await sleep(420);
    await injectHelpers(client);

    const bootInfo = await client.evaluate(`(() => {
      const pp = window.__prismPost;
      return {
        state: pp.getState(),
        layout: pp.getLayout(),
        canvas: pp.getCanvas(),
        boot: pp.getBootState(),
        texts: pp.getTexts().map((t) => t.text),
        overlay: pp.getOverlay(),
        lang: document.documentElement.lang,
        webgl: (() => { const c = document.querySelector('#stage canvas'); if (!c) return null; try { return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return String(e); } })(),
        liveAttrs: (() => { const el = document.getElementById('pp-live'); return el ? { role: el.getAttribute('role'), live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') } : null; })(),
        bootGone: !document.getElementById('boot'),
        appLabel: document.getElementById('app')?.getAttribute('aria-label'),
      };
    })()`);

    check('game boots to the menu', bootInfo.state.mode === 'menu' && bootInfo.layout.mode === 'landscape');
    check('boot overlay is hidden and removed', bootInfo.boot.hidden && bootInfo.bootGone && !bootInfo.boot.error);
    check('canvas fills the viewport (960x600 css, 960x600 backing)', bootInfo.canvas && bootInfo.canvas.cssW === 960 && bootInfo.canvas.cssH === 600 && bootInfo.canvas.width === 960 && bootInfo.canvas.height === 600, bootInfo.canvas);
    check('WebGL renderer is active', bootInfo.webgl === true, bootInfo.webgl);
    check('menu shows bilingual brand + English copy', ['Prism', 'Post', 'Sort the midnight mail.', 'Start sorting', 'How to play'].every((s) => bootInfo.texts.includes(s)), bootInfo.texts);
    check('menu exposes one real play button with aria label', bootInfo.overlay.buttons.length === 1 && bootInfo.overlay.buttons[0].id === 'play' && bootInfo.overlay.buttons[0].aria === 'Start sorting', bootInfo.overlay.buttons);
    check('globe language button is visible in menu (EN)', bootInfo.overlay.globe && bootInfo.overlay.globe.code === 'EN' && /English/.test(bootInfo.overlay.globe.aria), bootInfo.overlay.globe);
    check('document language is en', bootInfo.lang === 'en');
    check('polite live region + help text exist', bootInfo.liveAttrs && bootInfo.liveAttrs.role === 'status' && bootInfo.liveAttrs.live === 'polite' && bootInfo.liveAttrs.atomic === 'true' && /Sort envelopes/.test(bootInfo.overlay.help), bootInfo.liveAttrs);
    check('main landmark is labelled', bootInfo.appLabel === 'Prism Post');
    {
      const rects = await domControlRects(client);
      const problems = [];
      checkTargets('menu', rects, 960, 600, problems);
      check('menu touch targets are >=44 CSS px and inside viewport', problems.length === 0, problems.join('; '));
    }
    await shot('desktop-960x600-menu-en');

    // Menu button hover/press hooks should not throw.
    {
      const play = (await domControlRects(client)).controls.find((c) => c.id === 'play');
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: play.rect.x + 20, y: play.rect.y + 20, pointerType: 'mouse' });
      await sleep(60);
    }

    // -----------------------------------------------------------------------
    section('Language switching in the menu with real mouse clicks');
    // -----------------------------------------------------------------------
    {
      const globe = await client.evaluate(`window.__prismPost.getOverlay().globe`);
      await clickAt(client, globe.left + globe.width / 2, globe.top + globe.height / 2);
      await sleep(180);
      const pop = await client.evaluate(`(() => { const pp = window.__prismPost; const pop = pp.getOverlay().popover; const rect = document.getElementById('pp-lang-pop').getBoundingClientRect(); const opts = Array.from(document.querySelectorAll('.pp-lang-opt')).map((el) => { const r = el.getBoundingClientRect(); return { loc: el.dataset.locale, label: el.textContent.trim(), pressed: el.getAttribute('aria-pressed'), h: r.height, w: r.width, x: r.left, y: r.top }; }); return { pop, rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height }, opts, expanded: document.getElementById('pp-globe').getAttribute('aria-expanded') }; })()`);
      check('globe click opens the language popover', Boolean(pop.pop) && pop.expanded === 'true' && pop.opts.length === 2, pop);
      check('popover lists English (pressed) and Русский with 44px rows', pop.opts[0].pressed === 'true' && pop.opts[0].label.includes('English') && pop.opts[1].label.includes('Русский') && pop.opts.every((o) => o.h >= 44 && o.w >= 44), pop.opts);
      check('popover stays inside the viewport', pop.rect.x >= 0 && pop.rect.y >= 0 && pop.rect.x + pop.rect.w <= 960 && pop.rect.y + pop.rect.h <= 600, pop.rect);
      await shot('desktop-960x600-menu-langpopover');

      // Escape and keyboard selection restore focus to the language control.
      await pressEscape(client);
      await pressSpace(client);
      await pressSpace(client);
      check('keyboard selection returns focus to the globe', await client.evaluate(
        "document.activeElement.id === 'pp-globe' && !window.__prismPost.isLangOpen()"));
      await pressSpace(client);
      // Click "Русский" with real mouse coordinates.
      const ruOpt = pop.opts.find((o) => o.loc === 'ru');
      await clickAt(client, ruOpt.x + ruOpt.w / 2, ruOpt.y + ruOpt.h / 2);
      await sleep(380);
      const ru = await client.evaluate(`(() => {
        const pp = window.__prismPost;
        return {
          state: pp.getState(),
          texts: pp.getTexts().map((t) => t.text),
          overlay: pp.getOverlay(),
          lang: document.documentElement.lang,
          stored: localStorage.getItem('pg:prism-post:locale'),
          expanded: document.getElementById('pp-globe').getAttribute('aria-expanded'),
        };
      })()`);
      check('clicking Русский switches locale to ru', ru.state.locale === 'ru' && ru.lang === 'ru' && ru.stored === 'ru' && ru.expanded === 'false', { locale: ru.state.locale, lang: ru.lang, stored: ru.stored });
      check('menu copy, aria labels and help switch to Russian', ['Начать сортировку', 'Как играть', 'Рекорд: 0', '90 секунд', '3 печати'].every((s) => ru.texts.includes(s)) && ru.overlay.buttons[0].aria === 'Начать сортировку' && ru.overlay.globe.code === 'RU' && /Сортируйте/.test(ru.overlay.help), { texts: ru.texts, aria: ru.overlay.buttons[0].aria, help: ru.overlay.help });
      check('Russian menu avoids the English key name "Space"', !ru.texts.some((s) => /\bSpace\b/.test(s)), ru.texts.join(' | '));
      await shot('desktop-960x600-menu-ru');

      // Switch back to English.
      const globe2 = ru.overlay.globe;
      await clickAt(client, globe2.left + globe2.width / 2, globe2.top + globe2.height / 2);
      await sleep(160);
      const enOpt = await client.evaluate(`(() => { const el = document.querySelector('.pp-lang-opt[data-locale="en"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await clickAt(client, enOpt.x, enOpt.y);
      await sleep(320);
      const backEn = await client.evaluate(`({ locale: window.__prismPost.getLocale(), stored: localStorage.getItem('pg:prism-post:locale'), live: document.getElementById('pp-live').textContent })`);
      check('switching back to English persists and updates storage', backEn.locale === 'en' && backEn.stored === 'en', backEn);
    }

    // -----------------------------------------------------------------------
    check('Normal is selected by default and the menu is silent', await client.evaluate(`
      __prismPost.getDifficulty() === 'normal' && document.querySelector('[data-difficulty=normal]').ariaPressed === 'true'
      && !__prismPost.getAudio().playing && !__prismPost.getAudio().context`));
    // Keep every original timing and score assertion on the legacy pace.
    await clickOverlayControl(client, '[data-difficulty=easy]');
    section('Keyboard / mouse / touch rotation and pause controls');
    // -----------------------------------------------------------------------
    await client.evaluate(`window.__prismPost.setManual(true)`);
    await pressSpace(client);
    await sleep(200);
    let startRot0 = 0;
    {
      const st = await client.evaluate(`window.__prismPost.getState()`);
      startRot0 = st.snapshot.rot;
      check('Space on the menu starts a run', st.mode === 'playing' && st.runId === 1 && st.snapshot.rotations === 0 && st.snapshot.elapsed === 0 && Number.isInteger(startRot0), { mode: st.mode, runId: st.runId, snap: st.snapshot });
      const live1 = await client.evaluate(`window.__prismPost.getOverlay().live`);
      check('start is announced in the live region', /Shift started/.test(live1), live1);
      const playingBtns = await client.evaluate(`window.__prismPost.getOverlay()`);
      check('playing shows only the pause button (no globe)', playingBtns.buttons.length === 1 && playingBtns.buttons[0].id === 'pause' && playingBtns.buttons[0].aria === 'Pause' && playingBtns.globe === null, playingBtns);
    }

    // Space key: one press = one rotation; auto-repeat is ignored.
    await pressSpace(client);
    // Auto-repeat keydown: the browser marks it repeat=true and the game must ignore it.
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ', autoRepeat: true });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await sleep(80);
    {
      const s = await client.evaluate(`window.__prismPost.getSnapshot()`);
      check('Space rotates exactly one step (repeat ignored)', s.rotations === 1 && s.rot === (startRot0 + 1) % 3, { rotations: s.rotations, rot: s.rot, startRot0 });
    }

    // Mouse click on the canvas (left side of the lane, away from overlay buttons).
    await clickAt(client, 220, 300);
    await sleep(80);
    {
      const s = await client.evaluate(`window.__prismPost.getSnapshot()`);
      check('one canvas click rotates exactly once', s.rotations === 2 && s.rot === (startRot0 + 2) % 3, { rotations: s.rotations, rot: s.rot, startRot0 });
    }

    // Touch tap.
    await tapAt(client, 260, 320);
    await sleep(120);
    {
      const s = await client.evaluate(`window.__prismPost.getSnapshot()`);
      check('one touch tap rotates exactly once', s.rotations === 3 && s.rot === (startRot0 + 3) % 3, { rotations: s.rotations, rot: s.rot, startRot0 });
    }

    // Phaser normalizes display angles, but each tap must animate only one
    // step even after the sorter has already completed a full revolution.
    await client.waitFor(`Math.abs(window.__prismPost.getVisuals().discAngle + ${(startRot0 + 3) * 120}) < 0.01`);
    const angle = await client.evaluate('window.__prismPost.getVisuals().discAngle');
    check('sorter retains continuous angle across a full revolution', approx(angle, -(startRot0 + 3) * 120, 0.01), angle);

    // Pause button click must not rotate; pause and resume via mouse.
    {
      const pauseBtn = await client.evaluate(`window.__prismPost.getOverlay().buttons.find((b) => b.id === 'pause')`);
      await clickAt(client, pauseBtn.left + pauseBtn.width / 2, pauseBtn.top + pauseBtn.height / 2);
      await sleep(280);
      const st = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), overlay: pp.getOverlay(), texts: pp.getTexts().map((t) => t.text) }; })()`);
      check('pause button opens the pause overlay without rotating', st.state.mode === 'paused' && st.state.snapshot.rotations === 3 && st.overlay.buttons.map((b) => b.id).join(',') === 'resume,restart,menu', { mode: st.state.mode, rot: st.state.snapshot.rotations, btns: st.overlay.buttons });
      check('pause overlay has title, subtitle, status and globe', st.texts.includes('Paused') && st.texts.includes('The mail can wait.') && st.overlay.globe && st.overlay.globe.code === 'EN', st.texts);
      await sleep(80);
      const live = await client.evaluate(`window.__prismPost.getOverlay().live`);
      check('pause is announced', live === 'Paused.', live);
      await shot('desktop-960x600-pause-en');

      // Resume via the real resume button click.
      const resumeBtn = st.overlay.buttons.find((b) => b.id === 'resume');
      await clickAt(client, resumeBtn.left + resumeBtn.width / 2, resumeBtn.top + resumeBtn.height / 2);
      await sleep(220);
      const after = await client.evaluate(`window.__prismPost.getState()`);
      check('resume button returns to playing', after.mode === 'playing', after.mode);
      const stats = await client.evaluate(`window.__prismPost.getStats()`);
      check('pause/resume counters incremented', stats.pauses === 1 && stats.resumes === 1, { pauses: stats.pauses, resumes: stats.resumes });
    }

    // P / Escape keyboard pause + resume, and Space on pause resumes without rotating.
    {
      const mode = () => client.evaluate(`window.__prismPost.getMode()`);
      await pressP(client);
      await sleep(60);
      const p1 = await mode();
      await pressP(client);
      await sleep(60);
      const p2 = await mode();
      await pressEscape(client);
      await sleep(60);
      const p3 = await mode();
      await pressEscape(client);
      await sleep(60);
      const p4 = await mode();
      check('P toggles pause/resume', p1 === 'paused' && p2 === 'playing', { p1, p2 });
      check('Escape pauses and resumes', p3 === 'paused' && p4 === 'playing', { p3, p4 });
      // Escape pauses again; Space resumes from pause without rotating.
      await pressEscape(client);
      await sleep(60);
      const p5 = await mode();
      const rotBefore = await client.evaluate(`window.__prismPost.getSnapshot().rotations`);
      await pressSpace(client);
      await sleep(60);
      const afterSpace = await client.evaluate(`({ mode: window.__prismPost.getMode(), rot: window.__prismPost.getSnapshot().rotations })`);
      check('Space on pause resumes without rotating', p5 === 'paused' && afterSpace.mode === 'playing' && afterSpace.rot === rotBefore, { p5, ...afterSpace, rotBefore });
    }

    // -----------------------------------------------------------------------
    section('Deterministic timing, telegraphing and spawn boundaries (seed 42)');
    // -----------------------------------------------------------------------
    {
      const schedInfo = await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); const sc = pp.getSchedule(); return { n: sc.length, first: sc[0], init: pp.getSnapshot().intake, firstTier: pp.getSnapshot().tier }; })()`);
      check('seed 42 schedule has 38 envelopes; first arrives at 3.8s, spawns at 0.8s', schedInfo.n === 38 && approx(schedInfo.first.arriveAt, 3.8, 1e-9) && approx(schedInfo.first.spawnAt, 0.8, 1e-6) && schedInfo.first.color === schedInfo.init && schedInfo.firstTier === 'calm', schedInfo.first);

      // One long step spanning spawn + arrival.
      const longStep = await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); const ev = pp.advance(4.0); return ev.map((e) => ({ type: e.type, at: e.at, id: e.envelope ? e.envelope.id : null, correct: e.correct })); })()`);
      const firstSpawn = longStep.find((e) => e.type === 'spawn');
      const firstSorted = longStep.find((e) => e.type === 'sorted');
      const firstTier = longStep.find((e) => e.type === 'tierChanged');
      check('a single 4s step emits spawn at its scheduled 0.8s', firstSpawn && firstSpawn.id === 0 && approx(firstSpawn.at, schedInfo.first.spawnAt, 1e-9), firstSpawn);
      // The warm-up envelope always matches the starting lobe, so doing nothing sorts it.
      check('the arrival resolves at its scheduled 3.8s', firstSorted && firstSorted.id === 0 && approx(firstSorted.at, 3.8, 1e-9) && firstSorted.correct === true, firstSorted);
      check('no tier change happens inside calm', firstTier === undefined, firstTier);

      // Same events from 80 small steps.
      const small = await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); const out = []; for (let i = 0; i < 80; i++) { for (const e of pp.advance(0.05)) out.push({ type: e.type, at: e.at, id: e.envelope ? e.envelope.id : null, correct: e.correct, seals: e.seals }); } return out; })()`);
      const normLong = longStep.map((e) => `${e.type}:${e.id}:${e.at.toFixed(9)}:${e.correct}`).join('|');
      const normSmall = small.map((e) => `${e.type}:${e.id}:${e.at.toFixed(9)}:${e.correct}`).join('|');
      check('small and large steps emit identical events and timestamps', normLong === normSmall && small.length === 3 && longStep.length === 3, { long: normLong, small: normSmall });

      // Telegraph: locked at 3.0s, warning after rotating away.
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); pp.advance(3.0); })()`);
      await waitFrames(client, 2);
      const locked = await client.evaluate(`(() => { const pp = window.__prismPost; return { snap: pp.getSnapshot(), vis: pp.getVisuals() }; })()`);
      const leadL = locked.snap.inFlight[0];
      check('inside the 0.9s warning window a matching lobe reads as locked', leadL && leadL.locked === true && leadL.warning === false && approx(leadL.timeToGate, 0.8, 0.02), leadL);
      check('locked state shows no warning badge and a calm bay glow', locked.vis.warningBadgeAlpha === 0 && locked.vis.bayGlowTint === 0xbafcf2, { badge: locked.vis.warningBadgeAlpha, tint: locked.vis.bayGlowTint });

      await client.evaluate(`(() => { const pp = window.__prismPost; pp.rotate(); pp.rotate(); })()`);
      await waitFrames(client, 2);
      const warned = await client.evaluate(`(() => { const pp = window.__prismPost; return { snap: pp.getSnapshot(), vis: pp.getVisuals() }; })()`);
      const leadW = warned.snap.inFlight[0];
      check('rotating to a mismatched lobe switches the envelope to warning', leadW && leadW.warning === true && leadW.locked === false && warned.snap.intake === 'rose', leadW);
      check('warning shows the rose exclamation badge and bay glow', warned.vis.warningBadgeAlpha > 0.5 && warned.vis.bayGlowTint === 0xff5d7e, { badge: warned.vis.warningBadgeAlpha, tint: warned.vis.bayGlowTint });
      await shot('desktop-960x600-play-warning');

      const missEvents = await client.evaluate(`(() => { const pp = window.__prismPost; const ev = pp.advance(0.8); return ev.map((e) => ({ type: e.type, correct: e.correct, seals: e.seals, intake: e.intake, at: e.at, id: e.envelope ? e.envelope.id : null })); })()`);
      const miss = missEvents.find((e) => e.type === 'sorted');
      check('late wrong lobe cracks exactly one seal and resets the streak', miss && miss.correct === false && miss.seals === 2 && miss.intake === 'rose' && approx(miss.at, 3.8, 1e-9), missEvents);
      await sleep(160);
      const afterMiss = await client.evaluate(`({ live: window.__prismPost.getOverlay().live, snap: window.__prismPost.getSnapshot() })`);
      check('seal crack is announced with the remaining count', /Seal cracked! 2 left\./.test(afterMiss.live) && afterMiss.snap.seals === 2 && afterMiss.snap.misses === 1, afterMiss.live);
    }

    // -----------------------------------------------------------------------
    section('Three speed tiers, Rainbow x2 at streak 5, prism milestone at 10');
    // -----------------------------------------------------------------------
    let winRunId = null;
    {
      // Perfect run through the 10th delivery.
      const ten = await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); return window.__ppPerfectSummary(pp, 10); })()`);
      const sorted10 = ten.events.filter((e) => e.type === 'sorted');
      check('ten consecutive correct sorts resolve', sorted10.length === 10 && sorted10.every((e) => e.correct === true) && ten.snapshot.streak === 10 && ten.snapshot.bestStreak === 10, { n: sorted10.length, streak: ten.snapshot.streak });
      check('first four sorts score 100 each, no Rainbow yet', sorted10.slice(0, 4).every((e) => e.points === 100 && e.rainbow === false && e.rainbowStarted === false), sorted10.slice(0, 4).map((e) => e.points));
      check('fifth sort switches Rainbow on and doubles to 200', sorted10[4].points === 200 && sorted10[4].rainbow === true && sorted10[4].rainbowStarted === true, sorted10[4]);
      check('sixth to tenth sorts stay at 200 each', sorted10.slice(5).every((e) => e.points === 200 && e.rainbow === true), sorted10.slice(5).map((e) => e.points));
      check('score after ten sorts is 1600', ten.snapshot.score === 1600 && ten.snapshot.rainbowSorts === 6, { score: ten.snapshot.score, rainbowSorts: ten.snapshot.rainbowSorts });
      check(
        'prism milestone fires exactly at streak 10 (rainbow ticks every 5)',
        sorted10[9].isPrismMilestone === true &&
          sorted10[9].milestone === 10 &&
          sorted10.slice(0, 9).every((e) => e.isPrismMilestone === false) &&
          sorted10[4].milestone === 5 &&
          sorted10.slice(0, 9).every((e, i) => e.milestone === (i === 4 ? 5 : 0)),
        sorted10.map((e) => [e.milestone, e.isPrismMilestone]),
      );
      check('tenth sort triggers banner, confetti storm and prism rings', /Rainbow streak ×10!/.test(ten.bannerAtStop) && ten.particlesAtStop > 30, { banner: ten.bannerAtStop, particles: ten.particlesAtStop });
      const sortedEvAt5 = ten.events.filter((e) => e.type === 'sorted')[4];
      check('milestone banner is in English by default', /Rainbow streak ×10!/.test(ten.bannerAtStop), ten.bannerAtStop);
      void sortedEvAt5;
      await sleep(90);
      const liveAfter10 = await client.evaluate(`window.__prismPost.getOverlay().live`);
      check('milestone is announced to screen readers', liveAfter10 === 'Rainbow streak 10!', liveAfter10);

      // Continue the same run to the end of the shift.
      const full = await client.evaluate(`(() => { const pp = window.__prismPost; return window.__ppPerfectSummary(pp, 0); })()`);
      // `ten` stopped right after the 10th sort, so the continuation carries the
      // remaining 28 deliveries plus the single time-up event. Combine both legs
      // for whole-run assertions.
      const allEvents = [...ten.events, ...full.events];
      const sortedAll = allEvents.filter((e) => e.type === 'sorted');
      const tierChanges = allEvents.filter((e) => e.type === 'tierChanged');
      const ended = full.events.filter((e) => e.type === 'ended');
      winRunId = full.state.runId;
      const tiersSeen = Array.from(new Set([...ten.tiersSeen, ...full.tiersSeen]));
      check('perfect shift sorts all 38 envelopes and ends at 90s on time', full.snapshot.ended === true && full.snapshot.endReason === 'time' && approx(full.snapshot.elapsed, 90, 1e-9) && full.snapshot.sorted === 38 && full.snapshot.misses === 0 && full.snapshot.seals === 3, { snap: full.snapshot });
      check('continuation carries the remaining 28 deliveries', full.events.filter((e) => e.type === 'sorted').length === 28 && full.events.filter((e) => e.type === 'sorted').every((e) => e.correct), full.events.filter((e) => e.type === 'sorted').length);
      check('perfect shift final score is 7200 with 34 rainbow sorts', full.snapshot.score === 7200 && full.snapshot.bestStreak === 38 && full.snapshot.rainbowSorts === 34, { score: full.snapshot.score, bestStreak: full.snapshot.bestStreak, rainbowSorts: full.snapshot.rainbowSorts });
      check('all three speed tiers appear during the run', ['calm', 'brisk', 'express'].every((t) => tiersSeen.includes(t)), tiersSeen);
      check('exactly two tier changes: brisk then express', tierChanges.length === 2 && tierChanges[0].tier === 'brisk' && tierChanges[0].previous === 'calm' && tierChanges[1].tier === 'express' && tierChanges[1].previous === 'brisk', tierChanges.map((t) => `${t.previous}->${t.tier}`));
      check('exactly one ended event is emitted and it reports time at 90s', ended.length === 1 && ended[0].reason === 'time' && approx(ended[0].elapsed, 90, 1e-9) && ended[0].sorted === 38 && full.stats.maxEndedPerBatch === 1, ended);
      check('all 38 envelopes are correct', sortedAll.length === 38 && sortedAll.every((e) => e.correct), sortedAll.length);

      // The result is delayed for the final FX, then revealed by flushReveal.
      const pending = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), overlay: pp.getOverlay(), vis: pp.getVisuals(), storedBest: localStorage.getItem('pg:prism-post:best') }; })()`);
      check('app enters result-pending immediately with no controls', pending.state.mode === 'result' && pending.state.pendingReveal === true && pending.state.revealed === false && pending.overlay.buttons.length === 0 && pending.overlay.globe === null, { mode: pending.state.mode, pendingReveal: pending.state.pendingReveal, buttons: pending.overlay.buttons });
      check('timer reaches zero before revealing the result', pending.vis.displayedTime === '0:00', pending.vis);
      check('best score is persisted as soon as the run ends', pending.storedBest && JSON.parse(pending.storedBest).score === 7200 && JSON.parse(pending.storedBest).bestStreak === 38, pending.storedBest);
      const flushed = await client.evaluate(`window.__prismPost.flushReveal()`);
      await sleep(260);
      const resultInfo = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay(), vis: pp.getVisuals() }; })()`);
      check('flushReveal shows the result screen', flushed === true && resultInfo.state.revealed === true && resultInfo.state.mode === 'result');
      check('result screen shows win title and totals', ['Shift complete!', '7,200', 'New best!', 'SORTED', 'BEST STREAK', 'RAINBOW SORTS', '38', '34'].every((s) => resultInfo.texts.includes(s)), resultInfo.texts);
      check('result overlay has Play again + Menu + globe', resultInfo.overlay.buttons.map((b) => `${b.id}:${b.aria}`).join('|') === 'playAgain:Play again|menu:Back to menu' && resultInfo.overlay.globe && resultInfo.overlay.globe.code === 'EN', resultInfo.overlay.buttons);
      await sleep(120);
      const liveRes = await client.evaluate(`window.__prismPost.getOverlay().live`);
      check('win result is announced in natural language', liveRes === '38 envelopes sorted, 0 mistakes, best streak 38, score 7,200. New best score!', liveRes);
      await shot('desktop-960x600-result-en');
    }

    // -----------------------------------------------------------------------
    section('Real-time loop, pause freeze, visibility auto-pause');
    // -----------------------------------------------------------------------
    {
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.menu(); pp.setManual(false); pp.startRun(11); })()`);
      // The first envelope of every run spawns at 0.8s, so wait past that mark.
      await client.waitFor('window.__prismPost.getSnapshot().elapsed > 0.9', { timeout: 35000 });
      await waitFrames(client, 2);
      const rt1 = await client.evaluate(`({ mode: window.__prismPost.getMode(), snap: window.__prismPost.getSnapshot(), vis: window.__prismPost.getVisuals() })`);
      check('real-time loop advances the clock and envelopes', rt1.mode === 'playing' && rt1.snap.elapsed > 0.85 && rt1.snap.elapsed < 3.0 && rt1.snap.inFlight.length >= 1 && rt1.vis.envCount >= 1, { elapsed: rt1.snap.elapsed, env: rt1.vis.envCount, inFlight: rt1.snap.inFlight.length });

      const sound = await client.evaluate('__prismPost.getAudio()');
      check('local music decodes and plays after input', sound.playing && sound.ready >= 2 && sound.position > 0.1 && sound.context === 'running', sound);
      // Pause with P and confirm the clock freezes.
      await pressP(client);
      await waitFrames(client, 2);
      const pausedA = await client.evaluate(`window.__prismPost.getSnapshot().elapsed`);
      await sleep(420);
      const pausedB = await client.evaluate(`window.__prismPost.getSnapshot().elapsed`);
      check('pausing freezes the clock completely', approx(pausedA, pausedB, 1e-9), { pausedA, pausedB });

      check('pause silences music and effects', await client.evaluate('!__prismPost.getAudio().playing && !__prismPost.getAudio().voices'));
      // Resume with P and confirm the clock runs again.
      await pressP(client);
      await client.waitFor(`window.__prismPost.getSnapshot().elapsed > ${pausedB + 0.25}`, { timeout: 25000 });
      const resumed = await client.evaluate(`window.__prismPost.getSnapshot().elapsed`);
      check('resuming restarts the clock', resumed > pausedB + 0.2, { pausedB, resumed });

      // Auto-pause on tab hide.
      await client.evaluate(`(() => {
        window.__origHidden = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
        window.__origVis = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      })()`);
      await sleep(180);
      const auto = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), overlay: pp.getOverlay(), stats: pp.getStats(), texts: pp.getTexts().map((t) => t.text) }; })()`);
      check('tab hide auto-pauses a running shift', auto.state.mode === 'paused' && auto.stats.autoPauses === 1 && auto.overlay.buttons.map((b) => b.id).join(',') === 'resume,restart,menu', { mode: auto.state.mode, auto: auto.stats.autoPauses });
      check('auto-pause shows the pause card and announces it', auto.texts.includes('Paused') && auto.texts.includes('The mail can wait.') && auto.overlay.live === 'Paused.', { texts: auto.texts, live: auto.overlay.live });
      const tHidden = await client.evaluate(`window.__prismPost.getSnapshot().elapsed`);
      await sleep(380);
      const tHidden2 = await client.evaluate(`window.__prismPost.getSnapshot().elapsed`);
      check('auto-paused clock stays frozen while hidden', approx(tHidden, tHidden2, 1e-9), { tHidden, tHidden2 });

      check('backgrounding stops playback', await client.evaluate('!__prismPost.getAudio().playing && !__prismPost.getAudio().voices'));
      // Restore visibility; the game must stay paused until the player resumes.
      await client.evaluate(`(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); })()`);
      await sleep(120);
      const stillPaused = await client.evaluate(`window.__prismPost.getMode()`);
      check('becoming visible again does not auto-resume', stillPaused === 'paused', stillPaused);

      // Resume via real mouse click on the overlay button.
      const overlay = await client.evaluate(`window.__prismPost.getOverlay()`);
      const rb = overlay.buttons.find((b) => b.id === 'resume');
      await clickAt(client, rb.left + rb.width / 2, rb.top + rb.height / 2);
      await client.waitFor(`window.__prismPost.getSnapshot().elapsed > ${tHidden2 + 0.2}`, { timeout: 25000 });
      const afterResume = await client.evaluate(`({ mode: window.__prismPost.getMode(), elapsed: window.__prismPost.getSnapshot().elapsed })`);
      check('resume button restarts real-time play', afterResume.mode === 'playing' && afterResume.elapsed > tHidden2 + 0.15, afterResume);

      // Pause and Restart via real mouse clicks.
      const overlay2 = await client.evaluate(`window.__prismPost.getOverlay()`);
      const pb = overlay2.buttons.find((b) => b.id === 'pause');
      await clickAt(client, pb.left + pb.width / 2, pb.top + pb.height / 2);
      await sleep(220);
      const pauseOverlay = await client.evaluate(`window.__prismPost.getOverlay()`);
      const restartBtn = pauseOverlay.buttons.find((b) => b.id === 'restart');
      const beforeRestart = await client.evaluate(`window.__prismPost.getState().runId`);
      await clickAt(client, restartBtn.left + restartBtn.width / 2, restartBtn.top + restartBtn.height / 2);
      await sleep(150);
      const restarted = await client.evaluate(`(() => { const pp = window.__prismPost; pp.setManual(true); return { state: pp.getState(), stats: pp.getStats() }; })()`);
      check('Restart on the pause card begins a fresh run', restarted.state.mode === 'playing' && restarted.state.runId === beforeRestart + 1 && restarted.state.snapshot.elapsed < 0.3 && restarted.state.snapshot.rotations === 0, { beforeRestart, runId: restarted.state.runId, elapsed: restarted.state.snapshot.elapsed });

      // Visibility change in the menu must not pause anything or announce.
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.menu(); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); })()`);
      await sleep(120);
      const menuHidden = await client.evaluate(`(() => { const pp = window.__prismPost; const out = { mode: pp.getMode(), auto: pp.getStats().autoPauses }; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); return out; })()`);
      check('hidden menu stays in menu without counting an auto-pause', menuHidden.mode === 'menu' && menuHidden.auto === 1, menuHidden);
      await client.evaluate(`window.__prismPost.setManual(true)`);
    }

    // -----------------------------------------------------------------------
    section('Win/lose outcomes and three restarts without duplicate events');
    // -----------------------------------------------------------------------
    {
      // Start from the menu; run 1 = three missed deliveries crack all three seals.
      const startStats = await client.evaluate(`(() => { const pp = window.__prismPost; pp.startRun(42); return { runId: pp.getState().runId, stats: pp.getStats() }; })()`);
      const r1 = startStats.runId;
      const idle = await client.evaluate(`window.__ppForceMisses(window.__prismPost, 3)`);
      const endedEvents = idle.events.filter((e) => e.type === 'ended');
      const sortEvents = idle.events.filter((e) => e.type === 'sorted');
      const warmUps = sortEvents.filter((e) => e.correct === true);
      const missedSorts = sortEvents.filter((e) => e.correct === false);
      check(
        'missing three deliveries cracks three seals and ends the shift early',
        // The helper rotates away from every incoming colour (including the warm-up),
        // so all three arrivals miss: 0 sorted, 0 points, three cracked seals.
        idle.state.mode === 'result' &&
          idle.snapshot.ended === true &&
          idle.snapshot.endReason === 'seals' &&
          idle.snapshot.seals === 0 &&
          idle.snapshot.misses === 3 &&
          idle.snapshot.sorted === 0 &&
          idle.snapshot.score === 0 &&
          warmUps.length === 0 &&
          missedSorts.length === 3 &&
          missedSorts.every((e, i) => e.seals === 3 - i - 1) &&
          approx(idle.snapshot.elapsed, missedSorts[2].at, 1e-9) &&
          idle.snapshot.elapsed < 90,
        { snap: idle.snapshot, misses: missedSorts },
      );
      const finalHud = await client.evaluate('window.__prismPost.getVisuals()');
      check('last seal cracks and warning clears before the results', finalHud.displayedSeals === 0 && finalHud.warningBadgeAlpha === 0, finalHud);
      check('seal loss emits exactly one ended event (reason seals)', endedEvents.length === 1 && endedEvents[0].reason === 'seals' && approx(endedEvents[0].elapsed, idle.snapshot.elapsed, 1e-9) && endedEvents[0].seals === 0 && idle.stats.endedByRun[r1] === 1 && idle.stats.maxEndedPerBatch === 1, endedEvents);
      await client.evaluate(`window.__prismPost.flushReveal()`);
      await sleep(260);
      const loseUI = await client.evaluate(`(() => { const pp = window.__prismPost; return { texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay(), result: pp.getState().result, best: pp.getBest(), storedBest: localStorage.getItem('pg:prism-post:best') }; })()`);
      check('loss screen explains the early close', loseUI.texts.includes('Out of seals!') && loseUI.texts.includes('Three cracked seals closed the post office early.') && loseUI.result.reason === 'seals' && loseUI.result.newBest === false && loseUI.result.score === 0 && loseUI.result.sorted === 0 && loseUI.result.misses === 3, { texts: loseUI.texts, result: loseUI.result });
      check('a zero-point loss never overwrites the best score', loseUI.best && loseUI.best.score === 7200 && JSON.parse(loseUI.storedBest).score === 7200, loseUI.best);
      await sleep(100);
      const loseLive = await client.evaluate(`window.__prismPost.getOverlay().live`);
      check('loss result is announced with plural mistakes', loseLive === '0 envelopes sorted, 3 mistakes, best streak 0, score 0.', loseLive);
      await shot('desktop-960x600-result-seals-en');

      // Run 2: Play again, then pause + restart before it ends.
      const playAgainBtn = loseUI.overlay.buttons.find((b) => b.id === 'playAgain');
      await clickAt(client, playAgainBtn.left + playAgainBtn.width / 2, playAgainBtn.top + playAgainBtn.height / 2);
      await sleep(120);
      const r2 = await client.evaluate(`window.__prismPost.getState().runId`);
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.advance(2.2); return true; })()`);
      const pauseBtn2 = await client.evaluate(`window.__prismPost.getOverlay().buttons.find((b) => b.id === 'pause')`);
      await clickAt(client, pauseBtn2.left + pauseBtn2.width / 2, pauseBtn2.top + pauseBtn2.height / 2);
      await sleep(220);
      const pauseOverlay2 = await client.evaluate(`window.__prismPost.getOverlay()`);
      const restart2 = pauseOverlay2.buttons.find((b) => b.id === 'restart');
      await clickAt(client, restart2.left + restart2.width / 2, restart2.top + restart2.height / 2);
      await sleep(150);
      const afterR2 = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), stats: pp.getStats() }; })()`);
      const r3 = afterR2.state.runId;
      check('Play again + Restart create new runs (2 -> 3)', r2 === r1 + 1 && r3 === r2 + 1 && afterR2.state.mode === 'playing' && afterR2.state.snapshot.elapsed === 0, { r1, r2, r3, elapsed: afterR2.state.snapshot.elapsed });
      check('restarting cancels the old run: no ended event for run 2', afterR2.stats.endedByRun[r2] === undefined && afterR2.stats.endedEvents === 2 && afterR2.state.snapshot.seals === 3, afterR2.stats);
      const r3Schedule = await client.evaluate(`window.__prismPost.getSchedule().map((e) => ({ id: e.id, arriveAt: e.arriveAt, spawnAt: e.spawnAt }))`);
      const r3ev = await client.evaluate(`(() => { const pp = window.__prismPost; const ev = pp.advance(6.0); return { events: ev.map((e) => ({ type: e.type, at: e.at, id: e.envelope ? e.envelope.id : null, correct: e.correct })), snap: pp.getSnapshot() }; })()`);
      const r3Arrivals = r3ev.events.filter((e) => e.type === 'sorted');
      const r3ScheduleIds = new Set(r3Schedule.map((e) => e.id));
      const r3Schedule0 = r3Schedule[0];
      check(
        'new run uses only its own schedule (no stale events)',
        // Random seed: envelope count varies (36-41) and the warm-up always sorts.
        r3Schedule.length >= 30 &&
          r3Schedule.every((e, i) => e.id === i) &&
          r3ev.events.length >= 2 &&
          r3ev.events.every((e) => e.at >= 0 && e.at <= 6.0 + 1e-9 && (e.id === null || r3ScheduleIds.has(e.id))) &&
          r3ev.events[0].type === 'spawn' &&
          r3ev.events[0].id === r3Schedule0.id &&
          r3ev.events[0].at === r3Schedule0.spawnAt &&
          r3Arrivals.length === 1 &&
          r3Arrivals[0].id === 0 &&
          r3Arrivals[0].correct === true &&
          r3Arrivals[0].at === r3Schedule0.arriveAt &&
          r3ev.snap.misses === 0 &&
          r3ev.snap.sorted === 1 &&
          r3ev.snap.score === 100,
        { events: r3ev.events.slice(0, 8), snap: r3ev.snap, n: r3Schedule.length },
      );

      // Finish run 3 by seals, then restart twice more from paused run 4/5 and finish run 6.
      await client.evaluate(`(() => { const pp = window.__prismPost; window.__ppForceMisses(pp, 3); pp.flushReveal(); return true; })()`);
      await sleep(120);
      const r3end = await client.evaluate(`(() => { const pp = window.__prismPost; const st = pp.getStats(); const res = pp.getOverlay(); return { stats: st, buttons: res.buttons }; })()`);
      check('run 3 ends exactly once by seals', r3end.stats.endedByRun[r3] === 1 && r3end.stats.endedEvents === 3, { endedByRun: r3end.stats.endedByRun, endedEvents: r3end.stats.endedEvents });

      const againBtn3 = r3end.buttons.find((b) => b.id === 'playAgain');
      await clickAt(client, againBtn3.left + againBtn3.width / 2, againBtn3.top + againBtn3.height / 2);
      await sleep(100);
      const r4 = await client.evaluate(`window.__prismPost.getState().runId`);
      await client.evaluate(`window.__prismPost.pause()`);
      await sleep(200);
      const pause3 = await client.evaluate(`window.__prismPost.getOverlay()`);
      const restart3 = pause3.buttons.find((b) => b.id === 'restart');
      await clickAt(client, restart3.left + restart3.width / 2, restart3.top + restart3.height / 2);
      await sleep(120);
      const r5 = await client.evaluate(`window.__prismPost.getState().runId`);
      // Third restart: pause run 5, then restart.
      await client.evaluate(`window.__prismPost.pause()`);
      await sleep(200);
      const pause4 = await client.evaluate(`window.__prismPost.getOverlay()`);
      const restart4 = pause4.buttons.find((b) => b.id === 'restart');
      await clickAt(client, restart4.left + restart4.width / 2, restart4.top + restart4.height / 2);
      await sleep(120);
      const r6state = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), stats: pp.getStats() }; })()`);
      const r6 = r6state.state.runId;
      check('three restarts in a row advance run ids (4, 5, 6) and reset progress', r4 === r3 + 1 && r5 === r4 + 1 && r6 === r5 + 1 && r6state.state.mode === 'playing' && r6state.state.snapshot.elapsed === 0 && r6state.state.snapshot.rotations === 0, { r4, r5, r6, elapsed: r6state.state.snapshot.elapsed });
      check('abandoned paused runs 4 and 5 never emit ended events', r6state.stats.endedByRun[r4] === undefined && r6state.stats.endedByRun[r5] === undefined && r6state.stats.endedEvents === 3, r6state.stats.endedByRun);

      // Run 6: two missed deliveries, aim away from the third, then ONE huge step
      // that spans the final miss and runs well past the end of the shift.
      const r6end = await client.evaluate(`(() => {
        const pp = window.__prismPost;
        const first = window.__ppForceMisses(pp, 2);
        const before = pp.getSnapshot();
        const next = pp.getSchedule().find((e) => e.arriveAt > before.elapsed + 1e-9);
        if (next.color === before.intake) pp.rotate();
        const aimed = pp.getSnapshot();
        const ev = pp.advance(30);
        const ended = ev.filter((e) => e.type === 'ended');
        const sortedEvents = ev.filter((e) => e.type === 'sorted');
        const after = pp.advance(5);
        pp.flushReveal();
        return {
          firstEnded: first.events.filter((e) => e.type === 'ended').length,
          before: { seals: before.seals, misses: before.misses, sorted: before.sorted, score: before.score, elapsed: before.elapsed },
          aimed: { intake: aimed.intake, rotations: aimed.rotations },
          next: { id: next.id, color: next.color, arriveAt: next.arriveAt },
          ended: ended.map((e) => ({ reason: e.reason, at: e.elapsed, seals: e.seals, scored: e.score })),
          sortedEvents: sortedEvents.map((e) => ({ correct: e.correct, at: e.at, seals: e.seals, id: e.envelope ? e.envelope.id : null })),
          afterCount: after.length,
          snap: pp.getSnapshot(),
          stats: pp.getStats(),
          state: pp.getState(),
        };
      })()`);
      check(
        'run 6 emits a single ended event even when stepped far past the end',
        r6end.firstEnded === 0 &&
          r6end.before.seals === 1 &&
          r6end.before.misses === 2 &&
          r6end.before.sorted === 0 &&
          r6end.before.score === 0 &&
          r6end.aimed.intake !== r6end.next.color &&
          r6end.ended.length === 1 &&
          r6end.ended[0].reason === 'seals' &&
          r6end.ended[0].seals === 0 &&
          r6end.ended[0].scored === 0 &&
          approx(r6end.ended[0].at, r6end.next.arriveAt, 1e-9) &&
          r6end.ended[0].at < r6end.before.elapsed + 30 &&
          approx(r6end.snap.elapsed, r6end.ended[0].at, 1e-9) &&
          r6end.sortedEvents.length === 1 &&
          r6end.sortedEvents[0].correct === false &&
          r6end.sortedEvents[0].id === r6end.next.id &&
          approx(r6end.sortedEvents[0].at, r6end.next.arriveAt, 1e-9) &&
          r6end.afterCount === 0 &&
          r6end.stats.endedByRun[r6] === 1 &&
          r6end.stats.endedEvents === 4 &&
          r6end.stats.maxEndedPerBatch === 1 &&
          r6end.state.mode === 'result',
        { ended: r6end.ended, before: r6end.before, next: r6end.next, sorted: r6end.sortedEvents, stats: r6end.stats, snap: r6end.snap },
      );
      const endedRuns = Object.keys(r6end.stats.endedByRun).sort();
      // Only the seed-42 win (earlier section), run 1, run 3 and run 6 ever ended;
      // runs 2, 4 and 5 were abandoned by Play again / Restart and must stay silent.
      const expectedEnded = [winRunId, r1, r3, r6].map(String).sort();
      check('every ended run recorded exactly once', JSON.stringify(endedRuns) === JSON.stringify(expectedEnded) && endedRuns.every((k) => r6end.stats.endedByRun[k] === 1), { endedRuns, expectedEnded, winRunId });
    }

    // -----------------------------------------------------------------------
    section('Localization during play/pause/result, persistence and reload');
    // -----------------------------------------------------------------------
    {
      // Back to the menu via the result Menu button.
      const overlay = await client.evaluate(`window.__prismPost.getOverlay()`);
      const menuBtn = overlay.buttons.find((b) => b.id === 'menu');
      await clickAt(client, menuBtn.left + menuBtn.width / 2, menuBtn.top + menuBtn.height / 2);
      await sleep(320);
      const menuState = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }; })()`);
      check('Menu button returns to the menu and keeps the best score', menuState.state.mode === 'menu' && menuState.state.best && menuState.state.best.score === 7200 && menuState.texts.includes('Best: 7,200'), { mode: menuState.state.mode, best: menuState.state.best });

      // Switch to Russian via real clicks on the globe popover.
      const globe = menuState.overlay.globe;
      await clickAt(client, globe.left + globe.width / 2, globe.top + globe.height / 2);
      await sleep(160);
      const ruOpt = await client.evaluate(`(() => { const el = document.querySelector('.pp-lang-opt[data-locale="ru"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await clickAt(client, ruOpt.x, ruOpt.y);
      await sleep(340);
      const ruMenu = await client.evaluate(`(() => { const pp = window.__prismPost; return { locale: pp.getLocale(), lang: document.documentElement.lang, texts: pp.getTexts().map((t) => t.text), help: pp.getOverlay().help, stored: localStorage.getItem('pg:prism-post:locale') }; })()`);
      check('menu switches to Russian and persists locale', ruMenu.locale === 'ru' && ruMenu.lang === 'ru' && ruMenu.stored === 'ru' && ruMenu.texts.includes('Начать сортировку') && ruMenu.texts.includes('Рекорд: 7 200'), ruMenu);
      check('Russian help line uses formal address', /Сортируйте/.test(ruMenu.help), ruMenu.help);

      // Space starts a run from the Russian menu...
      await pressSpace(client);
      await sleep(160);
      const spaceStarted = await client.evaluate(`(() => { const pp = window.__prismPost; const s = pp.getState(); return { mode: s.mode, runId: s.runId, locale: s.locale, elapsed: s.snapshot.elapsed, total: pp.getSchedule().length }; })()`);
      check('Space starts a run from the Russian menu', spaceStarted.mode === 'playing' && spaceStarted.locale === 'ru' && spaceStarted.elapsed === 0, spaceStarted);
      // ...then restart on the deterministic seed 42 so the rest of the localized
      // assertions (38 deliveries, 7 200 = existing best, no "new best") hold.
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.menu(); pp.startRun(42); window.__ppPerfectUntil(pp, 10); return true; })()`);
      await sleep(240);
      const startedRu = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), live: pp.getOverlay().live }; })()`);
      const runId = startedRu.state.runId;
      const beforePause = startedRu.state.snapshot;
      check('run plays in Russian with localized HUD', startedRu.state.locale === 'ru' && ['СЧЁТ', 'Рекорд: 7 200', 'Серия 3', 'Спокойный'].every((s) => startedRu.texts.includes(s)), startedRu.texts);
      check('run reached 10s with 3 clean deliveries', beforePause.sorted === 3 && beforePause.score === 300 && beforePause.streak === 3 && approx(beforePause.elapsed, 10, 0.2), beforePause);

      // Pause via the real pause button.
      const pauseBtn = await client.evaluate(`window.__prismPost.getOverlay().buttons.find((b) => b.id === 'pause')`);
      await clickAt(client, pauseBtn.left + pauseBtn.width / 2, pauseBtn.top + pauseBtn.height / 2);
      await sleep(300);
      const pausedRu = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }; })()`);
      check('pause card is fully Russian', pausedRu.state.mode === 'paused' && ['Пауза', 'Почта подождёт.', 'Продолжить', 'Заново', 'В меню', 'P или Esc — продолжить'].every((s) => pausedRu.texts.includes(s)), pausedRu.texts);
      check('Russian pause status uses short seconds', pausedRu.texts.some((s) => /^Счёт 300 · осталось 1:20$/.test(s)), pausedRu.texts);
      check('pause buttons carry Russian aria labels', pausedRu.overlay.buttons.map((b) => `${b.id}:${b.aria}`).join('|') === 'resume:Продолжить|restart:Начать заново|menu:Вернуться в меню', pausedRu.overlay.buttons);
      await shot('desktop-960x600-pause-ru');

      // Switch to English while paused (globe popover).
      const pglobe = pausedRu.overlay.globe;
      await clickAt(client, pglobe.left + pglobe.width / 2, pglobe.top + pglobe.height / 2);
      await sleep(160);
      const popRect = await client.evaluate(`(() => { const r = document.getElementById('pp-lang-pop').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
      check('popover fits the desktop viewport', popRect.x >= 0 && popRect.y >= 0 && popRect.x + popRect.w <= 960 && popRect.y + popRect.h <= 600, popRect);
      const enOpt = await client.evaluate(`(() => { const el = document.querySelector('.pp-lang-opt[data-locale="en"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await clickAt(client, enOpt.x, enOpt.y);
      await sleep(340);
      const pausedEn = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay(), lang: document.documentElement.lang, stored: localStorage.getItem('pg:prism-post:locale') }; })()`);
      check('switching to English while paused keeps the run intact', pausedEn.state.locale === 'en' && pausedEn.state.mode === 'paused' && pausedEn.state.runId === runId && pausedEn.state.snapshot.elapsed === beforePause.elapsed && pausedEn.state.snapshot.score === 300 && pausedEn.state.snapshot.rotations === beforePause.rotations && pausedEn.state.snapshot.seed === beforePause.seed, { snap: pausedEn.state.snapshot });
      check('pause card re-renders in English with localized aria', ['Paused', 'The mail can wait.', 'Resume', 'Restart', 'Menu'].every((s) => pausedEn.texts.includes(s)) && pausedEn.overlay.buttons.map((b) => b.aria).join('|') === 'Resume|Restart run|Back to menu' && pausedEn.lang === 'en' && pausedEn.stored === 'en', pausedEn.texts);
      check('paused status line is localized in English', pausedEn.texts.some((s) => /^Score 300 · 1:20 left$/.test(s)), pausedEn.texts);

      // Resume via the button and finish the run.
      const rb = pausedEn.overlay.buttons.find((b) => b.id === 'resume');
      await clickAt(client, rb.left + rb.width / 2, rb.top + rb.height / 2);
      await sleep(200);
      const resumedRun = await client.evaluate(`(() => { const pp = window.__prismPost; const mode = pp.getMode(); window.__ppPerfectUntil(pp, 95); pp.flushReveal(); return { mode, state: pp.getState() }; })()`);
      check('resumed run finishes as a win with equal score to the stored best', resumedRun.mode === 'playing' && resumedRun.state.mode === 'result' && resumedRun.state.result.reason === 'time' && resumedRun.state.result.score === 7200 && resumedRun.state.result.newBest === false && resumedRun.state.result.best.score === 7200, resumedRun.state.result);
      await sleep(200);
      const resEn = await client.evaluate(`(() => { const pp = window.__prismPost; return { texts: pp.getTexts().map((t) => t.text), live: pp.getOverlay().live, globe: pp.getOverlay().globe }; })()`);
      check('result shows the existing best without a false "New best"', resEn.texts.includes('Shift complete!') && resEn.texts.includes('Best: 7,200') && !resEn.texts.includes('New best!'), resEn.texts);
      check('result announcement matches the saved best', resEn.live === '38 envelopes sorted, 0 mistakes, best streak 38, score 7,200.', resEn.live);

      // Switch language on the result screen to Russian.
      const rglobe = resEn.globe;
      await clickAt(client, rglobe.left + rglobe.width / 2, rglobe.top + rglobe.height / 2);
      await sleep(160);
      const ruOpt2 = await client.evaluate(`(() => { const el = document.querySelector('.pp-lang-opt[data-locale="ru"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await clickAt(client, ruOpt2.x, ruOpt2.y);
      await sleep(300);
      const resRu = await client.evaluate(`(() => { const pp = window.__prismPost; return { locale: pp.getLocale(), lang: document.documentElement.lang, texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }; })()`);
      check('result screen switches to Russian', resRu.locale === 'ru' && resRu.lang === 'ru' && ['Смена закрыта!', 'Девяносто секунд — всё разобрано и проштамповано.', 'СЧЁТ', '7 200', 'Рекорд: 7 200', 'РАЗОБРАНО', '38', 'ЛУЧШАЯ СЕРИЯ', 'РАДУЖНЫХ', '34', 'Ещё раз', 'В меню', 'Пробел — начать заново'].every((s) => resRu.texts.includes(s)), resRu.texts);
      check('Russian result aria labels localized', resRu.overlay.buttons.map((b) => b.aria).join('|') === 'Сыграть ещё раз|Вернуться в меню', resRu.overlay.buttons);
      const liveRu = resRu.overlay.live;
      check('Russian result announcement uses plural agreement', liveRu === 'Разобрано: 38 конвертов, 0 ошибок, лучшая серия 38, счёт 7 200.', liveRu);
      await shot('desktop-960x600-result-ru');

      // Reload: locale (ru) and best score persist.
      await navigate(client, `${server.baseUrl}/index.html?reload=1`);
      await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
      await sleep(380);
      const reloaded = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay(), lang: document.documentElement.lang, storedLocale: localStorage.getItem('pg:prism-post:locale'), storedBest: localStorage.getItem('pg:prism-post:best') }; })()`);
      check('reload keeps Russian locale', reloaded.state.locale === 'ru' && reloaded.lang === 'ru' && reloaded.storedLocale === 'ru' && reloaded.texts.includes('Начать сортировку'), { locale: reloaded.state.locale, lang: reloaded.lang });
      check('reload keeps the best score', reloaded.state.best && reloaded.state.best.score === 7200 && reloaded.texts.includes('Рекорд: 7 200'), { best: reloaded.state.best, texts: reloaded.texts });
      check('globe and play controls speak Russian after reload', reloaded.overlay.globe.code === 'RU' && reloaded.overlay.buttons[0].aria === 'Начать сортировку', { globe: reloaded.overlay.globe, btn: reloaded.overlay.buttons[0] });
      await shot('desktop-960x600-menu-ru-reloaded');
    }

    // -----------------------------------------------------------------------
    section('Unavailable storage: boot and play without throwing');
    // -----------------------------------------------------------------------
    {
      const scriptId = await client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          (function () {
            const fail = function () { throw new DOMException('Storage disabled for test', 'SecurityError'); };
            try { Object.defineProperty(Storage.prototype, 'getItem', { configurable: true, value: fail }); } catch (e) {}
            try { Object.defineProperty(Storage.prototype, 'setItem', { configurable: true, value: fail }); } catch (e) {}
            try { Object.defineProperty(window, 'localStorage', { configurable: true, get: fail }); } catch (e) {}
          })();
        `,
      });
      await navigate(client, `${server.baseUrl}/index.html?nostorage=1`);
      await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
      await sleep(380);
      await injectHelpers(client);
      const noStore = await client.evaluate(`(() => { const pp = window.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay(), lang: document.documentElement.lang, storageThrows: (() => { try { localStorage.getItem('x'); return false; } catch (e) { return true; } })() }; })()`);
      check('boots normally when storage throws', noStore.state.mode === 'menu' && noStore.state.locale === 'en' && noStore.state.best === null && noStore.storageThrows === true && noStore.texts.includes('Start sorting'), noStore);
      await clickOverlayControl(client, '[data-difficulty=easy]');
      await clickOverlayControl(client, '[data-sound=music]');
      check('speed and sound work without storage', await client.evaluate(
        "__prismPost.getDifficulty() === 'easy' && !__prismPost.getAudio().music"));
      // Language switch still works in memory.
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.setLocale('ru'); pp.setManual(true); pp.startRun(7); window.__ppPerfectUntil(pp, 5); return true; })()`);
      await sleep(200);
      const noStorePlay = await client.evaluate(`(() => { const pp = window.__prismPost; return { locale: pp.getLocale(), state: pp.getState(), texts: pp.getTexts().map((t) => t.text) }; })()`);
      check('language switch and play work without storage (in-memory)', noStorePlay.locale === 'ru' && noStorePlay.state.mode === 'playing' && noStorePlay.state.snapshot.sorted === 1 && noStorePlay.state.snapshot.score === 100, { snap: noStorePlay.state.snapshot, locale: noStorePlay.locale });
      // Run to a result: saving the best fails silently.
      const noStoreResult = await client.evaluate(`(() => { const pp = window.__prismPost; window.__ppPerfectUntil(pp, 95); pp.flushReveal(); return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text) }; })()`);
      check('finishing a run with storage unavailable still shows the result', noStoreResult.state.mode === 'result' && noStoreResult.state.revealed === true && noStoreResult.state.result.newBest === true && noStoreResult.state.result.score > 0 && noStoreResult.texts.includes('Смена закрыта!'), { result: noStoreResult.state.result, texts: noStoreResult.texts });
      await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId.identifier });
    }

    // -----------------------------------------------------------------------
    section('Iframe embeds at desktop, 360x640 and 640x360 (English + Russian)');
    // -----------------------------------------------------------------------
    const viewports = [
      { w: 960, h: 600, tag: 'desktop-960x600', mode: 'landscape', mobile: false },
      { w: 360, h: 640, tag: 'mobile-360x640', mode: 'portrait', mobile: true },
      { w: 640, h: 360, tag: 'mobile-640x360', mode: 'landscape', mobile: true },
    ];
    for (const vp of viewports) {
      await setViewport(client, vp.w, vp.h, { dpr: 1, mobile: vp.mobile });
      await navigate(client, `${server.baseUrl}/index.html?prep=1`);
      await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 15000 });
      await client.evaluate(`localStorage.clear()`);
      await navigate(client, server.iframeUrl(vp.w, vp.h, './index.html', '?embed=1'));
      await client.waitFor(
        `(() => { const f = document.getElementById('game'); try { return !!(f && f.contentWindow && f.contentWindow.__prismPost && f.contentWindow.__prismPost.isReady()); } catch (e) { return false; } })()`,
        { timeout: 20000 },
      );
      await sleep(420);
      await injectFrameHelpers(client);

      const base = await evalInFrame(
        client,
        `(() => {
          const pp = W.__prismPost;
          const frameEl = W.frameElement;
          const fr = frameEl.getBoundingClientRect();
          return {
            frame: { x: fr.left, y: fr.top, w: fr.width, h: fr.height },
            layout: pp.getLayout(),
            canvas: pp.getCanvas(),
            state: pp.getState(),
            overlay: pp.getOverlay(),
            texts: pp.getTexts().map((t) => t.text),
            artwork: pp.getVisuals().artwork,
            innerW: W.innerWidth,
            innerH: W.innerHeight,
            bodyOverflow: D.documentElement.scrollWidth <= W.innerWidth + 1 && D.documentElement.scrollHeight <= W.innerHeight + 1,
          };
        })()`,
      );
      check(`${vp.tag}: iframe fills the viewport and game boots`, base.frame.x === 0 && base.frame.y === 0 && approx(base.frame.w, vp.w, 0.5) && approx(base.frame.h, vp.h, 0.5) && base.state.mode === 'menu' && base.innerW === vp.w && base.innerH === vp.h, base.frame);
      check(`${vp.tag}: layout mode is ${vp.mode} at scale ${vp.w / (vp.mode === 'portrait' ? 360 : 640)}`, base.layout.mode === vp.mode && approx(base.layout.s, vp.w / (vp.mode === 'portrait' ? 360 : 640), 1e-6) && base.canvas.cssW === vp.w && base.canvas.cssH === vp.h && base.canvas.width === vp.w && base.canvas.height === vp.h, base.layout);
      check(`${vp.tag}: no page overflow inside the iframe`, base.bodyOverflow === true);
      const art = base.artwork;
      const tall = vp.h > vp.w;
      check(`${vp.tag}: courier and matching city painting load`,
        art?.courierLoaded && art.city === (tall ? 'cityTall' : 'cityWide'), art);
      check(`${vp.tag}: city fills the frame without stretching`,
        art && art.width >= base.layout.lw - 0.01 && art.height >= base.layout.lh - 0.01 &&
        approx(art.width / art.height, tall ? 941 / 1672 : 1672 / 941, 0.001), art);
      await shot(`${vp.tag}-menu-en`);

      // Target sizes in menu + popover.
      {
        const rects = await domControlRects(client, true);
        const problems = [];
        checkTargets(`${vp.tag} menu`, rects, vp.w, vp.h, problems);
        check(`${vp.tag}: menu controls are >=44 CSS px and inside the viewport`, problems.length === 0, problems.join('; '));
        const globeRect = await evalInFrame(client, `pp.getOverlay().globe`);
        await clickAt(client, globeRect.left + globeRect.width / 2, globeRect.top + globeRect.height / 2);
        await sleep(180);
        const popRects = await domControlRects(client, true);
        const popBox = await evalInFrame(client, `(() => { const r = D.getElementById('pp-lang-pop').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, open: !D.getElementById('pp-lang-pop').hidden }; })()`);
        const p2 = [];
        checkTargets(`${vp.tag} popover`, popRects, vp.w, vp.h, p2);
        check(`${vp.tag}: language popover options are >=44 CSS px and fully visible`, popBox.open && p2.length === 0 && popBox.x >= 0 && popBox.y >= 0 && popBox.x + popBox.w <= vp.w && popBox.y + popBox.h <= vp.h, { popBox, problems: p2 });
        await shot(`${vp.tag}-menu-langpopover`);
        // Close it by clicking the globe again.
        await clickAt(client, globeRect.left + globeRect.width / 2, globeRect.top + globeRect.height / 2);
        await sleep(140);
      }

      // Start a run with real mouse click on the Play button inside the iframe.
      const playBtn = await evalInFrame(client, `pp.getOverlay().buttons.find((b) => b.id === 'play')`);
      await clickAt(client, playBtn.left + playBtn.width / 2, playBtn.top + playBtn.height / 2);
      await sleep(200);
      const started = await evalInFrame(client, `(() => { const pp = W.__prismPost; pp.setManual(true); return { state: pp.getState(), total: pp.getSchedule().length }; })()`);
      check(`${vp.tag}: Play button inside iframe starts a run`, started.state.mode === 'playing' && started.state.runId === 1 && started.total >= 30, { mode: started.state.mode, runId: started.state.runId, total: started.total });
      // A run's delivery count depends on the random seed; a flawless shift scores
      // 100 for each of the first four deliveries and 200 (Rainbow) for the rest.
      const total = started.total;
      const expectedScore = total >= 4 ? 400 + (total - 4) * 200 : total * 100;
      const expectedRainbow = Math.max(0, total - 4);

      // Play to 28s (rainbow active) for HUD checks in English.
      await evalInFrame(client, `(() => { W.__ppPerfectUntil(pp, 28); return true; })()`);
      await sleep(260);
      const hudEn = await evalInFrame(client, `(() => ({ overlaps: W.__ppHudOverlaps(pp.getHudBounds()), bounds: pp.getHudBounds(), snap: pp.getSnapshot(), vis: pp.getVisuals() }))()`);
      check(`${vp.tag}: HUD blocks do not overlap in English at 28s (rainbow)`, hudEn.overlaps.length === 0, hudEn.overlaps);
      check(`${vp.tag}: rainbow state is active at 28s`, hudEn.snap.rainbow === true && hudEn.snap.streak >= 5 && hudEn.vis.rainbowHaloAlpha > 0, { streak: hudEn.snap.streak, halo: hudEn.vis.rainbowHaloAlpha });
      await shot(`${vp.tag}-play-rainbow-en`);

      // Same HUD in Russian.
      await evalInFrame(client, `(() => { pp.setLocale('ru'); return true; })()`);
      await sleep(260);
      const hudRu = await evalInFrame(client, `(() => ({ overlaps: W.__ppHudOverlaps(pp.getHudBounds()), bounds: pp.getHudBounds(), snap: pp.getSnapshot(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }))()`);
      check(`${vp.tag}: HUD blocks do not overlap in Russian`, hudRu.overlaps.length === 0, hudRu.overlaps);
      check(`${vp.tag}: Russian HUD labels render (СЧЁТ, Радуга ×2, Бодрый)`, hudRu.texts.includes('СЧЁТ') && hudRu.texts.some((s) => /Радуга ×2 · \d+/.test(s)) && hudRu.texts.includes('Бодрый'), hudRu.texts);
      await shot(`${vp.tag}-play-rainbow-ru`);

      // Pause button in playing state: size + real click, pause overlay checks.
      {
        const pauseBtn = await evalInFrame(client, `pp.getOverlay().buttons.find((b) => b.id === 'pause')`);
        check(`${vp.tag}: pause button is >=44 CSS px`, pauseBtn.width >= 44 && pauseBtn.height >= 44, pauseBtn);
        await clickAt(client, pauseBtn.left + pauseBtn.width / 2, pauseBtn.top + pauseBtn.height / 2);
        await sleep(300);
        const paused = await evalInFrame(client, `(() => { const pp = W.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }; })()`);
        check(`${vp.tag}: pause overlay opens in Russian at 28s`, paused.state.mode === 'paused' && paused.texts.includes('Пауза') && paused.texts.includes('Продолжить') && paused.overlay.buttons.map((b) => b.id).join(',') === 'resume,restart,menu', paused.overlay.buttons);
        const rects = await domControlRects(client, true);
        const problems = [];
        checkTargets(`${vp.tag} pause`, rects, vp.w, vp.h, problems);
        check(`${vp.tag}: pause controls are >=44 CSS px and inside the viewport`, problems.length === 0, problems.join('; '));
        await shot(`${vp.tag}-pause-ru`);
        const resumeBtn = paused.overlay.buttons.find((b) => b.id === 'resume');
        await clickAt(client, resumeBtn.left + resumeBtn.width / 2, resumeBtn.top + resumeBtn.height / 2);
        await sleep(160);
        const modeAfter = await evalInFrame(client, `pp.getMode()`);
        check(`${vp.tag}: resume returns to playing`, modeAfter === 'playing', modeAfter);
      }

      // Finish the run and capture the result screen.
      await evalInFrame(client, `(() => { W.__ppPerfectUntil(pp, 95); pp.flushReveal(); pp.setLocale('en'); return true; })()`);
      await sleep(420);
      const result = await evalInFrame(client, `(() => { const pp = W.__prismPost; return { state: pp.getState(), texts: pp.getTexts().map((t) => t.text), overlay: pp.getOverlay() }; })()`);
      check(
        `${vp.tag}: win result screen renders in iframe`,
        result.state.mode === 'result' &&
          result.state.revealed === true &&
          result.state.result.reason === 'time' &&
          result.state.result.score === expectedScore &&
          result.state.result.sorted === total &&
          result.state.result.bestStreak === total &&
          result.state.result.rainbowSorts === expectedRainbow &&
          result.state.result.newBest === true &&
          result.texts.includes('Shift complete!') &&
          result.texts.includes(expectedScore.toLocaleString('en-US')) &&
          result.texts.includes('New best!'),
        { texts: result.texts, result: result.state.result, total, expectedScore },
      );
      {
        const rects = await domControlRects(client, true);
        const problems = [];
        checkTargets(`${vp.tag} result`, rects, vp.w, vp.h, problems);
        check(`${vp.tag}: result controls are >=44 CSS px and inside the viewport`, problems.length === 0, problems.join('; '));
      }
      await shot(`${vp.tag}-result-en`);
    }

    // -----------------------------------------------------------------------
    section('Mobile DPR 2 (720x1280 backing for 360x640 CSS) and Canvas fallback');
    // -----------------------------------------------------------------------
    {
      await setViewport(client, 360, 640, { dpr: 2, mobile: true });
      await navigate(client, `${server.baseUrl}/index.html?dpr=2`);
      await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
      await sleep(420);
      await injectHelpers(client);
      const hi = await client.evaluate(`(() => { const pp = window.__prismPost; pp.setManual(true); pp.startRun(42); window.__ppPerfectUntil(pp, 28); const b = pp.getHudBounds(); return { layout: pp.getLayout(), canvas: pp.getCanvas(), overlaps: window.__ppHudOverlaps(b), snap: pp.getSnapshot() }; })()`);
      check('DPR 2: canvas backing store is 720x1280 while CSS stays 360x640', hi.layout.dpr === 2 && hi.layout.backingW === 720 && hi.layout.backingH === 1280 && hi.canvas.width === 720 && hi.canvas.height === 1280 && hi.canvas.cssW === 360 && hi.canvas.cssH === 640, { layout: hi.layout, canvas: hi.canvas });
      check('DPR 2: HUD still has no overlaps at 360x640', hi.overlaps.length === 0, hi.overlaps);
      const btns = await client.evaluate(`window.__prismPost.getOverlay()`);
      check('DPR 2: pause button stays >=44 CSS px', btns.buttons[0].width >= 44 && btns.buttons[0].height >= 44, btns.buttons[0]);
      await sleep(200);
      await shot('mobile-360x640-dpr2-play');
      await setViewport(client, 360, 640, { dpr: 1, mobile: true });
      // CDP device-metrics changes update devicePixelRatio silently; a real
      // browser fires `resize` for a DPR change (zoom / moving between screens),
      // so deliver that event before checking the live resize path.
      await client.evaluate(`window.dispatchEvent(new Event('resize'))`);
      await sleep(240);
      const down = await client.evaluate(`(() => { const pp = window.__prismPost; return { layout: pp.getLayout(), canvas: pp.getCanvas(), mode: pp.getMode(), elapsed: pp.getSnapshot().elapsed, dpr: window.devicePixelRatio }; })()`);
      check('live resize from DPR 2 to DPR 1 keeps run progress and resizes the canvas', down.dpr === 1 && down.layout.dpr === 1 && down.canvas.width === 360 && down.canvas.height === 640 && down.layout.backingW === 360 && down.layout.backingH === 640 && down.mode === 'playing' && Math.abs(down.elapsed - hi.snap.elapsed) < 1e-9, down);
    }

    {
      await setViewport(client, 640, 360, { dpr: 1, mobile: false });
      await navigate(client, `${server.baseUrl}/index.html?renderer=canvas`);
      await client.waitFor('window.__prismPost && window.__prismPost.isReady()', { timeout: 20000 });
      await sleep(380);
      await injectHelpers(client);
      await clickOverlayControl(client, '[data-difficulty=easy]');
      await client.evaluate(`(() => { const pp = window.__prismPost; pp.setManual(true); pp.startRun(42); pp.advance(3.0); })()`);
      await sleep(200);
      const canvasRun = await client.evaluate(`(() => { const pp = window.__prismPost; const locked = pp.getSnapshot().inFlight[0]; pp.rotate(); pp.rotate(); return { locked, texts: pp.getTexts().map((t) => t.text), canvas: pp.getCanvas() }; })()`);
      await sleep(220);
      const canvasWarn = await client.evaluate(`(() => { const pp = window.__prismPost; return { warn: pp.getSnapshot().inFlight[0], vis: pp.getVisuals() }; })()`);
      check('Canvas renderer fallback (?renderer=canvas) boots and runs', canvasRun.canvas.width === 640 && canvasRun.canvas.height === 360 && canvasRun.locked.locked === true, canvasRun);
      check('Canvas fallback shows telegraph warning', canvasWarn.warn.warning === true && canvasWarn.warn.locked === false && canvasWarn.vis.warningBadgeAlpha > 0.5, canvasWarn);
      await shot('canvas-fallback-640x360-play');
    }

    // -----------------------------------------------------------------------
    section('Pace, last-letter confirmation and audio settings');
    await client.evaluate('localStorage.clear()');
    await navigate(client, `${server.baseUrl}/index.html?pace=1`);
    await client.waitFor('window.__prismPost?.isReady()', { timeout: 20000 });
    await sleep(300);
    await injectHelpers(client);
    await client.evaluate('__prismPost.setManual(true)');
    for (const [id, first, count] of [['easy', 3.8, 38], ['normal', 2.2, 59], ['pro', 1.7, 79]]) {
      await clickOverlayControl(client, '[data-difficulty=' + id + ']');
      const info = await client.evaluate(`(() => {
        const pp = __prismPost;
        pp.startRun(42);
        const plan = pp.getSchedule();
        pp.advance(plan[0].spawnAt + 0.12);
        return [plan[0].arriveAt, plan.length];
      })()`);
      check(id + ' has the right first arrival and count', info[0] === first && info[1] === count, info);
      await waitFrames(client, 2);
      check(id + ' confirms an early match', await client.evaluate('__prismPost.getVisuals().matchVisible'));
      await client.evaluate('__ppPerfectUntil(__prismPost, __prismPost.getSchedule().at(-1).arriveAt - 0.35)');
      await waitFrames(client, 2);
      const late = await client.evaluate('({s:__prismPost.getSnapshot(), v:__prismPost.getVisuals()})');
      check(id + ' confirms the final envelope in Express with Rainbow', late.s.sorted === count - 1 &&
        late.s.tier === 'express' && late.s.rainbow && late.v.matchVisible && late.v.bayGlowTint === 0xbafcf2, late.v);
      await client.evaluate('__prismPost.rotate()');
      await waitFrames(client, 2);
      check(id + ' immediately clears a wrong turn', await client.evaluate('!__prismPost.getVisuals().matchVisible && __prismPost.getVisuals().warningBadgeAlpha > 0'));
      await client.evaluate('__ppPerfectUntil(__prismPost, 90)');
      const done = await client.evaluate('({res:__prismPost.getResult(), best:__prismPost.getBest(), audio:__prismPost.getAudio(), vis:__prismPost.getVisuals()})');
      check(
        id + ' finishes with a separate best and no music or check mark',
        done.res.sorted === count && done.best.score === count * 200 - 400 && !done.audio.playing && !done.vis.matchVisible,
        done,
      );
      await client.evaluate('__prismPost.menu()');
    }
    await clickOverlayControl(client, '[data-sound=music]');
    await clickOverlayControl(client, '[data-action=play]');
    check('effects alone work with music off', await client.evaluate(
      '(__prismPost.rotate(), !__prismPost.getAudio().playing && __prismPost.getAudio().voices > 0)'));
    await pressP(client);
    await clickOverlayControl(client, '[data-sound=effects]');
    await clickOverlayControl(client, '[data-sound=music]');
    await clickOverlayControl(client, '[data-action=resume]');
    await sleep(250);
    check('music alone works after resume', await client.evaluate(
      '(__prismPost.rotate(), __prismPost.getAudio().playing && __prismPost.getAudio().position > 0 && !__prismPost.getAudio().voices)'));
    await navigate(client, `${server.baseUrl}/index.html?settings=1`);
    await client.waitFor('window.__prismPost?.isReady()', { timeout: 20000 });
    check('speed, best and independent audio switches persist', await client.evaluate(
      "__prismPost.getDifficulty() === 'pro' && __prismPost.getBest().score === 15400 && __prismPost.getAudio().music && !__prismPost.getAudio().effects && !__prismPost.getAudio().playing"));

    section('Network and console hygiene');
    // -----------------------------------------------------------------------
    {
      const external = networkUrls.filter((u) => {
        if (/^(data|blob|about):/.test(u)) return false;
        try {
          const parsed = new URL(u);
          return parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost';
        } catch {
          return true;
        }
      });
      check('no external network requests were made', external.length === 0, external.slice(0, 5));
      check('only loopback server requests were served', server.requests.every((r) => r.path.startsWith('/')), server.requests.length);
      check('no console errors during the whole session', diag.consoleErrors.length === 0, diag.consoleErrors.slice(0, 5));
      check('no uncaught exceptions during the whole session', diag.exceptions.length === 0, diag.exceptions.slice(0, 5));
      check('no logged browser errors during the whole session', diag.logErrors.length === 0, diag.logErrors.slice(0, 5));
      if (diag.consoleWarnings.length) {
        console.log(`note: ${diag.consoleWarnings.length} console warning(s): ${diag.consoleWarnings.slice(0, 3).join(' | ')}`);
      }
    }
  } finally {
    await client.close();
    await server.close();
  }
}

main()
  .then(() => {
    console.log(`\n${passes} passed, ${failures} failed`);
    if (failures > 0) {
      console.log('Failures:');
      for (const f of failureLog) console.log(` - ${f}`);
      process.exitCode = 1;
    }
  })
  .catch((err) => {
    console.error('\nSmoke test crashed:', err && err.stack ? err.stack : err);
    process.exitCode = 1;
  });
