// Procedural foreground effects layered over the bundled paintings.
import { mulberry32 } from '../game/rng.js';

export function createTextures(scene) {
  if (scene.textures.exists('pp-glow')) return;
  makeGlow(scene);
  makeSpark(scene);
  makeDot(scene);
  makeGrain(scene);
  makeVignette(scene);
  makeConfetti(scene);
}

function canvasTex(scene, key, w, h, draw) {
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  draw(ctx, w, h);
  tex.refresh();
}

function makeGlow(scene) {
  canvasTex(scene, 'pp-glow', 256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    g.addColorStop(0.78, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeDot(scene) {
  canvasTex(scene, 'pp-dot', 32, 32, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeSpark(scene) {
  canvasTex(scene, 'pp-spark', 64, 64, (ctx, w) => {
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(255,255,255,0.98)';
    ctx.beginPath();
    ctx.moveTo(c, 4);
    ctx.quadraticCurveTo(c + 4, c - 4, w - 4, c);
    ctx.quadraticCurveTo(c + 4, c + 4, c, w - 4);
    ctx.quadraticCurveTo(c - 4, c + 4, 4, c);
    ctx.quadraticCurveTo(c - 4, c - 4, c, 4);
    ctx.closePath();
    ctx.fill();
  });
}

function makeGrain(scene) {
  canvasTex(scene, 'pp-grain', 128, 128, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const rng = mulberry32(0x9e3779b9);
    for (let i = 0; i < w * h; i++) {
      const v = rng();
      const shade = v > 0.5 ? 255 : 0;
      img.data[i * 4] = shade;
      img.data[i * 4 + 1] = shade;
      img.data[i * 4 + 2] = shade;
      img.data[i * 4 + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 34);
    }
    ctx.putImageData(img, 0, 0);
  });
}

function makeVignette(scene) {
  canvasTex(scene, 'pp-vignette', 512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.72);
    g.addColorStop(0, 'rgba(5, 2, 16, 0)');
    g.addColorStop(0.72, 'rgba(5, 2, 16, 0.22)');
    g.addColorStop(1, 'rgba(4, 1, 13, 0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeConfetti(scene) {
  canvasTex(scene, 'pp-confetti', 20, 12, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const r = 3;
    ctx.moveTo(r, 0);
    ctx.lineTo(w - r, 0);
    ctx.quadraticCurveTo(w, 0, w, r);
    ctx.lineTo(w, h - r);
    ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h);
    ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(3, 2, w - 6, 2);
  });
}
