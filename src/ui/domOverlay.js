// Accessible DOM layer above the Phaser canvas.
//
// The canvas paints all the artwork; this module supplies the real controls:
//   * transparent hit-area <button>s placed exactly over canvas-drawn pills,
//   * the globe language button + popover (drawn in DOM so it stays crisp),
//   * a polite live region for screen-reader announcements and a help line.

import { rectToCss, clamp } from '../render/layout.js';
import { DIFFICULTIES } from '../game/constants.js';
import { t } from '../i18n/index.js';

const GLOBE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
  '<ellipse cx="12" cy="12" rx="4" ry="9" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
  '<path d="M3.4 9h17.2M3.4 15h17.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
  '</svg>';

const CHECK = '<span class="pp-check" aria-hidden="true">✓</span>';

export function createDomOverlay(rootEl, handlers = {}) {
  const state = {
    layout: null,
    screen: { mode: 'boot', buttons: [], globe: null },
    langOpen: false,
    locale: 'en',
    announceTimer: 0,
  };

  // --- static scaffolding -------------------------------------------------
  const helpEl = document.createElement('p');
  helpEl.className = 'pp-sr';
  helpEl.id = 'pp-help';

  const liveEl = document.createElement('div');
  liveEl.className = 'pp-sr';
  liveEl.id = 'pp-live';
  liveEl.setAttribute('role', 'status');
  liveEl.setAttribute('aria-live', 'polite');
  liveEl.setAttribute('aria-atomic', 'true');

  const hitsEl = document.createElement('div');
  hitsEl.id = 'pp-hits';
  hitsEl.style.position = 'absolute';
  hitsEl.style.inset = '0';
  hitsEl.style.pointerEvents = 'none';

  const globe = document.createElement('button');
  globe.type = 'button';
  globe.className = 'pp-globe';
  globe.id = 'pp-globe';
  globe.setAttribute('aria-haspopup', 'true');
  globe.setAttribute('aria-expanded', 'false');
  globe.setAttribute('aria-controls', 'pp-lang-pop');
  globe.hidden = true;
  globe.innerHTML = `${GLOBE_SVG}<span class="pp-globe-code" aria-hidden="true">EN</span>`;
  const codeEl = globe.querySelector('.pp-globe-code');

  const pop = document.createElement('div');
  pop.className = 'pp-lang-pop';
  pop.id = 'pp-lang-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'group');

  const popTitle = document.createElement('div');
  popTitle.className = 'pp-lang-title';
  pop.appendChild(popTitle);

  const optionEls = {};
  for (const loc of ['en', 'ru']) {
    const opt = document.createElement('button');
    opt.type = 'button';
    opt.className = 'pp-lang-opt';
    opt.dataset.locale = loc;
    opt.setAttribute('aria-pressed', 'false');
    const label = document.createElement('span');
    const check = document.createElement('span');
    check.className = 'pp-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    opt.append(label, check);
    opt.addEventListener('click', (event) => {
      event.stopPropagation();
      opt.dataset.label = '1';
      handlers.onLocale?.(loc);
      syncLocale();
      closeLang(event.detail === 0);
    });
    optionEls[loc] = { opt, label };
    pop.appendChild(opt);
  }

  const pace = document.createElement('div');
  pace.className = 'pp-pace';
  pace.setAttribute('role', 'group');
  const sound = document.createElement('div');
  sound.className = 'pp-sound';
  const icons = {
    music: '<path d="M9 17V6l11-3v12M9 10l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
    effects: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 5q6 7 0 14"/>',
  };
  function choice(group, key, id, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset[key] = id;
    if (group === sound) {
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[id]}<path class="pp-slash" d="M3 3l18 18"/></svg>`;
    }
    button.addEventListener('click', event => {
      action(id);
      if (event.detail) button.blur();
    });
    group.appendChild(button);
  }
  for (const id of DIFFICULTIES) choice(pace, 'difficulty', id, handlers.onDifficulty);
  for (const id of Object.keys(icons)) choice(sound, 'sound', id, handlers.onSound);
  rootEl.append(helpEl, liveEl, pace, hitsEl, sound, globe, pop);

  function renderOptions() {
    const { screen, layout } = state;
    pace.hidden = !screen.difficulty;
    sound.hidden = !screen.sound;
    if (!layout) return;
    if (!pace.hidden) {
      const { x, y, w } = layout.menu.pace;
      pace.style.left = `${x * layout.s}px`;
      pace.style.top = `${y * layout.s}px`;
      pace.style.width = `${Math.max(174, w * layout.s)}px`;
      pace.style.fontSize = `${clamp(15 * layout.s, 12, 28)}px`;
      pace.setAttribute('aria-label', t('menu.difficulty'));
      for (const btn of pace.children) {
        const id = btn.dataset.difficulty;
        btn.textContent = t(`menu.${id}`);
        btn.setAttribute('aria-pressed', String(screen.difficulty === id));
      }
    }
    if (!sound.hidden) {
      const scale = clamp(layout.s, 0.72, 1.5);
      sound.style.right = `${16 * layout.s + 68 * scale + 8}px`;
      sound.style.top = `${12 * layout.s}px`;
      sound.style.fontSize = `${Math.max(44, 44 * scale)}px`;
      for (const btn of sound.children) {
        const id = btn.dataset.sound;
        btn.title = t(`menu.${id}`);
        btn.setAttribute('aria-label', btn.title);
        btn.setAttribute('aria-pressed', String(screen.sound[id]));
      }
    }
  }

  // --- language popover ---------------------------------------------------
  function syncLocale() {
    globe.setAttribute('aria-label', t('lang.buttonAria'));
    globe.title = t('lang.buttonAria');
    codeEl.textContent = state.locale.toUpperCase();
    popTitle.textContent = t('lang.title');
    pop.setAttribute('aria-label', t('lang.title'));
    optionEls.en.label.textContent = t('lang.en');
    optionEls.ru.label.textContent = t('lang.ru');
    for (const loc of ['en', 'ru']) {
      optionEls[loc].opt.setAttribute('aria-pressed', state.locale === loc ? 'true' : 'false');
    }
  }

  function positionPopover() {
    if (!state.langOpen || !state.layout) return;
    const s = state.layout.s;
    const host = rootEl.getBoundingClientRect();
    const grect = globe.getBoundingClientRect();
    const pw = pop.offsetWidth || 180;
    const ph = pop.offsetHeight || 140;
    const gl = grect.left - host.left;
    const gt = grect.top - host.top;
    let left = gl + grect.width - pw;
    let top = gt + grect.height + 8;
    left = clamp(left, 8, Math.max(8, host.width - pw - 8));
    if (top + ph > host.height - 8) top = Math.max(8, gt - ph - 8);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function openLang() {
    const g = state.screen.globe;
    if (!g || !state.layout) return;
    state.langOpen = true;
    pop.hidden = false;
    globe.setAttribute('aria-expanded', 'true');
    positionPopover();
    // Focus the currently active language so keyboard users land on it.
    const active = optionEls[state.locale]?.opt || optionEls.en.opt;
    active.focus({ preventScroll: true });
  }

  function closeLang(returnFocus = false) {
    if (!state.langOpen) return;
    state.langOpen = false;
    // Keep keyboard navigation on the globe. A pointer selection should
    // leave Space available for the game, including on touch browsers.
    if (!returnFocus && (document.activeElement === globe || pop.contains(document.activeElement))) {
      document.activeElement.blur();
    }
    pop.hidden = true;
    globe.setAttribute('aria-expanded', 'false');
    if (returnFocus && !globe.hidden) globe.focus({ preventScroll: true });
  }

  globe.addEventListener('click', (event) => {
    event.stopPropagation();
    if (state.langOpen) closeLang(event.detail === 0);
    else openLang();
  });

  function onWindowPointerDown(event) {
    if (!state.langOpen) return;
    if (pop.contains(event.target) || globe.contains(event.target)) return;
    closeLang(false);
  }
  window.addEventListener('pointerdown', onWindowPointerDown, true);

  // --- hit buttons over canvas visuals ------------------------------------
  function renderHits() {
    hitsEl.textContent = '';
    const { layout, screen } = state;
    if (!layout) return;
    for (const b of screen.buttons) {
      const css = rectToCss(b.rect, layout.s);
      // Every interactive hit area is at least 44 x 44 CSS pixels, even on
      // small viewports where the design-unit pill scales below that.
      const w = Math.max(css.w, 44);
      const h = Math.max(css.h, 44);
      let x = css.x;
      let y = css.y;
      if (w > css.w) x -= (w - css.w) / 2;
      if (h > css.h) y -= (h - css.h) / 2;
      x = clamp(x, 0, Math.max(0, layout.cssW - w));
      y = clamp(y, 0, Math.max(0, layout.cssH - h));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pp-hit';
      btn.dataset.action = b.id;
      btn.setAttribute('aria-label', b.aria);
      btn.style.left = `${Math.round(x)}px`;
      btn.style.top = `${Math.round(y)}px`;
      btn.style.width = `${Math.round(w)}px`;
      btn.style.height = `${Math.round(h)}px`;
      btn.addEventListener('pointerenter', () => handlers.onHover?.(b.id, true));
      btn.addEventListener('pointerleave', () => {
        handlers.onHover?.(b.id, false);
        handlers.onPress?.(b.id, false);
      });
      btn.addEventListener('pointerdown', () => handlers.onPress?.(b.id, true));
      btn.addEventListener('pointerup', () => handlers.onPress?.(b.id, false));
      btn.addEventListener('pointercancel', () => handlers.onPress?.(b.id, false));
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        handlers.onPress?.(b.id, false);
        handlers.onAction?.(b.id);
        btn.blur();
      });
      hitsEl.appendChild(btn);
    }
  }

  function renderGlobe() {
    const { layout, screen } = state;
    const g = screen.globe;
    if (!layout || !g) {
      globe.hidden = true;
      closeLang(false);
      return;
    }
    const uiScale = clamp(layout.s, 0.72, 1.5);
    const gw = Math.max(48, 68 * uiScale);
    const gh = Math.max(44, 44 * uiScale);
    const right = (g.x + g.w) * layout.s;
    const top = g.y * layout.s;
    globe.hidden = false;
    globe.style.width = `${gw}px`;
    globe.style.height = `${gh}px`;
    globe.style.left = `${Math.round(right - gw)}px`;
    globe.style.top = `${Math.round(top)}px`;
    codeEl.style.fontSize = `${Math.round(clamp(11 * uiScale, 10, 15))}px`;
    if (state.langOpen) positionPopover();
  }

  // --- public API ---------------------------------------------------------
  const api = {
    setLayout(layout) {
      state.layout = layout;
      renderHits();
      renderGlobe();
      renderOptions();
    },
    setScreen(screen) {
      const prevMode = state.screen.mode;
      state.screen = {
        mode: screen.mode || 'playing',
        buttons: screen.buttons || [],
        globe: screen.globe || null,
        difficulty: screen.difficulty,
        sound: screen.sound,
      };
      if (!state.screen.globe) {
        closeLang(false);
      } else if (prevMode !== state.screen.mode && state.langOpen) {
        // Keep an open popover only when it still makes sense after a mode change.
        closeLang(false);
      }
      renderHits();
      renderGlobe();
      renderOptions();
    },
    setLocale(locale) {
      state.locale = locale === 'ru' ? 'ru' : 'en';
      syncLocale();
      if (state.langOpen) positionPopover();
    },
    setHelp(text) {
      helpEl.textContent = text;
    },
    locale() {
      return state.locale;
    },
    announce(message) {
      if (!message) return;
      window.clearTimeout(state.announceTimer);
      liveEl.textContent = '';
      state.announceTimer = window.setTimeout(() => {
        liveEl.textContent = message;
      }, 40);
    },
    isLangOpen() {
      return state.langOpen;
    },
    closeLang(returnFocus = false) {
      closeLang(returnFocus);
    },
    focusGlobe() {
      if (!globe.hidden) globe.focus({ preventScroll: true });
    },
    getButtons() {
      return Array.from(hitsEl.querySelectorAll('button')).map((b) => ({
        id: b.dataset.action,
        left: b.offsetLeft,
        top: b.offsetTop,
        width: b.offsetWidth,
        height: b.offsetHeight,
        aria: b.getAttribute('aria-label'),
      }));
    },
    getGlobeRect() {
      if (globe.hidden) return null;
      return {
        left: globe.offsetLeft,
        top: globe.offsetTop,
        width: globe.offsetWidth,
        height: globe.offsetHeight,
        expanded: state.langOpen,
        code: codeEl.textContent,
        aria: globe.getAttribute('aria-label'),
      };
    },
    getPopover() {
      if (pop.hidden) return null;
      return {
        left: pop.offsetLeft,
        top: pop.offsetTop,
        width: pop.offsetWidth,
        height: pop.offsetHeight,
        options: Object.entries(optionEls).map(([loc, { opt, label }]) => ({
          locale: loc,
          label: label.textContent,
          pressed: opt.getAttribute('aria-pressed') === 'true',
        })),
      };
    },
    getLiveText() {
      return liveEl.textContent;
    },
    destroy() {
      window.removeEventListener('pointerdown', onWindowPointerDown, true);
      window.clearTimeout(state.announceTimer);
      pace.remove();
      sound.remove();
      pop.remove();
      globe.remove();
      hitsEl.remove();
      helpEl.remove();
      liveEl.remove();
    },
  };

  syncLocale();
  return api;
}
