import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout } from '../../src/render/layout.js';

test('landscape postcard clears the globe including its minimum touch height', () => {
  for (const [w,h] of [[640,360], [568,320], [960,600], [480,320]]) {
    const { menu: { globe, card }, s } = computeLayout(w,h);
    const bottom = Math.round(globe.y * s) + Math.max(44, globe.h * Math.min(s, 1.5));
    const top = (card.y - card.w / 2 * Math.sin(card.rotDeg * Math.PI / 180)) * s;
    assert.ok(top >= bottom + 3, `${w}×${h}: postcard under globe`);
  }
});

test('short portrait screens leave separate touch targets on pause and results', () => {
  for (const [w,h] of [[320,480], [400,400], [360,360], [360,640], [320,568]]) {
    const {pause, result, s} = computeLayout(w,h);
    for (const { buttons, hint } of [pause, result]) {
      let bottom = 0;
      for (const { id, rect } of buttons) {
        const height = Math.max(44, rect.h * s);
        const top = Math.round((rect.y + rect.h / 2) * s - height / 2);
        assert.ok(top >= bottom + 2, `${w}×${h}: overlap at ${id}`);
        bottom = top + Math.round(height);
      }
      assert.ok(bottom < hint.y * s && hint.y * s < h);
    }
  }
});
