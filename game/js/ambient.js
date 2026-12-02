// ambient.js — the living sky: day-night cycle, weather dressing and critters.
// Everything here is a pure function of (time of day, animation clock, day
// seed) except the bird, whose flight is a tiny state machine on `world`.
// No sprites, no files: sun, moon, stars, clouds, butterflies, a bee, a bird
// and a worm are all drawn from canvas primitives.

import { mulberry32, COLS, ROWS } from './garden-state.js';
import { stageOf } from './crops.js';
import { tileToScreen, ORIGIN_X, ORIGIN_Y } from './iso-grid.js';

/** What to call this part of the day (0 = dawn, 1 = deep night). */
export function phaseName(t) {
  if (t < 0.15) return 'Dawn';
  if (t < 0.4) return 'Morning';
  if (t < 0.62) return 'Midday';
  if (t < 0.8) return 'Golden hour';
  if (t < 0.9) return 'Dusk';
  return 'Night';
}

// Sky keyframes: [time, top rgb, mid rgb]. Noon takes the season's own sky.
const STOPS = [
  [0.0, [255, 190, 130], [255, 233, 201]],
  [0.15, [191, 232, 255], [232, 247, 217]],
  [0.5, null, null],
  [0.72, [255, 158, 125], [255, 217, 160]],
  [0.85, [255, 140, 100], [255, 190, 140]],
  [0.92, [28, 47, 94], [44, 74, 122]],
  [1.0, [20, 34, 70], [36, 58, 100]],
];

const SEASON_NOON = {
  spring: [[191, 232, 255], [232, 247, 217]],
  summer: [[143, 208, 255], [255, 243, 196]],
  autumn: [[255, 201, 138], [255, 233, 201]],
  frost: [[201, 217, 232], [238, 243, 247]],
};

function lerp(a, b, f) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * f));
}

function rgb(c) {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * Sky colours for a time of day: top and mid gradient stops, how night it is
 * (0 by day, 1 after dark) and how golden the light is (peaks at golden hour).
 */
export function skyColors(t, season) {
  const noon = SEASON_NOON[season] ?? SEASON_NOON.summer;
  const stops = STOPS.map(([at, top, mid]) => (top === null ? [at, noon[0], noon[1]] : [at, top, mid]));
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i += 1;
  const [t0, top0, mid0] = stops[i];
  const [t1, top1, mid1] = stops[i + 1];
  const f = Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1)));
  const night = t < 0.88 ? 0 : Math.min(1, (t - 0.88) / 0.07);
  const golden = Math.max(0, 1 - Math.abs(t - 0.76) / 0.14);
  return { top: rgb(lerp(top0, top1, f)), mid: rgb(lerp(mid0, mid1, f)), night, golden };
}

/** The sun arcs by day, the moon by night. */
export function drawSunMoon(ctx, t) {
  if (t < 0.88) {
    const a = (t / 0.88) * Math.PI;
    const x = 120 + (1 - Math.cos(a)) * 520;
    const y = 190 - Math.sin(a) * 130;
    ctx.fillStyle = 'rgba(255, 214, 90, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd65a';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const a = ((t - 0.88) / 0.12) * Math.PI;
    const x = 1160 - (1 - Math.cos(a)) * 520;
    const y = 150 - Math.sin(a) * 70;
    ctx.fillStyle = 'rgba(220, 230, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9d4ee';
    ctx.beginPath();
    ctx.arc(x - 6, y - 4, 4, 0, Math.PI * 2);
    ctx.arc(x + 7, y + 6, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Stars, seeded once, twinkling harder the darker it gets. */
export function drawStars(ctx, time, night) {
  if (night <= 0.05) return;
  const rnd = mulberry32(99);
  for (let i = 0; i < 60; i += 1) {
    const x = rnd() * 1280;
    const y = rnd() * 300;
    const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 2 + i * 1.7));
    ctx.fillStyle = `rgba(255, 255, 240, ${(night * tw).toFixed(2)})`;
    const s = 1 + (i % 3) * 0.6;
    ctx.fillRect(x, y, s, s);
  }
}

/** Soft clouds drifting across the sky, greyer when it rains. */
export function drawClouds(ctx, time, weather) {
  const rnd = mulberry32(7);
  const grey = weather === 'rain';
  const base = weather === 'cloudy' ? 0.85 : 0.5;
  for (let i = 0; i < 3; i += 1) {
    const speed = 6 + (i % 3) * 4;
    const x = ((rnd() * 1400 + time * speed) % 1500) - 110;
    const y = 60 + rnd() * 110;
    const s = 26 + rnd() * 22;
    ctx.fillStyle = grey ? `rgba(200, 205, 215, ${base})` : `rgba(255, 255, 255, ${base})`;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.45, 0, 0, Math.PI * 2);
    ctx.ellipse(x - s * 0.5, y + 4, s * 0.6, s * 0.35, 0, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.5, y + 4, s * 0.6, s * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Fireflies over the garden after dark. */
export function drawFireflies(ctx, time, night) {
  if (night <= 0.05) return;
  const rnd = mulberry32(31);
  for (let i = 0; i < 7; i += 1) {
    const bx = 380 + rnd() * 520;
    const by = 330 + rnd() * 220;
    const x = bx + Math.sin(time * 0.7 + i * 2.1) * 26;
    const y = by + Math.cos(time * 0.9 + i * 1.3) * 14;
    const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3 + i * 2.4));
    ctx.fillStyle = `rgba(220, 255, 130, ${(night * glow * 0.5).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(230, 255, 150, ${(night * glow).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Splash rings where the rain hits the beds. */
export function drawRainSplashes(ctx, seed, time) {
  for (let i = 0; i < 8; i += 1) {
    const col = (seed * 13 + i * 5) % COLS;
    const row = (seed * 7 + i * 3) % ROWS;
    const c = tileToScreen(col, row);
    const phase = (time * 1.4 + i * 0.37) % 1;
    ctx.strokeStyle = `rgba(190, 220, 255, ${(0.6 * (1 - phase)).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 4, 4 + phase * 12, 2 + phase * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Tiles holding a flowering crop — where the pollinators gather. */
function floweringTiles(state) {
  const out = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const tile = state.tiles[r * COLS + c];
      if (tile.cropId && stageOf(tile.growth) === 3) out.push({ col: c, row: r });
    }
  }
  return out;
}

function drawButterfly(ctx, x, y, time, phase, color) {
  const flap = 0.4 + 0.6 * Math.abs(Math.sin(time * 12 + phase));
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(-4 * flap, -2, 6 * flap + 2, 4, -0.4, 0, Math.PI * 2);
  ctx.ellipse(4 * flap, -2, 6 * flap + 2, 4, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a12';
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBee(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x + Math.sin(time * 9) * 3, y + Math.cos(time * 7) * 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.beginPath();
  ctx.ellipse(-2, -5, 4, 2.5, -0.5, 0, Math.PI * 2);
  ctx.ellipse(3, -5, 4, 2.5, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath();
  ctx.ellipse(0, 0, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(-2, -3.5, 1.6, 7);
  ctx.fillRect(1.5, -3.5, 1.6, 7);
  ctx.restore();
}

/** The bird's perch on the third rooftop, and its flight state on `world`. */
export const BIRD_PERCH = { x: 515, y: 178 };

export function updateBird(world, dt) {
  const bird = world.bird;
  if (!bird) return;
  if (bird.mode === 'flying') {
    bird.t += dt;
    const f = Math.min(1, bird.t / 1.2);
    bird.x = bird.x0 + (1300 - bird.x0) * f;
    bird.y = bird.y0 - Math.sin(f * Math.PI) * 90 - f * 110;
    if (f >= 1) {
      bird.mode = 'gone';
      bird.timer = 8;
    }
  } else if (bird.mode === 'gone') {
    bird.timer -= dt;
    if (bird.timer <= 0) {
      bird.mode = 'perched';
      bird.x = BIRD_PERCH.x;
      bird.y = BIRD_PERCH.y;
    }
  } else if (world.hover) {
    // A hand coming close startles it off the roof.
    const p = tileToScreen(world.hover.col, world.hover.row);
    const dx = p.x - bird.x;
    const dy = p.y - bird.y;
    if (dx * dx + dy * dy < 150 * 150) {
      bird.mode = 'flying';
      bird.t = 0;
      bird.x0 = bird.x;
      bird.y0 = bird.y;
    }
  }
}

/**
 * All the small lives, drawn over the garden: two butterflies and a bee
 * around the flowering beds, and a worm that pops out of the richest bed
 * for a few seconds at a time. Pure functions of the clock (frozen in shot
 * mode), so a screenshot replays exactly. World space: call inside the
 * camera transform. The rooftop bird is separate (drawBird, screen space).
 */
export function drawCritters(ctx, state, view) {
  const flowers = floweringTiles(state);
  const spots = flowers.length > 0
    ? flowers.map(({ col, row }) => tileToScreen(col, row))
    : [{ x: ORIGIN_X, y: ORIGIN_Y + 40 }];
  for (let i = 0; i < 2; i += 1) {
    const spot = spots[i % spots.length];
    const a = view.time * 1.1 + i * 2.4;
    drawButterfly(ctx, spot.x + Math.cos(a) * 30, spot.y - 30 + Math.sin(a * 2) * 10, view.time, i * 1.9, i === 0 ? '#ff9f1c' : '#f7f7ff');
  }
  const beeA = spots[spots.length - 1];
  const beeB = spots[0];
  const f = (view.time / 4) % 1;
  drawBee(ctx, beeA.x + (beeB.x - beeA.x) * f, beeA.y - 34 + (beeB.y - beeA.y) * f, view.time);
  // The worm: out of the richest bed for the first seconds of each cycle.
  if ((view.time % 24) < 3) {
    let best = null;
    let bestFertility = -1;
    for (const tile of state.tiles) {
      if (tile.fertility > bestFertility) {
        bestFertility = tile.fertility;
        best = tile;
      }
    }
    if (best) {
      const idx = state.tiles.indexOf(best);
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const c = tileToScreen(col, row);
      const wiggle = Math.sin(view.time * 6) * 3;
      ctx.strokeStyle = '#e88ca0';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x - 6, c.y + 4);
      ctx.quadraticCurveTo(c.x - 4 + wiggle, c.y - 8, c.x + wiggle, c.y - 12);
      ctx.stroke();
    }
  }
}

/** The rooftop bird, drawn in screen space over the sky (not the garden). */
export function drawBird(ctx, bird, time) {
  if (!bird || bird.mode === 'gone') return;
  const flying = bird.mode === 'flying';
  const flap = flying ? Math.sin(time * 22) * 0.9 : 0;
  ctx.save();
  ctx.translate(bird.x, bird.y);
  ctx.fillStyle = '#4a3b2e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(8, -4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.lineTo(16, -2);
  ctx.lineTo(12, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a3b2e';
  ctx.save();
  ctx.rotate(-0.5 + flap * 0.4);
  ctx.beginPath();
  ctx.ellipse(-2, -6, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-15, -4);
  ctx.lineTo(-14, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Fine snow over the whole frame. Positions come from the flake index
 * (a seeded shuffle), never Math.random, so a frozen shot replays exactly.
 * Screen space: call after the camera transform is restored.
 */
export function drawSnow(ctx, seed, time) {
  const rnd = mulberry32(seed * 1013 + 7);
  const xs = [];
  const ys = [];
  const ss = [];
  for (let i = 0; i < 90; i += 1) {
    xs.push(rnd() * 1280);
    ys.push(rnd() * 720);
    ss.push(1 + rnd() * 2.2);
  }
  for (let i = 0; i < 90; i += 1) {
    const drift = Math.sin(time * 0.8 + i * 1.3) * 8;
    const fall = (time * 12 + i * 29) % 720;
    const y = (ys[i] + fall) % 720;
    const x = (xs[i] + drift + 1280) % 1280;
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 2.7);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 + 0.45 * tw).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, ss[i], 0, Math.PI * 2);
    ctx.fill();
  }
}
