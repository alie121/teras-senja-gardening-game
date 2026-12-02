// input.js — mouse picking + keyboard bindings.
// Mouse: hover a bed to aim the watering can, click to use the current tool.
// Keyboard: 1–4 switch tools, Space sleeps, H help, P pause, M mute,
// Q/E cycle the selected seed, Esc closes the overlay. Every binding is also
// a button on screen, so no action needs a key.

import { screenToTile } from './iso-grid.js';
import { TOOLS } from './garden-state.js';
import { CROPS as CROP_LIST } from './crops.js';

/** Convert a mouse event on the canvas to 1280x720 logical coordinates. */
export function eventToLogical(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * 1280,
    y: ((ev.clientY - rect.top) / rect.height) * 720,
  };
}

/**
 * Wire the canvas and the keyboard. `handlers` gets: onHover(tile|null),
 * onUseTile(col, row), onSelectTool(tool), onSleep(), onHelp(), onPause(),
 * onMute(), onCloseOverlay(), onCycleSeed(dir). Returns a detach function.
 */
export function attachInput(canvas, view, handlers) {
  function onMove(ev) {
    const p = eventToLogical(canvas, ev);
    handlers.onHover(screenToTile(p.x, p.y));
  }
  function onClick(ev) {
    const p = eventToLogical(canvas, ev);
    const tile = screenToTile(p.x, p.y);
    if (tile) handlers.onUseTile(tile.col, tile.row);
  }
  function onLeave() {
    handlers.onHover(null);
  }
  function onKey(ev) {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    if (k >= '1' && k <= '4') {
      handlers.onSelectTool(TOOLS[Number(k) - 1]);
    } else if (k === ' ' || k === 'n') {
      ev.preventDefault();
      handlers.onSleep();
    } else if (k === 'h') {
      handlers.onHelp();
    } else if (k === 'p') {
      handlers.onPause();
    } else if (k === 'm') {
      handlers.onMute();
    } else if (k === 'q') {
      handlers.onCycleSeed(-1);
    } else if (k === 'e') {
      handlers.onCycleSeed(1);
    } else if (k === 'escape') {
      handlers.onCloseOverlay();
    }
  }
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mouseleave', onLeave);
  window.addEventListener('keydown', onKey);
  return () => {
    canvas.removeEventListener('mousemove', onMove);
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('keydown', onKey);
  };
}

/** Step the selected seed forward/back through the crop list. */
export function cycleSeed(state, dir) {
  const idx = CROP_LIST.findIndex((c) => c.id === state.selectedCropId);
  const next = CROP_LIST[(idx + dir + CROP_LIST.length) % CROP_LIST.length];
  state.selectedCropId = next.id;
  state.lastMessage = `Selected ${next.name} seeds.`;
  return next;
}
