// Prism Post bootstrap: fonts, Phaser game, DOM accessibility overlay and input.
// The pure simulation (sim.js) and app state machine (app-state.js) own all
// rules; this file wires them to the browser, the scene and the debug bridge.

import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/nunito/cyrillic-400.css';
import '@fontsource/nunito/cyrillic-700.css';
import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/pacifico/cyrillic-400.css';
import './style.css';

import Phaser from 'phaser';
import { createAudio } from './audio.js';
import { createStore } from './game/storage.js';
import { createApp } from './game/app-state.js';
import { createDomOverlay } from './ui/domOverlay.js';
import { computeLayout } from './render/layout.js';
import { PrismScene, RESULT_DELAY } from './render/scene.js';
import { t, tp, interpolate } from './i18n/index.js';
import { formatScore } from './game/format.js';
import { VERSION } from './version.js';

// ---------------------------------------------------------------------------
// Environment + layout
// ---------------------------------------------------------------------------

const stageEl = document.getElementById('stage');
const overlayEl = document.getElementById('overlay');

function computeCurrentLayout() {
  const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
  const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
  return computeLayout(w, h, window.devicePixelRatio || 1);
}

let layout = computeCurrentLayout();

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const store = createStore();
const app = createApp({ store });
const audio = createAudio(store);

let scene = null;
let sceneReady = false;
let game = null;
let pendingReveal = false;
let pendingTimer = 0;
let lastEvents = [];
let resizeTimer = 0;
// Debug/test helpers can freeze the real-time clock and drive the sim with
// advance() so browser checks stay deterministic. Normal play never sets this.
let manualClock = false;

const stats = {
  runsStarted: 0,
  rotations: 0,
  pauses: 0,
  autoPauses: 0,
  resumes: 0,
  reveals: 0,
  endedEvents: 0,
  endedByRun: {},
  maxEndedPerBatch: 0,
  eventCounts: {},
  frames: 0,
};

function cloneStats() {
  return {
    ...stats,
    endedByRun: { ...stats.endedByRun },
    eventCounts: { ...stats.eventCounts },
  };
}

// ---------------------------------------------------------------------------
// Overlay screen specs (DOM controls over canvas-drawn pills)
// ---------------------------------------------------------------------------

function currentScreenSpec() {
  const L = layout;
  const mode = app.getMode();
  if (pendingReveal) return { mode: 'pending', buttons: [], globe: null };
  if (mode === 'menu') {
    return {
      mode: 'menu',
      buttons: [{ id: 'play', rect: L.menu.play, aria: t('menu.playAria') }],
      globe: L.menu.globe,
      difficulty: app.getDifficulty(),
      sound: audio.settings(),
    };
  }
  if (mode === 'playing') {
    return {
      mode: 'playing',
      buttons: [{ id: 'pause', rect: L.hud.pause, aria: t('hud.pause') }],
      globe: null,
    };
  }
  if (mode === 'paused') {
    return {
      mode: 'paused',
      buttons: L.pause.buttons.map((b) => ({ id: b.id, rect: b.rect, aria: t(b.aria) })),
      globe: L.pause.globe,
      sound: audio.settings(),
    };
  }
  return {
    mode: 'result',
    buttons: L.result.buttons.map((b) => ({ id: b.id, rect: b.rect, aria: t(b.aria) })),
    globe: L.result.globe,
  };
}

const overlay = createDomOverlay(overlayEl, {
  onDifficulty(id) {
    if (app.setDifficulty(id)) {
      scene?.refreshBest();
      overlay.setScreen(currentScreenSpec());
    }
  },
  onSound(channel) {
    audio.toggle(channel);
    overlay.setScreen(currentScreenSpec());
  },
  onLocale: (loc) => changeLocale(loc),
  onAction: (id) => handleAction(id),
  onPress: (id, pressed) => scene?.buttonPress(id, pressed),
  onHover: (id, hovered) => scene?.buttonHover(id, hovered),
});

overlay.setLayout(layout);
overlay.setLocale(app.getLocale());
overlay.setHelp(t('sr.help'));
document.documentElement.lang = app.getLocale();

// ---------------------------------------------------------------------------
// Rendering + announcements
// ---------------------------------------------------------------------------

function announce(message) {
  if (message) overlay.announce(message);
}

function renderScene() {
  if (!sceneReady || !scene) return;
  scene.applyLayout(layout);
}

function syncUi() {
  overlay.setScreen(currentScreenSpec());
  renderScene();
}

function announceResult() {
  const res = app.getResult();
  if (!res) return;
  const loc = app.getLocale();
  const envelopes = tp('envelopeCount', Math.max(0, res.sorted || 0));
  const mistakes = tp('mistakeCount', Math.max(0, res.misses || 0));
  let msg = interpolate(t('sr.result'), {
    envelopes,
    mistakes,
    bestStreak: formatScore(res.bestStreak || 0, loc),
    score: formatScore(res.score || 0, loc),
  });
  if (res.newBest) msg = `${msg} ${t('sr.newBest')}`;
  announce(msg);
}

function clearPendingReveal() {
  if (pendingTimer) {
    window.clearTimeout(pendingTimer);
    pendingTimer = 0;
  }
  pendingReveal = false;
}

function scheduleReveal() {
  if (pendingTimer) window.clearTimeout(pendingTimer);
  pendingReveal = true;
  overlay.setScreen(currentScreenSpec());
  pendingTimer = window.setTimeout(() => {
    pendingTimer = 0;
    revealResult();
  }, RESULT_DELAY);
}

function revealResult() {
  clearPendingReveal();
  if (app.getMode() !== 'result') return;
  stats.reveals += 1;
  syncUi();
  announceResult();
}

// ---------------------------------------------------------------------------
// Event forwarding (sim events -> stats, screen reader, scene FX)
// ---------------------------------------------------------------------------

function processEvents(events) {
  if (!events || !events.length) return;
  lastEvents = events;
  let endedInBatch = 0;
  for (const ev of events) {
    audio.handle(ev);
    stats.eventCounts[ev.type] = (stats.eventCounts[ev.type] || 0) + 1;
    if (ev.type === 'rotate') {
      stats.rotations += 1;
    } else if (ev.type === 'sorted') {
      if (ev.correct) {
        if (ev.rainbowStarted) announce(t('sr.rainbow'));
        if (ev.isPrismMilestone) announce(t('sr.milestone', { streak: ev.streak }));
      } else if (ev.seals > 0) {
        announce(t('sr.sealLost', { seals: ev.seals }));
      }
    } else if (ev.type === 'ended') {
      stats.endedEvents += 1;
      endedInBatch += 1;
      const rid = app.getRunId();
      stats.endedByRun[rid] = (stats.endedByRun[rid] || 0) + 1;
      scheduleReveal();
    }
  }
  if (endedInBatch > stats.maxEndedPerBatch) stats.maxEndedPerBatch = endedInBatch;
  if (scene && sceneReady) scene.handleEvents(events);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function startRun(seed) {
  clearPendingReveal();
  const events = app.startRun(seed === undefined ? undefined : seed);
  stats.runsStarted += 1;
  processEvents(events);
  syncUi();
  announce(t('sr.started'));
  return app.getSnapshot();
}

function rotateOnce() {
  if (app.getMode() !== 'playing') return [];
  const events = app.rotate();
  if (events.length) processEvents(events);
  return events;
}

function pauseGame() {
  if (app.getMode() !== 'playing') return false;
  const events = app.pause();
  stats.pauses += 1;
  processEvents(events);
  syncUi();
  announce(t('sr.paused'));
  return true;
}

function resumeGame() {
  if (app.getMode() !== 'paused') return false;
  const events = app.resume();
  stats.resumes += 1;
  processEvents(events);
  syncUi();
  announce(t('sr.resumed'));
  return true;
}

function toMenu() {
  if (app.getMode() === 'menu') return false;
  clearPendingReveal();
  const events = app.toMenu();
  processEvents(events);
  syncUi();
  return true;
}

function changeLocale(next) {
  app.setLocale(next);
  const loc = app.getLocale();
  document.documentElement.lang = loc;
  overlay.setLocale(loc);
  overlay.setHelp(t('sr.help'));
  if (pendingReveal) {
    // Keep the result unrevealed; the reveal rebuilds in the new language.
    overlay.setScreen(currentScreenSpec());
  } else {
    overlay.setScreen(currentScreenSpec());
    renderScene();
    if (app.getMode() === 'result') announceResult();
  }
  return loc;
}

function handleAction(id) {
  const mode = app.getMode();
  if (id === 'play' || id === 'playAgain') {
    if (mode === 'menu' || (mode === 'result' && !pendingReveal)) startRun();
  } else if (id === 'pause') {
    pauseGame();
  } else if (id === 'resume') {
    resumeGame();
  } else if (id === 'restart') {
    if (mode === 'paused' || mode === 'playing') startRun();
  } else if (id === 'menu') {
    if (mode === 'paused' || (mode === 'result' && !pendingReveal)) toMenu();
  }
}

// ---------------------------------------------------------------------------
// Frame loop (driven by the Phaser scene)
// ---------------------------------------------------------------------------

function onFrame(dt) {
  if (!sceneReady) return;
  stats.frames += 1;
  if (manualClock) return;
  if (app.getMode() === 'playing') {
    const events = app.advance(dt);
    if (events.length) processEvents(events);
  }
}

const bridge = {
  getApp: () => app,
  onFrame,
  onSceneReady: (sceneInstance) => {
    scene = sceneInstance;
    sceneReady = true;
    scene.applyLayout(layout);
    overlay.setScreen(currentScreenSpec());
    hideBoot();
  },
};

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest('button, a, input, select, textarea, [contenteditable="true"], [role="button"]'),
  );
}

function onKeyDown(e) {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const mode = app.getMode();

  if (e.code === 'KeyP') {
    // Physical key so Russian ЙЦУКЕН layouts (where KeyP is "з") still pause.
    if (mode === 'playing') {
      e.preventDefault();
      pauseGame();
    } else if (mode === 'paused') {
      e.preventDefault();
      resumeGame();
    }
    return;
  }

  if (e.code === 'Escape' || e.key === 'Escape' || e.key === 'Esc') {
    if (overlay.isLangOpen()) {
      e.preventDefault();
      overlay.closeLang(true);
      return;
    }
    if (mode === 'playing') {
      e.preventDefault();
      pauseGame();
    } else if (mode === 'paused') {
      e.preventDefault();
      resumeGame();
    }
    return;
  }

  if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
    // Let a focused DOM button/link handle its own Space activation.
    if (isInteractiveTarget(e.target)) return;
    if (overlay.isLangOpen()) return;
    if (mode === 'menu') {
      e.preventDefault();
      startRun();
    } else if (mode === 'playing') {
      e.preventDefault();
      rotateOnce();
    } else if (mode === 'paused') {
      e.preventDefault();
      resumeGame();
    } else if (mode === 'result' && !pendingReveal) {
      e.preventDefault();
      startRun();
    }
  }
}

window.addEventListener('keydown', onKeyDown);

if (stageEl) {
  stageEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (overlay.isLangOpen()) overlay.closeLang(false);
    if (app.getMode() !== 'playing') return;
    rotateOnce();
  });
}

// Auto-pause when the tab or app goes to the background.
document.addEventListener('visibilitychange', () => {
  if (!(document.hidden || document.visibilityState === 'hidden')) return;
  audio.stop();
  if (app.getMode() !== 'playing') return;
  stats.pauses += 1;
  stats.autoPauses += 1;
  const events = app.pause();
  processEvents(events);
  syncUi();
  announce(t('sr.paused'));
});

// ---------------------------------------------------------------------------
// Resize (progress-preserving)
// ---------------------------------------------------------------------------

function refreshLayout() {
  const next = computeCurrentLayout();
  if (
    layout &&
    next.cssW === layout.cssW &&
    next.cssH === layout.cssH &&
    Math.abs(next.dpr - layout.dpr) < 1e-6
  ) {
    return;
  }
  layout = next;
  overlay.setLayout(layout);
  if (pendingReveal) {
    revealResult();
  } else {
    overlay.setScreen(currentScreenSpec());
    renderScene();
  }
}

function scheduleResize() {
  if (resizeTimer) window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    resizeTimer = 0;
    refreshLayout();
  }, 40);
}

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', scheduleResize);
if (typeof window.visualViewport !== 'undefined' && window.visualViewport) {
  window.visualViewport.addEventListener('resize', scheduleResize);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function hideBoot() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.setAttribute('aria-hidden', 'true');
  boot.classList.add('pp-boot-hidden');
  window.setTimeout(() => {
    if (boot.parentNode) boot.parentNode.removeChild(boot);
  }, 380);
}

function showBootError(message) {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.removeAttribute('aria-hidden');
  boot.classList.remove('pp-boot-hidden');
  boot.classList.add('pp-error');
  boot.style.opacity = '1';
  boot.textContent = '';
  const p = document.createElement('p');
  p.textContent = message;
  boot.appendChild(p);
}

function waitForFonts() {
  if (!document.fonts || typeof document.fonts.load !== 'function') return Promise.resolve();
  const specs = [
    ['400 16px Nunito', 'Prism Post 0123 Привет'],
    ['700 16px Nunito', 'Prism Post 0123 Привет'],
    ['800 16px Nunito', 'Prism Post 0123 Привет'],
    ['900 16px Nunito', 'Prism Post 0123 Привет'],
    ['400 32px Pacifico', 'Prism Post Привет'],
  ];
  const loads = Promise.allSettled(specs.map(([font, text]) => document.fonts.load(font, text))).then(() =>
    document.fonts.ready.catch(() => {}),
  );
  const timeout = new Promise((resolve) => window.setTimeout(resolve, 2600));
  return Promise.race([loads, timeout]).catch(() => {});
}

function createGame() {
  const params = new URLSearchParams(window.location.search);
  const forceCanvas = params.get('renderer') === 'canvas';
  const sceneInstance = new PrismScene();
  sceneInstance.bridge = bridge;
  game = new Phaser.Game({
    type: forceCanvas ? Phaser.CANVAS : Phaser.AUTO,
    parent: 'stage',
    width: layout.backingW,
    height: layout.backingH,
    backgroundColor: '#150b2e',
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: true, touch: true },
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: layout.backingW,
      height: layout.backingH,
    },
    render: {
      antialias: true,
      roundPixels: false,
      powerPreference: 'high-performance',
    },
    scene: sceneInstance,
  });
  return game;
}

// ---------------------------------------------------------------------------
// Debug / test bridge (window.__prismPost)
// ---------------------------------------------------------------------------

function advanceDebug(seconds) {
  const events = app.advance(seconds);
  if (events.length) processEvents(events);
  return events;
}

const debugApi = {
  version: VERSION,
  isReady: () => sceneReady,
  setManual(enabled) {
    manualClock = Boolean(enabled);
    return manualClock;
  },
  isManual: () => manualClock,
  getMode: () => app.getMode(),
  getLocale: () => app.getLocale(),
  getState() {
    return {
      mode: app.getMode(),
      locale: app.getLocale(),
      revealed: app.getMode() === 'result' && !pendingReveal,
      pendingReveal,
      runId: app.getRunId(),
      hasRun: Boolean(app.getRun()),
      snapshot: app.getSnapshot(),
      result: app.getResult(),
      best: app.getBest(),
    };
  },
  getSnapshot: () => app.getSnapshot(),
  getResult: () => app.getResult(),
  getBest: () => app.getBest(),
  getSchedule: () => app.getSchedule(),
  getStats: cloneStats,
  getAudio: audio.status,
  getDifficulty: () => app.getDifficulty(),
  getEvents: () => lastEvents,
  getTexts: () => (scene ? scene.getTextSnapshot() : []),
  getHudBounds: () => (scene ? scene.getHudBounds() : null),
  getVisuals: () => (scene ? scene.getDebugVisuals() : null),
  getLayout: () => ({
    mode: layout.mode,
    s: layout.s,
    T: layout.T,
    dpr: layout.dpr,
    cssW: layout.cssW,
    cssH: layout.cssH,
    lw: layout.lw,
    lh: layout.lh,
    backingW: layout.backingW,
    backingH: layout.backingH,
  }),
  getCanvas: () => {
    const canvas = stageEl ? stageEl.querySelector('canvas') : null;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return { width: canvas.width, height: canvas.height, cssW: r.width, cssH: r.height };
  },
  getOverlay: () => ({
    buttons: overlay.getButtons(),
    globe: overlay.getGlobeRect(),
    popover: overlay.getPopover(),
    live: overlay.getLiveText(),
    help: document.getElementById('pp-help')?.textContent || '',
  }),
  startRun(seed) {
    startRun(seed);
    return app.getSnapshot();
  },
  rotate() {
    return rotateOnce();
  },
  advance(seconds) {
    return advanceDebug(seconds);
  },
  pause() {
    return pauseGame();
  },
  resume() {
    return resumeGame();
  },
  restart(seed) {
    if (seed === undefined) startRun();
    else startRun(seed);
    return app.getSnapshot();
  },
  menu() {
    return toMenu();
  },
  flushReveal() {
    if (pendingReveal || pendingTimer) {
      if (pendingTimer) {
        window.clearTimeout(pendingTimer);
        pendingTimer = 0;
      }
      revealResult();
      return true;
    }
    return false;
  },
  setLocale(loc) {
    return changeLocale(loc);
  },
  closeLang() {
    overlay.closeLang(false);
  },
  isLangOpen: () => overlay.isLangOpen(),
  getBootState() {
    const boot = document.getElementById('boot');
    return {
      present: Boolean(boot),
      hidden: boot ? boot.classList.contains('pp-boot-hidden') : true,
      error: boot ? boot.classList.contains('pp-error') : false,
    };
  },
};

window.__prismPost = debugApi;

async function boot() {
  try {
    await waitForFonts();
    createGame();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Prism Post failed to start', err);
    showBootError(t('error.boot'));
  }
}

boot();
