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
  groundExit?: boolean;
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
      carriageway: street.name === "Kennedy Road" && a.x >= 20 ? 6.4 : 0,
      groundExit: street.groundExit && index === points.length - 2,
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
  let asphalt: number | undefined;
  let nearest = Infinity,
    height: number | undefined;
  for (const {
    a,
    b,
    length,
    dx,
    dy,
    width,
    inset,
    outset,
    groundExit,
    carriageway,
  } of allSections) {
    const along = (x - a.x) * dx + (y - a.y) * dy;
    if (groundExit && along > length + 1e-6) continue;
    const d = Math.max(0, Math.min(length, along));
    if (carriageway && along >= 0 && along <= length) {
      const lateral = (x - a.x) * dy - (y - a.y) * dx;
      if (lateral >= width / 2 && lateral <= width / 2 + carriageway)
        asphalt = a.h - 0.08 + ((along - inset) * (b.h - a.h)) / (length - inset - outset);
    }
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
  return height ?? asphalt;
}

// Side is relative to increasing distance along the centre line.
export function hasRailing(s: Section, side: number, start: boolean) {
  if (s.name === "Lakeside") return side === -1;
  if (s.name === "Play terraces") return s.index === 0 || side === -1;
  if (s.name === "Conservatory approach" && s.a.x >= 406) return false;
  if (s.name === "Tramway Path" && (start ? s.a : s.b).x === -41 && side === 1) return false;
  if (s.carriageway && roadOpening(start ? s.a : s.b) === side) return false;
  return !(s.station && side === -1);
}

// At the two level junctions leave a crossing onto the road and one into the park.
export function roadOpening(p: Section["a"]) {
  if (p.x === 40 && p.y === 79) return 1;
  if (p.x === 170 && p.y === 86) return -1;
  return 0;
}

// Renderer and collision share the same end gaps, including the back gate.
export function railSpan(s: Section, side: number) {
  const start = hasRailing(s, side, true),
    end = hasRailing(s, side, false);
  if (!start && !end) return;
  const lo = start ? 0 : 1.4,
    hi = s.length - s.inset - s.outset - (end ? 0 : 1.4);
  if (hi > lo) return { lo, hi, offset: side * (s.width / 2 - 0.1) };
}

type XY = [number, number];
export function landingOutline({ x, y, radius, mouths }: Junction) {
  const point = (a: number, r = radius): XY => [x + r * Math.cos(a), y + r * Math.sin(a)];
  const edges = mouths.map(({ angle, half, trim, section, start }) => {
    function end(sign: number) {
      const a = angle + sign * Math.atan2(half, trim),
        inward = angle + (sign * Math.PI) / 2;
      const [u, w] = point(a);
      const xy: XY = [u - 0.1 * Math.cos(inward), w - 0.1 * Math.sin(inward)];
      return { angle: a, xy, rail: hasRailing(section, start ? -sign : sign, start) };
    }
    return { right: end(-1), left: end(1) };
  });
  const rim: XY[] = [];
  const rails: { from: XY; to: XY; postStart: boolean; postEnd: boolean }[] = [];
  for (const [i, { right, left }] of edges.entries()) {
    if (!i) rim.push(point(right.angle));
    rim.push(point(left.angle));
    const next = edges[(i + 1) % edges.length]?.right;
    if (!next) throw new Error("Missing landing approach");
    const turn = (next.angle - left.angle + Math.PI * 2) % (Math.PI * 2);
    const n = Math.ceil(turn / 0.29);
    let from = left.xy;
    for (let j = 1; j <= n; j++) {
      const angle = left.angle + (turn * j) / n;
      const to = j === n ? next.xy : point(angle, radius - 0.1);
      rim.push(point(angle));
      if ((left.rail && next.rail) || mouths.length > 2) {
        rails.push({
          from,
          to,
          postStart: j === 1 && !left.rail,
          postEnd: j === n ? !next.rail : j % 3 === 0 || j === Math.ceil(n / 2),
        });
      }
      from = to;
    }
  }
  return { rim, rails };
}

function railSegments() {
  const lines: { x: number; y: number; dx: number; dy: number; length: number }[] = [];
  function add([x, y]: XY, [u, v]: XY) {
    const length = Math.hypot(u - x, v - y);
    if (length > 0) lines.push({ x, y, dx: (u - x) / length, dy: (v - y) / length, length });
  }
  for (const s of allSections) {
    const { a, dx, dy } = flight(s);
    for (const side of [-1, 1]) {
      const span = railSpan(s, side);
      if (!span) continue;
      const endpoint = (d: number): XY => [
        a.x + d * dx + span.offset * dy,
        a.y + d * dy - span.offset * dx,
      ];
      add(endpoint(span.lo), endpoint(span.hi));
    }
  }
  for (const node of landings) for (const { from, to } of landingOutline(node).rails) add(from, to);
  return lines;
}
const rails = railSegments();

export function clearsRail(x: number, y: number) {
  for (const r of rails) {
    const u = x - r.x,
      v = y - r.y;
    if (Math.abs(u) > r.length + 0.28 || Math.abs(v) > r.length + 0.28) continue;
    const t = Math.max(0, Math.min(r.length, u * r.dx + v * r.dy));
    if ((u - t * r.dx) ** 2 + (v - t * r.dy) ** 2 < 0.28 ** 2) return false;
  }
  return true;
}
