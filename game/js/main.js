// main.js — bootstrap: wire modules, start the loop.
// Loads the save (or a fresh garden), builds the HUD, attaches input, and
// starts the fixed-timestep loop. On first open the start screen sits over a
// live demo garden (attract mode); Enter starts the real game. Shot mode
// (?shot=title|market|rain|season) stages a deterministic scene instead of
// loading a save, and freezes the clock so the captured frame never changes.

import { freshState, loadGame, saveGame, plantSeed, waterTile, harvestTile, compostTile, buySeed, sellHarvest, sellAllHarvest, deliverOrder, buyUpgrade, checkFeats, SEASON_GOAL, tileAt } from './garden-state.js';
import { advanceDay } from './growth.js';
import { daySummary } from './calendar.js';
import { buildHud, updateHud, showOverlay, hideOverlay, showStartOverlay, hideStartOverlay, helpLines } from './render-hud.js';
import { attachInput, cycleSeed } from './input.js';
import { startLoop, DEFAULT_CAMERA } from './game-loop.js';
import { stageShot, demoGarden } from './shots.js';
import { createParticles, spawnDroplets, spawnHarvestPop, spawnPlantPuff, spawnCoinFly, spawnConfetti } from './particles.js';
import { tileToScreen } from './iso-grid.js';
import { canPosition, canRosePosition } from './render-garden.js';
import { BIRD_PERCH } from './ambient.js';
import { isMuted, setMuted, playPlant, playWater, playHarvest, playCoin, playSleep, playError, playClick, playQuest, playUpgrade, playRain, startAmbience } from './audio.js';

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
  muted: isMuted(),
  frozenTime: shotMode ? 1.2 : null,
  started: shotMode,
  displayedCoins: state.money,
  bird: { mode: 'perched', x: BIRD_PERCH.x, y: BIRD_PERCH.y, t: 0, timer: 0, x0: BIRD_PERCH.x, y0: BIRD_PERCH.y },
  camera: DEFAULT_CAMERA,
  gardener: null,
  sprinkler: null,
  lanterns: null,
  snow: false,
  titleLockup: false,
  seasonBanner: false,
};

/** After an action: toast the message, play its sound, then toast any feat it unlocked. */
function afterAction(message, sound) {
  if (message) state.lastMessage = message;
  if (sound === 'plant') playPlant();
  else if (sound === 'water') playWater();
  else if (sound === 'harvest') playHarvest();
  else if (sound === 'coin') playCoin();
  else if (sound === 'error') playError();
  const unlocked = checkFeats(state);
  if (unlocked.length > 0) {
    state.lastMessage = `Feat unlocked: ${unlocked[0].name}!`;
    playQuest();
  }
  if (!shotMode) saveGame(state);
}

const handlers = {
  onStart() {
    if (world.started) return;
    const saved = loadGame();
    if (saved) {
      Object.assign(state, saved);
      state.lastMessage = 'Welcome back. Your garden waited for you.';
    } else {
      Object.assign(state, freshState());
      state.lastMessage = 'Welcome to Twilight Terraces. Plant a seed, water it, sleep.';
    }
    state.timeOfDay = 0.06;
    world.displayedCoins = state.money;
    world.started = true;
    hideStartOverlay(world.refs);
    world.hover = null;
    world.kbFocus = false;
    playClick();
    startAmbience(() => (state.timeOfDay ?? 0) >= 0.9);
    updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers, displayedCoins: world.displayedCoins });
    if (state.finished) setTimeout(showSeasonComplete, 400);
  },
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
    // Upgrades and feats are the player's for good: they carry over.
    const keep = { upgrades: state.upgrades, feats: state.feats };
    Object.assign(state, freshState());
    state.upgrades = keep.upgrades;
    state.feats = keep.feats;
    saveGame(state);
    hideOverlay(world.refs);
    world.hover = null;
    world.kbFocus = false;
    world.displayedCoins = state.money;
    updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers, displayedCoins: world.displayedCoins });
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
      // The golden can waters three beds at once: the aim and its neighbours.
      const cols = (state.upgrades?.can ?? 0) >= 1 ? [col - 1, col, col + 1] : [col];
      let watered = 0;
      let msg = null;
      let mainMsg = null;
      for (const c of cols) {
        const tile = tileAt(state, c, row);
        if (!tile) continue;
        const before = tile.moisture;
        const m = waterTile(state, c, row);
        if (c === col) mainMsg = m;
        if (tile.moisture > before) {
          watered += 1;
          if (!msg) msg = m;
          const p = tileToScreen(c, row);
          const pos = canPosition(p);
          const rose = canRosePosition(pos.x, pos.y);
          spawnDroplets(particles, rose.x, rose.y, 10);
        }
      }
      if (watered > 0) {
        if (watered > 1) msg = `Golden can watered ${watered} beds.`;
        afterAction(msg, 'water');
      } else {
        afterAction(mainMsg, 'error');
      }
    } else if (tool === 'harvest') {
      const tile = state.tiles[row * 5 + col];
      const wasRipe = tile && tile.cropId && tile.growth >= 1;
      const msg = harvestTile(state, col, row);
      if (msg && wasRipe) {
        // The floating text names the crop that came out of the bed.
        spawnHarvestPop(particles, centre.x, centre.y, '#ffd166', msg.replace('Harvested ', '+').replace('!', ''));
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
    const before = state.money;
    const msg = sellHarvest(state, cropId);
    if (msg && state.money > before) spawnCoinFly(particles, 160, 450);
    afterAction(msg, msg && msg.startsWith('Sold') ? 'coin' : 'error');
  },
  onSellAll() {
    const before = state.money;
    const msg = sellAllHarvest(state);
    if (msg && state.money > before) spawnCoinFly(particles, 160, 450);
    afterAction(msg, msg && msg.startsWith('Sold') ? 'coin' : 'error');
  },
  onDeliverOrder(orderId) {
    const before = state.money;
    const msg = deliverOrder(state, orderId);
    if (msg && msg.startsWith('Order delivered')) {
      spawnConfetti(particles, 30);
      spawnCoinFly(particles, 1100, 450);
      afterAction(msg, 'coin');
      playQuest();
    } else {
      afterAction(msg, 'error');
    }
  },
  onBuyUpgrade(id) {
    const msg = buyUpgrade(state, id);
    if (msg && !msg.startsWith('Not enough') && !msg.startsWith('already')) {
      afterAction(msg, 'coin');
      playUpgrade();
    } else {
      afterAction(msg, 'error');
    }
  },
  onSleep() {
    if (state.finished) {
      showSeasonComplete();
      return;
    }
    const notes = advanceDay(state);
    if (state.weatherToday === 'rain') playRain();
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
  const feats = Object.keys(state.feats ?? {}).length;
  const goalMet = state.earned >= SEASON_GOAL;
  spawnConfetti(particles, 50);
  playQuest();
  showOverlay(world.refs, 'Season complete', [
    `${state.earned} coins · ${state.harvestedTotal} harvests · ${feats} feats`,
    goalMet ? `Season goal met — ${state.earned} coins, past the ${SEASON_GOAL} target!` : `Season goal was ${SEASON_GOAL} coins — you earned ${state.earned}.`,
    `Coins in hand: ${state.money}. Upgrades and feats carry into the next season.`,
    'The frost has come. Start a new season to try a different plan.',
  ], { label: 'Next Season', onClick: () => handlers.onNewSeason() }, 'Look at the garden', true);
}

world.handlers = handlers;

if (shotMode) {
  const view = stageShot(shotName, state, particles);
  world.hover = view.hover ?? null;
  world.displayedCoins = state.money;
  // The shot's camera, gardener and lockups; the HUD follows the shot too.
  world.camera = view.camera ?? DEFAULT_CAMERA;
  world.gardener = view.gardener ?? null;
  world.sprinkler = view.sprinkler ?? null;
  world.lanterns = view.lanterns ?? null;
  world.snow = view.snow ?? false;
  world.titleLockup = view.titleLockup ?? false;
  world.seasonBanner = view.seasonBanner ?? false;
  document.body.classList.add('shot', `shot-${shotName}`);
  world.refs = buildHud(handlers);
  attachInput(canvas, world, handlers);
  updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers, displayedCoins: world.displayedCoins });
  // No DOM scrim in shot mode: the title lockup and the season banner are
  // drawn on the canvas, so the garden is never darkened by a layer above it.
} else {
  // Attract mode: a demo garden lives behind the start screen.
  Object.assign(state, demoGarden());
  world.displayedCoins = state.money;
  world.refs = buildHud(handlers);
  attachInput(canvas, world, handlers);
  updateHud(world.refs, state, { hover: world.hover, muted: world.muted, handlers, displayedCoins: world.displayedCoins });
  showStartOverlay(world.refs);
}

startLoop(world);

// For play-testing from the console: window.TERAS.state, .advanceDay, .saveGame.
window.TERAS = { state, advanceDay, saveGame };
