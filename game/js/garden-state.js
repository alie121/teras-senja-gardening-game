// garden-state.js — the save model: beds, tiles, money, day, season, inventories.
// Pure data plus the small verbs that change it (plant, water, harvest, buy, sell,
// compost). Nothing here touches the DOM or the canvas, so the headless smoke test
// can drive a whole season through these functions alone.

import { CROPS, CROP_BY_ID, canPlantIn } from './crops.js';

export const COLS = 5;
export const ROWS = 4;
export const SAVE_KEY = 'teras-senja-save-v1';
export const SAVE_VERSION = 1;

export const TOOLS = ['plant', 'water', 'harvest', 'compost'];
export const TOOL_NAMES = { plant: 'Plant', water: 'Water', harvest: 'Harvest', compost: 'Compost' };
export const COMPOST_PRICE = 5;
export const COMPOST_BOOST = 45;
export const WATER_BOOST = 45;
export const START_MONEY = 40;

/** Deterministic RNG (mulberry32) so weather and shot staging replay exactly. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyTile() {
  return { cropId: null, growth: 0, moisture: 55, fertility: 80 };
}

export function freshState() {
  const tiles = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) tiles.push(emptyTile());
  }
  return {
    version: SAVE_VERSION,
    day: 1,
    money: START_MONEY,
    earned: 0,
    spent: 0,
    harvestedTotal: 0,
    plantedTotal: 0,
    selectedCropId: 'lettuce',
    selectedTool: 'water',
    seeds: { lettuce: 6, carrot: 4, strawberry: 2, tomato: 0, chilli: 0, pumpkin: 0 },
    harvest: { lettuce: 0, carrot: 0, strawberry: 0, tomato: 0, chilli: 0, pumpkin: 0 },
    tiles,
    lastMessage: 'Welcome to Twilight Terraces. Plant a seed, water it, sleep.',
    weatherToday: 'sunny',
    finished: false,
  };
}

export function tileAt(state, col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
  return state.tiles[row * COLS + col];
}

/** Plant the selected seed on an empty tile. Returns a message or null. */
export function plantSeed(state, col, row) {
  const tile = tileAt(state, col, row);
  if (!tile) return null;
  const crop = CROP_BY_ID[state.selectedCropId];
  if (!crop) return null;
  if (tile.cropId) return 'That bed is already planted.';
  if ((state.seeds[crop.id] ?? 0) <= 0) return `No ${crop.name} seeds left — buy more.`;
  const season = seasonOf(state.day);
  if (!canPlantIn(crop, season)) return `${crop.name} cannot be planted in ${season}.`;
  state.seeds[crop.id] -= 1;
  tile.cropId = crop.id;
  tile.growth = 0;
  state.plantedTotal += 1;
  state.lastMessage = `Planted ${crop.name}. Water it.`;
  return state.lastMessage;
}

/** Water a tile: moisture jumps, capped at 100. */
export function waterTile(state, col, row) {
  const tile = tileAt(state, col, row);
  if (!tile) return null;
  if (tile.moisture >= 100) return 'That bed is already soaked.';
  tile.moisture = Math.min(100, tile.moisture + WATER_BOOST);
  state.lastMessage = `Watered bed (${col + 1}, ${row + 1}). Moisture ${Math.round(tile.moisture)}%.`;
  return state.lastMessage;
}

/** Harvest a ripe crop: yields go to the harvest pane, soil tires a little. */
export function harvestTile(state, col, row) {
  const tile = tileAt(state, col, row);
  if (!tile || !tile.cropId) return 'Nothing to harvest here.';
  if (tile.growth < 1) return 'Not ripe yet — wait for the fruit.';
  const crop = CROP_BY_ID[tile.cropId];
  state.harvest[crop.id] = (state.harvest[crop.id] ?? 0) + crop.yield;
  state.harvestedTotal += crop.yield;
  tile.cropId = null;
  tile.growth = 0;
  tile.fertility = Math.max(0, tile.fertility - 10);
  tile.moisture = Math.max(0, tile.moisture - 10);
  state.lastMessage = `Harvested ${crop.yield} × ${crop.name}!`;
  return state.lastMessage;
}

/** Spread compost: restores fertility, costs coins. */
export function compostTile(state, col, row) {
  const tile = tileAt(state, col, row);
  if (!tile) return null;
  if (state.money < COMPOST_PRICE) return 'Not enough coins for compost.';
  if (tile.fertility >= 100) return 'That soil is already rich.';
  state.money -= COMPOST_PRICE;
  state.spent += COMPOST_PRICE;
  tile.fertility = Math.min(100, tile.fertility + COMPOST_BOOST);
  state.lastMessage = `Composted bed (${col + 1}, ${row + 1}). Fertility ${Math.round(tile.fertility)}%.`;
  return state.lastMessage;
}

/** Buy one seed of a crop, if the player can afford it. */
export function buySeed(state, cropId) {
  const crop = CROP_BY_ID[cropId];
  if (!crop) return null;
  if (state.money < crop.seedPrice) return 'Not enough coins.';
  state.money -= crop.seedPrice;
  state.spent += crop.seedPrice;
  state.seeds[cropId] = (state.seeds[cropId] ?? 0) + 1;
  state.selectedCropId = cropId;
  state.lastMessage = `Bought 1 × ${crop.name} seed.`;
  return state.lastMessage;
}

/** Sell one harvested crop, at today's market price. */
export function sellHarvest(state, cropId) {
  const crop = CROP_BY_ID[cropId];
  if (!crop) return null;
  if ((state.harvest[cropId] ?? 0) <= 0) return 'Nothing to sell.';
  const price = sellPriceFor(cropId, state.day);
  state.harvest[cropId] -= 1;
  state.money += price;
  state.earned += price;
  state.lastMessage = `Sold 1 × ${crop.name} for ${price} coins.`;
  return state.lastMessage;
}

/** Sell every harvested crop at once, each at today's market price. */
export function sellAllHarvest(state) {
  let total = 0;
  let count = 0;
  for (const crop of CROPS) {
    const n = state.harvest[crop.id] ?? 0;
    if (n > 0) {
      total += n * sellPriceFor(crop.id, state.day);
      count += n;
      state.harvest[crop.id] = 0;
    }
  }
  if (count === 0) return 'Nothing to sell.';
  state.money += total;
  state.earned += total;
  state.lastMessage = `Sold ${count} crops for ${total} coins.`;
  return state.lastMessage;
}

/**
 * The market moves every day: a crop's sell price drifts ±15% from its
 * base, seeded by the day and the crop, so the same day always pays the
 * same price. Selling on an up day — or waiting for one — is a real choice.
 */
export function priceDrift(cropId, day) {
  const idx = CROPS.findIndex((c) => c.id === cropId);
  const rnd = mulberry32((day * 2654435761 + idx * 101 + 13) >>> 0);
  return (rnd() - 0.5) * 0.3;
}

/** Today's sell price for a crop: its base price moved by the day's drift. */
export function sellPriceFor(cropId, day) {
  const crop = CROP_BY_ID[cropId];
  return Math.max(1, Math.round(crop.sellPrice * (1 + priceDrift(cropId, day))));
}

/** Arrow for the drift: up when today pays above base, down when below. */
export function priceArrow(cropId, day) {
  const d = priceDrift(cropId, day);
  return d > 0.02 ? '↑' : d < -0.02 ? '↓' : '→';
}

/** Day 1–10 spring, 11–20 summer, 21–30 autumn, 31 frost. */
export function seasonOf(day) {
  if (day <= 10) return 'spring';
  if (day <= 20) return 'summer';
  if (day <= 30) return 'autumn';
  return 'frost';
}

export function seasonName(day) {
  const s = seasonOf(day);
  return s === 'frost' ? 'First Frost' : s[0].toUpperCase() + s.slice(1);
}

/** Save to localStorage under a versioned key; never throws on a cold start. */
export function saveGame(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode): the game keeps playing in memory.
  }
}

/** Load a save, or null when there is none / it is stale / it is corrupt. */
export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== SAVE_VERSION || !Array.isArray(data.tiles)) return null;
    if (data.tiles.length !== COLS * ROWS) return null;
    return data;
  } catch {
    return null;
  }
}
