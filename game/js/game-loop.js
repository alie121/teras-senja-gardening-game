// game-loop.js — fixed-timestep update + render scheduling.
// Simulation steps run at a fixed 30 Hz so growth and particles behave the
// same on any machine; rendering follows requestAnimationFrame and draws the
// latest state. In shot mode the clock is frozen, so the frame is identical
// every time it is captured.

import { drawGarden } from './render-garden.js';
import { updateParticles, drawParticles } from './particles.js';
import { updateHud } from './render-hud.js';
import { seasonOf } from './garden-state.js';
import { updateBird } from './ambient.js';

const STEP = 1 / 30;
/** One full day-night cycle takes two minutes of play. */
const DAY_CYCLE_SECONDS = 120;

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
    };
    drawGarden(ctx, world.state, view);
    drawParticles(ctx, world.particles);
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
