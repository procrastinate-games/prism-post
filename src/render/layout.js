// Pure responsive layout in "design units".
//
// The physical canvas is sized in device pixels (CSS size * DPR) and the main
// camera zooms by `T = s * dpr`, so every object is placed in design units:
//   portrait  -> at least 360 x 640 design units (9:16 safe area)
//   landscape -> at least 640 x 360 design units (16:9 safe area)
// Extra width/height beyond the safe area is distributed by the layout.

import { COLORS } from '../game/constants.js';

export const BASE_PORTRAIT = { w: 360, h: 640 };
export const BASE_LANDSCAPE = { w: 640, h: 360 };
export const LANDSCAPE_ASPECT = 1.15;
export const MAX_DPR = 2.5;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function round1(v) {
  return Math.round(v * 10) / 10;
}

export function computeLayout(cssW, cssH, rawDpr = 1) {
  const w = Math.max(1, Number(cssW) || 1);
  const h = Math.max(1, Number(cssH) || 1);
  const dpr = clamp(Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1, 1, MAX_DPR);
  const mode = w / h >= LANDSCAPE_ASPECT ? 'landscape' : 'portrait';
  const baseW = mode === 'landscape' ? BASE_LANDSCAPE.w : BASE_PORTRAIT.w;
  const baseH = mode === 'landscape' ? BASE_LANDSCAPE.h : BASE_PORTRAIT.h;
  const s = Math.min(w / baseW, h / baseH);
  const lw = w / s;
  const lh = h / s;
  const T = s * dpr;
  const cx = lw / 2;
  const cy = lh / 2;

  const layout = {
    cssW: w,
    cssH: h,
    backingW: Math.max(1, Math.round(w * dpr)),
    backingH: Math.max(1, Math.round(h * dpr)),
    dpr,
    mode,
    baseW,
    baseH,
    s,
    T,
    lw,
    lh,
    cx,
    cy,
  };

  if (mode === 'portrait') buildPortraitLayout(layout);
  else buildLandscapeLayout(layout);

  layout.menu = buildMenuLayout(layout);
  layout.pause = buildPauseLayout(layout);
  layout.result = buildResultLayout(layout);
  return layout;
}

function buildMailboxes(layout, boxW, boxH, gap, boxBottom) {
  const { cx, lh } = layout;
  const total = boxW * 3 + gap * 2;
  const left = cx - total / 2;
  const top = boxBottom - boxH;
  const list = COLORS.map((color, i) => ({
    color,
    x: left + i * (boxW + gap),
    y: top,
    w: boxW,
    h: boxH,
    cx: left + i * (boxW + gap) + boxW / 2,
    top,
    bottom: boxBottom,
    slotX: left + i * (boxW + gap) + boxW / 2,
    slotY: top + boxH * 0.31,
    groundY: lh - 12,
  }));
  return { list, left, right: left + total, total, top, bottom: boxBottom };
}

function buildPortraitLayout(L) {
  const { lw, lh, cx } = L;
  L.env = { w: 58, h: 40 };
  L.laneW = 98;
  L.laneTop = 118;

  const mbox = { boxW: Math.min(104, (lw - 32 - 20) / 3), boxH: 112, gap: 10, bottom: lh - 20 };
  L.mailboxes = buildMailboxes(L, mbox.boxW, mbox.boxH, mbox.gap, mbox.bottom);

  const r = clamp(lw * 0.162, 54, 64);
  const free = L.mailboxes.top - L.laneTop;
  const laneLen = clamp(free * 0.5, 150, 300);
  L.gateY = L.laneTop + laneLen;
  L.laneLen = laneLen;
  const lobeOffset = r * 0.56;
  const lobeR = r - lobeOffset;
  L.disc = {
    x: cx,
    y: L.gateY + r + 14,
    r,
    lobeOffset,
    lobeR,
    orbitR: r + 10,
  };
  L.bgPostcards = [
    { key: 'pp-postcard-pink', x: 54, y: 236, w: 88, h: 58, rot: -8, alpha: 0.92 },
    { key: 'pp-postcard-teal', x: lw - 54, y: 276, w: 88, h: 58, rot: 7, alpha: 0.92 },
  ];

  // Top row: score block (label + value), timer, pause. Second row: best line
  // on the left, then streak | tier | seals pills. Row 2 ends at y=104,
  // leaving a clear gap before the lane starts at y=118.
  L.hud = {
    score: { x: 18, labelY: 11, valueY: 36, labelSize: 10.5, valueSize: 29 },
    best: { x: 18, y: 61, size: 10.5 },
    timer: { x: cx - 43, y: 9, w: 86, h: 34 },
    pause: { x: lw - 16 - 46, y: 8, w: 46, h: 46 },
    streak: { x: 16, y: 76, h: 28, maxW: 108, align: 'left' },
    tier: { x: cx, y: 76, h: 28, maxW: 104, align: 'center' },
    seals: { x: lw - 16 - 76, y: 90, size: 22, gap: 5 },
  };
  L.hint = { x: cx, y: L.disc.y + L.disc.r + 31, originX: 0.5 };
  L.banner = { x: cx, y: L.disc.y + L.disc.r + 17, maxW: lw - 32, size: 16 };
  L.padding = 16;
}

function buildLandscapeLayout(L) {
  const { lw, lh, cx } = L;
  L.env = { w: 50, h: 34 };
  L.laneW = 84;
  L.laneTop = 78;

  const mbox = { boxW: 88, boxH: 92, gap: 10, bottom: lh - 10 };
  L.mailboxes = buildMailboxes(L, mbox.boxW, mbox.boxH, mbox.gap, mbox.bottom);

  const r = clamp(lh * 0.105, 36, 44);
  const free = L.mailboxes.top - L.laneTop;
  const laneLen = clamp(free * 0.46, 70, 150);
  L.gateY = L.laneTop + laneLen;
  L.laneLen = laneLen;
  const lobeOffset = r * 0.56;
  const lobeR = r - lobeOffset;
  L.disc = {
    x: cx,
    y: L.gateY + r + 13,
    r,
    lobeOffset,
    lobeR,
    orbitR: r + 8,
  };
  L.bgPostcards = [
    { key: 'pp-postcard-amber', x: 52, y: lh - 37, w: 88, h: 52, rot: -7, alpha: 0.95 },
    { key: 'pp-postcard-pink', x: lw - 50, y: lh - 37, w: 88, h: 52, rot: 6, alpha: 0.95 },
  ];

  // Left column keeps score, best, streak and tier separated vertically;
  // the timer and pause button sit on the top row, seals on the right.
  L.hud = {
    score: { x: 18, labelY: 11, valueY: 36, labelSize: 10, valueSize: 29 },
    best: { x: 18, y: 62, size: 10.5 },
    timer: { x: cx - 43, y: 10, w: 86, h: 34 },
    pause: { x: lw - 16 - 46, y: 12, w: 46, h: 46 },
    streak: { x: 18, y: 72, h: 28, maxW: 146, align: 'left' },
    tier: { x: 18, y: 106, h: 28, maxW: 146, align: 'left' },
    seals: { x: lw - 18 - 76, y: 110, size: 22, gap: 5 },
  };
  L.hint = { x: L.disc.x + L.disc.r + 24, y: L.disc.y - 22, originX: 0 };
  L.banner = { x: lw - 92, y: 142, maxW: 164, size: 14 };
  L.padding = 16;
}

function buildMenuLayout(L) {
  const { lw, lh, cx } = L;
  const globe = { x: lw - 16 - 68, y: 12, w: 68, h: 44 };
  if (L.mode === 'portrait') {
    const tp = clamp((lh - 640) * 0.3, 0, 60);
    const cardW = Math.min(lw - 28, 344);
    const cardH = 176;
    const card = { x: cx - cardW / 2, y: 348 + tp, w: cardW, h: cardH, rotDeg: -1.1 };
    const play = { x: cx - 140, y: card.y + cardH + 12, w: 280, h: 54 };
    return {
      tp,
      globe,
      bestTag: { x: 16, y: 14, h: 30 },
      title1: { x: cx, y: 86 + tp, size: 62 },
      title2: { x: cx, y: 148 + tp, size: 44, spacing: 9 },
      tagline: { x: cx, y: 190 + tp, size: 15.5, maxW: lw - 40 },
      chips: { x: cx, y: 214 + tp, h: 24 },
      mascot: { x: cx, y: 288 + tp, r: 38, orbitR: 46 },
      card,
      play,
      hint: { x: cx, y: play.y + play.h + 15, size: 12.5 },
      version: { x: 14, y: lh - 8 },
    };
  }
  const tp = clamp((lh - 360) * 0.3, 0, 44);
  const lx = cx - 150;
  const rx = cx + 140;
  const cardTop = Math.max(54 + tp, globe.y + Math.max(globe.h, 44 / L.s) + 10);
  const card = { x: rx - 142, y: cardTop, w: 284, h: 176, rotDeg: 1.0 };
  const play = { x: rx - 125, y: card.y + card.h + 10, w: 250, h: 52 };
  return {
    tp,
    globe,
    bestTag: { x: 16, y: 14, h: 30 },
    title1: { x: lx, y: 80 + tp, size: 54 },
    title2: { x: lx, y: 126 + tp, size: 38, spacing: 8 },
    tagline: { x: lx, y: 163 + tp, size: 13.5, maxW: 290 },
    chips: { x: lx, y: 185 + tp, h: 22 },
    mascot: { x: lx, y: 262 + tp, r: 36, orbitR: 44 },
    card,
    play,
    hint: { x: rx, y: play.y + play.h + 13, size: 12.5 },
    version: { x: 14, y: lh - 7 },
  };
}

function buildPauseLayout(L) {
  const { lw, lh, cx } = L;
  const globe = { x: lw - 16 - 68, y: 12, w: 68, h: 44 };
  if (L.mode === 'portrait') {
    const cardW = Math.min(lw - 40, 322);
    // A scaled pill still has a 44 CSS px hit area. Enlarge the artwork
    // and its card together so even the invisible edges remain separate.
    const minH = Math.ceil(44 / L.s);
    const resumeH = Math.max(52, minH);
    const restartH = Math.max(46, minH);
    const menuH = Math.max(44, minH);
    const cardH = 340 + (resumeH - 52) + (restartH - 46) + (menuH - 44);
    const cardX = cx - cardW / 2;
    const cardY = Math.round(lh / 2 - cardH / 2);
    const bx = cardX + 28;
    const bw = cardW - 56;
    return {
      globe,
      card: { x: cardX, y: cardY, w: cardW, h: cardH },
      title: { x: cx, y: cardY + 38, size: 34, maxW: cardW - 36 },
      subtitle: { x: cx, y: cardY + 74, size: 14.5, maxW: cardW - 44 },
      status: { x: cx, y: cardY + 104, size: 13, maxW: cardW - 44 },
      buttons: [
        { id: 'resume', rect: { x: bx, y: cardY + 126, w: bw, h: resumeH }, label: 'pause.resume', aria: 'pause.resumeAria', variant: 'primary' },
        { id: 'restart', rect: { x: bx, y: cardY + 136 + resumeH, w: bw, h: restartH }, label: 'pause.restart', aria: 'pause.restartAria', variant: 'secondary' },
        { id: 'menu', rect: { x: bx, y: cardY + 144 + resumeH + restartH, w: bw, h: menuH }, label: 'pause.menu', aria: 'pause.menuAria', variant: 'ghost' },
      ],
      hint: { x: cx, y: cardY + cardH - 36, size: 12.5 },
      layout: 'stack',
    };
  }
  const cardW = 440;
  const cardH = 216;
  const cardX = cx - cardW / 2;
  const cardY = Math.round(lh / 2 - cardH / 2);
  const bw = [156, 128, 94];
  const gap = 10;
  const total = bw[0] + bw[1] + bw[2] + gap * 2;
  let bx = cardX + (cardW - total) / 2;
  const by = cardY + 108;
  const resume = { x: bx, y: by, w: bw[0], h: 48 };
  bx += bw[0] + gap;
  const restart = { x: bx, y: by, w: bw[1], h: 48 };
  bx += bw[1] + gap;
  const menu = { x: bx, y: by, w: bw[2], h: 48 };
  return {
    globe,
    card: { x: cardX, y: cardY, w: cardW, h: cardH },
    title: { x: cx, y: cardY + 32, size: 30, maxW: cardW - 40 },
    subtitle: { x: cx, y: cardY + 62, size: 14, maxW: cardW - 44 },
    status: { x: cx, y: cardY + 86, size: 13, maxW: cardW - 44 },
    buttons: [
      { id: 'resume', rect: resume, label: 'pause.resume', aria: 'pause.resumeAria', variant: 'primary' },
      { id: 'restart', rect: restart, label: 'pause.restart', aria: 'pause.restartAria', variant: 'secondary' },
      { id: 'menu', rect: menu, label: 'pause.menu', aria: 'pause.menuAria', variant: 'ghost' },
    ],
    hint: { x: cx, y: cardY + 180, size: 12.5 },
    layout: 'row',
  };
}

function buildResultLayout(L) {
  const { lw, lh, cx } = L;
  const globe = { x: lw - 16 - 68, y: 12, w: 68, h: 44 };
  if (L.mode === 'portrait') {
    const cardW = Math.min(lw - 28, 336);
    const minH = Math.ceil(44 / L.s);
    const replayH = Math.max(50, minH);
    const menuH = Math.max(44, minH);
    const cardH = 430 + (replayH - 50) + (menuH - 44);
    const cardX = cx - cardW / 2;
    const cardY = Math.round(Math.max(8, lh / 2 - cardH / 2));
    const inner = cardW - 40;
    const tileGap = 8;
    const tileW = (inner - tileGap * 2) / 3;
    const tileY = cardY + 204;
    const tiles = [0, 1, 2].map((i) => ({ x: cardX + 20 + i * (tileW + tileGap), y: tileY, w: tileW, h: 66 }));
    const bw = cardW - 56;
    const bx = cx - bw / 2;
    return {
      globe,
      card: { x: cardX, y: cardY, w: cardW, h: cardH },
      title: { x: cx, y: cardY + 34, size: 28, maxW: cardW - 36 },
      subtitle: { x: cx, y: cardY + 70, size: 12.5, maxW: cardW - 52, wrap: true },
      scoreLabel: { x: cx, y: cardY + 108, size: 9.5 },
      scoreValue: { x: cx, y: cardY + 140, size: 46, maxW: cardW - 60 },
      bestLine: { x: cx, y: cardY + 174, size: 13.5, maxW: cardW - 56 },
      tiles,
      buttons: [
        { id: 'playAgain', rect: { x: bx, y: cardY + 288, w: bw, h: replayH }, label: 'result.playAgain', aria: 'result.playAgainAria', variant: 'primary' },
        { id: 'menu', rect: { x: bx, y: cardY + 298 + replayH, w: bw, h: menuH }, label: 'result.menu', aria: 'result.menuAria', variant: 'secondary' },
      ],
      hint: { x: cx, y: cardY + cardH - 22, size: 12 },
      layout: 'stack',
    };
  }
  const cardW = 460;
  const cardH = 320;
  const cardX = cx - cardW / 2;
  const cardY = Math.round(Math.max(8, lh / 2 - cardH / 2));
  const inner = cardW - 48;
  const tileGap = 8;
  const tileW = (inner - tileGap * 2) / 3;
  const tileY = cardY + 148;
  const tiles = [0, 1, 2].map((i) => ({ x: cardX + 24 + i * (tileW + tileGap), y: tileY, w: tileW, h: 58 }));
  const bw = [224, 136];
  const gap = 12;
  const total = bw[0] + bw[1] + gap;
  const bx = cardX + (cardW - total) / 2;
  const by = cardY + 220;
  return {
    globe,
    card: { x: cardX, y: cardY, w: cardW, h: cardH },
    title: { x: cx, y: cardY + 26, size: 25, maxW: cardW - 44 },
    subtitle: { x: cx, y: cardY + 48, size: 11.5, maxW: cardW - 60, wrap: true },
    scoreLabel: { x: cx, y: cardY + 72, size: 9 },
    scoreValue: { x: cx, y: cardY + 99, size: 40, maxW: cardW - 80 },
    bestLine: { x: cx, y: cardY + 130, size: 13, maxW: cardW - 70 },
    tiles,
    buttons: [
      { id: 'playAgain', rect: { x: bx, y: by, w: bw[0], h: 46 }, label: 'result.playAgain', aria: 'result.playAgainAria', variant: 'primary' },
      { id: 'menu', rect: { x: bx + bw[0] + gap, y: by, w: bw[1], h: 46 }, label: 'result.menu', aria: 'result.menuAria', variant: 'secondary' },
    ],
    hint: { x: cx, y: cardY + 286, size: 12 },
    layout: 'row',
  };
}

/** Convert a design-unit rect to CSS pixels inside the viewport. */
export function rectToCss(rect, s) {
  return { x: rect.x * s, y: rect.y * s, w: rect.w * s, h: rect.h * s };
}
