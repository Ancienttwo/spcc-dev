import type { Pos } from "./move";

// Centres of the actors actually drawn on the current level, in walk coordinates.
export class Crowd {
  private floor: number | null = null;
  private bodies: Pos[] = [];
  private count = 0;

  begin(floor: number | null) {
    this.floor = floor;
    this.count = 0;
  }
  add(X: number, Y: number) {
    const body = this.bodies[this.count] ?? { X, Y };
    body.X = X;
    body.Y = Y;
    this.bodies[this.count++] = body;
  }

  clear(floor: number | null, from: Pos, X: number, Y: number) {
    if (this.floor !== floor) return true;
    const dx = X - from.X,
      dy = Y - from.Y;
    const len2 = dx * dx + dy * dy;
    if (!len2) return true;
    for (let i = 0; i < this.count; i++) {
      const b = this.bodies[i];
      if (!b) continue;
      const x = b.X - from.X,
        y = b.Y - from.Y;
      const dot = x * dx + y * dy;
      // Allow retreat if a route or a newly loaded actor brought us too close.
      if (dot <= 0) continue;
      const t = Math.min(1, dot / len2);
      if ((x - dx * t) ** 2 + (y - dy * t) ** 2 < 0.62 ** 2) return false;
    }
    return true;
  }

  // Pass the nearest pedestrian, keeping the chosen lane clear of the others.
  pass(
    x: number,
    y: number,
    heading: number,
    px: number,
    py: number,
    open: (x: number, y: number) => boolean,
  ) {
    const playerX = px,
      playerY = py;
    let nearest = (x - px) ** 2 + (y - py) ** 2;
    for (let i = 0; i < this.count; i++) {
      const b = this.bodies[i];
      if (!b) continue;
      const d = (x - b.X) ** 2 + (y - b.Y) ** 2;
      if (d < nearest) {
        nearest = d;
        px = b.X;
        py = b.Y;
      }
    }
    const dx = x - px,
      dy = y - py;
    if (dx * dx + dy * dy > 1.5 ** 2) return { x, y };
    const nx = Math.cos(heading),
      ny = -Math.sin(heading);
    const across = dx * nx + dy * ny;
    const along = dx * ny - dy * nx;
    if (Math.abs(across) >= 0.73 || Math.abs(along) >= 1.5) return { x, y };
    const mix = 0.5 + 0.5 * Math.cos((Math.PI * along) / 1.5);
    for (const sign of across >= -1e-6 ? [1, -1] : [-1, 1]) {
      const offset = (sign * 0.73 - across) * mix;
      const X = x + nx * offset,
        Y = y + ny * offset;
      if (!open(X, Y) || (X - playerX) ** 2 + (Y - playerY) ** 2 < 0.62 ** 2) continue;
      let clear = true;
      for (let i = 0; i < this.count; i++) {
        const b = this.bodies[i];
        if (b && (X - b.X) ** 2 + (Y - b.Y) ** 2 < 0.62 ** 2) {
          clear = false;
          break;
        }
      }
      if (clear) return { x: X, y: Y };
    }
    return { x, y };
  }
}
