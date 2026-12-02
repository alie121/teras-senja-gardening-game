// game-loop.js — fixed-timestep update + render scheduling.
// Simulation steps run at a fixed 30 Hz so growth and particles behave the
// same on any machine; rendering follows requestAnimationFrame and draws the
// latest state. In shot mode the clock is frozen, so the frame is identical
// every time it is captured.

import { drawGarden } from './render-garden.js';
import { updateParticles, drawParticles } from './particles.js';
import { updateHud } from './render-hud.js';
import { seasonOf } from './garden-state.js';

const STEP = 1 / 30;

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
      season: seasonOf(world.state.day),
      dusk: world.dusk,
    };
    drawGarden(ctx, world.state, view);
    drawParticles(ctx, world.particles);
    updateHud(world.refs, world.state, { hover: world.hover, muted: world.muted, handlers: world.handlers });
  }

  function tick(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (world.frozenTime === null || world.frozenTime === undefined) {
      acc += dt;
      while (acc >= STEP) {
        updateParticles(world.particles, STEP);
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
