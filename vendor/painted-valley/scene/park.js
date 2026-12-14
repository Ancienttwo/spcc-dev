import * as T from 'three';
import park from '../../../data/walk/park.json';
import { parkSections, landings, flight, hasRailing } from '../../../src/walk/streets.ts';
import { assembly, badge, placard } from './scenery.js';

const palette = {
  pine: 0x164c42,
  jade: 0x428c75,
  fern: 0x699740,
  lime: 0xabc450,
  moss: 0x446335,
  teal: 0x277d85,
  lake: 0x247f78,
  falls: 0x73c3c9,
  foam: 0xefffea,
  sky: 0x91cbd3,
  paver: 0xcab895,
  cream: 0xf3dfb4,
  iron: 0x344546,
  silver: 0xb2c3b8,
  granite: 0x958d7b,
  shale: 0x5e6055,
  timber: 0x925232,
  teak: 0xc7854c,
  cedar: 0xad7146,
  walnut: 0xa76942,
  oak: 0xb57a4f,
  bark: 0x674332,
  sand: 0xc7b090,
  coral: 0xe45636,
  marigold: 0xffb624,
  berry: 0xcb4273,
  blue: 0x2372a1,
  rubber: 0x9c483c,
  white: 0xf7f6e7,
};
const v = (x, y, h) => new T.Vector3(x, h, 140 - y);
const up = new T.Vector3(0, 1, 0);
const random = (i) => T.MathUtils.euclideanModulo(Math.sin(i * 415.67 + 3.7) * 4812.76, 1);

function kit(group, celFor) {
  const { box, put, finish } = assembly(group, celFor, palette, 'park_');
  const block = (c, x, y, h, w, d, t, angle = 0) =>
    put(c, new T.BoxGeometry(w, t, d).rotateY(angle).translate(x, h, 140 - y));
  const oval = (c, x, y, h, w, d, t, angle = 0) =>
    put(
      c,
      new T.SphereGeometry(1, 8, 5)
        .scale(w, t, d)
        .rotateY(angle)
        .translate(x, h, 140 - y),
    );
  function rod(c, a, b, r, top = r, n = 7) {
    const p = v(...a),
      q = v(...b),
      dir = q.clone().sub(p);
    const g = new T.CylinderGeometry(top, r, dir.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()));
    put(c, g.translate(...p.lerp(q, 0.5).toArray()));
  }
  function sign(x, y, h, angle, zh, en) {
    for (const s of [-1, 1])
      rod(
        'pine',
        [x + s * 1.23 * Math.cos(angle), y + s * 1.23 * Math.sin(angle), h - 0.4],
        [x + s * 1.23 * Math.cos(angle), y + s * 1.23 * Math.sin(angle), h + 2.18],
        0.054,
      );
    block('pine', x, y, h + 1.73, 3.05, 0.12, 0.89, angle);
    block('teak', x, y, h + 2.21, 3.25, 0.29, 0.085, angle);
    placard(
      group,
      celFor,
      badge(zh, en, 3, 0.84),
      x + 0.069 * Math.sin(angle),
      h + 1.73,
      140 - y + 0.069 * Math.cos(angle),
      angle,
    );
  }
  function palm(x, y, h, size, seed) {
    const lean = 0.058 * size,
      top = h + size;
    const cx = x + lean * Math.cos(seed),
      cy = y + lean * Math.sin(seed);
    rod('bark', [x, y, h - 0.45], [cx, cy, top], 0.034 * size, 0.016 * size);
    // Curved, folded fronds with a raised midrib. Build one indexed mesh per crown.
    const vertices = [],
      uv = [],
      indices = [];
    for (let k = 0; k < 13; k++) {
      const a = seed + k * 2.4,
        dx = Math.cos(a),
        dy = Math.sin(a);
      const length = Math.min(3.4, size * 0.49) * (0.66 + 0.36 * random(seed + k));
      const start = vertices.length / 3;
      for (let j = 0; j <= 8; j++) {
        const t = j / 8,
          r = length * t;
        const height = top + length * ((0.68 + k * 0.045) * t - 1.14 * t * t);
        const width = length * 0.092 * Math.sin(Math.PI * t) ** 0.68 * (j % 2 ? 0.76 : 1);
        for (const side of [-1, 0, 1]) {
          vertices.push(
            cx + r * dx - side * width * dy,
            height - Math.abs(side) * width * 0.47,
            140 - cy - r * dy - side * width * dx,
          );
          uv.push(t, (side + 1) * 0.5);
        }
        if (j === 0) continue;
        for (let l = 0; l < 2; l++) {
          const i = start + (j - 1) * 3 + l;
          indices.push(i, i + 3, i + 1, i + 1, i + 3, i + 4);
        }
      }
    }
    const foliage = new T.BufferGeometry();
    foliage.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    foliage.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    foliage.setIndex(indices);
    foliage.computeVertexNormals();
    put(seed % 2 ? 'fern' : 'jade', foliage);
  }
  return { box, block, rod, oval, sign, palm, put, finish };
}

const plankWidth = 0.27;
const isBoardwalk = (s) => s.name === 'Canopy walk' && s.a.h === s.b.h && s.index < 5;
const plankTone = (i) => ['cedar', 'walnut', 'cedar', 'oak', 'walnut'][i % 5];

// Cut boards to the actual outline of the landing, with the grain across
// the bisector. The recessed backing closes the shadow gaps between them.
function deckTop(put, shape, h, mouths) {
  const [first, last] = mouths;
  const heading = Math.atan2(
    Math.sin(first.angle) - Math.sin(last.angle),
    Math.cos(first.angle) - Math.cos(last.angle),
  );
  const axis = new T.Vector2(Math.cos(heading), Math.sin(heading));
  const rim = shape.getPoints();
  const clip = (points, limit, sign) => {
    const cut = [];
    let a = points.at(-1);
    for (const b of points) {
      const da = sign * (a.dot(axis) - limit),
        db = sign * (b.dot(axis) - limit);
      if (da < 0 !== db < 0) cut.push(a.clone().lerp(b, da / (da - db)));
      if (db >= 0) cut.push(b);
      a = b;
    }
    return cut;
  };
  const offsets = rim.map((p) => p.dot(axis));
  const low = Math.min(...offsets),
    span = Math.max(...offsets) - low;
  const count = Math.ceil(span / plankWidth);
  for (let i = 0; i < count; i++) {
    const strip = clip(
      clip(rim, low + (i * span) / count + 0.004, 1),
      low + ((i + 1) * span) / count - 0.004,
      -1,
    );
    if (strip.length < 3) continue;
    const g = new T.ExtrudeGeometry(new T.Shape(strip), { depth: 0.072, bevelEnabled: false });
    g.setIndex(Array.from({ length: g.attributes.position.count }, (_, k) => k));
    put(plankTone(i), g.rotateX(-Math.PI / 2).translate(0, h - 0.072, 140));
  }
}

// Each approach owns one open chord. Only the arcs between adjacent
// approaches carry railings, including the short inside corner of a fork.
function buildLandings({ put, rod, block }) {
  for (const { x, y, h, radius, mouths } of landings) {
    const wood = mouths.some((m) => isBoardwalk(m.section));
    const shape = new T.Shape();
    const point = (angle, r = radius) => [x + r * Math.cos(angle), y + r * Math.sin(angle)];
    const edges = mouths.map(({ angle, half, trim, section, start }) => {
      const spread = Math.atan2(half, trim);
      const side = start ? 1 : -1;
      function end(sign) {
        const a = angle + sign * spread;
        const inward = angle + (sign * Math.PI) / 2;
        const [u, w] = point(a);
        return {
          angle: a,
          rail: hasRailing(section, -sign * side, start),
          xy: [u - 0.1 * Math.cos(inward), w - 0.1 * Math.sin(inward)],
        };
      }
      return { right: end(-1), left: end(1) };
    });
    shape.moveTo(...point(edges[0].right.angle));
    for (const [i, edge] of edges.entries()) {
      shape.lineTo(...point(edge.left.angle));
      const next = edges[(i + 1) % edges.length].right;
      const turn = T.MathUtils.euclideanModulo(next.angle - edge.left.angle, 2 * Math.PI);
      const n = Math.ceil(turn / 0.29);
      let prev = edge.left.xy;
      for (let j = 1; j <= n; j++) {
        const angle = edge.left.angle + (turn * j) / n;
        const p = j === n ? next.xy : point(angle, radius - 0.1);
        shape.lineTo(...point(angle));
        if ((edge.left.rail && next.rail) || mouths.length > 2) {
          if (j === 1 && !edge.left.rail) rod('pine', [...prev, h - 0.1], [...prev, h + 1.08], 0.048);
          if (j === n && !next.rail) rod('pine', [...p, h - 0.1], [...p, h + 1.08], 0.048);
          const du = p[0] - prev[0],
            dv = p[1] - prev[1];
          block(
            wood ? 'bark' : 'granite',
            (prev[0] + p[0]) / 2,
            (prev[1] + p[1]) / 2,
            h + 0.031,
            Math.hypot(du, dv) + 0.015,
            0.165,
            0.062,
            Math.atan2(dv, du),
          );
          if (j < n && (j % 3 === 0 || j === Math.ceil(n / 2)))
            rod('pine', [...p, h - 0.1], [...p, h + 1.08], 0.048);
          for (const z of [0.31, 0.64, 1.08])
            rod(z > 1 ? 'timber' : 'pine', [...prev, h + z], [...p, h + z], z > 1 ? 0.07 : 0.028);
        }
        prev = p;
      }
    }
    if (wood) deckTop(put, shape, h, mouths);
    const slab = new T.ExtrudeGeometry(shape, { depth: wood ? 0.348 : 0.42, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, h - 0.42, 140);
    slab.setIndex(Array.from({ length: slab.attributes.position.count }, (_, k) => k));
    put(wood ? 'bark' : 'paver', slab);
    if (wood) {
      rod('iron', [x, y, h - 18], [x, y, h - 0.4], 0.21);
      for (const m of mouths)
        for (const side of [-1, 1]) {
          const lateral = side * (m.half - 0.16);
          const u = x + m.trim * Math.cos(m.angle) - lateral * Math.sin(m.angle);
          const w = y + m.trim * Math.sin(m.angle) + lateral * Math.cos(m.angle);
          rod('pine', [x, y, h - 2.25], [u, w, h - 0.43], 0.082);
        }
    }
    if (mouths.length > 2) {
      rod('granite', [x, y, h - 10], [x, y, h - 0.4], 0.41, 0.52, 12);
      rod('shale', [x, y, h - 1.42], [x, y, h - 0.41], 0.52, radius * 0.67, 16);
    }
  }
}

function walks(parts) {
  buildLandings(parts);
  const { block, rod, sign } = parts;
  for (const section of parkSections) {
    const { a, b, name, length, dx, dy, steps, width, index } = flight(section);
    const angle = Math.atan2(dy, dx),
      wood = isBoardwalk(section);
    const count = steps || Math.ceil(length / (wood ? plankWidth : 1.35));
    const at = (t, lateral = 0, lift = 0) => [
      a.x + dx * length * t + dy * lateral,
      a.y + dy * length * t - dx * lateral,
      a.h + (b.h - a.h) * t + lift,
    ];
    for (let k = 0; k < count; k++) {
      const [x, y, h] = at((k + 0.5) / count);
      block(
        wood ? plankTone(k) : k % 2 ? 'paver' : 'sand',
        x,
        y,
        h - (wood ? 0.036 : 0.19),
        length / count - (wood ? 0.008 : 0.003),
        width,
        wood ? 0.072 : 0.38,
        angle,
      );
      if (steps)
        block(
          'granite',
          x + dx * ((length / count) * 0.5 - 0.04),
          y + dy * ((length / count) * 0.5 - 0.04),
          h + 0.007,
          0.065,
          width - 0.08,
          0.014,
          angle,
        );
    }
    if (wood) {
      const [x, y, h] = at(0.5);
      block('bark', x, y, h - 0.173, length, width, 0.202, angle);
      for (const side of [-1, 1]) {
        const [u, w] = at(0.5, side * (width / 2 - 0.1));
        block('pine', u, w, h - 0.342, length, 0.175, 0.24, angle);
        block('bark', u, w, h + 0.031, length, 0.165, 0.062, angle);
      }
      block('iron', x, y, h - 0.535, 0.24, width, 0.22, angle);
      for (const side of [-1, 1]) {
        rod('iron', at(0.5, side * 1.18, -16), at(0.5, side * 1.18, -0.5), 0.123);
        rod('pine', at(0.5, side * 1.18, -2.5), at(0.5, -side * 1.18, -0.58), 0.052);
      }
    }
    if (steps) {
      for (const d of [-0.18, length + 0.18]) {
        block(
          'granite',
          a.x + dx * d,
          a.y + dy * d,
          (d < 0 ? a.h : b.h) + 0.006,
          0.085,
          width - 0.44,
          0.012,
          angle,
        );
      }
    }
    if (name === 'Lakeside') for (const t of [0.1, 0.5, 0.9]) rod('shale', at(t, 0, -6), at(t, 0, -0.37), 0.28);
    for (const side of [-1, 1]) {
      if (!hasRailing(section, side, true)) continue;
      const x = side * (width / 2 - 0.1);
      const start = 0,
        end = 1;
      const posts = Math.ceil(length / 1.65);
      for (let k = 0; k <= posts; k++) {
        const t = T.MathUtils.lerp(start, end, k / posts);
        rod('pine', at(t, x, -0.3), at(t, x, 1.08), 0.048);
      }
      for (const h of [0.31, 0.64, 1.08])
        rod(h > 1 ? 'timber' : 'pine', at(start, x, h), at(end, x, h), h > 1 ? 0.07 : 0.028);
    }
  }
  sign(205, 95, -10, -0.68, '香港公園', 'HONG KONG PARK');
  sign(231, 122, -19.65, -1.2, '尤德觀鳥園', 'EDWARD YOUDE AVIARY');
  sign(369, 254, -35.6, -2.24, '人工湖', 'ARTIFICIAL LAKE');
  sign(400, 180, -21.5, -1.57, '霍士傑溫室', 'FORSGATE CONSERVATORY');
  sign(209, 118, -17, 0, '兒童遊樂場', 'CHILDREN’S PLAYGROUND');
}

function aviary({ rod, oval }) {
  // Four steel arches and lightweight longitudinal cables span the ravine.
  const point = (d, t) => {
    const span = 21 + 4 * Math.sin((d / 61) * Math.PI),
      x = 249 + 0.78 * d,
      y = 121 + 0.63 * d;
    return [
      x - 0.63 * span * Math.cos(t),
      y + 0.78 * span * Math.cos(t),
      -29 + (27 + 3 * Math.sin(d * 0.05)) * Math.sin(t),
    ];
  };
  for (let i = 0; i <= 15; i++) {
    const d = i * 4.05 - 9;
    for (let j = 0; j < 24; j++)
      rod(
        i % 5 ? 'silver' : 'pine',
        point(d, (j * Math.PI) / 24),
        point(d, ((j + 1) * Math.PI) / 24),
        i % 5 ? 0.023 : 0.31,
      );
    if (i)
      for (let j = 1; j < 24; j++)
        rod('iron', point(d - 4.05, (j * Math.PI) / 24), point(d, (j * Math.PI) / 24), 0.025);
  }
  for (const [x, y] of [
    [247, 122.2],
    [260, 128.4],
    [274, 139.35],
  ]) {
    rod('timber', [x, y, -30], [x, y, -17.5], 0.086);
    oval('blue', x + 0.09, y - 0.15, -17.07, 0.26, 0.13, 0.138);
    oval('teal', x + 0.09, y - 0.23, -17.042, 0.17, 0.069, 0.096);
    oval('pine', x - 0.13, y - 0.15, -16.98, 0.117, 0.117, 0.117);
    oval('white', x - 0.18, y - 0.25, -16.964, 0.033, 0.028, 0.036);
    rod('marigold', [x - 0.19, y - 0.15, -16.98], [x - 0.42, y - 0.15, -17], 0.063, 0.005);
    rod('blue', [x + 0.25, y - 0.15, -17.03], [x + 0.55, y - 0.15, -17.1], 0.071, 0.017);
    rod('timber', [x, y, -17.4], [x, y, -17.31], 0.56, 0.56, 16);
    rod('coral', [x, y, -16.69], [x, y, -16.24], 0.75, 0.08, 8);
    for (const s of [-1, 1]) rod('teak', [x + s * 0.38, y, -17.4], [x + s * 0.38, y, -16.6], 0.04);
    for (let k = 0; k < 6; k++)
      oval(
        k % 2 ? 'marigold' : 'berry',
        x + 0.27 * Math.sin(k * 2),
        y + 0.26 * Math.cos(k * 2),
        -17.24,
        0.085,
        0.084,
        0.085,
      );
  }
}

function lake({ put, rod, oval, palm, block }) {
  const {
    level: h,
    shore,
    falls: [fx, fy],
  } = park.lake;
  const shape = new T.Shape(shore.map(([x, y]) => new T.Vector2(x, y)));
  put('lake', new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, h, 140));
  shore.forEach(([x, y], i) => {
    const [a, b] = shore[(i + 1) % shore.length],
      n = Math.ceil(Math.hypot(x - a, y - b) / 1.65);
    for (let j = 0; j < n; j++) {
      const X = T.MathUtils.lerp(x, a, j / n),
        Y = T.MathUtils.lerp(y, b, j / n);
      oval(j % 2 ? 'shale' : 'granite', X, Y, h - 0.12, 1.4, 1.25, 0.54 + random(i + j) * 0.74, i + j);
      if (j % 3 === 0) oval('fern', X, Y, h + 0.51, 0.78, 0.75, 0.46);
    }
  });
  for (let i = 0; i < 78; i++) {
    const x = fx + random(i) * 16 - 8,
      y = fy + random(i + 82) * 2 + (Math.abs(x - fx) > 5 ? -2 : 0);
    const z = h + random(i + 44) * 6;
    oval(i % 4 ? 'shale' : 'granite', x, y, z, 1.4 + random(i), 1.24, 1.58, i);
    if (i % 3 === 0) oval('moss', x, y, z + 1.2, 1.48, 1.13, 0.75);
  }
  for (let i = -12; i <= 12; i++) {
    const x = fx + i * 0.4,
      top = h + 6.3 + 0.29 * Math.cos(i * 0.7);
    const lip = [x, fy - 1.9, top],
      base = [x, fy - 3.2, h + 0.05];
    rod('falls', lip, base, 0.24, 0.32);
    rod('falls', [x, fy + 0.6, top], lip, 0.3);
    oval('foam', x, fy - 3.2, h + 0.15, 0.54, 0.72, 0.18 + random(i) * 0.44);
  }
  for (let i = 0; i < 44; i++) {
    const x = 368 + random(i + 1) * 8,
      y = 228 + random(i + 4) * 10;
    oval('jade', x, y, h + 0.046, 0.42, 0.34, 0.04, i);
    if (i % 5 === 0) oval('berry', x, y, h + 0.145, 0.16, 0.16, 0.11);
  }
  for (const [x, y] of [
    [375, 221],
    [396, 225],
    [381, 226],
    [433, 248],
    [366, 238],
  ])
    palm(x, y, h, 8, x);
  for (const [x, y] of [
    [363, 246],
    [395, 260],
    [377, 212],
    [416, 263],
  ]) {
    for (let i = 0; i < 5; i++) block('teak', x, y + i * 0.12, h + 1.46, 2.4, 0.105, 0.075);
    for (let i = 0; i < 3; i++) block('timber', x, y, h + 1.68 + i * 0.15, 2.4, 0.085, 0.126);
    for (const s of [-1, 1]) block('pine', x + s * 0.85, y + 0.24, h + 0.72, 0.105, 0.39, 1.4);
  }
}

function conservatory({ block, rod, palm, oval, sign, put }) {
  const { x, y, level: h, width, depth } = park.house;
  block('granite', x, y, h - 0.19, width, depth, 0.36);
  for (const s of [-1, 1]) {
    block('sky', x, y + (s * depth) / 2, h + 4, width, 0.064, 3.98);
  }
  for (const side of [-1, 1]) {
    for (const k of [-1, 1]) {
      block('pine', x + (side * width) / 2, y + k * 7.95, h + 2.4, 0.23, 12, 0.18);
      block('pine', x + (side * width) / 2, y + k * 2, h + 2.93, 0.22, 0.23, 5.9);
    }
    block('pine', x + (side * width) / 2, y, h + 3.75, 0.3, 4.2, 0.38);
  }
  for (const side of [-1, 1]) {
    block('pine', x, y + (side * depth) / 2, h + 0.64, width, 0.32, 1.33);
    for (let j = 1; j <= 4; j++) block('silver', x, y + (side * depth) / 2, h + j * 1.5, width, 0.091, 0.08);
    for (let i = -24; i <= 24; i += 2) block('white', x + i, y + (side * depth) / 2, h + 3, 0.091, 0.12, 6);
  }
  for (let bay = -1; bay <= 1; bay++) {
    const cx = x + bay * 16,
      ridge = h + (bay === 0 ? 14 : 11);
    for (const side of [-1, 1]) {
      const pitch = Math.atan2(ridge - h - 6, 8);
      const span = Math.hypot(8, ridge - h - 6);
      for (let band = 0; band < 4; band++) {
        const f = (band + 0.5) / 4;
        const panel = new T.BoxGeometry(span / 4 - 0.035, 0.038, depth).rotateZ(-side * pitch);
        put(
          band % 2 ? 'sky' : 'silver',
          panel.translate(cx + side * 8 * f, ridge + (h + 6 - ridge) * f + 0.08, 140 - y),
        );
      }
    }
    for (let i = -7; i <= 7; i += 2) {
      const t = y + i * 2;
      for (const s of [-1, 1]) {
        rod('white', [cx + s * 8, t, h + 6], [cx, t, ridge], 0.107);
        if (i % 3 === 1 || i === -7) rod('pine', [cx + s * 8, t, h], [cx + s * 8, t, h + 6], 0.137);
      }
      rod('pine', [cx - 8, t, h + 6], [cx + 8, t, h + 6], 0.076);
    }
    for (let k = -4; k <= 4; k++)
      block('silver', cx + k * 2, y, T.MathUtils.lerp(ridge, h + 6, Math.abs(k) / 4), 0.113, depth, 0.119);
    for (const side of [-1, 1]) {
      const py = y + side * 7.6;
      block('cream', cx, py, h + 0.34, 14, 9, 0.7);
      block(bay < 0 ? 'sand' : 'bark', cx, py, h + 0.72, 13.65, 8.7, 0.092);
      for (let i = 0; i < 26; i++) {
        const X = cx + random(i + side * 99) * 12 - 6,
          Y = py + random(i + 13) * 7 - 3.5,
          H = h + 0.78;
        if (bay < 0) {
          const size = 0.5 + random(i) * 2.1;
          oval('jade', X, Y, H + size * 0.46, 0.31, 0.31, size * 0.63);
          for (const s of [-1, 1]) {
            rod('fern', [X, Y, H + size * 0.36], [X + s * 0.49, Y, H + size * 0.47], 0.12);
            oval('fern', X + s * 0.49, Y, H + size * 0.58, 0.15, 0.15, size * 0.28);
          }
          oval('coral', X, Y, H + size * 1.087, 0.091, 0.091, 0.12);
        } else if (bay > 0) {
          palm(X, Y, H, 1.48 + random(i) * 5.25, i);
        } else {
          oval('fern', X, Y, H + 0.24, 0.82, 0.61, 0.46);
          for (let k = 0; k < 6; k++)
            oval(
              ['marigold', 'berry', 'white'][i % 3],
              X + 0.37 * Math.sin(k),
              Y + 0.37 * Math.cos(k),
              H + 0.72,
              0.212,
              0.21,
              0.15,
            );
        }
      }
    }
    sign(
      cx - 4,
      y + 2.53,
      h,
      -Math.PI / 2,
      ['旱生植物室', '展覽植物室', '濕生植物室'][bay + 1],
      ['DRY PLANT HOUSE', 'DISPLAY PLANT HOUSE', 'HUMID PLANT HOUSE'][bay + 1],
    );
  }
}

// Bend the bed and both sides along one profile so the run-out is tangent to the slope.
function chute({ put, block }, tower, y, h) {
  const lip = tower - 1.15,
    run = 4.6,
    flat = 1.05;
  const length = run + flat;
  const height = (d) => h + 2.51 - 2.25 * T.MathUtils.smoothstep(d, 0, run);
  function strip(offset, width, thickness, lift, color) {
    const mesh = new T.BoxGeometry(length, thickness, width, 48);
    const pos = mesh.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const d = length / 2 - pos.getX(k);
      pos.setXYZ(k, lip - d, height(d) + pos.getY(k) + lift, 140 - y + offset + pos.getZ(k));
    }
    mesh.computeVertexNormals();
    put(color, mesh);
  }
  strip(0, 1.25, 0.12, -0.06, 'coral');
  for (const side of [-1, 1]) {
    strip(side * 0.605, 0.096, 0.3, 0.1, 'marigold');
    strip(side * 0.605, 0.14, 0.054, 0.25, 'marigold');
    block('blue', lip - run + 0.55, y + side * 0.44, h + 0.14, 0.105, 0.11, 0.28);
  }
  block('teal', lip - length - 0.65, y, h + 0.026, 3.15, 2.32, 0.046);
}

function playground(parts) {
  const { block, rod, oval } = parts;
  const { x, y, level, rise, spacing, levels } = park.play;
  for (let i = 0; i < levels; i++) {
    const h = level - i * rise,
      Y = y + i * spacing,
      X = x + 8;
    block('cream', X, Y, h - 3.1, 13, 9.75, 6);
    block(i % 2 ? 'teal' : 'rubber', X, Y, h - 0.051, 13, 9.74, 0.102);
    rod(i % 2 ? 'blue' : 'marigold', [X, Y, h], [X, Y, h + 0.012], 3.45, 3.45, 30);
    // Keep one entrance on the stair side. The opposite side faces the drop.
    function fence(cx, cy, length, angle) {
      for (const z of [0.14, 1.15]) block('pine', cx, cy, h + z, length, 0.075, 0.085, angle);
      const bars = Math.ceil(length / 0.19);
      for (let j = 0; j <= bars; j++) {
        const d = length * (j / bars - 0.5);
        block('pine', cx + d * Math.cos(angle), cy + d * Math.sin(angle), h + 0.62, 0.042, 0.042, 1.06);
      }
    }
    for (const side of [-1, 1]) {
      fence(X, Y + side * 4.78, 12.78, 0);
      const opening = Y + 0.58 + side * 0.91,
        corner = Y + side * 4.78;
      fence(X - 6.39, (opening + corner) / 2, Math.abs(corner - opening), Math.PI / 2);
    }
    fence(X + 6.39, Y, 9.56, Math.PI / 2);
    if (i % 2 === 0) {
      const lane = Y - 1.15;
      const tower = X + 3.35;
      const top = h + 2.42;
      for (const u of [-1, 1])
        for (const s of [-1, 1]) rod('blue', [tower + u, lane + s, h], [tower + u, lane + s, top + 1.69], 0.086);
      block('marigold', tower, lane, top, 2.3, 2.3, 0.18);
      rod('coral', [tower, lane, top + 1.66], [tower, lane, top + 3.13], 1.93, 0.12, 4);
      for (const edge of [-1, 1]) {
        for (let k = -3; k <= 3; k++)
          rod('blue', [tower + k * 0.3, lane + edge, top], [tower + k * 0.3, lane + edge, top + 1.1], 0.034);
        rod('marigold', [tower - 1, lane + edge, top + 1.1], [tower + 1, lane + edge, top + 1.1], 0.072);
      }
      for (let j = 0; j < 8; j++) block('marigold', tower + 1.07, lane, h + 0.28 * j + 0.21, 0.08, 1.61, 0.098);
      chute(parts, tower, lane, h);
    } else {
      for (const s of [-1, 1]) {
        for (const u of [-1, 1]) rod('coral', [X + 3 * s, Y + u * 1.4, h], [X + 3 * s, Y, h + 3], 0.086);
        for (const u of [-1, 1])
          rod('iron', [X + 1.28 * s + 0.42 * u, Y, h + 0.62], [X + 1.28 * s + 0.42 * u, Y, h + 3], 0.021);
        oval('blue', X + 1.28 * s, Y, h + 0.6, 0.61, 0.32, 0.077);
      }
      rod('marigold', [X - 3.3, Y, h + 3], [X + 3.3, Y, h + 3], 0.095);
    }
  }
}

function bird(celFor) {
  const root = new T.Group();
  const { oval, rod, finish } = kit(root, celFor);
  oval('teal', 0, 0, 0, 0.13, 0.31, 0.134);
  oval('blue', 0, 0.23, 0.095, 0.116, 0.125, 0.129);
  oval('marigold', 0, 0.12, -0.057, 0.106, 0.156, 0.09);
  rod('coral', [0, 0.315, 0.095], [0, 0.527, 0.089], 0.052, 0.003);
  rod('pine', [0, -0.15, 0], [0, -0.53, 0.065], 0.08, 0.031);
  for (const s of [-1, 1]) oval('iron', s * 0.099, 0.274, 0.129, 0.014, 0.014, 0.014);
  finish();
  const wings = [-1, 1].map((side) => {
    const wing = new T.Group(),
      parts = kit(wing, celFor);
    parts.oval('jade', side * 0.239, 0, 0, 0.26, 0.138, 0.033);
    parts.oval('blue', side * 0.453, -0.053, 0, 0.214, 0.096, 0.022, -side * 0.34);
    parts.finish();
    root.add(wing);
    return wing;
  });
  // The construction helpers work in site space. Rebase each part before
  // the bird and its wings rotate about their own local origins.
  root.traverse((child) => {
    if (child.isMesh) child.geometry.translate(0, 0, -140);
  });
  return { root, wings };
}

export function hongKongPark(site, celFor) {
  const groups = new Map();
  for (const draw of [walks, aviary, lake, conservatory, playground]) {
    const group = new T.Group(),
      parts = kit(group, celFor);
    draw(parts);
    parts.finish();
    const bounds = new T.Box3().setFromObject(group);
    groups.set(draw, { group, bounds });
    site.add(group);
  }
  const birds = Array.from({ length: 5 }, () => bird(celFor));
  for (const { root } of birds) site.add(root);
  let time = 0;
  return (dt, camera) => {
    for (const { group, bounds } of groups.values())
      group.visible = bounds.distanceToPoint(camera.position) < 155;
    time += dt;
    birds.forEach(({ root, wings }, i) => {
      root.visible = groups.get(aviary).group.visible;
      if (!root.visible) return;
      const t = time * (0.48 + i * 0.032) + i * 1.8;
      const x = 247 + i * 6 + 7 * Math.cos(t),
        y = 124 + i * 4 + 5 * Math.sin(t);
      root.position.copy(v(x, y, -17.4 + i * 0.75 + Math.sin(2 * t)));
      root.rotation.y = Math.atan2(7 * Math.sin(t), 5 * Math.cos(t));
      wings[0].rotation.z = Math.sin(time * 20 + i) * 0.76;
      wings[1].rotation.z = -wings[0].rotation.z;
    });
  };
}
