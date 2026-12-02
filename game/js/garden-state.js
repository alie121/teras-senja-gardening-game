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
export const SEASON_GOAL = 300;
export const FROST_WARNING_DAY = 28;

/** Upgrades: one shop, four items, bought with coins, kept across seasons. */
export const UPGRADES = [
  { id: 'sprinkler', name: 'Sprinkler', desc: 'Waters beds on its own each morning.', costs: [40, 80], max: 2 },
  { id: 'compost', name: 'Rich Compost', desc: 'Compost restores +25 more fertility.', costs: [30, 60], max: 2 },
  { id: 'basket', name: 'Bigger Basket', desc: 'Sell prices +10% per level.', costs: [35, 70], max: 2 },
  { id: 'can', name: 'Golden Can', desc: 'Waters 3 beds at once.', costs: [50], max: 1 },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** Feats: lifetime badges, unlocked once, shown in the Season pane. */
export const FEATS = [
  { id: 'first-harvest', name: 'First Harvest', glyph: '✿', desc: 'Harvest your first crop.' },
  { id: 'rain-dancer', name: 'Rain Dancer', glyph: '☂', desc: 'Harvest while it is raining.' },
  { id: 'golden-season', name: 'Golden Season', glyph: '★', desc: 'Earn 300 coins in one season.' },
  { id: 'all-grown', name: 'All Grown', glyph: '❀', desc: 'Plant all six crops in one season.' },
  { id: 'green-thumb', name: 'Green Thumb', glyph: '☘', desc: 'Harvest 25 crops in one season.' },
  { id: 'market-day', name: 'Market Day', glyph: '◉', desc: 'Sell 10 crops in a single day.' },
  { id: 'first-upgrade', name: 'First Upgrade', glyph: '⬆', desc: 'Buy your first upgrade.' },
  { id: 'frost-survivor', name: 'Frost Survivor', glyph: '❄', desc: 'Reach the first frost on day 31.' },
];
export const FEAT_BY_ID = Object.fromEntries(FEATS.map((f) => [f.id, f]));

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
    timeOfDay: 0.06,
    finished: false,
    orders: makeOrders('spring', 1),
    orderSeed: 1,
    upgrades: { sprinkler: 0, compost: 0, basket: 0, can: 0 },
    feats: {},
    plantedCrops: [],
    soldToday: 0,
    harvestedInRain: false,
  };
}

/**
 * Three village orders for the season: deliver a crop from the harvest
 * pane and the village pays. Only crops that grow in this season are
 * asked for, so every order can be filled. Seeded, so it replays exactly.
 */
export function makeOrders(season, seed) {
  const inSeason = CROPS.filter((c) => c.plantSeasons.includes(season));
  // After the frost nothing grows, so orders ask for stored harvest instead.
  const pool = inSeason.length > 0 ? inSeason : CROPS;
  const rnd = mulberry32(seed * 2654435761 + 41);
  const picked = [...pool];
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.slice(0, 3).map((crop, i) => {
    const qty = 2 + Math.floor(rnd() * 3);
    const reward = Math.max(10, Math.round((qty * crop.sellPrice) / 5) * 5);
    return { id: `order-${seed}-${i}`, cropId: crop.id, qty, reward };
  });
}

/** Deliver an order: hand over the crops, take the coins, get a new order. */
export function deliverOrder(state, orderId) {
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return null;
  const order = state.orders[idx];
  const crop = CROP_BY_ID[order.cropId];
  if ((state.harvest[order.cropId] ?? 0) < order.qty) return 'Not enough in the harvest pane yet.';
  state.harvest[order.cropId] -= order.qty;
  state.money += order.reward;
  state.earned += order.reward;
  state.orders.splice(idx, 1);
  state.orderSeed += 1;
  const fresh = makeOrders(seasonOf(state.day), state.orderSeed);
  const next = fresh.find((o) => !state.orders.some((x) => x.cropId === o.cropId)) ?? fresh[0];
  state.orders.push(next);
  state.lastMessage = `Order delivered! +${order.reward} coins. The village cheers.`;
  return state.lastMessage;
}

/** Buy one upgrade level, if the player can afford it and it is not maxed. */
export function buyUpgrade(state, id) {
  const def = UPGRADE_BY_ID[id];
  if (!def) return null;
  const level = state.upgrades[id] ?? 0;
  if (level >= def.max) return `${def.name} is already at its best.`;
  const cost = def.costs[level];
  if (state.money < cost) return 'Not enough coins for that upgrade.';
  state.money -= cost;
  state.spent += cost;
  state.upgrades[id] = level + 1;
  state.lastMessage = `${def.name} ${level + 1 === def.max ? 'maxed out' : `level ${level + 1}`}! ${def.desc}`;
  return state.lastMessage;
}

/**
 * Check every feat against the state; mark the newly unlocked ones and
 * return them, so the caller can toast and fanfare the first.
 */
export function checkFeats(state) {
  const unlocked = [];
  const has = (id) => state.feats[id];
  const grant = (id) => {
    if (!has(id)) {
      state.feats[id] = true;
      unlocked.push(FEAT_BY_ID[id]);
    }
  };
  if (state.harvestedTotal >= 1) grant('first-harvest');
  if (state.harvestedInRain) grant('rain-dancer');
  if (state.earned >= SEASON_GOAL) grant('golden-season');
  if (state.plantedCrops.length >= CROPS.length) grant('all-grown');
  if (state.harvestedTotal >= 25) grant('green-thumb');
  if (state.soldToday >= 10) grant('market-day');
  if (Object.values(state.upgrades).some((l) => l >= 1)) grant('first-upgrade');
  if (state.day >= 31) grant('frost-survivor');
  return unlocked;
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
  if (!state.plantedCrops.includes(crop.id)) state.plantedCrops.push(crop.id);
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
  if (state.weatherToday === 'rain') state.harvestedInRain = true;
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
  tile.fertility = Math.min(100, tile.fertility + COMPOST_BOOST + 25 * (state.upgrades?.compost ?? 0));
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
  const price = sellPriceFor(cropId, state.day, state.upgrades?.basket ?? 0);
  state.harvest[cropId] -= 1;
  state.money += price;
  state.earned += price;
  state.soldToday += 1;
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
      total += n * sellPriceFor(crop.id, state.day, state.upgrades?.basket ?? 0);
      count += n;
      state.harvest[crop.id] = 0;
    }
  }
  if (count === 0) return 'Nothing to sell.';
  state.money += total;
  state.earned += total;
  state.soldToday += count;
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

/** Today's sell price for a crop: base moved by the day's drift and the basket. */
export function sellPriceFor(cropId, day, basketLevel = 0) {
  const crop = CROP_BY_ID[cropId];
  const drifted = crop.sellPrice * (1 + priceDrift(cropId, day));
  return Math.max(1, Math.round(drifted * (1 + 0.1 * basketLevel)));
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
