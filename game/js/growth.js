// growth.js — per-day growth, moisture and soil fertility rules.
// advanceDay is the whole simulation tick: weather rolls first, then every tile
// grows (or waits), dries out, and the frost on day 31 culls tender crops.

import { CROP_BY_ID, canRipenIn, seasonGrowthFactor } from './crops.js';
import { COLS, ROWS, mulberry32, seasonOf } from './garden-state.js';

/** Weather for a day, rolled from the day number so it replays exactly. */
export function weatherForDay(day) {
  const roll = mulberry32(day * 2654435761 + 97)();
  if (roll < 0.2) return 'rain';
  if (roll < 0.45) return 'cloudy';
  return 'sunny';
}

export const WEATHER_LABEL = { sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain' };

function moistureFactor(moisture) {
  if (moisture >= 50) return 1;
  if (moisture >= 25) return 0.5;
  if (moisture >= 10) return 0.15;
  return 0;
}

function fertilityFactor(fertility) {
  if (fertility >= 60) return 1;
  if (fertility >= 30) return 0.8;
  if (fertility > 0) return 0.6;
  return 0;
}

/**
 * Grow one tile by one day. Returns a short note when something notable happens
 * (a crop ripened), otherwise null.
 */
export function growTile(tile, season, weather) {
  if (!tile.cropId) return null;
  const crop = CROP_BY_ID[tile.cropId];
  if (!crop) return null;
  if (tile.growth >= 1) return null; // already ripe: waits for harvest
  if (!canRipenIn(crop, season)) return null; // wrong season: growth pauses
  const daily = (1 / crop.growDays)
    * seasonGrowthFactor(crop, season)
    * moistureFactor(tile.moisture)
    * fertilityFactor(tile.fertility);
  const before = tile.growth;
  tile.growth = Math.min(1, tile.growth + daily);
  if (before < 1 && tile.growth >= 1) return `${crop.name} is ripe!`;
  return null;
}

/**
 * Advance the world one day: roll weather, grow every bed, dry the soil
 * (rain soaks it instead), and on the frost day kill tender crops.
 * Returns the list of overnight notes for the day summary.
 */
export function advanceDay(state) {
  const notes = [];
  state.day += 1;
  const season = seasonOf(state.day);
  const weather = weatherForDay(state.day);
  state.weatherToday = weather;

  if (state.day === 31) {
    // The first frost: tender crops wither overnight, hardy ones stand.
    for (const tile of state.tiles) {
      if (!tile.cropId) continue;
      const crop = CROP_BY_ID[tile.cropId];
      if (crop && !crop.frostHardy) {
        tile.cropId = null;
        tile.growth = 0;
        notes.push(`${crop.name} withered in the frost.`);
      }
    }
    state.finished = true;
    state.lastMessage = 'The first frost has come. The season is over.';
    return notes;
  }

  for (const tile of state.tiles) {
    if (weather === 'rain') {
      tile.moisture = Math.min(100, tile.moisture + 35);
    } else {
      tile.moisture = Math.max(0, tile.moisture - (weather === 'sunny' ? 22 : 15));
    }
    const note = growTile(tile, season, weather);
    if (note) notes.push(note);
  }
  if (weather === 'rain') notes.push('Rain soaked every bed.');
  if (notes.length === 0) notes.push('A quiet night. The garden grows.');
  state.lastMessage = notes[0];
  return notes;
}

/** How many tiles hold a ripe crop right now. */
export function ripeCount(state) {
  let n = 0;
  for (const tile of state.tiles) if (tile.cropId && tile.growth >= 1) n += 1;
  return n;
}

/** How many tiles are planted at all. */
export function plantedCount(state) {
  let n = 0;
  for (const tile of state.tiles) if (tile.cropId) n += 1;
  return n;
}
