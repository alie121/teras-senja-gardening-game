// game-loop.js — fixed-timestep update + render scheduling.
// Simulation steps run at a fixed 30 Hz so growth and particles behave the
// same on any machine; rendering follows requestAnimationFrame and draws the
// latest state. In shot mode the clock is frozen, so the frame is identical
// every time it is captured.
//
// Rendering is three passes: the sky (fixed to the frame), the garden and
// its particles (inside the shot camera, so a zoomed shot moves the beds
// and the coins together), and the overlays (rain, washes, snow and the
// shot-mode lockups, fixed to the frame again). With the default camera
// (zoom 1) the transform is the identity, so normal play is unchanged.

import { drawSky, drawGarden, drawOverlays } from './render-garden.js';
import { updateParticles, drawParticles } from './particles.js';
import { updateHud } from './render-hud.js';
import { seasonOf } from './garden-state.js';
import { updateBird } from './ambient.js';

const STEP = 1 / 30;
/** One full day-night cycle takes two minutes of play. */
const DAY_CYCLE_SECONDS = 120;

/** The camera does nothing at zoom 1: normal play and the old shots agree. */
export const DEFAULT_CAMERA = { zoom: 1, px: 640, py: 440 };

/** Zoom around the pivot: world point (px, py) stays on the same screen spot. */
export function applyCamera(ctx, camera) {
  const cam = camera ?? DEFAULT_CAMERA;
  if (cam.zoom === 1) return;
  ctx.translate(cam.px, cam.py);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.px, -cam.py);
}

/** A screen point back to world coordinates through the camera. */
export function screenToWorld(x, y, camera) {
  const cam = camera ?? DEFAULT_CAMERA;
  if (cam.zoom === 1) return { x, y };
  return { x: cam.px + (x - cam.px) / cam.zoom, y: cam.py + (y - cam.py) / cam.zoom };
}

/**
 * Start the loop. `world` carries the canvas, state, HUD refs, particles and
 * the view (hover, tool, weather, dusk, frozen time). Returns a stop function.
 */
export function startLoop(world) {
  const { canvas } = world;
  const ctx = canvas.getContext('2d');
  let acc = 0;
  let last = performance.now();
  let running = true;
  let frame = 0;

  function render() {
    ctx.clearRect(0, 0, 1280, 720);
    const camera = world.camera ?? DEFAULT_CAMERA;
    const view = {
      hover: world.hover,
      kbFocus: world.kbFocus,
      tool: world.state.selectedTool,
      time: world.frozenTime ?? frame * STEP,
      weather: world.state.weatherToday,
      wind: world.state.weatherToday === 'windy',
      season: seasonOf(world.state.day),
      timeOfDay: world.state.timeOfDay ?? 0.06,
      bird: world.bird,
      camera,
      gardener: world.gardener ?? null,
      sprinkler: world.sprinkler ?? null,
      lanterns: world.lanterns ?? null,
      snow: world.snow ?? false,
      titleLockup: world.titleLockup ?? false,
      seasonBanner: world.seasonBanner ?? false,
    };
    drawSky(ctx, world.state, view);
    ctx.save();
    applyCamera(ctx, camera);
    drawGarden(ctx, world.state, view);
    drawParticles(ctx, world.particles);
    ctx.restore();
    drawOverlays(ctx, world.state, view);
    updateHud(world.refs, world.state, { hover: world.hover, muted: world.muted, handlers: world.handlers, displayedCoins: world.displayedCoins });
  }

  function tick(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (world.frozenTime === null || world.frozenTime === undefined) {
      acc += dt;
      while (acc >= STEP) {
        updateParticles(world.particles, STEP);
        // The sun moves across the sky; the coin counter chases the real total.
        world.state.timeOfDay = ((world.state.timeOfDay ?? 0.06) + STEP / DAY_CYCLE_SECONDS) % 1;
        const diff = world.state.money - world.displayedCoins;
        if (diff !== 0) {
          world.displayedCoins += Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) / 12));
          if (Math.sign(world.state.money - world.displayedCoins) !== Math.sign(diff)) {
            world.displayedCoins = world.state.money;
          }
        }
        updateBird(world, STEP);
        acc -= STEP;
        frame += 1;
      }
    }
    render();
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
  return () => {
    running = false;
  };
}
