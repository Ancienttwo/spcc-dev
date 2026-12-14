import { toThreeZ } from "./sceneApi";
import { flight, landings, parkSections, sections } from "./streets";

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
  for (const s of [...sections, ...parkSections]) {
    const { a, b, length, dx, dy, width } = flight(s);
    cut(a.x, a.y, a.h, width / 2, dx, dy, length, (b.h - a.h) / length);
  }
  for (const { x, y, h, radius } of landings) cut(x, y, h, radius);
}
