import Phaser from 'phaser';
import { UI } from './art.js';
import { mulberry32 } from '../game/rng.js';

// Use the image frame dimensions. The texture atlas itself has no width.
export function drawBackdrop(scene, L) {
  const layer = scene.add.container(0, 0);
  const city = scene.add.image(L.cx, L.cy, L.lw < L.lh ? 'cityTall' : 'cityWide');
  city.setScale(Math.max(L.lw / city.width, L.lh / city.height));
  layer.add(city);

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
    if (scene.mode !== 'paused') {
      scene.tweens.add({ targets: sp, alpha: 0.12, duration: 950 + i * 240, yoyo: true, repeat: -1 });
    }
  }

  const grain = scene.add.image(L.cx, L.cy, 'pp-grain').setDisplaySize(L.lw, L.lh).setAlpha(0.075);
  layer.add(grain);

  const vignette = scene.add.image(L.cx, L.cy, 'pp-vignette').setDisplaySize(L.lw + 2, L.lh + 2).setAlpha(0.64);
  layer.add(vignette);

  return city;
}
