// render-plants.js — one draw routine per crop, per growth stage, in 2.5D.
// Every stage changes silhouette, not just size: a seed is a nub on the soil,
// a sprout is two cotyledon leaves, leafy is a bush, flowering adds a stalk
// with buds, ripe hangs fruit or swells a head. Height is the giveaway in
// dimetric view, so ripe crops stand clearly taller and wider than sprouts.
// (x, y) is the tile centre on the ground; plants grow upward from there.

import { CROP_BY_ID } from './crops.js';

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len / 2, 0, len / 2, len / 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function stem(ctx, x, y, height, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - height);
  ctx.stroke();
}

/** Soft drop shadow under a plant, scaled to its spread. */
function shadow(ctx, x, y, rx) {
  ctx.fillStyle = 'rgba(40, 26, 10, 0.20)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, rx, rx * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Stage 0 — the seed: a small mound with two or three seed nubs. */
function drawSeed(ctx, crop, x, y) {
  shadow(ctx, x, y, 10);
  ellipse(ctx, x, y - 1, 9, 3.5, '#8a5a33');
  ellipse(ctx, x - 3, y - 3, 2.2, 1.8, '#e8dcc8');
  ellipse(ctx, x + 3, y - 3, 2.2, 1.8, '#d9c9a8');
  ellipse(ctx, x, y - 4, 2.2, 1.8, '#f2e8d5');
}

/** Stage 1 — the sprout: two cotyledon leaves on a short stem. */
function drawSprout(ctx, crop, x, y) {
  shadow(ctx, x, y, 11);
  stem(ctx, x, y, 9, crop.leafDark, 2);
  leaf(ctx, x, y - 9, 11, -0.5, crop.leaf);
  leaf(ctx, x, y - 9, 11, Math.PI + 0.5, crop.leaf);
}

/** Stage 2 — leafy: a bush of leaves, wider than tall. */
function drawLeafy(ctx, crop, x, y, spread) {
  shadow(ctx, x, y, spread);
  const n = 5;
  for (let i = 0; i < n; i += 1) {
    const angle = -Math.PI / 2 + ((i - (n - 1) / 2) * Math.PI) / (n + 1);
    leaf(ctx, x, y - 4, spread * 1.15, angle - Math.PI / 2 + 0.0, i % 2 ? crop.leaf : crop.leafDark);
  }
  ellipse(ctx, x, y - 6, spread * 0.55, spread * 0.3, crop.leaf);
}

/** Stage 3 — flowering: a stalk with buds and open flowers. */
function drawFlowering(ctx, crop, x, y, height) {
  shadow(ctx, x, y, 16);
  drawLeafy(ctx, crop, x, y, 13);
  stem(ctx, x, y - 8, height - 8, crop.leafDark, 2.5);
  for (const [dx, dy] of [[-7, -height + 2], [6, -height + 6], [0, -height - 2]]) {
    ellipse(ctx, x + dx, y + dy, 4.5, 4.5, '#fff7d6');
    ellipse(ctx, x + dx, y + dy, 2.2, 2.2, '#ffd166');
  }
}

/** Stage 4 — ripe. Each crop fruits differently. */
function drawRipe(ctx, crop, x, y, sway) {
  const swayX = Math.sin(sway) * 1.5;
  if (crop.id === 'lettuce') {
    shadow(ctx, x, y, 22);
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      leaf(ctx, x, y - 6, 22, angle, i % 2 ? crop.leaf : crop.leafDark);
    }
    ellipse(ctx, x, y - 10, 13, 8, crop.fruit);
    ellipse(ctx, x - 4, y - 12, 5, 3.5, '#c9f29b');
  } else if (crop.id === 'carrot') {
    shadow(ctx, x, y, 14);
    for (let i = 0; i < 5; i += 1) {
      const angle = -Math.PI / 2 + (i - 2) * 0.35;
      leaf(ctx, x, y - 14, 20, angle - Math.PI / 2, i % 2 ? crop.leaf : crop.leafDark);
    }
    ellipse(ctx, x, y - 3, 9, 5, crop.fruit);
    ellipse(ctx, x - 4, y - 4, 4, 2.5, crop.fruitDark);
    ellipse(ctx, x + 4, y - 4, 4, 2.5, crop.fruit);
  } else if (crop.id === 'strawberry') {
    shadow(ctx, x, y, 16);
    drawLeafy(ctx, crop, x, y, 14);
    for (const [dx, dy] of [[-8, -6], [7, -8], [0, -3], [-3, -12]]) {
      ellipse(ctx, x + dx + swayX * 0.4, y + dy, 4.5, 5.5, crop.fruit);
      ellipse(ctx, x + dx + swayX * 0.4, y + dy - 2, 1.4, 1.4, '#ffd6de');
    }
  } else if (crop.id === 'tomato') {
    shadow(ctx, x, y, 18);
    stem(ctx, x, y, 46, crop.leafDark, 3.5);
    stem(ctx, x, y - 20, 20, crop.leafDark, 2);
    leaf(ctx, x, y - 18, 20, -0.9, crop.leaf);
    leaf(ctx, x, y - 30, 18, Math.PI + 0.9, crop.leafDark);
    leaf(ctx, x, y - 40, 16, -0.6, crop.leaf);
    for (const [dx, dy] of [[-11, -14], [10, -24], [-6, -36], [8, -44]]) {
      ellipse(ctx, x + dx + swayX * 0.5, y + dy, 6.5, 6.5, crop.fruit);
      ellipse(ctx, x + dx + swayX * 0.5 - 2, y + dy - 2, 2, 2, '#ff8a80');
    }
  } else if (crop.id === 'chilli') {
    shadow(ctx, x, y, 17);
    stem(ctx, x, y, 40, crop.leafDark, 3);
    leaf(ctx, x, y - 16, 18, -0.8, crop.leaf);
    leaf(ctx, x, y - 28, 16, Math.PI + 0.8, crop.leafDark);
    for (const [dx, dy, tilt] of [[-9, -12, 0.5], [9, -22, -0.5], [-4, -34, 0.3], [6, -40, -0.3]]) {
      ctx.save();
      ctx.translate(x + dx + swayX * 0.5, y + dy);
      ctx.rotate(tilt);
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.2, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (crop.id === 'pumpkin') {
    shadow(ctx, x, y, 26);
    drawLeafy(ctx, crop, x, y, 15);
    ellipse(ctx, x + swayX * 0.3, y - 10, 21, 15, crop.fruit);
    ellipse(ctx, x + swayX * 0.3 - 7, y - 12, 6, 10, '#ffb84d');
    ellipse(ctx, x + swayX * 0.3 + 7, y - 12, 6, 10, crop.fruitDark);
    stem(ctx, x + swayX * 0.3, y - 24, 7, crop.leafDark, 3);
  }
}

/**
 * Draw one crop at its growth stage. `time` is seconds (frozen in shot mode);
 * `sway` is the plant's phase so neighbours do not move in lockstep.
 */
export function drawCropAtStage(ctx, cropId, growth, x, y, time, sway) {
  const crop = CROP_BY_ID[cropId];
  if (!crop) return;
  const stage = growth >= 1 ? 4 : growth >= 0.72 ? 3 : growth >= 0.45 ? 2 : growth >= 0.15 ? 1 : 0;
  const t = time + sway;
  if (stage === 0) drawSeed(ctx, crop, x, y);
  else if (stage === 1) drawSprout(ctx, crop, x, y);
  else if (stage === 2) drawLeafy(ctx, crop, x, y, 15);
  else if (stage === 3) drawFlowering(ctx, crop, x, y, crop.height * 0.8);
  else drawRipe(ctx, crop, x, y, t);
}

/** A tiny crop icon for the HUD: a 28x28 canvas drawing of the ripe crop. */
export function drawCropIcon(canvas, cropId) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 28, 28);
  ctx.save();
  ctx.translate(14, 24);
  ctx.scale(0.55, 0.55);
  drawCropAtStage(ctx, cropId, 1, 0, 0, 0, 0);
  ctx.restore();
}
