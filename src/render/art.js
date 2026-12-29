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

// Rainbow bonus cycles the three gameplay families: rose red, marigold,
// turquoise (the lavender/violet family is retired).
export const RAINBOW_CSS = [PAL.rose.css, PAL.amber.css, PAL.teal.css];
export const RAINBOW_HEX = [PAL.rose.base, PAL.amber.base, PAL.teal.base];

// Design palette anchors: midnight petrol, deep ink, paper, brass, warm
// highlights and the vermilion lacquer key. Violet gradients are retired.
export const UI = {
  night: 0x10253C,
  night2: 0x0f1e36,
  ink: 0x10192E,
  inkCss: '#10192E',
  paper: 0xFFF1D2,
  paperCss: '#FFF1D2',
  ivory: 0xFFF6E6,
  ivoryCss: '#FFF6E6',
  cream: 0xFFF6E6,
  creamCss: '#FFF6E6',
  paperInk: '#10192E',
  paperMuted: '#5b6b7a',
  rose: PAL.rose.base,
  roseCss: PAL.rose.css,
  amber: PAL.amber.base,
  amberCss: PAL.amber.css,
  teal: PAL.teal.base,
  tealCss: PAL.teal.css,
  coral: 0xff6b8b,
  brass: 0xE9AB56,
  warm: 0xFFE5A1,
  vermilion: 0xC93B2E,
  darkRed: 0x7A1D16,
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
  // Keep the small letterpress text crisp on light paper.
  if (shadow) text.setShadow(shadow.x ?? 0, shadow.y ?? 2, shadow.color, shadow.blur ?? 0, false, true);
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

  // Base material per variant:
  //  primary  -> vermilion lacquer key with a dark red lower lip
  //  secondary-> pale paper
  //  ghost/dark-> dark enamel
  //  amber    -> brass
  ctx.save();
  rrPath(ctx, 1, 1, cw - 2, ch - 2, r);
  if (variant === 'primary') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#EB593B');
    g.addColorStop(0.55, '#C93B2E');
    g.addColorStop(1, '#9E281F');
    ctx.fillStyle = g;
  } else if (variant === 'secondary') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#FFF6E6');
    g.addColorStop(1, '#FFF1D2');
    ctx.fillStyle = g;
  } else if (variant === 'ghost' || variant === 'dark') {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#1b2a44');
    g.addColorStop(1, '#10192E');
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#F5C878');
    g.addColorStop(1, '#E9AB56');
    ctx.fillStyle = g;
  }
  ctx.fill();
  ctx.restore();

  // Vermilion lacquer: a dark red lower lip across the bottom edge.
  if (variant === 'primary') {
    ctx.save();
    rrPath(ctx, 1, 1, cw - 2, ch - 2, r);
    ctx.clip();
    ctx.fillStyle = '#7A1D16';
    ctx.fillRect(0, ch - ch * 0.16, cw, ch * 0.16);
    ctx.restore();
  }

  // Glossy top band
  ctx.save();
  rrPath(ctx, 1, 1, cw - 2, ch - 2, r);
  ctx.clip();
  const gloss = ctx.createLinearGradient(0, 0, 0, ch * 0.55);
  gloss.addColorStop(0, 'rgba(255,235,174,0.22)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  rrPath(ctx, 8, 4, cw - 16, ch * 0.46, ch * 0.23);
  ctx.fill();
  // Bottom shade
  const shade = ctx.createLinearGradient(0, ch * 0.62, 0, ch);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, variant === 'secondary' || variant === 'amber' || variant === 'primary' ? 'rgba(160,84,120,0.24)' : 'rgba(20,6,50,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, ch * 0.5, cw, ch * 0.5);
  ctx.restore();

  // Border
  ctx.save();
  rrPath(ctx, 2, 2, cw - 4, ch - 4, r - 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle =
    variant === 'primary' ? '#FFCE72' : variant === 'secondary' || variant === 'amber'
      ? 'rgba(16,25,46,0.55)'
      : 'rgba(255,246,230,0.42)';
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
  // Secondary buttons are pale paper with ink labels; primary (vermilion
  // lacquer) and subdued (dark enamel) buttons carry ivory lettering.
  const dark = variant === 'secondary';
  const size = fontSize || (variant === 'secondary' ? clamp(h * 0.33, 13, 16.5) : clamp(h * 0.36, 15, 19));
  const text = txt(scene, 0, -0.5, label, {
    size,
    weight: 900,
    shadow: variant === 'primary' ? { y: 1, color: '#76261A' } : null,
    color: dark ? '#10192E' : '#FFF6E6',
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
  g.fillStyle(0x10253C, 0.45);
  g.fillRoundedRect(x + 5, y + 7, w, h, radius);
  // base paper (design paper #FFF1D2)
  g.fillStyle(UI.paper, 1);
  g.fillRoundedRect(x, y, w, h, radius);
  // stripes band on top (kept inside the rounded corners)
  if (stripe) {
    const inset = radius + 1;
    let red = true;
    for (let sx = x + inset; sx < x + w - inset - 12; sx += 18) {
      g.fillStyle(red ? 0xc74a39 : 0x16777b, 0.9);
      g.fillPoints([{x:sx,y:y+11},{x:sx+5,y:y+4},{x:sx+15,y:y+4},{x:sx+10,y:y+11}],true);
      red = !red;
    }
  }
  // subtle edge tint + border
  g.lineStyle(2, UI.ink, 0.55);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, radius);
  g.lineStyle(1, UI.cream, 0.55);
  g.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(4, radius - 4));
  // Small postmark and cancellation waves, clear of the header.
  if (tape) {
    const sx = x + w - 24;
    const sy = y + 28;
    g.lineStyle(1, 0x925432, 0.45);
    g.strokeCircle(sx, sy, 10);
    g.strokeCircle(sx, sy, 8);
    drawSymbol(g, 'star', sx, sy, 4, 0x925432, 0.5);
    for (let line = -1; line <= 1; line++) {
      g.beginPath();
      g.moveTo(sx - 37, sy + line * 3);
      for (let i = 1; i < 30; i++) g.lineTo(sx - 37 + i, sy + line * 3 + Math.sin(i / 3) * 1.1);
      g.strokePath();
    }
    drawTape(g, x + w / 2, y + 1, 60, 14, UI.brass, -0.05);
  }
}

/** Dark UI card for pause and HUD panels. */
export function drawDarkCard(g, x, y, w, h, radius = 26) {
  g.fillStyle(0x10253C, 0.5);
  g.fillRoundedRect(x + 5, y + 8, w, h, radius);
  g.fillStyle(0x0F1E36, 0.97);
  g.fillRoundedRect(x, y, w, h, radius);
  g.fillStyle(0x0F1E36, 0.55);
  g.fillRoundedRect(x + 6, y + 5, w - 12, Math.min(42, h * 0.3), Math.max(6, radius - 8));
  g.lineStyle(2, UI.cream, 0.22);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, radius);
  g.lineStyle(1, UI.cream, 0.3);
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
  g.fillStyle(0x0F1E36, 0.18);
  g.fillRect(-w / 2, h / 2 - 2.5, w, 2.5);
  g.restore();
}

// ---------------------------------------------------------------------------
// Wax seals
// ---------------------------------------------------------------------------

export function drawWaxSeal(g, x, y, r, cracked = false) {
  if (cracked) {
    g.fillStyle(0x0F1E36, 0.9);
    g.fillCircle(x, y, r);
    g.lineStyle(1.6, UI.coral, 0.9);
    g.strokeCircle(x, y, r);
    g.lineStyle(1.7, UI.ivory, 0.92);
    g.beginPath();
    g.moveTo(x + r * 0.26, y - r * 0.84);
    g.lineTo(x - r * 0.27, y - r * 0.05);
    g.lineTo(x + r * 0.23, y + r * 0.04);
    g.lineTo(x - r * 0.24, y + r * 0.88);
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
    const halo = scene.add.image(0, 0, 'pp-glow').setDisplaySize(r * 5.2, r * 5.2).setTint(UI.warm).setAlpha(0.3).setBlendMode(Phaser.BlendModes.ADD);
    root.addAt(halo, 0);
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
  // Point from the chute at the active seal on top of the wheel.
  const ptrG = scene.add.graphics();
  ptrG.fillStyle(UI.ink, 1);
  ptrG.fillTriangle(-10, -r - 8, 10, -r - 8, 0, -r + 6);
  ptrG.fillStyle(UI.warm, 1);
  ptrG.fillTriangle(-7, -r - 7, 7, -r - 7, 0, -r + 3);
  root.add(ptrG);

  const seals = [];
  // Broad metal rim with alternating glints and recessed notches.
  g.fillStyle(UI.brass);
  g.fillCircle(0, 0, r + 4);
  g.lineStyle(2, UI.warm, 0.85);
  g.strokeCircle(0, 0, r + 4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.cos(a) * (r + 4);
    const py = Math.sin(a) * (r + 4);
    if (i % 2 === 0) {
      g.fillStyle(UI.warm, 0.9);
      g.fillCircle(px, py, 1.8);
    } else {
      g.fillStyle(UI.night2, 0.95);
      g.fillCircle(px, py, 2.4);
    }
  }
  // dark housing
  g.fillStyle(UI.night2, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(1.4, UI.cream, 0.25);
  g.strokeCircle(0, 0, r);

  for (let j = 0; j < RING.length; j++) {
    const color = RING[j];
    const c = PAL[color];
    const a = ((-90 + j * 120) * Math.PI) / 180;
    const lx = Math.cos(a) * lobeOffset;
    const ly = Math.sin(a) * lobeOffset;
    // inset colored wax medallions (lit enamel) at the lobe positions
    g.fillStyle(c.base, 1);
    g.fillCircle(lx, ly, lobeR);
    g.lineStyle(2, c.bright, 0.9);
    g.strokeCircle(lx, ly - 0.5, lobeR - 2.4);
    g.lineStyle(1.6, UI.brass, 0.9);
    g.strokeCircle(lx, ly, lobeR);
    const seal = scene.add.graphics().setPosition(lx, ly);
    drawSymbol(seal, SYMBOL_BY_COLOR[color], 0, lobeR * 0.03, lobeR * 0.46, c.dark, 1);
    spin.add(seal);
    seals.push(seal);
  }

  // centre hub with prism mark
  g.fillStyle(UI.night2, 1);
  g.fillCircle(0, 0, r * 0.31);
  g.lineStyle(2.2, UI.cream, 0.55);
  g.strokeCircle(0, 0, r * 0.31);
  g.lineStyle(1.2, UI.cream, 0.5);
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

/** Dimensional postal pillar: curved lid, front enamel panel, dark recessed
 * slot whose mouth sits at the box slot coordinates, and a cream insignia. */
export function buildMailbox(scene, parent, box) {
  const { x, y, w, h, color } = box;
  const c = PAL[color];
  const root = scene.add.container(x + w / 2, y);
  const g = scene.add.graphics();
  root.add(g);
  const hw = w / 2;
  // The slot mouth must match the landing coordinates (slotX, slotY).
  const slotY = box.slotY - y;
  const slotW = Math.min(w * 0.5, 46);
  const slotH = 11;

  // Continuous enamel body, vaulted cap and plinth. Keep all layers
  // inside the mailbox bounds so they meet the counter at every scale.
  g.fillStyle(UI.ink, 0.5);
  g.fillEllipse(0, h, w, 7);
  g.fillStyle(c.dark);
  g.fillRoundedRect(-hw + 5, 10, w - 10, h - 12, 9);
  g.fillStyle(c.deep);
  g.fillRoundedRect(-hw + 8, 13, w - 16, h - 22, 7);
  g.fillStyle(c.base);
  g.fillRoundedRect(-hw + 12, 14, w - 24, h - 27, 6);
  g.fillStyle(c.dark);
  g.fillRoundedRect(-hw + 3, h - 10, w - 6, 10, 4);
  g.fillStyle(UI.brass);
  g.fillRoundedRect(-hw + 5, h - 10, w - 10, 2, 1);
  g.fillStyle(c.dark);
  g.fillEllipse(0, 10, w - 6, 20);
  g.fillStyle(c.base);
  g.fillEllipse(0, 10, w - 12, 16);
  g.fillStyle(c.bright, 0.85);
  g.fillEllipse(-5, 6, w * 0.55, 4);
  g.fillStyle(c.dark);
  g.fillRoundedRect(-hw, 9, w, 10, 4);
  g.fillStyle(c.deep);
  g.fillRoundedRect(-hw + 2, 10, w - 4, 6, 3);
  g.fillStyle(UI.warm);
  g.fillRect(-hw + 4, 10, w - 8, 1.5);

  // Dark recessed slot with a brass edge; the mouth sits at (0, slotY).
  g.fillStyle(0x10192E, 1);
  g.fillRoundedRect(-slotW / 2, slotY - slotH / 2, slotW, slotH, 5.5);
  g.lineStyle(1.6, UI.brass, 0.9);
  g.strokeRoundedRect(-slotW / 2, slotY - slotH / 2, slotW, slotH, 5.5);
  g.lineStyle(1.2, UI.brass, 0.5);
  g.beginPath();
  g.moveTo(-slotW / 2 - 4, slotY);
  g.lineTo(-slotW / 2 - 4, slotY + slotH);
  g.moveTo(slotW / 2 + 4, slotY);
  g.lineTo(slotW / 2 + 4, slotY + slotH);
  g.strokePath();

  // Centered cream insignia (medallion) with the family symbol.
  const mr = Math.min(w * 0.2, h * 0.2);
  const my = h * 0.62;
  g.fillStyle(0x10192E, 0.4);
  g.fillCircle(0, my + 2, mr + 1.5);
  g.fillStyle(UI.paper, 1);
  g.fillCircle(0, my, mr);
  g.lineStyle(2, c.dark, 0.7);
  g.strokeCircle(0, my, mr);
  drawSymbol(g, SYMBOL_BY_COLOR[color], 0, my + mr * 0.04, mr * 0.58, c.dark, 1);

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
  g.fillStyle(0x10253C, 0.35);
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
  g.lineStyle(1.3, 0x5B6B7A, 0.45);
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
  const { fill = 0x0F1E36, fillAlpha = 0.86, border = UI.cream, borderAlpha = 0.22, radius = h / 2, shadow = false } = opts;
  if (shadow) {
    g.fillStyle(0x10253C, 0.35);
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
