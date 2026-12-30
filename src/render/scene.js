// Single Phaser scene for Prism Post: menu, gameplay, pause and result screens.
// The scene only renders app state and plays visual FX; rules live in sim.js.

import Phaser from 'phaser';
import { createTextures } from './textures.js';
import { drawBackdrop } from './draw.js';
import {
  PAL,
  UI,
  RAINBOW_CSS,
  RAINBOW_HEX,
  TIER_COLOR,
  drawSymbol,
  drawPaperPanel,
  drawDarkCard,
  drawWaxSeal,
  drawEnvelopeBody,
  buildDisc,
  buildMailbox,
  addButton,
  txt,
  fitText,
  setActiveTextResolution,
} from './art.js';
import { clamp } from './layout.js';
import { t } from '../i18n/index.js';
import { formatScore, formatClock } from '../game/format.js';
import { intakeColor, getInFlight, remainingSeconds } from '../game/sim.js';
import { VERSION } from '../version.js';

const RESULT_DELAY = 560;

function cssToHex(css) {
  return parseInt(String(css).replace('#', ''), 16);
}

function rnd(min, max) {
  return min + Math.random() * (max - min);
}

export class PrismScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PrismScene' });
    this.bridge = null;
    this.layout = null;
    this.ready = false;
    this.clock = 0;
    this.mode = 'menu';
  }

  // Load the finished artwork plates from the public folder (relative to
  // the page URL). The courier plate is the illustrated owl for the menu.
  preload() {
    this.load.image('cityWide', './art/city-wide.webp');
    this.load.image('cityTall', './art/city-tall.webp');
    this.load.image('courier', './art/courier.webp');
  }

  create() {
    createTextures(this);
    this.ready = true;
    this.bridge.onSceneReady(this);
  }

  // -------------------------------------------------------------------------
  // Layout + lifecycle
  // -------------------------------------------------------------------------

  applyLayout(layout) {
    this.layout = layout;
    setActiveTextResolution(clamp(layout.T, 2, 3));
    if (this.game.scale.width !== layout.backingW || this.game.scale.height !== layout.backingH) {
      this.scale.resize(layout.backingW, layout.backingH);
    }
    const canvas = this.game.canvas;
    if (canvas && canvas.style) {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    }
    const cam = this.cameras.main;
    cam.setSize(layout.backingW, layout.backingH);
    cam.setZoom(layout.T);
    cam.centerOn(layout.cx, layout.cy);
    this.rebuild();
  }

  /** Full redraw from current app state (used on mode, locale and resize changes). */
  rebuild() {
    if (!this.layout || !this.ready) return;
    const L = this.layout;
    const app = this.bridge.getApp();
    this.mode = app.getMode();
    this.tweens.killAll();
    this.children.removeAll(true);
    this.clock = 0;
    this.play = null;
    this.envMap = new Map();
    this.envLayer = null;
    this.particles = [];
    this.floaters = [];
    this.buttonVisuals = {};
    this.mailboxes = {};
    this.mailboxBase = {};
    this.hudRefs = null;
    this.hudRects = null;
    this.lastHud = {};
    this.texts = [];

    this.city = drawBackdrop(this, L);

    if (this.mode === 'menu') this.buildMenu();
    else if (this.mode === 'playing') this.buildGameplay();
    else if (this.mode === 'paused') {
      this.buildGameplay();
      this.buildPauseOverlay();
    } else if (this.mode === 'result') this.buildResult();
  }

  // -------------------------------------------------------------------------
  // Shared helpers
  // -------------------------------------------------------------------------

  setTextCached(text, str) {
    if (!text) return;
    if (text.getData('_pp') === str) return;
    text.setData('_pp', str);
    text.setText(str);
  }

  addTextRef(text) {
    this.texts.push(text);
    return text;
  }

  showBanner(str, color = '#fff6e6') {
    const bn = this.bannerText;
    if (!bn) return;
    const cfg = this.layout.banner;
    this.tweens.killTweensOf(bn);
    bn.setPosition(cfg.x, cfg.y).setAlpha(1).setScale(0.82).setColor(color);
    this.setTextCached(bn, str);
    fitText(bn, cfg.maxW, cfg.size, 9.5);
    this.tweens.add({ targets: bn, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: bn, alpha: 0, y: cfg.y - 12, delay: 1150, duration: 420, ease: 'Quad.easeIn' });
  }

  showFloat(str, x, y, color = '#fff6e6', size = 17, rise = 44) {
    const text = txt(this, x, y, str, {
      size,
      weight: 900,
      color,
      stroke: '#241046',
      strokeThickness: 4,
      shadow: { x: 0, y: 2, color: '#080314', blur: 4 },
    });
    this.tweens.add({
      targets: text,
      y: y - rise,
      alpha: 0,
      scale: { from: 0.8, to: 1.08 },
      duration: 780,
      ease: 'Quad.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  spawnConfetti(x, y, count, colors, opts = {}) {
    const spread = opts.spread ?? 320;
    const up = opts.up ?? 250;
    const lifeBase = opts.life ?? 0.75;
    const gravity = opts.gravity ?? 560;
    for (let i = 0; i < count; i++) {
      const css = colors[Math.floor(Math.random() * colors.length) % colors.length];
      const img = this.add
        .image(x + rnd(-8, 8), y + rnd(-5, 5), 'pp-confetti')
        .setTint(cssToHex(css))
        .setScale(rnd(0.24, 0.57))
        .setAngle(rnd(0, 360));
      this.particles.push({
        img,
        vx: rnd(-spread, spread),
        vy: -rnd(up * 0.25, up),
        vr: rnd(-460, 460),
        gravity,
        life: 0,
        max: lifeBase + Math.random() * 0.4,
      });
    }
  }

  glowRing(x, y, fromSize, toSize, tint, duration = 520, alpha = 0.7) {
    const im = this.add
      .image(x, y, 'pp-glow')
      .setDisplaySize(fromSize, fromSize)
      .setTint(tint)
      .setAlpha(alpha)
      .setBlendMode(Phaser.BlendModes.ADD);
    const scaleTo = toSize / fromSize;
    this.tweens.add({
      targets: im,
      scaleX: scaleTo,
      scaleY: scaleTo,
      alpha: 0,
      duration,
      ease: 'Quad.easeOut',
      onComplete: () => im.destroy(),
    });
  }

  flashScreen(color, alpha = 0.16, duration = 200) {
    const L = this.layout;
    const g = this.add.graphics();
    g.fillStyle(color, alpha);
    g.fillRect(0, 0, L.lw, L.lh);
    this.tweens.add({ targets: g, alpha: 0, duration, onComplete: () => g.destroy() });
  }

  // -------------------------------------------------------------------------
  // Menu
  // -------------------------------------------------------------------------

  buildMenu() {
    const L = this.layout;
    const M = L.menu;
    const app = this.bridge.getApp();
    const best = app.getBest();
    const loc = app.getLocale();

    const word = (key, color) => this.addTextRef(txt(this, 0, M.title.y, t(key), {
      family: 'display', size: M.title.size, color, originX: 0,
      stroke: '#0a192d', strokeThickness: 3,
      shadow: { y: 3, color: '#061326', blur: 1 },
    }));
    const first = word('brand.prism', '#FFE5A1');
    const second = word('brand.post', UI.ivoryCss);
    first.x = M.title.x - (first.width + second.width + 10) / 2;
    second.x = first.x + first.width + 10;

    const tagline = this.addTextRef(
      txt(this, M.tagline.x, M.tagline.y, t('menu.tagline'), {
        size: M.tagline.size,
        weight: 800,
        color: UI.ivoryCss, stroke: UI.inkCss, strokeThickness: 3,
      }),
    );
    fitText(tagline, M.tagline.maxW, M.tagline.size, 11);

    // Chips: "90 seconds" and "3 wax seals"
    const chipG = this.add.graphics();
    const cy = M.chips.y + M.chips.h / 2;
    const chipLabels = [t('menu.chipTime'), t('menu.chipSeals')];
    const chipTexts = chipLabels.map((label) =>
      this.addTextRef(
        txt(this, 0, cy, label, { size: 11, weight: 900, color: '#fff6e6', originX: 0, originY: 0.5 }),
      ),
    );
    const chipW = chipTexts.map((txtObj) => Math.round(txtObj.width) + 38);
    const chipGap = 8;
    const totalW = chipW[0] + chipW[1] + chipGap;
    let cx0 = M.chips.x - totalW / 2;
    const chipColors = [UI.amber, UI.coral];
    for (let i = 0; i < 2; i++) {
      const w = chipW[i];
      const h = M.chips.h;
      chipG.fillStyle(0x0F1E36, 0.78);
      chipG.fillRoundedRect(cx0, M.chips.y, w, h, h / 2);
      chipG.lineStyle(1.4, chipColors[i], 0.6);
      chipG.strokeRoundedRect(cx0, M.chips.y, w, h, h / 2);
      if (i === 0) drawSymbol(chipG, 'clock', cx0 + 16, cy, 6, chipColors[i], 0.95);
      else {
        chipG.fillStyle(0xff6b8b, 1);
        chipG.fillCircle(cx0 + 16, cy, 6);
        drawSymbol(chipG, 'heart', cx0 + 16, cy + 0.3, 3, 0xfff1e6, 0.95);
      }
      chipTexts[i].setPosition(cx0 + 26, cy);
      cx0 += w + chipGap;
    }

    const owl = M.owl;
    const courier = this.add.image(owl.x, owl.y + owl.h / 2, 'courier').setDisplaySize(owl.h, owl.h);
    this.tweens.add({ targets: courier, x: { from: owl.x - 26, to: owl.x },
      duration: 370, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: courier, y: courier.y - 5, duration: 1600,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // How-to postcard
    const card = M.card;
    const cardC = this.add.container(card.x + card.w / 2, card.y + card.h / 2).setAngle(card.rotDeg);
    // The instruction postcard settles gently (different from the owl).
    this.tweens.add({ targets: cardC, y: { from: cardC.y + 7, to: cardC.y }, duration: 300, ease: 'Cubic.easeOut' });
    const cg = this.add.graphics();
    drawPaperPanel(cg, -card.w / 2, -card.h / 2, card.w, card.h, { radius: 20, tape: true });
    cardC.add(cg);
    cardC.add(
      txt(this, 0, -card.h / 2 + 25, t('menu.howTitle'), {
        size: 15,
        weight: 900,
        color: '#10192E',
      }),
    );
    const badgeColors = [PAL.rose.base, PAL.amber.base, PAL.teal.base];
    const left = -card.w / 2;
    const textW = card.w - 36 - 28 - 6;
    let rowY = -card.h / 2 + 44;
    for (let i = 0; i < 3; i++) {
      const bx = left + 28;
      const by = rowY + 12;
      const bg = this.add.graphics();
      bg.fillStyle(badgeColors[i], 0.26);
      bg.fillCircle(bx, by, 10);
      bg.lineStyle(2, badgeColors[i], 0.95);
      bg.strokeCircle(bx, by, 10);
      cardC.add(bg);
      cardC.add(txt(this, bx, by, String(i + 1), { size: 11, weight: 900, color: '#10192E' }));
      const row = txt(this, left + 46, rowY, t(`menu.how${i + 1}`), {
        size: 12.5,
        weight: 800,
        color: '#10192E',
        align: 'left',
        originX: 0,
        originY: 0,
        wrap: textW,
        lineSpacing: 1,
      });
      cardC.add(row);
      rowY += Math.max(31, row.height) + 7;
    }

    // Play button (canvas pill + DOM hit area)
    const playRoot = addButton(this, M.play, 'primary', t('menu.play'), {
      fontSize: clamp(M.play.h * 0.34, 16, 20),
    });
    this.buttonVisuals.play = playRoot;

    this.addTextRef(
      txt(this, M.hint.x, M.hint.y, t('menu.spaceHint'), {
        size: M.hint.size,
        weight: 800,
        color: '#FFF6E6',
        stroke: '#10192E',
        strokeThickness: 4,
      }),
    );

    // Best tag (top-left)
    const bestText = `${t('menu.best')}: ${formatScore(best ? best.score : 0, loc)}`;
    const bestTxt = this.addTextRef(
      txt(this, M.bestTag.x + 28, M.bestTag.y + M.bestTag.h / 2, bestText, {
        size: 11,
        weight: 900,
        color: '#fff6e6',
        originX: 0,
        originY: 0.5,
      }),
    );
    const tagG = this.add.graphics();
    const drawBestTag = () => {
      const tagW = Math.max(126, bestTxt.width + 44);
      tagG.clear();
      tagG.fillStyle(0x0F1E36, 0.82);
      tagG.fillRoundedRect(M.bestTag.x, M.bestTag.y, tagW, M.bestTag.h, M.bestTag.h / 2);
      tagG.lineStyle(1.5, UI.amber, 0.55);
      tagG.strokeRoundedRect(M.bestTag.x, M.bestTag.y, tagW, M.bestTag.h, M.bestTag.h / 2);
      drawSymbol(tagG, 'star', M.bestTag.x + 17, M.bestTag.y + M.bestTag.h / 2, 5.6, UI.amber, 1);
    };
    this.refreshBest = () => {
      const current = app.getBest()?.score ?? 0;
      bestTxt.setText(`${t('menu.best')}: ${formatScore(current, app.getLocale())}`);
      drawBestTag();
    };
    drawBestTag();
    tagG.setDepth(bestTxt.depth);
    this.children.bringToTop(bestTxt);
    bestTxt.setDepth(1);
    tagG.setDepth(0);

    // Version label (bottom-left)
    txt(this, M.version.x, M.version.y, `v${VERSION}`, {
      size: 9,
      weight: 800,
      color: '#FFE5A1',
      stroke: '#10192E',
      strokeThickness: 3,
      alpha: 0.8,
      originX: 0,
      originY: 1,
    });

    // Small paper plane doodle / sparkle accents around the title
    const sp = this.add
      .image(second.x + second.width + 3, M.title.y - 18, 'pp-spark')
      .setDisplaySize(19, 19)
      .setTint(UI.amber)
      .setAlpha(0.9);
    this.tweens.add({ targets: sp, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // -------------------------------------------------------------------------
  // Gameplay (playing + paused background)
  // -------------------------------------------------------------------------

  buildGameplay() {
    const L = this.layout;
    const app = this.bridge.getApp();
    const st = app.getRun();
    if (!st) return;
    this.play = {};
    if (L.mode === 'landscape') {
      // The courier stays in the margin between the instruments and the wheel.
      const size = Math.min(115, L.lh * 0.29);
      const courier = this.add.image(L.cx - 150, L.disc.y - 6, 'courier').setDisplaySize(size, size);
      if (this.mode === 'playing') {
        this.tweens.add({ targets: courier, y: courier.y - 5, yoyo: true, repeat: -1,
          duration: 1700, ease: 'Sine.easeInOut' });
      }
    }

    // Lane chute behind envelopes
    this.laneG = this.add.graphics();
    this.drawLane(st.currentTier);

    // Intake bay glow (tinted each frame by the telegraph state)
    this.bayGlow = this.add
      .image(L.disc.x, L.gateY + 2, 'pp-glow')
      .setDisplaySize(L.laneW * 1.8, 82)
      .setTint(UI.warm)
      .setAlpha(0.4)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.bayG = this.add.graphics();

    // Mailboxes
    for (const box of L.mailboxes.list) {
      const c = PAL[box.color];
      this.add
        .image(box.cx, box.top + box.h * 0.56, 'pp-glow')
        .setDisplaySize(box.w * 2.2, box.h * 1.55)
        .setTint(c.base)
        .setAlpha(0.2)
        .setBlendMode(Phaser.BlendModes.ADD);
      const root = buildMailbox(this, null, box);
      this.mailboxes[box.color] = root;
      this.mailboxBase[box.color] = root.y;
    }
    // Single warm wooden counter beneath the three boxes.
    const groundG = this.add.graphics();
    const mb = L.mailboxes;
    groundG.fillStyle(0x754133, 1);
    groundG.fillRect(mb.left - 14, mb.bottom, (mb.right + 14) - (mb.left - 14), 9);
    groundG.fillStyle(UI.brass, 0.9);
    groundG.fillRect(mb.left - 14, mb.bottom, (mb.right + 14) - (mb.left - 14), 2.5);
    groundG.fillStyle(UI.night, 0.5);
    groundG.fillRect(mb.left - 14, mb.bottom + 7, (mb.right + 14) - (mb.left - 14), 1.5);

    // Prism sorter disc (extra rainbow halo controlled while Rainbow is active)
    this.rainbowHalo = this.add
      .image(L.disc.x, L.disc.y, 'pp-glow')
      .setDisplaySize(L.disc.r * 6.4, L.disc.r * 6.4)
      .setTint(UI.rose)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    const disc = buildDisc(
      this,
      null,
      {
        x: L.disc.x,
        y: L.disc.y,
        r: L.disc.r,
        lobeOffset: L.disc.lobeOffset,
        lobeR: L.disc.lobeR,
        orbitR: L.disc.orbitR,
      },
      { initialRot: st.initialRot, glow: true, orbit: true },
    );
    disc.turn.degrees = -(st.initialRot + st.rotations) * 120;
    disc.turn.apply();
    this.disc = disc.root;
    this.discSpin = disc.turn;

    // Envelopes live in their own layer so the bay badge and HUD stay above them.
    this.envLayer = this.add.container(0, 0);

    // Warning exclamation badge near the intake bay
    const badge = this.add.container(L.cx + L.laneW / 2 - 5, L.gateY - 14);
    const bg = this.add.graphics();
    bg.fillStyle(0xff5d7e, 1);
    bg.fillCircle(0, 0, 11);
    bg.lineStyle(2.2, 0xfff6e6, 0.95);
    bg.strokeCircle(0, 0, 11);
    badge.add(bg);
    const bang = txt(this, 0, -0.5, '!', { size: 16, weight: 900, color: '#fff6e6' });
    badge.add(bang);
    badge.setAlpha(0);
    this.warnBadge = badge;

    // Keep the confirmation above the letter and the Rainbow glow.
    this.matchBadge = this.add.graphics({ x: L.cx - L.laneW / 2 - 4, y: L.gateY - 12 });
    this.matchBadge.fillStyle(0x0f2941).fillCircle(0, 0, 14);
    this.matchBadge.fillStyle(0x63ffe9).fillCircle(0, 0, 12);
    this.matchBadge.lineStyle(3, 0x103850);
    this.matchBadge.beginPath().moveTo(-6, 0).lineTo(-1, 5).lineTo(7, -5).strokePath();
    this.matchBadge.setVisible(false);

    this.buildHud(st);

    this.bannerText = this.addTextRef(
      txt(this, L.banner.x, L.banner.y, '', {
        size: L.banner.size,
        weight: 900,
        color: '#fff6e6',
        stroke: '#241046',
        strokeThickness: 4,
        shadow: { x: 0, y: 2, color: '#080314', blur: 4 },
        alpha: 0,
      }),
    );
    this.bannerText.setOrigin(0.5, 0.5);
  }

  drawLane(tier) {
    const L = this.layout;
    const g = this.laneG;
    if (!g) return;
    const c = TIER_COLOR[tier] || TIER_COLOR.calm;
    const x = L.cx - L.laneW / 2 + 8;
    const w = L.laneW - 16;
    const top = L.laneTop - 8;
    const bottom = L.gateY + 4;
    const h = bottom - top;
    g.clear();
    // Recessed ink-blue chute (deep ink, like the UI anchors).
    g.fillStyle(UI.night, 0.92);
    g.fillRoundedRect(x, top, w, h, 16);
    g.lineStyle(1.4, UI.ink, 0.9);
    g.strokeRoundedRect(x, top, w, h, 16);
    // Paired brass rails.
    g.lineStyle(2, UI.brass, 0.9);
    g.beginPath();
    g.moveTo(x + 6, top);
    g.lineTo(x + 6, bottom);
    g.moveTo(x + w - 6, top);
    g.lineTo(x + w - 6, bottom);
    g.strokePath();
    // Shaded top lip.
    g.fillStyle(UI.night2, 0.85);
    g.fillRoundedRect(x + 2, top + 2, w - 4, 14, 12);
    g.fillStyle(UI.brass);
    g.fillRoundedRect(x + 1, top, w - 2, 6, 3);
    g.fillStyle(UI.warm);
    g.fillRect(x + 4, top + 1, w - 8, 1.5);
    g.fillStyle(UI.ink);
    g.fillRoundedRect(x + 8, top + 7, w - 16, 5, 2);
    // Rivets on the inlet hood.
    for (let i = 0; i < 3; i++) {
      const fx = x + w * (0.25 + i * 0.25);
      g.fillStyle(UI.brass);
      g.fillCircle(fx, top + 3, 1.6);
      g.fillStyle(UI.night2);
      g.fillCircle(fx, top + 3, 0.9);
    }
    // Directional chevrons pointing down toward the intake.
    g.lineStyle(2, c.base, 0.8);
    for (let y = top + 22; y < bottom - 24; y += 42) {
      g.beginPath();
      g.moveTo(L.cx - 7, y);
      g.lineTo(L.cx, y + 6);
      g.lineTo(L.cx + 7, y);
      g.strokePath();
    }
  }

  buildHud(st) {
    const L = this.layout;
    const P = L.hud;

    const scorePlate = this.add.graphics();
    scorePlate.fillStyle(UI.night2, 0.82);
    scorePlate.fillRoundedRect(P.score.x - 11, -14, 111, 83, 13);
    scorePlate.lineStyle(1, UI.brass, 0.52);
    scorePlate.strokeRoundedRect(P.score.x - 11, -14, 111, 83, 13);

    const scoreLabel = this.addTextRef(
      txt(this, P.score.x, P.score.labelY, t('hud.score').toUpperCase(), {
        size: P.score.labelSize,
        weight: 900,
        color: '#FFE5A1',
        originX: 0,
        originY: 0.5,
        letterSpacing: 1,
        alpha: 0.85,
      }),
    );
    const scoreValue = this.addTextRef(
      txt(this, P.score.x, P.score.valueY, '0', {
        size: P.score.valueSize,
        weight: 900,
        color: '#fff6e6',
        originX: 0,
        originY: 0.5,
        shadow: { x: 0, y: 2, color: '#080314', blur: 0 },
      }),
    );
    const bestText = this.addTextRef(
      txt(this, P.best.x, P.best.y, '', {
        size: P.best.size,
        weight: 800,
        color: '#FFF1D2',
        originX: 0,
        originY: 0.5,
        alpha: 0.88,
      }),
    );

    // Timer pill
    this.timerG = this.add.graphics();
    const tcy = P.timer.y + P.timer.h / 2;
    this.timerText = this.addTextRef(
      txt(this, P.timer.x + 34, tcy, '1:30', {
        size: 17,
        weight: 900,
        color: '#fff6e6',
        originX: 0,
        originY: 0.5,
      }),
    );

    // Pause button visual (DOM hit area sits above it)
    const pr = P.pause;
    const pauseRoot = this.add.container(pr.x + pr.w / 2, pr.y + pr.h / 2);
    const pg = this.add.graphics();
    pg.fillStyle(0x0F1E36, 0.94);
    pg.fillRoundedRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 15);
    pg.lineStyle(1.6, UI.cream, 0.36);
    pg.strokeRoundedRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h, 15);
    pg.fillStyle(UI.cream, 0.95);
    pg.fillRoundedRect(-7.5, -9, 5, 18, 2);
    pg.fillRoundedRect(2.5, -9, 5, 18, 2);
    pauseRoot.add(pg);
    pauseRoot.setVisible(this.mode === 'playing');
    this.buttonVisuals.pause = pauseRoot;

    // Streak + tier pills
    this.streakG = this.add.graphics();
    this.streakText = this.addTextRef(
      txt(this, 0, 0, '', { size: 11.5, weight: 900, color: '#fff6e6', originX: 0.5, originY: 0.5 }),
    );
    this.tierG = this.add.graphics();
    this.tierText = this.addTextRef(
      txt(this, 0, 0, '', { size: 11.5, weight: 900, color: '#fff6e6', originX: 0, originY: 0.5 }),
    );

    // Wax seals
    this.sealsG = this.add.graphics();

    // Tutorial hint (visible until the first delivery)
    this.hintText = this.addTextRef(
      txt(this, L.hint.x, L.hint.y, t('hud.tutorial'), {
        size: 12.5,
        weight: 800,
        color: '#FFF1D2',
        originX: L.hint.originX,
        originY: 0.5,
        stroke: UI.inkCss,
        strokeThickness: 4,
      }),
    );

    this.hudRefs = { scoreLabel, scoreValue, bestText, timerText: this.timerText, streakText: this.streakText, tierText: this.tierText, hintText: this.hintText, pauseRoot };
    this.hudRects = {};
    this.lastHud = {};
    this.updateHud(st, true);
  }

  updateHud(st, force = false) {
    if (!this.hudRefs) return;
    const app = this.bridge.getApp();
    const loc = app.getLocale();
    const P = this.layout.hud;

    this.scoreText = this.hudRefs.scoreValue;
    this.setTextCached(this.scoreText, formatScore(st.score, loc));
    const bestScore = app.getBest() ? app.getBest().score : 0;
    const shownBest = Math.max(bestScore, st.score);
    this.setTextCached(this.hudRefs.bestText, `${t('hud.best')}: ${formatScore(shownBest, loc)}`);
    this.hudRefs.bestText.setColor(st.score > bestScore ? '#ffe08a' : '#FFF1D2');

    // Timer
    const remaining = remainingSeconds(st);
    const clockStr = formatClock(remaining);
    const critical = remaining <= 10.0001;
    if (force || this.lastHud.clockStr !== clockStr || this.lastHud.critical !== critical) {
      this.lastHud.clockStr = clockStr;
      this.lastHud.critical = critical;
      const tr = P.timer;
      const cy = tr.y + tr.h / 2;
      const g = this.timerG;
      g.clear();
      g.fillStyle(0x0F1E36, 0.92);
      g.fillRoundedRect(tr.x, tr.y, tr.w, tr.h, tr.h / 2);
      g.lineStyle(1.6, critical ? 0xff6b8b : UI.cream, critical ? 0.85 : 0.26);
      g.strokeRoundedRect(tr.x, tr.y, tr.w, tr.h, tr.h / 2);
      drawSymbol(g, 'clock', tr.x + 19, cy, 7.2, critical ? 0xff9db3 : UI.cream, 0.92);
      this.setTextCached(this.timerText, clockStr);
      this.timerText.setColor(critical ? '#ffb3c4' : '#fff6e6');
    }

    // Streak / rainbow pill
    const streakStr = st.rainbow ? `${t('hud.rainbow')} · ${st.streak}` : `${t('hud.streak')} ${st.streak}`;
    const streakKey = `${streakStr}|${st.rainbow}`;
    if (force || this.lastHud.streakKey !== streakKey) {
      this.lastHud.streakKey = streakKey;
      this.setTextCached(this.streakText, streakStr);
      fitText(this.streakText, P.streak.maxW - 20, 11.5, 8.5);
      const pillW = clamp(this.streakText.width + 22, 58, P.streak.maxW);
      const x = P.streak.align === 'center' ? P.streak.x - pillW / 2 : P.streak.x;
      const y = P.streak.y;
      const h = P.streak.h;
      const g = this.streakG;
      g.clear();
      g.fillStyle(st.rainbow ? 0x492138 : UI.night2, 0.92);
      g.fillRoundedRect(x, y, pillW, h, h / 2);
      g.lineStyle(1.6, st.rainbow ? 0xffc857 : UI.brass, st.rainbow ? 0.9 : 0.6);
      g.strokeRoundedRect(x, y, pillW, h, h / 2);
      this.streakText.setPosition(x + pillW / 2, y + h / 2);
      this.hudRects.streak = { x, y, w: pillW, h };
    }

    // Tier pill
    const tierKey = `${st.currentTier}|${loc}`;
    if (force || this.lastHud.tierKey !== tierKey) {
      this.lastHud.tierKey = tierKey;
      const c = TIER_COLOR[st.currentTier] || TIER_COLOR.calm;
      const label = t(`tier.${st.currentTier}`);
      this.setTextCached(this.tierText, label);
      fitText(this.tierText, P.tier.maxW - 38, 11.5, 8.5);
      const pillW = clamp(this.tierText.width + 40, 72, P.tier.maxW);
      const x = P.tier.align === 'center' ? P.tier.x - pillW / 2 : P.tier.x;
      const y = P.tier.y;
      const h = P.tier.h;
      const g = this.tierG;
      g.clear();
      g.fillStyle(0x0F1E36, 0.9);
      g.fillRoundedRect(x, y, pillW, h, h / 2);
      g.lineStyle(1.6, c.base, 0.72);
      g.strokeRoundedRect(x, y, pillW, h, h / 2);
      g.fillStyle(c.base, 1);
      g.fillCircle(x + 15, y + h / 2, 4.4);
      g.fillStyle(c.bright, 0.7);
      g.fillCircle(x + 13.6, y + h / 2 - 1.2, 1.5);
      this.tierText.setPosition(x + 26, y + h / 2);
      this.hudRects.tier = { x, y, w: pillW, h };
    }

    // Seals
    if (force || this.lastHud.seals !== st.seals) {
      this.lastHud.seals = st.seals;
      const S = P.seals;
      const g = this.sealsG;
      g.clear();
      const r = S.size / 2;
      for (let i = 0; i < 3; i++) {
        const sx = S.x + r + i * (S.size + S.gap);
        drawWaxSeal(g, sx, S.y, r, i >= st.seals);
      }
      this.hudRects.seals = { x: S.x, y: S.y - r, w: S.size * 3 + S.gap * 2, h: S.size };
    }

    // Tutorial hint fades once the first envelope has been delivered.
    this.hintText.setAlpha(st.sorted === 0 && st.misses === 0 ? 1 : 0);
  }

  // -------------------------------------------------------------------------
  // Pause overlay
  // -------------------------------------------------------------------------

  buildPauseOverlay() {
    const L = this.layout;
    const P = L.pause;
    const app = this.bridge.getApp();
    const st = app.getRun();
    const loc = app.getLocale();
    const scrim = this.add.graphics();
    scrim.fillStyle(0x060211, 0.68);
    scrim.fillRect(0, 0, L.lw, L.lh);

    const cg = this.add.graphics();
    drawDarkCard(cg, P.card.x, P.card.y, P.card.w, P.card.h, 26);

    const title = this.addTextRef(
      txt(this, P.title.x, P.title.y, t('pause.title'), {
        size: P.title.size,
        weight: 900,
        color: '#fff6e6',
        shadow: { x: 0, y: 2, color: '#080314', blur: 4 },
      }),
    );
    fitText(title, P.title.maxW, P.title.size, 20);
    const sub = this.addTextRef(txt(this, P.subtitle.x, P.subtitle.y, t('pause.subtitle'), { size: P.subtitle.size, weight: 700, color: '#FFE5A1' }));
    fitText(sub, P.subtitle.maxW, P.subtitle.size, 10);
    const status = this.addTextRef(
      txt(this, P.status.x, P.status.y, t('pause.status', { score: formatScore(st.score, loc), time: formatClock(remainingSeconds(st)) }), {
        size: P.status.size,
        weight: 800,
        color: '#ffe08a',
      }),
    );
    fitText(status, P.status.maxW, P.status.size, 10);

    for (const b of P.buttons) {
      const root = addButton(this, b.rect, b.variant, t(b.label), {
        fontSize: b.variant === 'primary' ? clamp(b.rect.h * 0.34, 16, 19) : clamp(b.rect.h * 0.33, 13, 16),
      });
      this.buttonVisuals[b.id] = root;
    }

    this.addTextRef(txt(this, P.hint.x, P.hint.y, t('pause.hint'), { size: P.hint.size, weight: 800, color: '#cbb8f5', alpha: 0.85 }));
  }

  // -------------------------------------------------------------------------
  // Result screen
  // -------------------------------------------------------------------------

  buildResult() {
    const L = this.layout;
    const R = L.result;
    const app = this.bridge.getApp();
    const res = app.getResult();
    if (!res) return;
    const loc = app.getLocale();
    const card = R.card;
    const g = this.add.graphics();
    drawPaperPanel(g, card.x, card.y, card.w, card.h, { radius: 24 });

    // Finished mail receipt: a stamped wax seal (cracked on failure).
    const stampG = this.add.graphics();
    drawWaxSeal(stampG, card.x + card.w - 42, card.y + (L.mode === 'portrait' ? 131 : 97), 21, res.reason !== 'time');

    const title = this.addTextRef(
      txt(this, R.title.x, R.title.y, res.reason === 'time' ? t('result.titleTime') : t('result.titleSeals'), {
        size: R.title.size,
        weight: 900,
        color: '#10192E',
      }),
    );
    fitText(title, R.title.maxW, R.title.size, 18);
    const subtitle = this.addTextRef(
      txt(this, R.subtitle.x, R.subtitle.y, res.reason === 'time' ? t('result.subTime') : t('result.subSeals'), {
        size: R.subtitle.size,
        weight: 700,
        color: '#5b6b7a',
        originY: 0.5,
        wrap: R.subtitle.maxW,
        lineSpacing: 1,
      }),
    );
    fitText(subtitle, R.subtitle.maxW, R.subtitle.size, 9.5);

    this.addTextRef(
      txt(this, R.scoreLabel.x, R.scoreLabel.y, t('result.score').toUpperCase(), {
        size: R.scoreLabel.size,
        weight: 900,
        color: '#5b6b7a',
        letterSpacing: 1.4,
      }),
    );
    const scoreText = this.addTextRef(
      txt(this, R.scoreValue.x, R.scoreValue.y, formatScore(res.score, loc), {
        size: R.scoreValue.size,
        weight: 900,
        color: '#10192E',
        shadow: { x: 0, y: 2, color: '#e7c9a0', blur: 0 },
      }),
    );
    fitText(scoreText, R.scoreValue.maxW, R.scoreValue.size, 22);

    const bestStr = res.newBest ? t('result.newBest') : t('result.best', { score: formatScore(res.best ? res.best.score : res.score, loc) });
    const bestLine = this.addTextRef(
      txt(this, R.bestLine.x, R.bestLine.y, bestStr, {
        size: R.bestLine.size,
        weight: 900,
        color: res.newBest ? '#c2571a' : '#5b6b7a',
      }),
    );
    fitText(bestLine, R.bestLine.maxW, R.bestLine.size, 10);
    if (res.newBest) {
      this.tweens.add({ targets: bestLine, alpha: 0.65, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // Stat tiles
    const tileData = [
      { label: t('result.sorted'), value: formatScore(res.sorted, loc) },
      { label: t('result.bestStreak'), value: formatScore(res.bestStreak, loc) },
      { label: t('result.rainbowSorts'), value: formatScore(res.rainbowSorts, loc) },
    ];
    const tg = this.add.graphics();
    for (let i = 0; i < R.tiles.length; i++) {
      const tile = R.tiles[i];
      tg.fillStyle(0x10192E, 0.08);
      tg.fillRoundedRect(tile.x, tile.y + 2, tile.w, tile.h, 13);
      tg.fillStyle(0xfff3df, 1);
      tg.fillRoundedRect(tile.x, tile.y, tile.w, tile.h, 13);
      tg.lineStyle(1.4, 0xe2c191, 0.9);
      tg.strokeRoundedRect(tile.x, tile.y, tile.w, tile.h, 13);
      const lab = this.addTextRef(
        txt(this, tile.x + tile.w / 2, tile.y + 17, tileData[i].label.toUpperCase(), {
          size: 8.5,
          weight: 900,
          color: '#5b6b7a',
          letterSpacing: 0.4,
        }),
      );
      fitText(lab, tile.w - 10, 8.5, 6.5);
      const val = this.addTextRef(
        txt(this, tile.x + tile.w / 2, tile.y + tile.h * 0.68, tileData[i].value, {
          size: 20,
          weight: 900,
          color: '#10192E',
        }),
      );
      fitText(val, tile.w - 12, 20, 12);
    }

    for (const b of R.buttons) {
      const root = addButton(this, b.rect, b.variant, t(b.label), {
        fontSize: b.variant === 'primary' ? clamp(b.rect.h * 0.34, 15, 19) : clamp(b.rect.h * 0.33, 13, 16),
      });
      this.buttonVisuals[b.id] = root;
    }

    this.addTextRef(
      txt(this, R.hint.x, R.hint.y, t('result.spaceHint'), {
        size: R.hint.size,
        weight: 800,
        color: '#5b6b7a',
      }),
    );

    // Celebrate a finished shift or a new best.
    if (res.newBest || res.reason === 'time') {
      this.spawnConfetti(L.cx, card.y + 18, res.newBest ? 34 : 20, RAINBOW_CSS, {
        spread: 430,
        up: 260,
        life: 1.1,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Live gameplay loop
  // -------------------------------------------------------------------------

  update(time, delta) {
    if (!this.ready || !this.layout) return;
    const dt = clamp((Number.isFinite(delta) ? delta : 16) / 1000, 0, 0.25);
    this.bridge.onFrame(dt);
    const app = this.bridge.getApp();
    this.mode = app.getMode();
    if (this.mode !== 'paused') this.clock += dt;

    if (this.play && (this.mode === 'playing' || this.mode === 'paused')) {
      const st = app.getRun();
      if (st) {
        this.syncEnvelopes(st);
        this.updateLiveVisuals(st);
      }
    }
    this.updateFx(dt);
  }

  syncEnvelopes(st) {
    if (!this.envLayer || !this.play) return;
    const L = this.layout;
    const size = L.env;
    const inFlight = getInFlight(st);
    const seen = new Set();
    const rainbow = st.rainbow ? RAINBOW_HEX[Math.floor(this.clock * 9) % RAINBOW_HEX.length] : null;
    for (const env of inFlight) {
      seen.add(env.id);
      let e = this.envMap.get(env.id);
      if (!e) {
        const root = this.add.container(L.cx, L.laneTop);
        const glow = this.add
          .image(0, 0, 'pp-glow')
          .setDisplaySize(size.w * 2.4, size.h * 3.0)
          .setTint(PAL[env.color].base)
          .setAlpha(0.3)
          .setBlendMode(Phaser.BlendModes.ADD);
        const body = this.add.graphics();
        drawEnvelopeBody(body, size.w, size.h, env.color);
        const warn = this.add.graphics();
        warn.lineStyle(2.8, 0xff5d7e, 0.95);
        warn.strokeRoundedRect(-size.w / 2 - 5, -size.h / 2 - 5, size.w + 10, size.h + 10, 10);
        warn.setVisible(false);
        root.add([glow, body, warn]);
        this.envLayer.add(root);
        e = { root, glow, body, warn };
        this.envMap.set(env.id, e);
      }
      const p = clamp(env.progress, 0, 1);
      const startY = L.laneTop + size.h * 0.45;
      const endY = L.gateY - size.h * 0.35;
      const sway = Math.sin(env.id * 1.7 + p * 6.2) * (1 - p) * 4.5;
      e.root.setPosition(L.cx + sway, startY + (endY - startY) * p);
      e.root.setAlpha(clamp(p / 0.07, 0, 1));
      const sc = 0.84 + 0.16 * Math.min(1, p / 0.3);
      e.root.setScale(sc);

      if (env.warning) {
        const pulse = 0.6 + 0.4 * Math.sin(this.clock * 13);
        e.warn.setVisible(true).setAlpha(0.55 + 0.45 * pulse);
        e.glow.setTint(0xff5d7e).setAlpha(0.55 + 0.35 * pulse);
        e.root.setAngle(Math.sin(this.clock * 22) * 2.2);
      } else if (env.locked) {
        e.warn.setVisible(false);
        e.glow.setTint(rainbow || PAL[env.color].base).setAlpha(0.42 + 0.12 * Math.sin(this.clock * 7));
        e.root.setAngle(0);
      } else {
        e.warn.setVisible(false);
        e.glow.setTint(rainbow || PAL[env.color].base).setAlpha(0.3);
        e.root.setAngle(Math.sin(this.clock * 3 + env.id) * 1.1);
      }
    }
    // Remove envelopes that were resolved without an FX detach (e.g. debug jumps).
    for (const [id, e] of this.envMap) {
      if (!seen.has(id)) {
        e.root.destroy();
        this.envMap.delete(id);
      }
    }
  }

  updateLiveVisuals(st) {
    const L = this.layout;
    const inFlight = getInFlight(st);
    const lead = inFlight[0];
    const warning = !!(lead && lead.warning);
    const locked = lead?.color === intakeColor(st);
    this.matchBadge.setVisible(locked);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 12);
    let bayColor = UI.night2;
    let bayAlpha = 0.3;
    if (warning) {
      bayColor = 0xff5d7e;
      bayAlpha = 0.55 + 0.35 * pulse;
    } else if (locked) {
      bayColor = PAL.teal.bright;
      bayAlpha = 0.66 + 0.12 * pulse;
    }
    this.bayGlow.setTint(bayColor).setAlpha(bayAlpha);

    // Bay mouth
    const g = this.bayG;
    g.clear();
    const bx = L.cx - 31;
    const by = L.gateY - 3;
    g.fillStyle(0x0F1E36, 0.92);
    g.fillRoundedRect(bx, by, 62, 14, 7);
    g.lineStyle(locked ? 3.5 : 2.2, warning ? 0xff5d7e : locked ? 0x63ffe9 : UI.night2, warning || locked ? 1 : 0.6);
    g.strokeRoundedRect(bx, by, 62, 14, 7);

    // Exclamation badge for wrong lobe at the bay
    if (warning) {
      this.warnBadge.setAlpha(1).setScale(0.92 + 0.16 * pulse);
    } else if (this.warnBadge.alpha > 0) {
      this.warnBadge.setAlpha(0);
    }

    // Rainbow halo pulse
    if (st.rainbow) {
      const hex = RAINBOW_HEX[Math.floor(this.clock * 8) % RAINBOW_HEX.length];
      this.rainbowHalo.setTint(hex).setAlpha(0.34 + 0.14 * pulse);
    } else {
      this.rainbowHalo.setAlpha(0);
    }

    this.updateHud(st);
  }

  updateFx(dt) {
    // Confetti / particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        p.img.destroy();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.img.x += p.vx * dt;
      p.img.y += p.vy * dt;
      p.img.angle += p.vr * dt;
      const k = 1 - p.life / p.max;
      p.img.setAlpha(clamp(k * 1.6, 0, 1));
    }
    // Floating labels
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life += dt;
      if (f.life >= f.max) {
        f.text.destroy();
        this.floaters.splice(i, 1);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Game events -> visual/audio-less feedback
  // -------------------------------------------------------------------------

  handleEvents(events) {
    if (!events || !events.length) return;
    const app = this.bridge.getApp();
    if (app.getMode() === 'menu') return;
    for (const ev of events) {
      if (!this.play) continue;
      if (ev.type === 'rotate') this.animateRotate(ev);
      else if (ev.type === 'tierChanged') this.onTierChanged(ev);
      else if (ev.type === 'sorted') this.onSorted(ev);
      else if (ev.type === 'ended') {
        // The results card waits for the last delivery animation. Paint the
        // final clock, seals and intake now, before normal updates stop.
        const run = app.getRun();
        this.syncEnvelopes(run);
        this.updateLiveVisuals(run);
        this.hudRefs.pauseRoot.setVisible(false);
      }
    }
  }

  animateRotate(ev) {
    if (!this.discSpin) return;
    const st = this.bridge.getApp().getRun();
    if (!st) return;
    const target = -(st.initialRot + ev.rotations) * 120;
    this.tweens.killTweensOf(this.discSpin);
    this.tweens.add({ targets: this.discSpin, degrees: target, onUpdate: () => this.discSpin.apply(), duration: 170, ease: 'Back.easeOut' });
    const L = this.layout;
    this.glowRing(L.disc.x, L.disc.y, L.disc.r * 2.2, L.disc.r * 4.2, UI.warm, 260, 0.55);
  }

  onTierChanged(ev) {
    this.drawLane(ev.tier);
    const c = TIER_COLOR[ev.tier] || TIER_COLOR.calm;
    this.showBanner(t(`banner.${ev.tier}`), c.soft);
  }

  onSorted(ev) {
    const L = this.layout;
    const size = L.env;
    const env = ev.envelope;
    const e = this.envMap.get(env.id);
    if (e) this.envMap.delete(env.id);
    const startX = e ? e.root.x : L.cx;
    const startY = e ? e.root.y : L.gateY - size.h * 0.35;

    if (ev.correct) {
      const box = L.mailboxes.list.find((b) => b.color === env.color);
      const targetX = box ? box.slotX : L.cx;
      const targetY = box ? box.slotY : L.gateY;
      const droot = e ? e.root : null;
      if (droot) {
        this.tweens.killTweensOf(droot);
        droot.setAngle(0);
        this.tweens.add({
          targets: droot,
          x: targetX,
          y: targetY,
          scaleX: 0.5,
          scaleY: 0.5,
          angle: 200,
          duration: 250,
          ease: 'Cubic.easeIn',
          onComplete: () => droot.destroy(),
        });
      }
      // Mailbox hop
      const mb = box ? this.mailboxes[box.color] : null;
      if (mb) {
        const baseY = this.mailboxBase[box.color];
        this.tweens.killTweensOf(mb);
        mb.y = baseY;
        this.tweens.add({ targets: mb, y: baseY - 10, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
      }
      // Burst + glow at the mailbox slot
      const palette = ev.rainbow
        ? RAINBOW_CSS
        : [PAL[env.color].css, PAL[env.color].soft, '#fff6e6'];
      this.spawnConfetti(targetX, targetY, ev.rainbow ? 16 : 10, palette, {
        spread: 230,
        up: 210,
        life: 0.7,
      });
      this.glowRing(targetX, targetY, box ? box.w * 0.9 : 60, box ? box.w * 2.2 : 150, PAL[env.color].base, 380, 0.6);
      // Floating score
      const scoreY = box ? box.top - 4 : targetY;
      // The center mailbox sits directly below the intake in landscape.
      const scoreX = L.mode === 'landscape' && targetX === L.cx ? L.cx + L.disc.r + 39 : targetX;
      const rise = L.mode === 'portrait' ? 26 : 44;
      this.showFloat(
        `+${formatScore(ev.points, this.bridge.getApp().getLocale())}`,
        scoreX,
        scoreY,
        ev.rainbow ? '#ffe08a' : '#fff6e6',
        ev.rainbow ? 20 : 17,
        rise,
      );

      if (ev.isPrismMilestone) this.celebratePrism(ev, scoreY);
      else if (ev.rainbowStarted) this.showBanner(t('banner.rainbow'), '#ffe08a');
    } else {
      // Wrong lobe: X-stamp + envelope dropped into the wrong mailbox + cracked seal.
      const wrongBox = L.mailboxes.list.find((b) => b.color === ev.intake) || L.mailboxes.list[0];
      const targetX = wrongBox ? wrongBox.slotX : L.cx;
      const targetY = wrongBox ? wrongBox.slotY : L.gateY;
      const droot = e ? e.root : null;
      if (droot) {
        this.tweens.killTweensOf(droot);
        this.tweens.add({
          targets: droot,
          x: targetX,
          y: targetY,
          scaleX: 0.46,
          scaleY: 0.46,
          angle: 340,
          alpha: 0.12,
          duration: 360,
          ease: 'Cubic.easeIn',
          onComplete: () => droot.destroy(),
        });
      }
      this.showXStamp(startX, startY);
      this.flashScreen(0xff5d7e, 0.15, 200);
      this.cameras.main.shake(150, 0.005);
      this.showBanner(`${t('hud.wrongSlot')} ${t('banner.sealCracked')}`, '#ffb3c4');
      const S = L.hud.seals;
      this.showFloat(t('float.sealLost'), S.x + 38, S.y + 24, '#ff9db3', 14, L.mode === 'portrait' ? 18 : 36);
      // small burst of dusty rose puffs at the cracked seal
      this.spawnConfetti(S.x + 38, S.y, 6, ['#6e5a96', '#ff6b8b', '#3a2270'], {
        spread: 120,
        up: 110,
        life: 0.5,
      });
    }
  }

  showXStamp(x, y) {
    const stamp = this.add.container(x, y).setAngle(-10).setScale(1.7).setAlpha(0.98);
    const g = this.add.graphics();
    g.fillStyle(0x0F1E36, 0.62);
    g.fillCircle(0, 0, 22);
    g.lineStyle(4, 0xff6b8b, 0.96);
    g.strokeCircle(0, 0, 22);
    g.beginPath();
    g.moveTo(-9, -9);
    g.lineTo(9, 9);
    g.strokePath();
    g.beginPath();
    g.moveTo(9, -9);
    g.lineTo(-9, 9);
    g.strokePath();
    stamp.add(g);
    this.tweens.add({ targets: stamp, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: stamp,
      alpha: 0,
      y: y + 12,
      delay: 430,
      duration: 230,
      onComplete: () => stamp.destroy(),
    });
  }

  celebratePrism(ev, y) {
    const L = this.layout;
    this.showBanner(t('banner.streak', { streak: ev.streak }), '#ffd0e4');
    this.flashScreen(0xffc857, 0.16, 320);
    // Big confetti storm + expanding prism rings across the stage
    this.spawnConfetti(L.cx, L.banner.y - 8, 40, RAINBOW_CSS, { spread: 520, up: 340, life: 1.25 });
    this.spawnConfetti(L.cx, L.gateY, 22, RAINBOW_CSS, { spread: 360, up: 280, life: 1.0 });
    for (let i = 0; i < 4; i++) {
      this.glowRing(L.cx, L.disc.y, L.disc.r * 2, L.disc.r * (7 + i * 1.4), RAINBOW_HEX[i % RAINBOW_HEX.length], 620 + i * 90, 0.55);
    }
    const prism = this.add
      .image(L.cx, y - 28, 'pp-spark')
      .setDisplaySize(54, 54)
      .setTint(0xffe08a)
      .setAlpha(0.95)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: prism,
      y: y - 70,
      alpha: 0,
      scaleX: 1.8,
      scaleY: 1.8,
      angle: 120,
      duration: 900,
      ease: 'Quad.easeOut',
      onComplete: () => prism.destroy(),
    });
  }

  // -------------------------------------------------------------------------
  // External feedback hooks (DOM overlay hover/press) and debug introspection
  // -------------------------------------------------------------------------

  buttonPress(id, pressed) {
    const v = this.buttonVisuals ? this.buttonVisuals[id] : null;
    if (!v) return;
    this.tweens.killTweensOf(v);
    this.tweens.add({ targets: v, scaleX: pressed ? 0.96 : 1, scaleY: pressed ? 0.96 : 1, duration: 80, ease: 'Quad.easeOut' });
  }

  buttonHover(id, hovered) {
    const v = this.buttonVisuals ? this.buttonVisuals[id] : null;
    if (!v) return;
    if (id === 'pause') {
      this.tweens.add({ targets: v, scaleX: hovered ? 1.05 : 1, scaleY: hovered ? 1.05 : 1, duration: 90, ease: 'Quad.easeOut' });
    }
  }

  getTextSnapshot() {
    const out = [];
    const walk = (obj) => {
      if (!obj) return;
      if (obj.type === 'Text' && typeof obj.text === 'string' && obj.text.length > 0) {
        out.push({ text: obj.text, alpha: obj.alpha, visible: obj.visible });
      }
      if (Array.isArray(obj.list)) obj.list.forEach(walk);
    };
    for (const child of this.children.list) walk(child);
    return out;
  }

  getHudBounds() {
    if (!this.hudRefs || !this.hudRects) return null;
    const box = (textObj) => {
      if (!textObj) return null;
      const b = textObj.getBounds();
      return { x: b.x, y: b.y, w: b.width, h: b.height, text: textObj.text };
    };
    return {
      mode: this.mode,
      scoreLabel: box(this.hudRefs.scoreLabel),
      scoreValue: box(this.hudRefs.scoreValue),
      best: box(this.hudRefs.bestText),
      timer: box(this.hudRefs.timerText),
      timerRect: { ...this.layout.hud.timer },
      streak: box(this.hudRefs.streakText),
      streakRect: this.hudRects.streak ? { ...this.hudRects.streak } : null,
      tier: box(this.hudRefs.tierText),
      tierRect: this.hudRects.tier ? { ...this.hudRects.tier } : null,
      seals: this.hudRects.seals ? { ...this.hudRects.seals } : null,
      pauseRect: { ...this.layout.hud.pause },
      laneTop: this.layout.laneTop,
      lw: this.layout.lw,
      lh: this.layout.lh,
    };
  }

  getDebugVisuals() {
    const L = this.layout;
    return {
      mode: this.mode,
      artwork: this.city && {
        city: this.city.texture.key,
        width: this.city.displayWidth,
        height: this.city.displayHeight,
        courierLoaded: this.textures.exists('courier'),
      },
      displayedSeals: this.lastHud.seals,
      displayedTime: this.lastHud.clockStr,
      matchVisible: !!this.matchBadge?.visible,
      warningBadgeAlpha: this.warnBadge ? this.warnBadge.alpha : 0,
      bayGlowTint: this.bayGlow ? this.bayGlow.tintTopLeft : null,
      bayGlowAlpha: this.bayGlow ? this.bayGlow.alpha : 0,
      envCount: this.envMap ? this.envMap.size : 0,
      discAngle: this.play ? this.discSpin.degrees : null,
      rainbowHaloAlpha: this.rainbowHalo ? this.rainbowHalo.alpha : 0,
      bannerText: this.bannerText ? this.bannerText.text : '',
      bannerAlpha: this.bannerText ? this.bannerText.alpha : 0,
      hintAlpha: this.hintText ? this.hintText.alpha : 0,
      particles: this.particles ? this.particles.length : 0,
      bounds: L ? { lw: L.lw, lh: L.lh, layoutMode: L.mode } : null,
    };
  }
}

export { RESULT_DELAY };
