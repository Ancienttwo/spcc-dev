// The walk grid made by tools/scene/walk_grid.py: one bit a 0.5 m cell, 1 where a student may stand.
// Site metres throughout: X = E - 834315, Y = N - 815195. Rows run from y1 southward, columns from x0 eastward.
import { gunzip } from "../scene/terrainPack.ts";

export type Spot = {
  id: string;
  zh: string;
  en: string;
  at: [number, number];
  face: [number, number];
};

export type WalkHeader = {
  x0: number;
  y1: number;
  step: number;
  cols: number;
  rows: number;
  start: string;
  spots: Spot[];
};

export class WalkGrid {
  readonly header: WalkHeader;
  private readonly bits: Uint8Array;

  constructor(header: WalkHeader, bits: Uint8Array) {
    if (bits.byteLength !== Math.ceil((header.cols * header.rows) / 8))
      throw new RangeError("walk bits have the wrong size for their grid");
    this.header = header;
    this.bits = bits;
  }

  /** index of the cell under a site point, or -1 off the grid */
  cellAt(X: number, Y: number): number {
    const { x0, y1, step, cols, rows } = this.header;
    const c = Math.round((X - x0) / step);
    const r = Math.round((y1 - Y) / step);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  }

  isOpen(cell: number): boolean {
    if (cell < 0) return false;
    return (((this.bits[cell >> 3] ?? 0) >> (cell & 7)) & 1) === 1;
  }

  walkable(X: number, Y: number): boolean {
    return this.isOpen(this.cellAt(X, Y));
  }

  spot(id: string): Spot {
    const s = this.header.spots.find((x) => x.id === id);
    if (!s) throw new RangeError(`no spot called ${id}`);
    return s;
  }
}

export async function loadWalk(base: string): Promise<WalkGrid> {
  const [head, bits] = await Promise.all([fetch(`${base}walk.json`), fetch(`${base}walk.bits.gz`)]);
  if (!head.ok) throw new Error(`could not load ${head.url}: ${head.status}`);
  return new WalkGrid((await head.json()) as WalkHeader, await gunzip(bits));
}
