// One step of walking on the walk grid. Pure, so it can be tested without a browser.
import type { WalkGrid } from "./grid.ts";

export const WALK_SPEED = 1.4; // metres a second
export const RUN_SPEED = 3.6;
const PROBE = 0.25; // metres ahead of the feet that must be open too, so the body never pokes into a wall

export type Pos = { X: number; Y: number };

/** input: forward / right in -1..1 relative to the camera's heading (radians, 0 = north, clockwise) */
export type MoveInput = { forward: number; right: number; run: boolean };

export function wishVector(input: MoveInput, heading: number): Pos {
  const len = Math.hypot(input.forward, input.right);
  if (len < 1e-3) return { X: 0, Y: 0 };
  const k = Math.min(1, len) / len;
  const f = input.forward * k;
  const r = input.right * k;
  const s = Math.sin(heading);
  const c = Math.cos(heading);
  return { X: f * s + r * c, Y: f * c - r * s };
}

function clear(grid: WalkGrid, X: number, Y: number, dX: number, dY: number): boolean {
  const len = Math.hypot(dX, dY) || 1;
  return grid.walkable(X, Y) && grid.walkable(X + (dX / len) * PROBE, Y + (dY / len) * PROBE);
}

/** moves pos by the wish for dt seconds; if the way is shut it slides along X or Y instead */
export function step(grid: WalkGrid, pos: Pos, wish: Pos, run: boolean, dt: number): Pos {
  const v = (run ? RUN_SPEED : WALK_SPEED) * dt;
  const dX = wish.X * v;
  const dY = wish.Y * v;
  if (dX === 0 && dY === 0) return pos;
  if (clear(grid, pos.X + dX, pos.Y + dY, dX, dY)) return { X: pos.X + dX, Y: pos.Y + dY };
  if (dX !== 0 && clear(grid, pos.X + dX, pos.Y, dX, 0)) return { X: pos.X + dX, Y: pos.Y };
  if (dY !== 0 && clear(grid, pos.X, pos.Y + dY, 0, dY)) return { X: pos.X, Y: pos.Y + dY };
  return pos;
}

/** heading (0 = north, clockwise) that faces along a site direction */
export function headingOf(d: Pos): number {
  return Math.atan2(d.X, d.Y);
}
