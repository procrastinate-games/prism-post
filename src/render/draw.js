// Shared backdrop drawing: midnight paper-craft post office.
// Everything here is original procedural canvas/vector art.

import Phaser from 'phaser';
import { UI } from './art.js';
import { mulberry32 } from '../game/rng.js';

/**
 * Paint the night background for the current layout: gradient sky, soft neon
 * glows, stars, floating postcards, a tiny paper skyline, grain and vignette.
 * Returns the container (added directly to the scene so later objects sit above).
 */
export function drawBackdrop(scene, L) {
  const layer = scene.add.container(0, 0);

  const bg = scene.add.image(L.cx, L.cy, 'pp-bg').setDisplaySize(L.lw + 2, L.lh + 2);
  layer.add(bg);

  const glow = (x, y, size, tint, alpha) => {
    const im = scene.add
      .image(x, y, 'pp-glow')
      .setDisplaySize(size, size)
      .setTint(tint)
      .setAlpha(alpha)
      .setBlendMode(Phaser.BlendModes.ADD);
    layer.add(im);
    return im;
  };

  // Soft neon wash: rose upper-left, teal right, amber lower-left, violet heart.
  glow(L.lw * 0.12, L.lh * 0.2, L.lw * 1.15, UI.rose, 0.16);
  glow(L.lw * 0.95, L.lh * 0.36, L.lw * 1.0, UI.teal, 0.13);
  glow(L.lw * 0.14, L.lh * 0.82, L.lw * 1.0, UI.amber, 0.1);
  glow(L.lw * 0.5, L.lh * 0.48, L.lw * 1.35, UI.violet, 0.2);

  // Faint stars across the upper night.
  const rng = mulberry32(0x5eed1e);
  for (let i = 0; i < 46; i++) {
    const x = 8 + rng() * (L.lw - 16);
    const y = 6 + rng() * L.lh * 0.68;
    const s = 2 + rng() * 3.2;
    const a = 0.18 + rng() * 0.5;
    const star = scene.add.image(x, y, 'pp-dot').setDisplaySize(s, s).setTint(0xfff6e6).setAlpha(a);
    layer.add(star);
  }
  // A few larger sparkles.
  for (let i = 0; i < 5; i++) {
    const x = 24 + rng() * (L.lw - 48);
    const y = 30 + rng() * L.lh * 0.4;
    const sp = scene.add
      .image(x, y, 'pp-spark')
      .setDisplaySize(10 + rng() * 7, 10 + rng() * 7)
      .setTint(i % 2 === 0 ? UI.amber : UI.cream)
      .setAlpha(0.32 + rng() * 0.22);
    layer.add(sp);
  }

  // Paper skyline silhouette with tiny lit windows along the bottom edge.
  const g = scene.add.graphics();
  const baseY = L.lh;
  const srng = mulberry32(0xc0ffee);
  const minH = L.mode === 'landscape' ? 30 : 34;
  const maxH = L.mode === 'landscape' ? 54 : 62;
  let bx = -10;
  while (bx < L.lw + 10) {
    const bw = 26 + srng() * 34;
    const bh = minH + srng() * (maxH - minH);
    const top = baseY - bh;
    g.fillStyle(0x0a0418, 0.62);
    g.fillRect(bx, top, bw, bh);
    // roof: little pointed cap on some buildings
    if (srng() > 0.45) {
      g.fillTriangle(bx - 3, top, bx + bw + 3, top, bx + bw / 2, top - 9 - srng() * 8);
    }
    // paper antenna
    if (srng() > 0.62) {
      g.fillRect(bx + bw * 0.5 - 1, top - 18, 2, 18);
      g.fillStyle(srng() > 0.5 ? UI.amber : UI.rose, 0.55);
      g.fillCircle(bx + bw * 0.5, top - 19, 2.2);
    }
    // lit windows
    for (let wy = top + 10; wy < baseY - 10; wy += 12) {
      for (let wx = bx + 7; wx < bx + bw - 6; wx += 11) {
        const lit = srng();
        if (lit > 0.45) {
          const c = lit > 0.8 ? UI.teal : lit > 0.65 ? UI.amber : UI.violet;
          g.fillStyle(c, 0.32 + srng() * 0.28);
          g.fillRect(wx, wy, 4.5, 5.5);
        }
      }
    }
    bx += bw + 3;
  }
  layer.add(g);

  // Floating paper postcards (softened so gameplay text stays readable).
  for (const pc of L.bgPostcards) {
    const img = scene.add
      .image(pc.x, pc.y, pc.key)
      .setDisplaySize(pc.w, pc.h)
      .setAngle(pc.rot)
      .setAlpha(pc.alpha * 0.82);
    layer.add(img);
  }

  const grain = scene.add.image(L.cx, L.cy, 'pp-grain').setDisplaySize(L.lw, L.lh).setAlpha(0.24);
  layer.add(grain);

  const vignette = scene.add.image(L.cx, L.cy, 'pp-vignette').setDisplaySize(L.lw + 2, L.lh + 2).setAlpha(0.78);
  layer.add(vignette);

  return layer;
}
