// One step of walking on the walk grid. Pure, so it can be tested without a browser.
import type { WalkGrid } from "./grid.ts";

export const WALK_SPEED = 1.4; // metres a second
export const RUN_SPEED = 3.6;
const PROBE = 0.25; // metres ahead of the feet that must be open too, so the body never pokes into a wall

type WalkSurface = Pick<WalkGrid, "walkable">;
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

function clear(grid: WalkSurface, X: number, Y: number, dX: number, dY: number): boolean {
  const len = Math.hypot(dX, dY) || 1;
  return grid.walkable(X, Y) && grid.walkable(X + (dX / len) * PROBE, Y + (dY / len) * PROBE);
}

// The occupancy grid can join a raised walkway to the hillside beneath it.
// Sample both sides of the deck edge even on a long frame or a diagonal step.
export function continuousGround(
  from: Pos,
  X: number,
  Y: number,
  ground: (x: number, y: number) => number,
) {
  const dx = X - from.X,
    dy = Y - from.Y;
  const length = Math.hypot(dx, dy);
  if (!length) return true;
  // A frame and its look-ahead usually span just over one probe. Do not
  // dilute a continuous drop by redistributing the samples over that span.
  let previous = ground(from.X, from.Y),
    prior = previous;
  const half = PROBE / 2;
  const steps = Math.ceil(length / half);
  for (let i = 1; i <= steps; i++) {
    const t = Math.min(1, (i * half) / length);
    const height = ground(from.X + dx * t, from.Y + dy * t);
    if (Math.abs(height - previous) > 0.26 || Math.abs(height - prior) > 0.26) return false;
    prior = previous;
    previous = height;
  }
  return true;
}

/** moves pos by the wish for dt seconds; if the way is shut it slides along X or Y instead */
export function step(grid: WalkSurface, pos: Pos, wish: Pos, run: boolean, dt: number): Pos {
  const v = (run ? RUN_SPEED : WALK_SPEED) * dt;
  return slide(grid, pos, wish.X * v, wish.Y * v);
}

/** moves pos by (dX, dY); if the way is shut it slides along X or Y instead, or stays */
export function slide(grid: WalkSurface, pos: Pos, dX: number, dY: number): Pos {
  if (dX === 0 && dY === 0) return pos;
  if (clear(grid, pos.X + dX, pos.Y + dY, dX, dY)) return { X: pos.X + dX, Y: pos.Y + dY };
  if (dX !== 0 && clear(grid, pos.X + dX, pos.Y, dX, 0)) return { X: pos.X + dX, Y: pos.Y };
  if (dY !== 0 && clear(grid, pos.X, pos.Y + dY, 0, dY)) return { X: pos.X, Y: pos.Y + dY };
  return pos;
}

/** moves `from` toward `to` at `rate` per second, the same at any frame rate */
export function approach(from: number, to: number, rate: number, dt: number): number {
  return to + (from - to) * Math.exp(-rate * dt);
}

/** how far a speed that approaches `to` from `from` at `rate` carries you in dt, exactly */
export function travel(from: number, to: number, rate: number, dt: number): number {
  return to * dt + ((from - to) * (1 - Math.exp(-rate * dt))) / rate;
}

/** heading (0 = north, clockwise) that faces along a site direction */
export function headingOf(d: Pos): number {
  return Math.atan2(d.X, d.Y);
}
