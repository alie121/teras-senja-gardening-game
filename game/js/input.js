// input.js — mouse picking + keyboard bindings.
// Mouse: hover a bed to aim the watering can, click to use the current tool.
// Keyboard: 1–4 switch tools, Space sleeps, H help, P pause, M mute,
// Q/E cycle the selected seed, Esc closes the overlay. Every binding is also
// a button on screen, so no action needs a key.

import { screenToTile } from './iso-grid.js';
import { TOOLS, COLS, ROWS } from './garden-state.js';
import { CROPS as CROP_LIST } from './crops.js';

/**
 * Convert a mouse event on the canvas to 1280x720 logical coordinates.
 * The canvas keeps its 16:9 shape with object-fit: contain, so in a
 * non-16:9 window the picture is letterboxed: undo the scale and the
 * letterbox offset before mapping to the logical grid.
 */
export function eventToLogical(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / 1280, rect.height / 720);
  const offsetX = (rect.width - 1280 * scale) / 2;
  const offsetY = (rect.height - 720 * scale) / 2;
  return {
    x: (ev.clientX - rect.left - offsetX) / scale,
    y: (ev.clientY - rect.top - offsetY) / scale,
  };
}

/**
 * Wire the canvas and the keyboard. `handlers` gets: onHover(tile|null),
 * onUseTile(col, row), onSelectTool(tool), onSleep(), onHelp(), onPause(),
 * onMute(), onCloseOverlay(), onCycleSeed(dir), onFocusTile(tile),
 * onApplyFocused(), onStart(). The keyboard cursor lives in view.hover
 * (shared with the mouse) and view.kbFocus says it came from the keyboard.
 * Returns a detach function.
 */
export function attachInput(canvas, view, handlers) {
  function overlayOpen() {
    return view.refs && !view.refs.overlay.classList.contains('hidden');
  }
  function startOpen() {
    return view.refs && view.refs.startOverlay && !view.refs.startOverlay.classList.contains('hidden');
  }
  function onMove(ev) {
    const p = eventToLogical(canvas, ev);
    handlers.onHover(screenToTile(p.x, p.y, view.camera));
  }
  function onClick(ev) {
    const p = eventToLogical(canvas, ev);
    const tile = screenToTile(p.x, p.y, view.camera);
    if (tile) handlers.onUseTile(tile.col, tile.row);
  }
  function onLeave() {
    handlers.onHover(null);
  }
  /** Move the keyboard cursor one step along the grid, clamped inside it. */
  function moveCursor(dCol, dRow) {
    const cur = view.hover ?? { col: 2, row: 1 };
    const next = {
      col: Math.max(0, Math.min(COLS - 1, cur.col + dCol)),
      row: Math.max(0, Math.min(ROWS - 1, cur.row + dRow)),
    };
    handlers.onFocusTile(next);
  }
  function onKey(ev) {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    // On the start screen, Enter starts the game; nothing else gets through.
    if (startOpen()) {
      if (k === 'enter') {
        ev.preventDefault();
        handlers.onStart();
      } else if (k === 'm') {
        handlers.onMute();
      }
      return;
    }
    // While an overlay is up, only dismissing it (Esc) and the global
    // toggles get through: no sleeping or planting behind the overlay.
    if (overlayOpen()) {
      if (k === 'escape') handlers.onCloseOverlay();
      else if (k === 'm') handlers.onMute();
      else if (k === 'p') handlers.onPause();
      else if (k === 'h') handlers.onHelp();
      return;
    }
    if (k === 'arrowup') {
      ev.preventDefault();
      moveCursor(0, -1);
    } else if (k === 'arrowdown') {
      ev.preventDefault();
      moveCursor(0, 1);
    } else if (k === 'arrowleft') {
      ev.preventDefault();
      moveCursor(-1, 0);
    } else if (k === 'arrowright') {
      ev.preventDefault();
      moveCursor(1, 0);
    } else if (k === 'enter') {
      ev.preventDefault();
      if (!view.hover) moveCursor(0, 0);
      handlers.onApplyFocused();
    } else if (k >= '1' && k <= '4') {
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
