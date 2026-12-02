// main.js — bootstrap: wire modules, start the loop.
// Loads the save (or a fresh garden), builds the HUD, attaches input, and
// starts the fixed-timestep loop. Shot mode (?shot=cover|water|harvest|season)
// stages a deterministic scene instead of loading a save, and freezes the
// clock so the captured frame never changes.

import { freshState, loadGame, saveGame, plantSeed, waterTile, harvestTile, compostTile, buySeed, sellHarvest, sellAllHarvest } from './garden-state.js';
import { advanceDay } from './growth.js';
import { daySummary } from './calendar.js';
import { buildHud, updateHud, showOverlay, hideOverlay, helpLines } from './render-hud.js';
import { attachInput, cycleSeed } from './input.js';
import { startLoop } from './game-loop.js';
import { stageShot } from './shots.js';
import { createParticles, spawnDroplets, spawnHarvestPop, spawnPlantPuff } from './particles.js';
import { tileToScreen } from './iso-grid.js';
import { canPosition, canRosePosition } from './render-garden.js';
import { isMuted, setMuted, playPlant, playWater, playHarvest, playCoin, playSleep, playError, playClick } from './audio.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotMode = shotName !== null;

const canvas = document.getElementById('game');
const state = freshState();
const particles = createParticles();
const world = {
  canvas,
  state,
  particles,
  refs: null,
  handlers: null,
  hover: null,
  kbFocus: false,
  dusk: false,
  muted: isMuted(),
  frozenTime: shotMode ? 1.2 : null,
};

function afterAction(message, sound) {
  if (message) state.lastMessage = message;
  if (sound === 'plant') playPlant();
  else if (sound === 'water') playWater();
  else if (sound === 'harvest') playHarvest();
  else if (sound === 'coin') playCoin();
  else if (sound === 'error') playError();
  if (!shotMode) saveGame(state);
}

const handlers = {
  onHover(tile) {
    world.hover = tile;
    world.kbFocus = false;
  },
  onFocusTile(tile) {
    world.hover = tile;
    world.kbFocus = true;
  },
  onApplyFocused() {
    if (world.hover) handlers.onUseTile(world.hover.col, world.hover.row);
  },
  onNewSeason() {
    Object.assign(state, freshState());
    saveGame(state);
    hideOverlay(world.refs);
    world.hover = null;
    world.kbFocus = false;
    updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers });
  },
  onUseTile(col, row) {
    if (state.finished) return;
    const tool = state.selectedTool;
    const centre = tileToScreen(col, row);
    if (tool === 'plant') {
      const before = state.plantedTotal;
      const msg = plantSeed(state, col, row);
      if (msg && state.plantedTotal > before) {
        spawnPlantPuff(particles, centre.x, centre.y);
        afterAction(msg, 'plant');
      } else {
        afterAction(msg, 'error');
      }
    } else if (tool === 'water') {
      const tile = state.tiles[row * 5 + col];
      const before = tile ? tile.moisture : 0;
      const msg = waterTile(state, col, row);
      if (msg && tile && tile.moisture > before) {
        const pos = canPosition(centre);
        const rose = canRosePosition(pos.x, pos.y);
        spawnDroplets(particles, rose.x, rose.y, 14);
        afterAction(msg, 'water');
      } else {
        afterAction(msg, 'error');
      }
    } else if (tool === 'harvest') {
      const tile = state.tiles[row * 5 + col];
      const wasRipe = tile && tile.cropId && tile.growth >= 1;
      const msg = harvestTile(state, col, row);
      if (msg && wasRipe) {
        spawnHarvestPop(particles, centre.x, centre.y, '#ffd166', 'Harvest!');
        afterAction(msg, 'harvest');
      } else {
        afterAction(msg, 'error');
      }
    } else if (tool === 'compost') {
      const msg = compostTile(state, col, row);
      afterAction(msg, msg && msg.startsWith('Composted') ? 'coin' : 'error');
    }
  },
  onSelectTool(tool) {
    state.selectedTool = tool;
    playClick();
    if (!shotMode) saveGame(state);
  },
  onSelectCrop(cropId) {
    state.selectedCropId = cropId;
    playClick();
    if (!shotMode) saveGame(state);
  },
  onBuyCrop(cropId) {
    const msg = buySeed(state, cropId);
    afterAction(msg, msg && msg.startsWith('Bought') ? 'coin' : 'error');
  },
  onSellCrop(cropId) {
    const msg = sellHarvest(state, cropId);
    afterAction(msg, msg && msg.startsWith('Sold') ? 'coin' : 'error');
  },
  onSellAll() {
    const msg = sellAllHarvest(state);
    afterAction(msg, msg && msg.startsWith('Sold') ? 'coin' : 'error');
  },
  onSleep() {
    if (state.finished) {
      showSeasonComplete();
      return;
    }
    const notes = advanceDay(state);
    playSleep();
    if (!shotMode) saveGame(state);
    if (state.finished) {
      showSeasonComplete();
    } else {
      showOverlay(world.refs, `Night ${state.day - 1} ends — Day ${state.day}`, daySummary(state.day, notes));
    }
  },
  onHelp() {
    showOverlay(world.refs, 'How to garden', helpLines());
  },
  onPause() {
    showOverlay(world.refs, 'Paused', ['The garden waits for you.', 'Press Esc or Continue to go back.']);
  },
  onMute() {
    setMuted(!isMuted());
    world.muted = isMuted();
    playClick();
  },
  onCloseOverlay() {
    hideOverlay(world.refs);
  },
  onCycleSeed(dir) {
    cycleSeed(state, dir);
    playClick();
    if (!shotMode) saveGame(state);
  },
};

function showSeasonComplete() {
  showOverlay(world.refs, 'The season is over', [
    `You earned ${state.earned} coins and harvested ${state.harvestedTotal} crops in 31 days.`,
    `Coins in hand: ${state.money}.`,
    'The frost has come. Start a new season to try a different plan.',
    'Thank you for tending Twilight Terraces.',
  ], { label: 'New season', onClick: () => handlers.onNewSeason() }, 'Look at the garden');
}

world.handlers = handlers;

if (shotMode) {
  const view = stageShot(shotName, state, particles);
  world.hover = view.hover;
  world.dusk = view.dusk;
} else {
  const saved = loadGame();
  if (saved) {
    Object.assign(state, saved);
    state.lastMessage = 'Welcome back. Your garden waited for you.';
  }
  if (state.finished) {
    // A finished save reopens on the season-complete screen.
    setTimeout(showSeasonComplete, 400);
  }
}

world.refs = buildHud(handlers);
attachInput(canvas, world, handlers);
updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers });
startLoop(world);

// For play-testing from the console: window.TERAS.state, .advanceDay, .saveGame.
window.TERAS = { state, advanceDay, saveGame };
