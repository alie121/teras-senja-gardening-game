// shots.js — the screenshot scenes behind ?shot=cover|water|harvest|season.
// Each scene plays the real rules forward from a fresh world to a fixed day,
// then sets exact growth values so the frame shows beds at visibly different
// stages. No randomness beyond the day-seeded weather, so the same URL always
// gives the same frame. Shot mode never touches localStorage.

import { freshState, plantSeed, waterTile, harvestTile, seasonOf } from './garden-state.js';
import { advanceDay } from './growth.js';
import { spawnDroplets, spawnHarvestPop } from './particles.js';
import { tileToScreen } from './iso-grid.js';
import { canPosition, canRosePosition } from './render-garden.js';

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

/** Cover: high summer, the whole garden at mixed stages, can in hand. */
function stageCover(state, particles) {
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
  state.money = 128;
  state.earned = 210;
  state.seeds = { lettuce: 4, carrot: 3, strawberry: 0, tomato: 2, chilli: 2, pumpkin: 1 };
  state.harvest = { lettuce: 5, carrot: 2, strawberry: 3, tomato: 4, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'water';
  state.lastMessage = 'Summer on the terraces. The tomatoes are ripe — harvest them!';
  return { hover: { col: 2, row: 1 }, dusk: false };
}

/** Watering: spring morning, the can tipped, droplets mid-air, soil darkening. */
function stageWater(state, particles) {
  state.day = 1;
  stageBed(state, 0, 0, 'lettuce', 0, false);
  stageBed(state, 1, 0, 'carrot', 0, false);
  stageBed(state, 2, 0, 'strawberry', 0, false);
  playToDay(state, 6);
  stageBed(state, 0, 0, 'lettuce', 0.5, false);
  stageBed(state, 1, 0, 'carrot', 0.3, false);
  stageBed(state, 2, 0, 'strawberry', 0.85, false);
  stageBed(state, 3, 0, 'lettuce', 0.2, false);
  stageBed(state, 0, 1, 'carrot', 0.6, false);
  stageBed(state, 1, 1, 'lettuce', 1, false);
  stageBed(state, 2, 1, 'strawberry', 0.5, false);
  // The bed under the can is freshly soaked: dark soil, moisture 92.
  const target = state.tiles[1 * 5 + 1];
  target.moisture = 92;
  const p = tileToScreen(1, 1);
  const pos = canPosition(p);
  const rose = canRosePosition(pos.x, pos.y);
  spawnDroplets(particles, rose.x, rose.y, 14);
  // Freeze the droplets mid-fall: step them a little so they hang in the air.
  for (const drop of particles) {
    drop.age = 0.22;
    drop.y += 26;
  }
  state.money = 58;
  state.seeds = { lettuce: 5, carrot: 4, strawberry: 1, tomato: 0, chilli: 0, pumpkin: 0 };
  state.harvest = { lettuce: 2, carrot: 0, strawberry: 0, tomato: 0, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'water';
  state.lastMessage = 'Watering the lettuce bed. Moisture 92%.';
  return { hover: { col: 1, row: 1 }, dusk: false };
}

/** Harvest: summer noon, ripe tomatoes popping out, the harvest pane counting. */
function stageHarvest(state, particles) {
  state.day = 1;
  stageBed(state, 0, 0, 'tomato', 0, false);
  stageBed(state, 1, 0, 'tomato', 0, false);
  stageBed(state, 2, 0, 'lettuce', 0, false);
  playToDay(state, 12);
  stageBed(state, 0, 0, 'tomato', 1, true);
  stageBed(state, 1, 0, 'tomato', 1, true);
  stageBed(state, 2, 0, 'tomato', 0.9, true);
  stageBed(state, 3, 0, 'lettuce', 1, true);
  stageBed(state, 4, 0, 'chilli', 0.6, true);
  stageBed(state, 0, 1, 'carrot', 1, true);
  stageBed(state, 1, 1, 'lettuce', 0.5, true);
  stageBed(state, 2, 1, 'tomato', 1, true);
  stageBed(state, 3, 1, 'lettuce', 0.85, true);
  stageBed(state, 4, 1, 'carrot', 0.35, true);
  stageBed(state, 0, 2, 'lettuce', 0.6, true);
  stageBed(state, 1, 2, 'carrot', 0.8, true);
  stageBed(state, 2, 2, 'tomato', 0.9, true);
  stageBed(state, 3, 2, 'lettuce', 0.2, true);
  stageBed(state, 4, 2, 'chilli', 1, true);
  stageBed(state, 0, 3, 'carrot', 0.5, true);
  stageBed(state, 1, 3, 'lettuce', 1, true);
  stageBed(state, 2, 3, 'tomato', 0.55, true);
  stageBed(state, 3, 3, 'lettuce', 0.3, true);
  stageBed(state, 4, 3, 'carrot', 1, true);
  // Harvest one ripe tomato bed for real, so the counts are genuine.
  harvestTile(state, 2, 1);
  const p = tileToScreen(2, 1);
  spawnHarvestPop(particles, p.x, p.y, '#ff3b30', '+2 Tomato');
  for (const part of particles) {
    part.age = 0.3;
    part.y -= 8;
  }
  state.money = 96;
  state.earned = 148;
  state.seeds = { lettuce: 3, carrot: 2, strawberry: 0, tomato: 1, chilli: 1, pumpkin: 2 };
  state.harvest = { lettuce: 4, carrot: 2, strawberry: 0, tomato: 5, chilli: 0, pumpkin: 0 };
  state.selectedTool = 'harvest';
  state.lastMessage = 'Harvested 2 × Lantern Tomato!';
  return { hover: { col: 2, row: 1 }, dusk: false };
}

/** Season: autumn dusk, pumpkin ripe beside a fresh sprout, calendar on day 24. */
function stageSeason(state, particles) {
  state.day = 1;
  stageBed(state, 0, 0, 'pumpkin', 0, false);
  stageBed(state, 1, 0, 'carrot', 0, false);
  stageBed(state, 2, 0, 'lettuce', 0, false);
  playToDay(state, 24);
  stageBed(state, 0, 0, 'pumpkin', 1, true); // the autumn prize, ripe
  stageBed(state, 1, 0, 'pumpkin', 0.7, true); // flowering, almost there
  stageBed(state, 2, 0, 'carrot', 1, true); // ripe, frost-hardy
  stageBed(state, 3, 0, 'lettuce', 0.1, true); // a late sprout for contrast
  stageBed(state, 4, 0, 'lettuce', 1, true); // ripe rosette
  stageBed(state, 0, 1, 'carrot', 0.55, true);
  stageBed(state, 1, 1, 'pumpkin', 0.5, true);
  stageBed(state, 2, 1, 'lettuce', 0.85, true);
  stageBed(state, 3, 1, 'carrot', 0.3, true);
  stageBed(state, 4, 1, 'tomato', 0.95, true); // last tomato, still hanging on
  stageBed(state, 0, 2, 'lettuce', 0.25, true);
  stageBed(state, 1, 2, 'carrot', 0.8, true);
  stageBed(state, 2, 2, 'pumpkin', 1, true);
  stageBed(state, 3, 2, 'lettuce', 0.6, true);
  stageBed(state, 4, 2, 'carrot', 1, true);
  stageBed(state, 0, 3, 'pumpkin', 0.35, true);
  stageBed(state, 1, 3, 'lettuce', 0.05, true); // fresh seed beside ripe beds
  stageBed(state, 2, 3, 'carrot', 0.65, true);
  stageBed(state, 3, 3, 'lettuce', 1, true);
  stageBed(state, 4, 3, 'pumpkin', 0.85, true);
  state.money = 214;
  state.earned = 402;
  state.seeds = { lettuce: 2, carrot: 3, strawberry: 0, tomato: 0, chilli: 0, pumpkin: 1 };
  state.harvest = { lettuce: 6, carrot: 4, strawberry: 0, tomato: 2, chilli: 3, pumpkin: 1 };
  state.selectedTool = 'water';
  state.lastMessage = 'Autumn dusk. The pumpkins are ripe — 7 days until the frost.';
  return { hover: { col: 2, row: 2 }, dusk: true };
}

const STAGES = { cover: stageCover, water: stageWater, harvest: stageHarvest, season: stageSeason };

/**
 * Set `state` to the named scene and return the view for it (hover tile,
 * dusk). Any unknown name is the cover. The weather is the day-seeded one.
 */
export function stageShot(name, state, particles) {
  const fresh = freshState();
  Object.assign(state, fresh);
  const stage = STAGES[name] ?? STAGES.cover;
  const view = stage(state, particles);
  state.weatherToday = state.day === 24 ? 'cloudy' : 'sunny';
  return view;
}

export { seasonOf };
