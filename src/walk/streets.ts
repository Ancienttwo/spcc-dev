import streets from "../../data/walk/streets.json";

function point(row: number[]) {
  const [x, y, h] = row;
  if (x === undefined || y === undefined || h === undefined)
    throw new Error("Missing street coordinate");
  return { x, y, h };
}

// The renderer builds treads from these same centre lines. Use the continuous
// grade under the follow camera so every riser doesn't shake the view.
export const sections = streets.flatMap((street) => {
  const points = street.line.map(point);
  return points.slice(1).map((b, index) => {
    const a = points[index];
    if (!a) throw new Error("Missing street segment");
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const steps = Math.abs(b.h - a.h) / length > 0.1 ? Math.ceil(Math.abs(b.h - a.h) / 0.165) : 0;
    return {
      a,
      b,
      station:
        (index === 0 && street.stationStart) || (index === points.length - 2 && street.stationEnd),
      length,
      dx: dx / length,
      dy: dy / length,
      steps,
      width: street.width,
      name: street.name,
      index,
    };
  });
});

export function streetHeight(x: number, y: number) {
  let nearest = Infinity,
    height: number | undefined;
  for (const { a, b, length, dx, dy, width } of sections) {
    const d = Math.max(0, Math.min(length, (x - a.x) * dx + (y - a.y) * dy));
    const distance = (x - a.x - d * dx) ** 2 + (y - a.y - d * dy) ** 2;
    if (distance <= (width / 2 + 0.12) ** 2 && distance < nearest) {
      nearest = distance;
      height = a.h + ((b.h - a.h) * d) / length;
    }
  }
  return height;
}
