import grid from "../../data/walk/grid.json";
import { toThreeZ } from "./sceneApi";
import { flight, landings, parkSections, roadOpening, sections } from "./streets";

// The field first interpolates height texels onto a camera-relative one-metre
// grid, then interpolates those triangles. Cut to the flight plane under
// the stairs and blend the surrounding bank back up beyond one texel.
export function clearPaths(
  { heights, map }: { heights: Float32Array; map: Uint8Array },
  { extent, extentRes: n, centre }: { extent: number; extentRes: number; centre: number[] },
) {
  const [cx, cz] = centre;
  if (cx === undefined || cz === undefined) throw new Error("Missing ground centre");
  const cell = extent / n;
  const west = cx - extent / 2 + cell / 2,
    north = toThreeZ(cz - extent / 2 + cell / 2);
  const reach = Math.SQRT2 * (cell + 1);
  function cut(
    x: number,
    y: number,
    h: number,
    half: number,
    dx = 0,
    dy = 0,
    length = 0,
    grade = 0,
  ) {
    const radius = half + reach;
    const x1 = x + dx * length,
      y1 = y + dy * length;
    const left = Math.max(0, Math.ceil((Math.min(x, x1) - radius - west) / cell));
    const right = Math.min(n - 1, Math.floor((Math.max(x, x1) + radius - west) / cell));
    const top = Math.max(0, Math.ceil((north - Math.max(y, y1) - radius) / cell));
    const bottom = Math.min(n - 1, Math.floor((north - Math.min(y, y1) + radius) / cell));
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const u = west + i * cell - x,
          v = north - j * cell - y;
        const along = u * dx + v * dy,
          t = Math.min(length, Math.max(0, along));
        const distance = Math.hypot(u - t * dx, v - t * dy) - half;
        if (distance > reach) continue;
        const k = j * n + i;
        const limit = h + grade * along - 0.23 + Math.max(0, distance - cell) * 0.85;
        if (heights[k] !== undefined && heights[k] > limit) heights[k] = limit;
        if (distance <= cell) {
          map[k * 4 + 1] = 0;
          map[k * 4 + 3] = 0;
        }
      }
  }
  // Blend a flat walking area back into the sampled hillside. At a deck exit
  // the last riser's cutting plane would otherwise extend beyond the landing.
  function grade(
    x: number,
    y: number,
    radius: number,
    blend: number,
    aspect: number,
    target?: number,
  ) {
    const col = Math.round((x - west) / cell),
      row = Math.round((north - y) / cell);
    if (col < 0 || col >= n || row < 0 || row >= n) return;
    const level = target ?? heights[col + row * n];
    if (level === undefined) return;
    const span = Math.ceil(((radius + blend) * aspect) / cell);
    for (let j = Math.max(0, row - span); j <= Math.min(n - 1, row + span); j++) {
      for (let i = Math.max(0, col - span); i <= Math.min(n - 1, col + span); i++) {
        const r = Math.hypot((west + i * cell - x) / aspect, north - j * cell - y);
        const t = Math.max(0, (r - radius) / blend);
        const k = j * n + i,
          h = heights[k];
        if (h !== undefined && t < 1) heights[k] = level + (h - level) * t * t * (3 - 2 * t);
      }
    }
  }
  const courtyard = grid.spots.find((s) => s.id === "courtyard")?.at;
  if (courtyard?.[0] === undefined || courtyard[1] === undefined)
    throw new Error("Missing courtyard");
  grade(courtyard[0], courtyard[1], 3.5, 6, 1.3);
  for (const s of [...sections, ...parkSections]) {
    const { a, b, length, dx, dy, width } = flight(s);
    const slope = (b.h - a.h) / length;
    cut(a.x, a.y, a.h, width / 2, dx, dy, length, slope);
    if (s.carriageway) {
      const offset = (width + s.carriageway) / 2;
      cut(
        s.a.x + dy * offset,
        s.a.y - dx * offset,
        a.h - 0.08,
        s.carriageway / 2,
        dx,
        dy,
        s.length,
        slope,
      );
    }
  }
  for (const { x, y, h, radius } of landings) cut(x, y, h, radius);
  for (const node of landings)
    if (roadOpening(node) === -1) grade(node.x, node.y + node.radius, 2.6, 3, 1, node.h - 0.12);
  for (const { groundExit, b, width } of parkSections) {
    if (groundExit) grade(b.x, b.y, width, 2, 1, b.h - 0.09);
  }
}
