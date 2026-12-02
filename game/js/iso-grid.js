// iso-grid.js — world <-> screen projection, tile picking, depth order.
// Dimetric grid: each tile is a diamond twice as wide as it is tall, the camera
// fixed at ~30 degrees. No rotation, no pan, no zoom: the garden always sits in
// the same place, so a screenshot always shows the whole plot.

import { COLS, ROWS } from './garden-state.js';

export const TILE_W = 140;
export const TILE_H = 70;

// Garden origin on the 1280x720 canvas: the centre of tile (0, 0)'s diamond.
// Centred on the free space between the panes: the plot spans x 325-955,
// so its centre sits at 640 and ORIGIN_X is TILE_W/4 left of that.
export const ORIGIN_X = 605;
export const ORIGIN_Y = 300;

/** Screen position of a tile's centre (the diamond's middle). */
export function tileToScreen(col, row) {
  return {
    x: ORIGIN_X + ((col - row) * TILE_W) / 2,
    y: ORIGIN_Y + ((col + row) * TILE_H) / 2,
  };
}

/**
 * Screen point -> tile, or null when the point lands on no diamond.
 * Inverts the projection, then checks the point really sits inside that
 * tile's diamond (a point near a corner belongs to a neighbour) and that
 * the tile is inside the garden at all. With a shot camera active, the
 * screen point is converted back to world coordinates first.
 */
export function screenToTile(px, py, camera = null) {
  if (camera && camera.zoom !== 1) {
    px = camera.px + (px - camera.px) / camera.zoom;
    py = camera.py + (py - camera.py) / camera.zoom;
  }
  const dx = px - ORIGIN_X;
  const dy = py - ORIGIN_Y;
  const u = dx / (TILE_W / 2);
  const v = dy / (TILE_H / 2);
  const col = Math.round((u + v) / 2);
  const row = Math.round((v - u) / 2);
  if (!inGrid(col, row, COLS, ROWS)) return null;
  const centre = tileToScreen(col, row);
  const inside = Math.abs(px - centre.x) / (TILE_W / 2) + Math.abs(py - centre.y) / (TILE_H / 2);
  if (inside > 1) return null;
  return { col, row };
}

/** The four corners of a tile's diamond, in screen space. */
export function tileCorners(col, row) {
  const c = tileToScreen(col, row);
  return [
    { x: c.x, y: c.y - TILE_H / 2 },
    { x: c.x + TILE_W / 2, y: c.y },
    { x: c.x, y: c.y + TILE_H / 2 },
    { x: c.x - TILE_W / 2, y: c.y },
  ];
}

/**
 * Depth order: tiles sorted back-to-front by (col + row), so a plant is never
 * painted over a bed in front of it. Returns [col, row] pairs for the grid.
 */
export function depthOrder(cols, rows) {
  const tiles = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) tiles.push([col, row]);
  }
  tiles.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]);
  return tiles;
}

/** Is a tile inside the garden at all? */
export function inGrid(col, row, cols, rows) {
  return col >= 0 && col < cols && row >= 0 && row < rows;
}
