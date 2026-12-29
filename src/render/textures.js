// Runtime-generated original canvas textures: soft glows, sparkles, paper
// grain and hand-crafted paper postcards. No external image assets.

import { mulberry32 } from '../game/rng.js';

export function createTextures(scene) {
  if (scene.textures.exists('pp-glow')) return;
  makeGlow(scene);
  makeSpark(scene);
  makeDot(scene);
  makeGrain(scene);
  makeBackdrop(scene);
  makeVignette(scene);
  makeConfetti(scene);
  makePostcard(scene, 'pp-postcard-pink', {
    tint: '#ff7fb0',
    tapeA: '#ffcf5c',
    tapeB: '#62e6d2',
    stripeA: '#ff6a9f',
    stripeB: '#2fc9c0',
    stamp: '#ff5d9e',
    symbol: 'heart',
  });
  makePostcard(scene, 'pp-postcard-teal', {
    tint: '#49dccb',
    tapeA: '#ff8fb8',
    tapeB: '#ffd166',
    stripeA: '#2bb8b8',
    stripeB: '#ff86ae',
    stamp: '#2bb8b8',
    symbol: 'moon',
  });
  makePostcard(scene, 'pp-postcard-amber', {
    tint: '#ffc857',
    tapeA: '#b497ff',
    tapeB: '#ff8fb8',
    stripeA: '#ff9d4d',
    stripeB: '#7a6cf0',
    stamp: '#f59f2f',
    symbol: 'star',
  });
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

// ---------------------------------------------------------------------------
// Postcards (440 x 300 high-res textures, displayed small with rotation)
// ---------------------------------------------------------------------------

function rr(ctx, x, y, w, h, r) {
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

function traceHeart(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.92);
  ctx.bezierCurveTo(cx - r * 1.15, cy + r * 0.18, cx - r * 0.92, cy - r * 0.86, cx - r * 0.34, cy - r * 0.56);
  ctx.bezierCurveTo(cx - r * 0.12, cy - r * 0.46, cx - r * 0.02, cy - r * 0.26, cx, cy - r * 0.14);
  ctx.bezierCurveTo(cx + r * 0.02, cy - r * 0.26, cx + r * 0.12, cy - r * 0.46, cx + r * 0.34, cy - r * 0.56);
  ctx.bezierCurveTo(cx + r * 0.92, cy - r * 0.86, cx + r * 1.15, cy + r * 0.18, cx, cy + r * 0.92);
  ctx.closePath();
}

function traceStar(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceMoon(ctx, cx, cy, r) {
  const a0 = (56.5 * Math.PI) / 180;
  const a1 = (303.5 * Math.PI) / 180;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1, false);
  ctx.arc(cx + r * 0.34, cy, r * 0.86, (-75.7 * Math.PI) / 180, (-284.3 * Math.PI) / 180, true);
  ctx.closePath();
}

function tracePrism(ctx, cx, cy, r) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.95, cy + r * 0.74);
  ctx.lineTo(cx - r * 0.95, cy + r * 0.74);
  ctx.closePath();
}

function drawStamp(ctx, x, y, w, h, color, symbol) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.09);
  ctx.translate(-w / 2, -h / 2);
  // perforated cream border
  ctx.fillStyle = '#fff6e6';
  rr(ctx, 0, 0, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = '#f6e4c6';
  ctx.lineWidth = 5;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.setLineDash([]);
  // stamp art
  const g = ctx.createLinearGradient(0, 8, 0, h - 8);
  g.addColorStop(0, color);
  g.addColorStop(1, '#241046');
  ctx.fillStyle = g;
  rr(ctx, 9, 9, w - 18, h - 34, 4);
  ctx.fill();
  // sun rays
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(w / 2 + Math.cos(a) * 15, 12 + (h - 34) / 2 + Math.sin(a) * 15);
    ctx.lineTo(w / 2 + Math.cos(a) * 26, 12 + (h - 34) / 2 + Math.sin(a) * 26);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff6e6';
  const sy = 12 + (h - 34) / 2;
  if (symbol === 'heart') {
    traceHeart(ctx, w / 2, sy, w * 0.22);
    ctx.fill();
  } else if (symbol === 'star') {
    traceStar(ctx, w / 2, sy, w * 0.24);
    ctx.fill();
  } else if (symbol === 'moon') {
    traceMoon(ctx, w / 2, sy, w * 0.22);
    ctx.fill();
  }
  if (symbol === 'prism') {
    tracePrism(ctx, w / 2, sy, w * 0.24);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
  }
  // tiny value bar
  ctx.fillStyle = '#3a2358';
  rr(ctx, w / 2 - 16, h - 20, 32, 6, 3);
  ctx.fill();
  ctx.restore();
}

function drawTape(ctx, x, y, w, h, color, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.86;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#ffffff';
  for (let i = -w / 2 + 5; i < w / 2; i += 11) ctx.fillRect(i, -h / 2, 3, h);
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#1b0c36';
  ctx.fillRect(-w / 2, h / 2 - 3, w, 3);
  ctx.restore();
}

function makePostcard(scene, key, style) {
  canvasTex(scene, key, 440, 300, (ctx, W, H) => {
    const rng = mulberry32(0x51ed270b + style.symbol.length * 977);
    // paper base
    const paper = ctx.createLinearGradient(0, 0, W, H);
    paper.addColorStop(0, '#fffaf0');
    paper.addColorStop(0.55, '#fff2dd');
    paper.addColorStop(1, '#ffe4c4');
    ctx.fillStyle = paper;
    rr(ctx, 6, 6, W - 12, H - 12, 24);
    ctx.fill();
    // soft paper fibres
    for (let i = 0; i < 110; i++) {
      const x = 16 + rng() * (W - 32);
      const y = 16 + rng() * (H - 32);
      const len = 6 + rng() * 18;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(120,80,50,0.05)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rng() - 0.5) * 4);
      ctx.stroke();
    }
    // airmail striped border band
    ctx.save();
    ctx.beginPath();
    rr(ctx, 12, 12, W - 24, H - 24, 20);
    rr(ctx, 30, 30, W - 60, H - 60, 12);
    ctx.clip('evenodd');
    ctx.fillStyle = '#fff6e8';
    ctx.fillRect(0, 0, W, H);
    const stripe = 26;
    for (let x = -H; x < W + H; x += stripe * 2) {
      ctx.fillStyle = style.stripeA;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripe, 0);
      ctx.lineTo(x + stripe + H, H);
      ctx.lineTo(x + H, H);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = style.stripeB;
      ctx.beginPath();
      ctx.moveTo(x + stripe, 0);
      ctx.lineTo(x + stripe * 2, 0);
      ctx.lineTo(x + stripe * 2 + H, H);
      ctx.lineTo(x + stripe + H, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // inner hairline
    ctx.strokeStyle = 'rgba(70,40,90,0.16)';
    ctx.lineWidth = 2;
    rr(ctx, 36, 36, W - 72, H - 72, 10);
    ctx.stroke();

    // divider
    ctx.strokeStyle = 'rgba(60,35,90,0.28)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([9, 9]);
    ctx.beginPath();
    ctx.moveTo(W * 0.55, 52);
    ctx.lineTo(W * 0.55, H - 52);
    ctx.stroke();
    ctx.setLineDash([]);

    // handwritten squiggles (no readable text: pure postcard scribble)
    ctx.strokeStyle = 'rgba(52,30,88,0.5)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    const lines = [
      [58, 86, 196],
      [58, 120, 178],
      [58, 154, 204],
      [58, 188, 150],
    ];
    for (const [x0, y, x1] of lines) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      let x = x0;
      let up = true;
      while (x < x1) {
        const step = 14 + rng() * 12;
        ctx.quadraticCurveTo(x + step * 0.5, y + (up ? -8 : 8), Math.min(x1, x + step), y);
        x += step;
        up = !up;
      }
      ctx.stroke();
    }
    // little heart sticker under the note
    ctx.fillStyle = style.tint;
    traceHeart(ctx, 82, 228, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(76, 222, 6, Math.PI * 0.9, Math.PI * 1.6);
    ctx.stroke();

    // stamp + postmark
    drawStamp(ctx, W - 142, 58, 82, 98, style.stamp, style.symbol);
    ctx.strokeStyle = 'rgba(110,80,180,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W - 172, 116, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - 172, 116, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(W - 142, 102 + i * 13);
      ctx.bezierCurveTo(W - 122, 94 + i * 13, W - 104, 110 + i * 13, W - 88, 102 + i * 13);
      ctx.stroke();
    }
    // address lines
    ctx.strokeStyle = 'rgba(52,30,88,0.32)';
    ctx.lineWidth = 3;
    const addr = [214, 238, 262];
    for (let i = 0; i < addr.length; i++) {
      const y = addr[i];
      const x0 = W * 0.6 + (i === 1 ? 14 : 0);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(W - 46, y);
      ctx.stroke();
      ctx.fillStyle = style.tint;
      ctx.beginPath();
      ctx.arc(x0 - 11, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // washi tape corners
    drawTape(ctx, 74, 46, 104, 28, style.tapeA, -0.42);
    drawTape(ctx, W - 70, H - 48, 98, 26, style.tapeB, -0.38);
  });
}


function makeBackdrop(scene) {
  canvasTex(scene, 'pp-bg', 512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#221046');
    g.addColorStop(0.45, '#180b36');
    g.addColorStop(1, '#0c0520');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const radial = ctx.createRadialGradient(w * 0.5, h * 0.32, 10, w * 0.5, h * 0.36, w * 0.75);
    radial.addColorStop(0, 'rgba(112, 66, 190, 0.55)');
    radial.addColorStop(0.5, 'rgba(66, 34, 128, 0.28)');
    radial.addColorStop(1, 'rgba(12, 5, 32, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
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
