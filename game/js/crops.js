// crops.js — every crop Twilight Terraces grows: its price, schedule, seasons and look.
// One definition per crop; the simulation (growth.js) and the art (render-plants.js)
// both read from here, so a balance change in one place reaches both.

export const SEASONS = ['spring', 'summer', 'autumn', 'frost'];

// Growth thresholds: growth runs 0..1 and the stage is which band it sits in.
// Stage 0 seed, 1 sprout, 2 leafy, 3 flowering, 4 ripe. Ripe is growth >= 1.
export const STAGE_EDGES = [0.15, 0.45, 0.72, 1.0];
export const STAGE_NAMES = ['Seed', 'Sprout', 'Leafy', 'Flowering', 'Ripe'];

export function stageOf(growth) {
  if (growth >= 1) return 4;
  if (growth >= STAGE_EDGES[2]) return 3;
  if (growth >= STAGE_EDGES[1]) return 2;
  if (growth >= STAGE_EDGES[0]) return 1;
  return 0;
}

export const CROPS = [
  {
    id: 'lettuce',
    name: 'Flash Spinach',
    blurb: 'Fast salad leaf, ready in 2 days.',
    seedPrice: 3,
    sellPrice: 4,
    yield: 2,
    growDays: 2,
    plantSeasons: ['spring', 'summer', 'autumn'],
    ripenSeasons: ['spring', 'summer', 'autumn'],
    frostHardy: false,
    leaf: '#7ec850',
    leafDark: '#4e9a2e',
    fruit: '#a8e063',
    fruitDark: '#6db33f',
    height: 26,
  },
  {
    id: 'carrot',
    name: 'Dusk Carrot',
    blurb: 'Steady root, happy in any season.',
    seedPrice: 3,
    sellPrice: 7,
    yield: 2,
    growDays: 4,
    plantSeasons: ['spring', 'summer', 'autumn'],
    ripenSeasons: ['spring', 'summer', 'autumn'],
    frostHardy: true,
    leaf: '#5da83c',
    leafDark: '#3c7a26',
    fruit: '#ff8c2e',
    fruitDark: '#d95f0e',
    height: 30,
  },
  {
    id: 'strawberry',
    name: 'Dew Strawberry',
    blurb: 'Spring only. Sweet, quick, gone by summer.',
    seedPrice: 5,
    sellPrice: 12,
    yield: 2,
    growDays: 3,
    plantSeasons: ['spring'],
    ripenSeasons: ['spring'],
    frostHardy: false,
    leaf: '#4f9e3a',
    leafDark: '#357a26',
    fruit: '#ff4d6d',
    fruitDark: '#c9184a',
    height: 30,
  },
  {
    id: 'tomato',
    name: 'Lantern Tomato',
    blurb: 'Grows twice as fast in summer sun.',
    seedPrice: 6,
    sellPrice: 14,
    yield: 2,
    growDays: 5,
    plantSeasons: ['spring', 'summer'],
    ripenSeasons: ['spring', 'summer', 'autumn'],
    frostHardy: false,
    leaf: '#4e9a2e',
    leafDark: '#2f6b1a',
    fruit: '#ff3b30',
    fruitDark: '#c81e1e',
    height: 52,
  },
  {
    id: 'chilli',
    name: 'Fire Chilli',
    blurb: 'Summer only. Hot, slow, worth the most per bed.',
    seedPrice: 8,
    sellPrice: 20,
    yield: 2,
    growDays: 6,
    plantSeasons: ['summer'],
    ripenSeasons: ['summer'],
    frostHardy: false,
    leaf: '#3f8f2f',
    leafDark: '#2a6620',
    fruit: '#ff5a1f',
    fruitDark: '#d9381e',
    height: 46,
  },
  {
    id: 'pumpkin',
    name: 'Giant Pumpkin',
    blurb: 'Plant in summer, but it only ripens in autumn.',
    seedPrice: 12,
    sellPrice: 32,
    yield: 1,
    growDays: 9,
    plantSeasons: ['summer', 'autumn'],
    ripenSeasons: ['autumn'],
    frostHardy: true,
    leaf: '#6aa84f',
    leafDark: '#4a7c33',
    fruit: '#ff9f1c',
    fruitDark: '#e07b00',
    height: 44,
  },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

/** Can this crop be planted in this season at all? */
export function canPlantIn(crop, season) {
  return crop.plantSeasons.includes(season);
}

/** Does this crop keep growing (toward ripe) in this season? */
export function canRipenIn(crop, season) {
  return crop.ripenSeasons.includes(season);
}

/**
 * Growth speed multiplier for a crop in a season: tomato doubles in summer,
 * everything else grows at its own pace. Frost stops all growth.
 */
export function seasonGrowthFactor(crop, season) {
  if (season === 'frost') return 0;
  if (crop.id === 'tomato' && season === 'summer') return 2;
  if (crop.id === 'tomato' && season === 'autumn') return 0.5;
  return 1;
}
