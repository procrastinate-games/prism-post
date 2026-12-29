// Original vector/runtime art helpers for Prism Post.
// Everything drawn here is generated in code (no external images) and shared by
// the menu, gameplay and overlay screens.

import Phaser from 'phaser';
import { COLORS, RING, SYMBOL_BY_COLOR } from '../game/constants.js';
import { clamp } from './layout.js';

export const PAL = {
  rose: { base: 0xff7fb0, bright: 0xffc2db, deep: 0xc93b78, dark: 0x7a1f4a, css: '#ff7fb0', soft: '#ffe1ea', ink: '#7a1f4a' },
  amber: { base: 0xffc857, bright: 0xffe6ad, deep: 0xd98a1c, dark: 0x7d4a0a, css: '#ffc857', soft: '#fff0c9', ink: '#7d4a0a' },
  teal: { base: 0x49dccb, bright: 0xbafcf2, deep: 0x1c9f96, dark: 0x0c5450, css: '#49dccb', soft: '#d9f7f2', ink: '#0c5450' },
};

export const RAINBOW_CSS = ['#ff7fb0', '#ffc857', '#49dccb', '#b497ff'];
export const RAINBOW_HEX = [0xff7fb0, 0xffc857, 0x49dccb, 0xb497ff];

export const UI = {
  night: 0x150b2e,
  night2: 0x221247,
  night3: 0x2c185a,
  cream: 0xfff6e6,
  ink: 0x2a1650,
  inkCss: '#2a1650',
  creamCss: '#fff6e6',
  violet: 0xb497ff,
  violetCss: '#b497ff',
  rose: 0xff7fb0,
  roseCss: '#ff7fb0',
  amber: 0xffc857,
  amberCss: '#ffc857',
  teal: 0x49dccb,
  tealCss: '#49dccb',
  paperCss: '#fff6e6',
  paperInk: '#2a1650',
  paperMuted: '#6f5590',
  coral: 0xff6b8b,
};

export const TIER_COLOR = { calm: PAL.teal, brisk: PAL.amber, express: PAL.rose };

// ---------------------------------------------------------------------------
// Symbols
// ---------------------------------------------------------------------------

function arcPoints(cx, cy, r, a0, a1, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

/** Draw one of the four original symbols centred on (x, y) with radius r. */
export function drawSymbol(g, kind, x, y, r, color, alpha = 1) {
  if (kind === 'heart') {
    g.fillStyle(color, alpha);
    g.fillCircle(x - r * 0.42, y - r * 0.16, r * 0.5);
    g.fillCircle(x + r * 0.42, y - r * 0.16, r * 0.5);
    g.fillTriangle(x - r * 0.9, y + r * 0.02, x + r * 0.9, y + r * 0.02, x, y + r * 0.98);
  } else if (kind === 'star') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r * 1.05 : r * 0.48;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: x + Math.cos(a) * rad, y: y + Math.sin(a) * rad });
    }
    g.fillStyle(color, alpha);
    g.fillPoints(pts, true);
  } else if (kind === 'moon') {
    // Crescent: outer arc (56°..304°) minus a shifted inner arc, as one polygon.
    const outer = arcPoints(x, y, r, (56 * Math.PI) / 180, (304 * Math.PI) / 180, 18);
    const inner = arcPoints(x + r * 0.34, y, r * 0.86, (-75.7 * Math.PI) / 180, (-284.3 * Math.PI) / 180, 16);
    g.fillStyle(color, alpha);
    g.fillPoints(outer.concat(inner), true);
  } else if (kind === 'prism') {
    g.fillStyle(color, alpha);
    g.fillTriangle(x, y - r, x + r * 1.02, y + r * 0.8, x - r * 1.02, y + r * 0.8);
  } else if (kind === 'spark') {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.3;
      const a = (i * Math.PI) / 4;
      pts.push({ x: x + Math.cos(a) * rad, y: y + Math.sin(a) * rad });
    }
    g.fillStyle(color, alpha);
    g.fillPoints(pts, true);
  } else if (kind === 'envelope') {
    g.fillStyle(color, alpha);
    g.fillRoundedRect(x - r, y - r * 0.72, r * 2, r * 1.44, r * 0.22);
    g.lineStyle(Math.max(1.2, r * 0.2), UI.ink, 0.75);
    g.beginPath();
    g.moveTo(x - r * 0.86, y - r * 0.56);
    g.lineTo(x, y + r * 0.1);
    g.lineTo(x + r * 0.86, y - r * 0.56);
    g.strokePath();
  } else if (kind === 'clock') {
    g.lineStyle(Math.max(1.6, r * 0.24), color, alpha);
    g.strokeCircle(x, y, r * 0.82);
    g.lineStyle(Math.max(1.6, r * 0.22), color, alpha);
    g.beginPath();
    g.moveTo(x, y - r * 0.5);
    g.lineTo(x, y);
    g.lineTo(x + r * 0.4, y + r * 0.22);
    g.strokePath();
  }
}

export function symbolForColor(color) {
  return SYMBOL_BY_COLOR[color];
}

// ---------------------------------------------------------------------------
// Text helper
// ---------------------------------------------------------------------------

let activeTextResolution = 2;

/** Called by the scene when the layout (device-pixel zoom) changes. */
export function setActiveTextResolution(res) {
  activeTextResolution = res;
}

export function getActiveTextResolution() {
  return activeTextResolution;
}

/**
 * Create a Phaser Text with the project's fonts and consistent defaults.
 * family: 'ui' (Nunito) or 'display' (Pacifico).
 */
export function txt(scene, x, y, str, opts = {}) {
  const {
    size = 14,
    weight = 700,
    color = UI.creamCss,
    family = 'ui',
    align = 'center',
    originX = 0.5,
    originY = 0.5,
    alpha = 1,
    stroke = null,
    strokeThickness = 0,
    shadow = null,
    wrap = 0,
    letterSpacing = 0,
    lineSpacing = 0,
    maxW = 0,
    fixedWidth = 0,
    resolution = activeTextResolution,
  } = opts;
  const style = {
    fontFamily: family === 'display' ? 'Pacifico, "Nunito", cursive' : 'Nunito, "Segoe UI", sans-serif',
    fontStyle: family === 'display' ? '400' : String(weight),
    fontSize: `${size}px`,
    color,
    align,
    stroke: stroke || '#000000',
    strokeThickness,
    lineSpacing,
  };
  if (wrap) style.wordWrap = { width: wrap, useAdvancedWrap: true };
  if (fixedWidth) style.fixedWidth = fixedWidth;
  const text = scene.add.text(x, y, str, style);
  text.setOrigin(originX, originY);
  if (letterSpacing) text.setLetterSpacing(letterSpacing);
  if (shadow) text.setShadow(shadow.x || 0, shadow.y || 0, shadow.color || '#000000', shadow.blur || 0, false, true);
  if (alpha !== 1) text.setAlpha(alpha);
  text.setResolution(resolution);
  if (maxW) text.setData('maxW', maxW);
  return text;
}

/** Shrink a text's font size until it fits maxW (never below minSize). */
export function fitText(text, maxW, startSize, minSize = 9) {
  if (!(maxW > 0)) return text;
  let size = startSize;
  text.setFontSize(size);
  let guard = 0;
  while (text.width > maxW && size > minSize && guard++ < 40) {
    size = Math.max(minSize, size - 0.5);
    text.setFontSize(size);
  }
  return text;
}

// ---------------------------------------------------------------------------
// Pills and buttons (canvas textures with real gradients)
// ---------------------------------------------------------------------------

function rrPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Create (or reuse) a 2x-resolution pill texture for a button/chip.
 * variant: primary | secondary | ghost | dark | amber | paper
 */
export function ensurePill(scene, variant, w, h, forceKey = null) {
  const ww = Math.max(8, Math.round(w));
  const hh = Math.max(8, Math.round(h));
  const key = forceKey || `pp-pill-${variant}-${ww}x${hh}`;
  if (scene.textures.exists(key)) return key;
  const scale = 2;
  const cw = ww * scale;
  const ch = hh * scale;
  const tex = scene.textures.createCanvas(key, cw, ch);
  const ctx = tex.getContext();
  const r = ch / 2;
  ctx.clearRect(0, 0, cw, ch);

  // Soft bottom lip (baked 3D edge)
  ctx.save();
  rrPath(ctx, 1, 1, cw - 2, ch - 2, r);
  if (variant === 'primary') {
    const g = ctx.createLinearGradient(0, 0, cw, 0);
    g.addColorStop(0, '#b497ff');
    g.addColorStop(0.48, '#ff93c2');
    g.addColorStop(1, '#ffc857');
    ctx.fillStyle = g;
  } else if (variant === 'secondary') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(1, '#ffe6c2');
    ctx.fillStyle = g;
  } else if (variant === 'amber') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#ffe08a');
    g.addColorStop(1, '#ffc857');
    ctx.fillStyle = g;
  } else if (variant === 'ghost') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#3a2474');
    g.addColorStop(1, '#281552');
    ctx.fillStyle = g;
  } else {
    // dark
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, 'rgba(58,36,108,0.95)');
    g.addColorStop(1, 'rgba(30,16,64,0.95)');
    ctx.fillStyle = g;
  }
  ctx.fill();
  ctx.restore();

  // Glossy top band
  ctx.save();
  rrPath(ctx, 1, 1, cw - 2, ch - 2, r);
  ctx.clip();
  const gloss = ctx.createLinearGradient(0, 0, 0, ch * 0.55);
  gloss.addColorStop(0, variant === 'secondary' || variant === 'amber' ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.34)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  rrPath(ctx, 8, 4, cw - 16, ch * 0.46, ch * 0.23);
  ctx.fill();
  // Bottom shade
  const shade = ctx.createLinearGradient(0, ch * 0.62, 0, ch);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, variant === 'secondary' || variant === 'amber' ? 'rgba(160,84,120,0.24)' : 'rgba(20,6,50,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, ch * 0.5, cw, ch * 0.5);
  ctx.restore();

  // Border
  ctx.save();
  rrPath(ctx, 2, 2, cw - 4, ch - 4, r - 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle =
    variant === 'secondary' || variant === 'amber'
      ? 'rgba(42,22,80,0.55)'
      : variant === 'ghost' || variant === 'dark'
        ? 'rgba(255,246,230,0.42)'
        : 'rgba(42,22,80,0.5)';
  ctx.stroke();
  ctx.restore();

  tex.refresh();
  return key;
}

/**
 * Add a fully drawn button (shadow + pill + label) to the scene (or `opts.container`).
 * Returns the container (positioned at the rect centre) for hover/press feedback.
 */
export function addButton(scene, rect, variant, label, opts = {}) {
  const { mapKey = null, fontSize = null, container = null } = opts;
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const root = scene.add.container(cx, cy);
  const shadowKey = ensureShadow(scene, w, h);
  const shadow = scene.add.image(0, 4, shadowKey).setDisplaySize(w, h).setAlpha(0.55);
  root.add(shadow);
  const key = ensurePill(scene, variant, w, h);
  root.add(scene.add.image(0, 0, key).setDisplaySize(w, h));
  const dark = variant === 'primary' || variant === 'secondary' || variant === 'amber';
  const size = fontSize || (variant === 'primary' ? clamp(h * 0.36, 15, 19) : clamp(h * 0.33, 13, 16.5));
  const text = txt(scene, 0, dark ? -0.5 : -0.5, label, {
    size,
    weight: 900,
    color: dark ? '#2a1650' : '#fff6e6',
    maxW: w - 22,
  });
  fitText(text, w - 22, size, 10);
  root.add(text);
  if (container) container.add(root);
  if (mapKey) {
    root.setSize(w, h);
    root.setData('baseScale', 1);
  }
  return root;
}

export function ensureShadow(scene, w, h) {
  const ww = Math.max(8, Math.round(w));
  const hh = Math.max(8, Math.round(h));
  const key = `pp-shadow-${ww}x${hh}`;
  if (scene.textures.exists(key)) return key;
  const cw = ww * 2;
  const ch = hh * 2;
  const tex = scene.textures.createCanvas(key, cw, ch);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.shadowColor = 'rgba(8,3,22,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 8;
  rrPath(ctx, 10, 10, cw - 20, ch - 20, (ch - 20) / 2);
  ctx.fillStyle = 'rgba(14,6,34,0.55)';
  ctx.fill();
  ctx.restore();
  tex.refresh();
  return key;
}

// ---------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------

/** Warm paper postcard panel with airmail stripes; ink-friendly. Returns nothing. */
export function drawPaperPanel(g, x, y, w, h, opts = {}) {
  const { radius = 22, stripe = true, tape = false } = opts;
  // drop shadow
  g.fillStyle(0x080314, 0.45);
  g.fillRoundedRect(x + 5, y + 7, w, h, radius);
  // base paper
  g.fillStyle(0xfff3df, 1);
  g.fillRoundedRect(x, y, w, h, radius);
  // stripes band on top (kept inside the rounded corners)
  if (stripe) {
    const bandH = 7.5;
    const cols = [PAL.rose.base, 0xfff6e6, PAL.teal.base, 0xfff6e6, PAL.amber.base, 0xfff6e6];
    const inset = radius + 4;
    const step = 15;
    let i = 0;
    for (let sx = x + inset; sx < x + w - inset; sx += step) {
      const c = cols[i % cols.length];
      g.fillStyle(c, 1);
      const sw = Math.min(step, x + w - inset - sx);
      if (sw > 0.5) g.fillRect(sx, y + 4.5, sw, bandH);
      i++;
    }
    // inner paper body below the band
    g.fillStyle(0xfff9ee, 1);
    g.fillRoundedRect(x + 4, y + 15, w - 8, h - 19, Math.max(6, radius - 5));
  }
  // subtle edge tint + border
  g.lineStyle(2, 0xd8b78c, 0.9);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, radius);
  g.lineStyle(1, 0xffffff, 0.55);
  g.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(4, radius - 4));
  if (tape) {
    drawTape(g, x + w / 2, y + 1, 84, 20, PAL.amber.base, -0.05);
  }
}

/** Dark UI card for pause and HUD panels. */
export function drawDarkCard(g, x, y, w, h, radius = 26) {
  g.fillStyle(0x080314, 0.5);
  g.fillRoundedRect(x + 5, y + 8, w, h, radius);
  g.fillStyle(0x241348, 0.97);
  g.fillRoundedRect(x, y, w, h, radius);
  g.fillStyle(0x3a2270, 0.55);
  g.fillRoundedRect(x + 6, y + 5, w - 12, Math.min(42, h * 0.3), Math.max(6, radius - 8));
  g.lineStyle(2, UI.cream, 0.22);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, radius);
  g.lineStyle(1, UI.violet, 0.3);
  g.strokeRoundedRect(x + 7, y + 7, w - 14, h - 14, Math.max(6, radius - 7));
}

export function drawTape(g, x, y, w, h, color, rot = 0) {
  g.save();
  g.translateCanvas(x, y);
  g.rotateCanvas(rot);
  g.fillStyle(color, 0.88);
  g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle(0xffffff, 0.35);
  for (let i = -w / 2 + 6; i < w / 2 - 2; i += 12) g.fillRect(i, -h / 2, 3, h);
  g.fillStyle(0x1b0c36, 0.18);
  g.fillRect(-w / 2, h / 2 - 2.5, w, 2.5);
  g.restore();
}

// ---------------------------------------------------------------------------
// Wax seals
// ---------------------------------------------------------------------------

export function drawWaxSeal(g, x, y, r, cracked = false) {
  if (cracked) {
    g.fillStyle(0x35225a, 0.9);
    g.fillCircle(x, y, r);
    g.lineStyle(1.6, 0x6e5a96, 0.9);
    g.strokeCircle(x, y, r);
    // crack lines
    g.lineStyle(1.8, 0x120826, 0.95);
    g.beginPath();
    g.moveTo(x - r * 0.62, y - r * 0.5);
    g.lineTo(x - r * 0.12, y - r * 0.12);
    g.lineTo(x - r * 0.3, y + r * 0.12);
    g.lineTo(x + r * 0.2, y + r * 0.5);
    g.strokePath();
    g.beginPath();
    g.moveTo(x - r * 0.12, y - r * 0.12);
    g.lineTo(x + r * 0.5, y - r * 0.42);
    g.strokePath();
    g.beginPath();
    g.moveTo(x - r * 0.3, y + r * 0.12);
    g.lineTo(x + r * 0.05, y + r * 0.68);
    g.strokePath();
    return;
  }
  // wax body
  g.fillStyle(0x9c1d44, 0.95);
  g.fillCircle(x + 0.8, y + 1.4, r);
  g.fillStyle(UI.coral, 1);
  g.fillCircle(x, y, r - 0.6);
  g.lineStyle(1.6, 0xffd3dd, 0.65);
  g.strokeCircle(x, y, r - 0.8);
  g.lineStyle(1.4, 0xb12a52, 0.85);
  g.strokeCircle(x, y, r * 0.72);
  drawSymbol(g, 'heart', x, y + r * 0.04, r * 0.36, 0xfff1e6, 0.95);
  g.fillStyle(0xffffff, 0.55);
  g.fillCircle(x - r * 0.38, y - r * 0.42, r * 0.14);
}

// ---------------------------------------------------------------------------
// Prism sorter disc
// ---------------------------------------------------------------------------

/**
 * Build the three-lobe rotary sorter as a container centred on (0,0).
 * Lobe j sits at screen angle -90 + 120*j in container space, so rotating the
 * container by -(initialRot + rotations) * 120 brings RING[rot] to the top.
 */
export function buildDisc(scene, parent, geo, opts = {}) {
  const { r, lobeOffset, lobeR, orbitR } = geo;
  const { glow = true, orbit = true, initialRot = 0 } = opts;
  const root = scene.add.container(geo.x, geo.y);
  const spin = scene.add.container(0, 0);
  root.add(spin);
  if (glow) {
    const halo = scene.add.image(0, 0, 'pp-glow').setDisplaySize(r * 5.2, r * 5.2).setTint(UI.violet).setAlpha(0.3).setBlendMode(Phaser.BlendModes.ADD);
    root.add(halo);
  }
  const g = scene.add.graphics();
  spin.add(g);
  if (orbit) {
    g.lineStyle(1.4, UI.cream, 0.16);
    g.strokeCircle(0, 0, orbitR);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle(UI.cream, 0.3);
      g.fillCircle(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 1.3);
    }
  }
  const seals = [];
  // plate
  g.fillStyle(0x1b0d3a, 0.95);
  g.fillCircle(0, 0, r + 3.5);
  g.lineStyle(2, UI.cream, 0.28);
  g.strokeCircle(0, 0, r + 3.5);
  g.fillStyle(0x2a1558, 1);
  g.fillCircle(0, 0, r);

  for (let j = 0; j < RING.length; j++) {
    const color = RING[j];
    const c = PAL[color];
    const a = ((-90 + j * 120) * Math.PI) / 180;
    const lx = Math.cos(a) * lobeOffset;
    const ly = Math.sin(a) * lobeOffset;
    g.fillStyle(0x120826, 0.5);
    g.fillCircle(lx + 0.8, ly + 1.8, lobeR);
    g.fillStyle(c.deep, 1);
    g.fillCircle(lx, ly, lobeR);
    g.fillStyle(c.base, 1);
    g.fillCircle(lx, ly - 1, lobeR - 2.6);
    g.fillStyle(c.bright, 0.42);
    g.fillCircle(lx - lobeR * 0.14, ly - lobeR * 0.22, lobeR * 0.68);
    g.lineStyle(2, 0x1b0c36, 0.5);
    g.strokeCircle(lx, ly, lobeR - 1.2);
    const seal = scene.add.graphics().setPosition(lx, ly);
    drawSymbol(seal, SYMBOL_BY_COLOR[color], 0, lobeR * 0.03, lobeR * 0.46, c.dark, 1);
    spin.add(seal);
    seals.push(seal);
  }

  // centre hub with prism mark
  g.fillStyle(0x150b2e, 1);
  g.fillCircle(0, 0, r * 0.31);
  g.lineStyle(2.2, UI.cream, 0.55);
  g.strokeCircle(0, 0, r * 0.31);
  g.lineStyle(1.2, UI.violet, 0.5);
  g.strokeCircle(0, 0, r * 0.24);
  drawSymbol(g, 'prism', 0, r * 0.005, r * 0.16, UI.cream, 0.95);

  // Phaser wraps container angles at ±180°. Keep a continuous tween angle
  // so a late tap never replays every previous revolution of the shift.
  const turn = {
    degrees: -initialRot * 120,
    apply() {
      spin.setAngle(this.degrees);
      for (const seal of seals) seal.setAngle(-this.degrees);
    },
  };
  turn.apply();
  if (parent) parent.add(root);
  return { root, turn };
}

// ---------------------------------------------------------------------------
// Mailboxes
// ---------------------------------------------------------------------------

/** Cute pillar post box colour-coded with a glowing slot and cream symbol plate. */
export function buildMailbox(scene, parent, box) {
  const { x, y, w, h, color } = box;
  const c = PAL[color];
  const root = scene.add.container(x + w / 2, y);
  const g = scene.add.graphics();
  root.add(g);
  const hw = w / 2;
  // ground shadow
  g.fillStyle(0x080314, 0.5);
  g.fillEllipse(0, h - 1, w * 0.92, 14);
  // little legs / base plinth
  g.fillStyle(c.dark, 1);
  g.fillRoundedRect(-hw + 7, h - 16, w - 14, 14, 6);
  // body
  g.fillStyle(c.dark, 1);
  g.fillRoundedRect(-hw + 2, 12, w - 4, h - 22, 16);
  g.fillStyle(c.deep, 1);
  g.fillRoundedRect(-hw + 4, 14, w - 8, h - 26, 14);
  // rounded roof cap
  g.fillStyle(c.dark, 1);
  g.fillRoundedRect(-hw, 0, w, 34, 16);
  g.fillStyle(c.base, 1);
  g.fillRoundedRect(-hw + 2, 2, w - 4, 29, 14);
  g.fillStyle(c.bright, 0.5);
  g.fillRoundedRect(-hw + 9, 5, w - 18, 7, 4);
  // slot
  const slotW = w * 0.52;
  const slotH = 11;
  const slotY = 13;
  g.fillStyle(0x120826, 1);
  g.fillRoundedRect(-slotW / 2, slotY, slotW, slotH, 5.5);
  g.lineStyle(1.6, c.bright, 0.55);
  g.strokeRoundedRect(-slotW / 2, slotY, slotW, slotH, 5.5);
  // symbol medallion (cream coin with deep-coloured symbol)
  const mr = Math.min(w * 0.23, h * 0.21);
  const my = h * 0.63;
  g.fillStyle(0x120826, 0.35);
  g.fillCircle(1, my + 2, mr + 1.5);
  g.fillStyle(0xfff6e6, 1);
  g.fillCircle(0, my, mr);
  g.lineStyle(2, c.base, 0.9);
  g.strokeCircle(0, my, mr);
  drawSymbol(g, SYMBOL_BY_COLOR[color], 0, my + mr * 0.04, mr * 0.58, c.dark, 1);
  // tiny airmail stripe near the bottom
  const stripeY = h - 24;
  for (let i = 0; i < 6; i++) {
    g.fillStyle(i % 2 === 0 ? c.base : 0xfff6e6, 0.75);
    g.fillRect(-hw + 14 + i * ((w - 28) / 6), stripeY, (w - 28) / 6, 4.5);
  }
  // flag on the right side
  const fx = hw - 3;
  g.fillStyle(0x120826, 0.55);
  g.fillRect(fx - 1.2, 22, 2.4, 34);
  g.fillStyle(c.base, 1);
  g.fillTriangle(fx + 1, 22, fx + 15, 29, fx + 1, 36);
  g.lineStyle(1, 0x120826, 0.35);
  g.strokeTriangle(fx + 1, 22, fx + 15, 29, fx + 1, 36);

  if (parent) parent.add(root);
  return root;
}

// ---------------------------------------------------------------------------
// Envelope
// ---------------------------------------------------------------------------

/** Envelope body graphics centred on (0,0). */
export function drawEnvelopeBody(g, w, h, color) {
  const c = PAL[color];
  const hw = w / 2;
  const hh = h / 2;
  g.fillStyle(0x080314, 0.35);
  g.fillRoundedRect(-hw + 1, -hh + 3.5, w, h, 7);
  g.fillStyle(0xfff8ec, 1);
  g.fillRoundedRect(-hw, -hh, w, h, 7);
  // airmail edging on the sides
  g.fillStyle(c.base, 0.9);
  g.fillRoundedRect(-hw, -hh, 7, h, { tl: 7, bl: 7, tr: 0, br: 0 });
  g.fillRoundedRect(hw - 7, -hh, 7, h, { tl: 0, bl: 0, tr: 7, br: 7 });
  // flap
  g.lineStyle(1.7, 0x7a5a9a, 0.75);
  g.beginPath();
  g.moveTo(-hw + 8, -hh + 4);
  g.lineTo(0, hh * 0.16);
  g.lineTo(hw - 8, -hh + 4);
  g.strokePath();
  g.lineStyle(1.3, 0x9a7fb8, 0.45);
  g.beginPath();
  g.moveTo(-hw + 9, hh - 5);
  g.lineTo(-hw * 0.16, hh * 0.08);
  g.strokePath();
  g.beginPath();
  g.moveTo(hw - 9, hh - 5);
  g.lineTo(hw * 0.16, hh * 0.08);
  g.strokePath();
  // wax seal with the colour's symbol
  const sr = h * 0.29;
  g.fillStyle(c.deep, 1);
  g.fillCircle(0.6, hh * 0.16 + 1.2, sr);
  g.fillStyle(c.base, 1);
  g.fillCircle(0, hh * 0.16, sr);
  g.lineStyle(1.4, c.bright, 0.7);
  g.strokeCircle(0, hh * 0.16, sr - 1);
  drawSymbol(g, SYMBOL_BY_COLOR[color], 0, hh * 0.16 + sr * 0.04, sr * 0.58, c.dark, 1);
  // outer outline
  g.lineStyle(1.8, 0x28123f, 0.55);
  g.strokeRoundedRect(-hw, -hh, w, h, 7);
}

/** HUD chip / tag helper. Draws a rounded pill into Graphics g. */
export function drawChipBg(g, x, y, w, h, opts = {}) {
  const { fill = 0x1f1044, fillAlpha = 0.86, border = UI.cream, borderAlpha = 0.22, radius = h / 2, shadow = false } = opts;
  if (shadow) {
    g.fillStyle(0x080314, 0.35);
    g.fillRoundedRect(x + 1, y + 2.5, w, h, radius);
  }
  g.fillStyle(fill, fillAlpha);
  g.fillRoundedRect(x, y, w, h, radius);
  g.lineStyle(1.4, border, borderAlpha);
  g.strokeRoundedRect(x, y, w, h, radius);
}

export function colorList() {
  return COLORS;
}
