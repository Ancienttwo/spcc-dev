import grid from "../../data/walk/grid.json";
import park from "../../data/walk/park.json";
import streets from "../../data/walk/streets.json";

function point(row: number[]) {
  const [x, y, h] = row;
  if (x === undefined || y === undefined || h === undefined)
    throw new Error("Missing street coordinate");
  return { x, y, h };
}

// The renderer builds treads from these same centre lines. Use the continuous
// grade under the follow camera so every riser doesn't shake the view.
function segments(street: {
  line: number[][];
  width: number;
  name: string;
  stationStart?: string;
  stationEnd?: string;
}) {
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
      inset: 0,
      outset: 0,
      width: street.width,
      name: street.name,
      index,
    };
  });
}
export const sections = streets.flatMap(segments);
export const parkSections = park.paths.flatMap(segments);
const allSections = [...sections, ...parkSections];

type Section = (typeof allSections)[number];
type Mouth = { section: Section; start: boolean; angle: number; half: number; trim: number };
type Junction = { x: number; y: number; h: number; mouths: Mouth[]; radius: number };

// A path ends on a chord of a shared, level landing. Adjacent chords must
// leave a strip of perimeter between them even at an acute three-way fork.
function junctions() {
  const nodes = new Map<string, Junction>();
  const radii: Record<string, number> = grid.landingRadii;
  for (const section of allSections) {
    for (const start of [true, false]) {
      const p = start ? section.a : section.b;
      const key = [p.x, p.y, p.h].join(",");
      const radius = radii[key];
      if (radius === undefined) continue;
      const node: Junction = nodes.get(key) ?? { ...p, mouths: [], radius };
      const sign = start ? 1 : -1;
      const half = section.width / 2;
      const trim = Math.sqrt(radius * radius - half * half);
      if (start) section.inset = trim;
      else section.outset = trim;
      node.mouths.push({
        section,
        start,
        angle: Math.atan2(section.dy * sign, section.dx * sign),
        half,
        trim,
      });
      nodes.set(key, node);
    }
  }
  for (const node of nodes.values()) node.mouths.sort((a, b) => a.angle - b.angle);
  return [...nodes.values()];
}
export const landings = junctions();

export function flight(s: Section) {
  const length = s.length - s.inset - s.outset;
  if (length <= 0) throw new Error(`Overlapping landings on ${s.name}`);
  return {
    ...s,
    length,
    a: { x: s.a.x + s.dx * s.inset, y: s.a.y + s.dy * s.inset, h: s.a.h },
    b: { x: s.b.x - s.dx * s.outset, y: s.b.y - s.dy * s.outset, h: s.b.h },
  };
}

export function streetHeight(x: number, y: number) {
  let nearest = Infinity,
    height: number | undefined;
  for (const { a, b, length, dx, dy, width, inset, outset } of allSections) {
    const d = Math.max(0, Math.min(length, (x - a.x) * dx + (y - a.y) * dy));
    const distance = (x - a.x - d * dx) ** 2 + (y - a.y - d * dy) ** 2;
    if (distance <= (width / 2 + 0.12) ** 2 && distance < nearest) {
      nearest = distance;
      const t = Math.max(0, Math.min(1, (d - inset) / (length - inset - outset)));
      height = a.h + (b.h - a.h) * t;
    }
  }
  if (height === undefined) {
    for (const node of landings) {
      if ((x - node.x) ** 2 + (y - node.y) ** 2 <= node.radius ** 2) return node.h;
    }
  }
  const { play } = park;
  const tier = Math.round((y - play.y) / play.spacing);
  if (
    x > play.x + 1.55 &&
    x <= play.x + 15 &&
    tier >= 0 &&
    tier < play.levels &&
    Math.abs(y - play.y - tier * play.spacing) < 4.5
  )
    return play.level - tier * play.rise;
  return height;
}

// Side is relative to increasing distance along the centre line.
export function hasRailing(s: Section, side: number, start: boolean) {
  if (s.name === "Lakeside") return side === -1;
  if (s.name === "Play terraces") return s.index === 0 || side === -1;
  if (s.name === "Conservatory approach" && s.a.x >= 406) return false;
  if (s.name === "Tramway Path" && (start ? s.a : s.b).x === -41 && side === 1) return false;
  if (s.name === "Kennedy Road" && s.a.x >= 20 && side === -1) return false;
  return !(s.station && side === -1);
}
