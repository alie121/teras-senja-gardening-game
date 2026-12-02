// shots.js — the screenshot scenes behind ?shot=title|market|rain|season.
// Each scene plays the real rules forward from a fresh world to a fixed day,
// then sets exact growth values so the frame shows beds at visibly different
// stages. No randomness beyond the day-seeded weather, so the same URL always
// gives the same frame. Shot mode never touches localStorage.
//
// Every scene is a different story: its own time of day, weather, camera
// (zoom + pivot), HUD and action — so no two frames look alike. The camera
// zooms the garden (world space) while the sky stays full-frame; the
// gardener stands in the aisle in front of a bed that is not ripe, and the
// title lockup / season banner are drawn on the canvas, never as a DOM
// scrim over the garden.

import { freshState, plantSeed, waterTile, harvestTile, seasonOf, makeOrders } from './garden-state.js';
import { advanceDay } from './growth.js';
import { spawnDroplets, spawnHarvestPop, spawnCoinFly, spawnConfetti } from './particles.js';
import { tileToScreen } from './iso-grid.js';
import { gardenerCanPosition, canRosePosition } from './render-garden.js';

/** Plant a crop on a tile and pin its growth to an exact stage value. */
function stageBed(state, col, row, cropId, growth, watered) {
  state.selectedCropId = cropId;
  plantSeed(state, col, row);
  const tile = state.tiles[row * 5 + col];
  if (!tile) return;
  // Staging only: a bed the season would refuse (a tomato still standing in
  // autumn) is placed directly, so the shot shows the real plant, not a gap.
  if (tile.cropId !== cropId) {
    tile.cropId = cropId;
    tile.growth = 0;
  }
  tile.growth = growth;
  if (watered) tile.moisture = 92;
}

/** Run the world forward to a day, watering as we go, with real rules. */
function playToDay(state, day) {
  while (state.day < day) {
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const tile = state.tiles[r * 5 + c];
        if (tile.cropId && tile.moisture < 70) waterTile(state, c, r);
      }
    }
    advanceDay(state);
  }
}

/** A full summer garden: every stage visible at once, played forward for real. */
function gardenSummer(state) {
  state.day = 1;
  // A spring of lettuce and strawberries first, so summer beds have history.
  stageBed(state, 0, 0, 'lettuce', 0, false);
  stageBed(state, 1, 0, 'strawberry', 0, false);
  stageBed(state, 2, 0, 'carrot', 0, false);
  playToDay(state, 14);
  // Now the summer garden, every stage visible at once.
  stageBed(state, 0, 0, 'lettuce', 1, true); // ripe rosette
  stageBed(state, 1, 0, 'tomato', 0.85, true); // flowering, tall
  stageBed(state, 2, 0, 'tomato', 1, true); // ripe, red fruit
  stageBed(state, 3, 0, 'chilli', 0.55, true); // leafy
  stageBed(state, 4, 0, 'pumpkin', 0.3, true); // sprout-to-leafy
  stageBed(state, 0, 1, 'carrot', 0.2, true); // sprout
  stageBed(state, 1, 1, 'lettuce', 0.5, true); // leafy
  stageBed(state, 2, 1, 'carrot', 1, true); // ripe, orange shoulders
  stageBed(state, 3, 1, 'tomato', 0.6, false); // leafy, drier bed
  stageBed(state, 4, 1, 'chilli', 0.9, true); // flowering
  stageBed(state, 0, 2, 'lettuce', 0.05, true); // fresh seed
  stageBed(state, 1, 2, 'pumpkin', 0.65, true); // leafy, waiting for autumn
  stageBed(state, 2, 2, 'carrot', 0.75, true); // flowering
  stageBed(state, 3, 2, 'lettuce', 1, true); // ripe
  stageBed(state, 4, 2, 'tomato', 0.25, true); // sprout
  stageBed(state, 0, 3, 'chilli', 1, true); // ripe red pods
  stageBed(state, 1, 3, 'carrot', 0.5, true); // leafy
  // (2,3) is left bare on purpose: the gardener stands in front of it in
  // the title, market and rain shots, so a plant there would be hidden
  // behind him. Bare soil, not a hidden crop.
  stageBed(state, 3, 3, 'pumpkin', 0.45, true); // leafy
  stageBed(state, 4, 3, 'tomato', 1, true); // ripe
}

/**
 * Title (cover): golden hour, the gardener watering, three ripe beds in
 * view, the title as a lockup in the corner — no panel, no scrim, no HUD.
 */
function stageTitle(state, particles) {
  gardenSummer(state);
  state.money = 128;
  state.earned = 210;
  state.harvestedTotal = 26;
  state.feats = { 'first-harvest': true, 'green-thumb': true };
  state.orders = makeOrders('summer', 2);
  state.seeds = { lettuce: 4, carrot: 3, strawberry: 0, tomato: 2, chilli: 2, pumpkin: 1 };
  state.harvest = { lettuce: 5, carrot: 2, strawberry: 3, tomato: 4, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'water';
  state.weatherToday = 'sunny';
  state.timeOfDay = 0.72;
  state.lastMessage = 'Summer on the terraces. The tomatoes are ripe — harvest them!';
  const camera = { zoom: 1.8, px: 640, py: 440 };
  const gardener = { x: 500, y: 515, pose: 'water' };
  // Droplets already falling from the can in the gardener's hand.
  const can = gardenerCanPosition(gardener.x, gardener.y);
  const rose = canRosePosition(can.x, can.y);
  spawnDroplets(particles, rose.x, rose.y, 10);
  for (const part of particles) {
    if (part.kind !== 'drop') continue;
    part.age = 0.25;
    part.x += part.vx * 0.25;
    part.y += part.vy * 0.25 + 8;
  }
  return { hover: null, camera, gardener, titleLockup: true };
}

/**
 * Market: midday, the gardener harvesting a ripe carrot bed while coins
 * fly to the counter; the season calendar and the village orders stay up.
 */
function stageMarket(state, particles) {
  gardenSummer(state);
  state.money = 96;
  state.earned = 148;
  state.harvestedTotal = 18;
  state.feats = { 'first-harvest': true };
  state.orders = [
    { id: 'order-m1', cropId: 'tomato', qty: 3, reward: 40 },
    { id: 'order-m2', cropId: 'carrot', qty: 4, reward: 25 },
    { id: 'order-m3', cropId: 'lettuce', qty: 2, reward: 10 },
  ];
  state.seeds = { lettuce: 3, carrot: 2, strawberry: 0, tomato: 1, chilli: 1, pumpkin: 2 };
  state.harvest = { lettuce: 4, carrot: 2, strawberry: 0, tomato: 2, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'harvest';
  state.weatherToday = 'sunny';
  state.timeOfDay = 0.35;
  state.lastMessage = 'Harvested 2 × Lantern Tomato!';
  const camera = { zoom: 1.85, px: 580, py: 440 };
  // Moved ~90 px left from (590, 500): the harvest pop text used to sit
  // right on his hat. He now stands in front of the bare (2,3) bed.
  const gardener = { x: 500, y: 500, pose: 'harvest' };
  // A harvest pop on the ripe carrot bed, and coins already flying to the counter.
  const p = tileToScreen(2, 1);
  spawnHarvestPop(particles, p.x, p.y, '#ff3b30', '+2 Lantern Tomato');
  for (const part of particles) {
    part.age = 0.3;
    part.y -= 8;
  }
  spawnCoinFly(particles, p.x, p.y, camera);
  const ages = [0.15, 0.3, 0.45];
  let i = 0;
  for (const part of particles) {
    if (part.kind === 'coin') part.age = ages[i++] ?? 0.3;
  }
  return { hover: { col: 2, row: 1 }, camera, gardener };
}

/**
 * Rain: a rainy morning, the sprinkler running, the beds wet and glistening;
 * the gardener watches from the aisle. Only the top bar stays up.
 */
function stageRain(state, particles) {
  gardenSummer(state);
  state.day = 18;
  state.upgrades.sprinkler = 1;
  state.money = 214;
  state.earned = 402;
  state.harvestedTotal = 34;
  state.feats = { 'first-harvest': true, 'rain-dancer': true };
  state.harvestedInRain = true;
  state.orders = makeOrders('summer', 3);
  state.seeds = { lettuce: 2, carrot: 3, strawberry: 0, tomato: 0, chilli: 0, pumpkin: 1 };
  state.harvest = { lettuce: 6, carrot: 4, strawberry: 0, tomato: 2, chilli: 3, pumpkin: 1 };
  state.selectedTool = 'harvest';
  state.weatherToday = 'rain';
  state.timeOfDay = 0.3;
  state.lastMessage = 'Rain! The beds drank their fill.';
  const camera = { zoom: 1.85, px: 640, py: 460 };
  const gardener = { x: 560, y: 520, pose: 'idle' };
  // The sprinkler post at the junction of four beds, spraying the garden.
  const sprinkler = { x: 605, y: 405 };
  return { hover: { col: 2, row: 2 }, camera, gardener, sprinkler };
}

/**
 * Frost: the last night, snow falling, lanterns warm on the ripe beds,
 * confetti in the air and a corner banner — no modal over the garden.
 */
function stageSeason(state, particles) {
  state.day = 1;
  stageBed(state, 0, 0, 'pumpkin', 0, false);
  stageBed(state, 1, 0, 'carrot', 0, false);
  stageBed(state, 2, 0, 'lettuce', 0, false);
  playToDay(state, 31);
  // The frost culled the tender crops; staging puts the ripe garden back for the shot.
  stageBed(state, 0, 0, 'pumpkin', 1, true);
  stageBed(state, 1, 0, 'pumpkin', 0.7, true);
  stageBed(state, 2, 0, 'carrot', 1, true);
  stageBed(state, 3, 0, 'lettuce', 1, true);
  stageBed(state, 4, 0, 'lettuce', 1, true);
  stageBed(state, 0, 1, 'carrot', 0.55, true);
  stageBed(state, 1, 1, 'pumpkin', 0.5, true);
  stageBed(state, 2, 1, 'lettuce', 0.85, true);
  stageBed(state, 3, 1, 'carrot', 1, true);
  stageBed(state, 4, 1, 'tomato', 1, true);
  stageBed(state, 0, 2, 'lettuce', 0.25, true);
  stageBed(state, 1, 2, 'carrot', 0.8, true);
  stageBed(state, 2, 2, 'pumpkin', 1, true);
  stageBed(state, 3, 2, 'lettuce', 0.6, true);
  stageBed(state, 4, 2, 'carrot', 1, true);
  stageBed(state, 0, 3, 'pumpkin', 0.35, true);
  stageBed(state, 1, 3, 'lettuce', 0.05, true);
  stageBed(state, 2, 3, 'carrot', 0.65, true);
  stageBed(state, 3, 3, 'lettuce', 1, true);
  stageBed(state, 4, 3, 'pumpkin', 0.85, true);
  state.upgrades.sprinkler = 1;
  state.upgrades.basket = 1;
  state.money = 312;
  state.earned = 312;
  state.harvestedTotal = 47;
  state.feats = Object.fromEntries(['first-harvest', 'rain-dancer', 'golden-season', 'all-grown', 'green-thumb', 'market-day', 'first-upgrade', 'frost-survivor'].map((id) => [id, true]));
  state.orders = makeOrders('autumn', 5);
  state.seeds = { lettuce: 2, carrot: 3, strawberry: 0, tomato: 0, chilli: 0, pumpkin: 1 };
  state.harvest = { lettuce: 6, carrot: 4, strawberry: 0, tomato: 2, chilli: 3, pumpkin: 1 };
  state.selectedTool = 'harvest';
  state.weatherToday = 'cloudy';
  state.timeOfDay = 0.92;
  state.lastMessage = 'The first frost has come. The season is over.';
  const camera = { zoom: 1.85, px: 640, py: 440 };
  const gardener = { x: 520, y: 505, pose: 'idle' };
  // Lantern light pooling on four beds across the garden.
  const lanterns = [
    tileToScreen(2, 1),
    tileToScreen(0, 2),
    tileToScreen(3, 2),
    tileToScreen(1, 3),
  ];
  // Confetti mid-fall across the whole frame: spread each piece down the
  // screen by its staged age, so the frozen frame is full of it. The pieces
  // are staged in screen coordinates and converted to world coordinates,
  // because the particles are drawn inside the camera transform.
  spawnConfetti(particles, 60);
  particles.forEach((part, i) => {
    if (part.kind !== 'confetti') return;
    const age = ((i * 0.13) % 2.2);
    part.age = age;
    const sx = (i * 173 + 41) % 1280;
    const sy = (i * 137) % 700;
    part.x = camera.px + (sx - camera.px) / camera.zoom;
    part.y = camera.py + (sy - camera.py) / camera.zoom;
    part.rot += part.vr * age;
  });
  return { hover: null, camera, gardener, lanterns, snow: true, seasonBanner: true };
}

const STAGES = { title: stageTitle, market: stageMarket, rain: stageRain, season: stageSeason };

/**
 * Set `state` to the named scene and return the view for it (hover tile,
 * camera, gardener, and which canvas lockups go up). Any unknown name is
 * the title.
 */
export function stageShot(name, state, particles) {
  const fresh = freshState();
  Object.assign(state, fresh);
  const stage = STAGES[name] ?? STAGES.title;
  return stage(state, particles);
}

/** The demo garden behind the start screen: the title scene, without the overlay. */
export function demoGarden() {
  const state = freshState();
  gardenSummer(state);
  state.money = 128;
  state.earned = 210;
  state.harvestedTotal = 26;
  state.feats = { 'first-harvest': true, 'green-thumb': true };
  state.orders = makeOrders('summer', 2);
  state.seeds = { lettuce: 4, carrot: 3, strawberry: 0, tomato: 2, chilli: 2, pumpkin: 1 };
  state.harvest = { lettuce: 5, carrot: 2, strawberry: 3, tomato: 4, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'harvest';
  state.weatherToday = 'sunny';
  state.timeOfDay = 0.72;
  state.lastMessage = 'Summer on the terraces. The tomatoes are ripe — harvest them!';
  return state;
}

export { seasonOf };
