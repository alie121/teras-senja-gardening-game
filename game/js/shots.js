// shots.js — the screenshot scenes behind ?shot=title|market|rain|season.
// Each scene plays the real rules forward from a fresh world to a fixed day,
// then sets exact growth values so the frame shows beds at visibly different
// stages. No randomness beyond the day-seeded weather, so the same URL always
// gives the same frame. Shot mode never touches localStorage.

import { freshState, plantSeed, waterTile, harvestTile, seasonOf, makeOrders } from './garden-state.js';
import { advanceDay } from './growth.js';
import { spawnHarvestPop, spawnCoinFly, spawnConfetti } from './particles.js';
import { tileToScreen } from './iso-grid.js';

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
  stageBed(state, 2, 3, 'lettuce', 0.85, false); // flowering
  stageBed(state, 3, 3, 'pumpkin', 0.45, true); // leafy
  stageBed(state, 4, 3, 'tomato', 1, true); // ripe
}

/** Title: golden hour, the start screen over a live garden (attract mode). */
function stageTitle(state, particles) {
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
  return { hover: null, startOverlay: true };
}

/** Market: midday, prices with arrows, orders in progress, coins in flight. */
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
  // A harvest pop on the ripe tomato bed, and coins already flying to the counter.
  const p = tileToScreen(2, 1);
  spawnHarvestPop(particles, p.x, p.y, '#ff3b30', '+2 Lantern Tomato');
  for (const part of particles) {
    part.age = 0.3;
    part.y -= 8;
  }
  spawnCoinFly(particles, p.x, p.y);
  const ages = [0.15, 0.3, 0.45];
  let i = 0;
  for (const part of particles) {
    if (part.kind === 'coin') part.age = ages[i++] ?? 0.3;
  }
  return { hover: { col: 2, row: 1 } };
}

/** Rain: a rainy summer day, sprinkler owned, the harvest pane full. */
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
  state.selectedTool = 'water';
  state.weatherToday = 'rain';
  state.timeOfDay = 0.3;
  state.lastMessage = 'Rain! The beds drank their fill.';
  return { hover: { col: 2, row: 2 } };
}

/** Season: the last night, a starry garden full of ripe crops, confetti falling. */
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
  state.selectedTool = 'water';
  state.weatherToday = 'cloudy';
  state.timeOfDay = 0.92;
  state.lastMessage = 'The first frost has come. The season is over.';
  // Confetti mid-fall across the whole frame: spread each piece down the
  // screen by its staged age, so the frozen frame is full of it.
  spawnConfetti(particles, 60);
  particles.forEach((part, i) => {
    if (part.kind !== 'confetti') return;
    const age = ((i * 0.13) % 2.2);
    part.age = age;
    part.x = (i * 173 + 41) % 1280;
    part.y = (i * 137) % 700;
    part.rot += part.vr * age;
  });
  return { hover: null, seasonComplete: true };
}

const STAGES = { title: stageTitle, market: stageMarket, rain: stageRain, season: stageSeason };

/**
 * Set `state` to the named scene and return the view for it (hover tile, and
 * whether the start screen or the season-complete screen goes up).
 * Any unknown name is the title.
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
