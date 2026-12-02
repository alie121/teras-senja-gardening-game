// render-garden.js — beds, soil, plants at every stage, sky and weather.
// One frame: sky gradient (season + time of day), distant hills and the night
// market's rooftops, the terraced ground, then every tile back-to-front
// (depthOrder) so no plant is ever painted over a bed in front of it.
// The watering can is drawn last, in world space over the hovered tile.

import { COLS, ROWS } from './garden-state.js';
import { CROP_BY_ID, stageOf } from './crops.js';
import { TILE_W, TILE_H, ORIGIN_X, ORIGIN_Y, tileToScreen, tileCorners, depthOrder } from './iso-grid.js';
import { drawCropAtStage } from './render-plants.js';
import { skyColors, drawSunMoon, drawStars, drawClouds, drawFireflies, drawRainSplashes, drawCritters } from './ambient.js';

function soilColor(moisture, fertility) {
  // Wet soil is dark; dry soil is pale; tired soil is dusty and grey.
  const wet = moisture / 100;
  const tired = 1 - fertility / 100;
  const r = Math.round(186 - wet * 90 + tired * 18);
  const g = Math.round(138 - wet * 78 + tired * 12);
  const b = Math.round(84 - wet * 54 + tired * 6);
  return `rgb(${r},${g},${b})`;
}

function diamond(ctx, corners, fill, stroke, width) {
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width ?? 2;
    ctx.stroke();
  }
}

/** Where the can sits when it hovers a tile's centre. */
export function canPosition(target) {
  return { x: target.x + 34, y: target.y - 46 };
}

/**
 * The rose (spout tip) of a tipped can drawn at (x, y): where the water
 * leaves. Derived from the can's own transform — scale 1.45, rotate -0.28,
 * rose at local (32, -4) — never a hard-coded offset.
 */
export function canRosePosition(x, y) {
  const sx = 32 * 1.45;
  const sy = -4 * 1.45;
  const cos = Math.cos(-0.28);
  const sin = Math.sin(-0.28);
  return { x: x + sx * cos - sy * sin, y: y + sx * sin + sy * cos };
}

/** The watering can, tipped toward the tile, with its own soft shadow. */
export function drawWateringCan(ctx, x, y, tipped) {
  // Shadow on the soil below the can.
  ctx.fillStyle = 'rgba(40, 26, 10, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 14, 36, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.45, 1.45);
  ctx.rotate(tipped ? -0.28 : -0.08);
  // Body: bright teal so it reads against soil and leaves.
  ctx.fillStyle = '#2fa36b';
  ctx.beginPath();
  ctx.roundRect(-16, -26, 32, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#4cc98a';
  ctx.beginPath();
  ctx.roundRect(-16, -26, 32, 10, 6);
  ctx.fill();
  // Yellow band so the can is unmistakable even at a glance.
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-16, -8, 32, 5);
  // Handle.
  ctx.strokeStyle = '#1e6b45';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-2, -12, 14, Math.PI * 0.9, Math.PI * 1.9);
  ctx.stroke();
  // Spout, tipped down toward the tile.
  ctx.strokeStyle = '#2fa36b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14, -18);
  ctx.lineTo(30, -6);
  ctx.stroke();
  // Rose (the sprinkler head).
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.ellipse(32, -4, 6, 4, 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHills(ctx, season, timeOfDay, time, weather, night) {
  const sky = skyColors(timeOfDay, season);
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(0.55, '#c9e39a');
  grad.addColorStop(1, '#8fbf6a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  drawStars(ctx, time, night);
  drawSunMoon(ctx, timeOfDay);
  drawClouds(ctx, time, weather);
  // Distant hills.
  ctx.fillStyle = night > 0.5 ? '#5a6b52' : '#9ccb7f';
  ctx.beginPath();
  ctx.moveTo(0, 210);
  ctx.quadraticCurveTo(320, 120, 640, 200);
  ctx.quadraticCurveTo(960, 270, 1280, 180);
  ctx.lineTo(1280, 260);
  ctx.lineTo(0, 260);
  ctx.closePath();
  ctx.fill();
  // Night-market rooftops on the far terrace.
  ctx.fillStyle = night > 0.5 ? '#4a3630' : '#8a6a4a';
  for (let i = 0; i < 6; i += 1) {
    const rx = 90 + i * 190;
    ctx.fillRect(rx, 196, 90, 26);
    ctx.beginPath();
    ctx.moveTo(rx - 8, 196);
    ctx.lineTo(rx + 45, 176);
    ctx.lineTo(rx + 98, 196);
    ctx.closePath();
    ctx.fill();
  }
  // A few round trees framing the plot, clear of the HUD panes and toolbar.
  for (const [tx, ty, tr] of [[300, 630, 20], [980, 630, 18]]) {
    ctx.fillStyle = '#5d8a3c';
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a7030';
    ctx.beginPath();
    ctx.arc(tx - 8, ty + 6, tr * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass tufts and flowers in the gaps beside the toolbar.
  for (let i = 0; i < 10; i += 1) {
    const gx = 296 + ((i * 37) % 40);
    const gy = 628 + ((i * 17) % 18);
    ctx.strokeStyle = i % 3 === 0 ? '#ff8fab' : '#5d8a3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - 8);
    ctx.stroke();
  }
  for (let i = 0; i < 10; i += 1) {
    const gx = 950 + ((i * 37) % 40);
    const gy = 628 + ((i * 17) % 18);
    ctx.strokeStyle = i % 3 === 0 ? '#ff8fab' : '#5d8a3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - 8);
    ctx.stroke();
  }
}

/** Rain streaks, positions seeded by day so a rainy shot replays exactly. */
function drawRain(ctx, seed, time) {
  ctx.strokeStyle = 'rgba(180, 210, 255, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 28; i += 1) {
    const sx = ((seed * 7919 + i * 173) % 1280 + time * 260) % 1280;
    const sy = ((seed * 104729 + i * 97) % 720 + time * 520) % 720;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 6, sy + 16);
    ctx.stroke();
  }
}

/**
 * Draw the whole garden. `view` carries the hover tile, the selected tool,
 * the animation clock, the weather, the season and the time of day.
 */
export function drawGarden(ctx, state, view) {
  const season = view.season;
  const sky = skyColors(view.timeOfDay, season);
  drawHills(ctx, season, view.timeOfDay, view.time, view.weather, sky.night);

  // Soft grass ellipse anchoring the plot to the ground.
  ctx.fillStyle = 'rgba(90, 140, 60, 0.55)';
  ctx.beginPath();
  ctx.ellipse(ORIGIN_X, ORIGIN_Y + 150, 430, 205, 0, 0, Math.PI * 2);
  ctx.fill();

  // Terrace retaining wall under the plot's front row.
  ctx.fillStyle = '#a08a6a';
  ctx.fillRect(ORIGIN_X - 350, ORIGIN_Y + 312, 700, 12);
  ctx.fillStyle = '#8a7458';
  ctx.fillRect(ORIGIN_X - 350, ORIGIN_Y + 324, 700, 6);

  const order = depthOrder(COLS, ROWS);
  for (const [col, row] of order) {
    const tile = state.tiles[row * COLS + col];
    const corners = tileCorners(col, row);
    const centre = tileToScreen(col, row);
    // South face rim: a darker edge on the two front sides gives the bed depth.
    diamond(ctx, corners, soilColor(tile.moisture, tile.fertility), '#5d4426', 2);
    ctx.strokeStyle = 'rgba(60, 35, 12, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.stroke();
    // Moisture sheen on wet beds.
    if (tile.moisture > 75) {
      ctx.fillStyle = 'rgba(70, 120, 180, 0.18)';
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();
    }
    if (tile.cropId) {
      // A ripe crop gets a warm ground ring (drawn under the plant) so it
      // reads at a glance without cutting through the leaves.
      if (tile.growth >= 1) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(centre.x, centre.y + 2, TILE_W / 2 - 12, TILE_H / 2 - 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Plants are drawn 1.35x around their base so they stand tall in the
      // dimetric view and read at small sizes. Wind leans them a little, and
      // a bed that just grew a stage pops bigger for the first part of the day.
      const phase = (col * 7 + row * 13) * 0.7;
      const pop = tile.popDay === state.day
        ? 1 + 0.25 * Math.max(0, 1 - state.timeOfDay / 0.3)
        : 1;
      ctx.save();
      ctx.translate(centre.x, centre.y - 4);
      ctx.scale(1.35 * pop, 1.35 * pop);
      if (view.wind) ctx.rotate(Math.sin(view.time * 2.2 + phase) * 0.05);
      ctx.translate(-centre.x, -(centre.y - 4));
      drawCropAtStage(ctx, tile.cropId, tile.growth, centre.x, centre.y - 4, view.time, phase);
      ctx.restore();
      // Sparkles on a ripe crop: tiny stars that twinkle with the clock.
      if (tile.growth >= 1) {
        for (let s = 0; s < 2; s += 1) {
          const sx = centre.x + Math.sin(col * 13 + row * 7 + s * 2.1) * 26;
          const sy = centre.y - 18 - s * 16;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(view.time * 3 + col * 2 + row + s * 1.7));
          ctx.fillStyle = `rgba(255, 240, 170, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx + 1.5, sy - 1.5);
          ctx.lineTo(sx + 5, sy);
          ctx.lineTo(sx + 1.5, sy + 1.5);
          ctx.lineTo(sx, sy + 5);
          ctx.lineTo(sx - 1.5, sy + 1.5);
          ctx.lineTo(sx - 5, sy);
          ctx.lineTo(sx - 1.5, sy - 1.5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    // Hovered tile: thick warm outline, unmistakable in a still.
    // A keyboard-driven focus gets a cooler outline so the two are distinct.
    if (view.hover && view.hover.col === col && view.hover.row === row) {
      const color = view.kbFocus ? '#4cc9f0' : '#ffb703';
      diamond(ctx, corners, 'rgba(255, 209, 102, 0.12)', color, 4);
    }
  }

  // The watering can in hand, over the hovered tile (or the garden's centre).
  if (view.tool === 'water') {
    const target = view.hover
      ? tileToScreen(view.hover.col, view.hover.row)
      : { x: ORIGIN_X, y: ORIGIN_Y + 60 };
    const pos = canPosition(target);
    drawWateringCan(ctx, pos.x, pos.y, true);
  }

  if (view.weather === 'rain') {
    drawRain(ctx, state.day, view.time);
    drawRainSplashes(ctx, state.day, view.time);
  }

  drawCritters(ctx, state, view);
  drawFireflies(ctx, view.time, sky.night);

  // Golden-hour warmth and the night's blue wash, over everything.
  if (sky.golden > 0.05) {
    ctx.fillStyle = `rgba(255, 150, 60, ${(0.10 * sky.golden).toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
  if (sky.night > 0.05) {
    ctx.fillStyle = `rgba(16, 24, 64, ${(0.28 * sky.night).toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
}

/** Which crop (if any) the hovered tile holds — for the inspector line. */
export function hoveredCropName(state, hover) {
  if (!hover) return '';
  const tile = state.tiles[hover.row * COLS + hover.col];
  if (!tile || !tile.cropId) return '';
  return CROP_BY_ID[tile.cropId].name;
}
