import * as T from 'three';
import park from '../../../data/walk/park.json';
import { parkSections } from '../../../src/walk/streets.ts';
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
    const top = h + size;
    rod('bark', [x, y, h - 0.4], [x, y, top], 0.047 * size, 0.028 * size);
    for (let k = 0; k < 10; k++) {
      const a = seed + k * 2.4,
        r = Math.min(3.5, size * (0.35 + random(k + seed) * 0.29));
      const leaf = new T.SphereGeometry(1, 7, 4).scale(r * 0.6, r * 0.071, r * 0.175);
      leaf.rotateZ(0.33 * Math.sin(k * 11)).rotateY(a);
      put(
        ['pine', 'fern', 'jade', 'lime'][k % 4],
        leaf.translate(
          x + 0.48 * r * Math.cos(a),
          top + 0.12 * r * Math.sin(k * 11),
          140 - y - 0.48 * r * Math.sin(a),
        ),
      );
    }
  }
  return { box, block, rod, oval, sign, palm, put, finish };
}

function walks({ block, rod, sign }) {
  for (const { a, b, name, length, dx, dy, steps, width, index } of parkSections) {
    const angle = Math.atan2(dy, dx),
      wood = name === 'Canopy walk' && index < 5;
    const count = steps || Math.ceil(length / (wood ? 0.29 : 1.35));
    const at = (t, lateral = 0, lift = 0) => [
      a.x + dx * length * t + dy * lateral,
      a.y + dy * length * t - dx * lateral,
      a.h + (b.h - a.h) * t + lift,
    ];
    for (let k = 0; k < count; k++) {
      const [x, y, h] = at((k + 0.5) / count);
      block(
        wood ? (k % 3 ? 'teak' : 'timber') : k % 2 ? 'paver' : 'sand',
        x,
        y,
        h - 0.19,
        length / count - 0.003,
        width,
        0.38,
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
    if (!steps) rod(wood ? 'timber' : 'sand', at(0, 0, -0.41), at(0, 0, -0.026), width * 0.5, width * 0.5, 16);
    if (name === 'Lakeside') {
      const side = -1;
      for (let j = 0; j < Math.ceil(length / 2); j++) {
        const t = j / Math.ceil(length / 2);
        rod('pine', at(t, side * (width / 2 - 0.075), -0.32), at(t, side * (width / 2 - 0.075), 0.82), 0.042);
      }
      for (const lift of [0.38, 0.82])
        rod(
          lift > 0.5 ? 'timber' : 'pine',
          at(0, side * (width / 2 - 0.075), lift),
          at(1, side * (width / 2 - 0.075), lift),
          0.048,
        );
      for (const t of [0.1, 0.5, 0.9]) rod('shale', at(t, 0, -6), at(t, 0, -0.37), 0.28);
      continue;
    }
    if (name === 'Play terraces' && index > 0) {
      rod('pine', at(0, -1.46, -0.25), at(0, -1.46, 1), 0.063);
      rod('teak', at(0, -1.46, 1), at(1, -1.46, 1), 0.076);
      continue;
    }
    if (name === 'Play terraces' || (name === 'Conservatory approach' && a.x >= 406)) continue;
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - 0.1);
      const start = index === 0 || a.x === 222 ? 2 / length : 0,
        end = 1 - (b.x === 353 || b.x === 222 || b.x === 228 ? 2 / length : 0);
      const posts = Math.ceil(length / 1.65);
      for (let k = 0; k <= posts; k++) {
        const t = T.MathUtils.lerp(start, end, k / posts);
        rod('pine', at(t, x, -0.3), at(t, x, 1.08), 0.048);
      }
      for (const h of [0.31, 0.64, 1.08])
        rod(h > 1 ? 'timber' : 'pine', at(start, x, h), at(end, x, h), h > 1 ? 0.07 : 0.028);
      if (wood) for (const t of [0, 0.5]) rod('iron', at(t, x, -16), at(t, x, -0.16), 0.17);
    }
  }
  sign(205, 95, -10, -0.68, '香港公園', 'HONG KONG PARK');
  sign(231, 122, -19.65, -1.2, '尤德觀鳥園', 'EDWARD YOUDE AVIARY');
  sign(369, 254, -35.6, -2.24, '人工湖', 'ARTIFICIAL LAKE');
  sign(400, 180, -21.5, -1.57, '霍士傑溫室', 'FORSGATE CONSERVATORY');
  sign(209, 118, -17, 0, '兒童遊樂場', 'CHILDREN’S PLAYGROUND');
}

function aviary({ rod, palm, oval }) {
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
  for (let i = 0; i < 32; i++) {
    const d = i * 1.5 - 9,
      side = i % 2 ? 1 : -1,
      r = 5 + random(i) * 8;
    const x = 249 + 0.78 * d - 0.63 * side * r,
      y = 121 + 0.63 * d + 0.78 * side * r;
    if (
      parkSections.some((s) => {
        const d = T.MathUtils.clamp((x - s.a.x) * s.dx + (y - s.a.y) * s.dy, 0, s.length);
        return Math.hypot(x - s.a.x - d * s.dx, y - s.a.y - d * s.dy) < 6;
      })
    )
      continue;
    palm(x, y, -29, 8 + random(i + 9) * 7, i);
    oval('moss', x, y, -26, 3, 2.4, 2);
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

function playground({ block, rod, oval, put }) {
  const { x, y, level, rise, spacing, levels } = park.play;
  for (let i = 0; i < levels; i++) {
    const h = level - i * rise,
      Y = y + i * spacing,
      X = x + 8;
    block('cream', X, Y, h - 3.1, 13, 9.75, 6);
    block(i % 2 ? 'teal' : 'rubber', X, Y, h - 0.051, 13, 9.74, 0.102);
    rod(i % 2 ? 'blue' : 'marigold', [X, Y, h], [X, Y, h + 0.012], 3.45, 3.45, 30);
    for (const s of [-1, 1]) {
      block('pine', X, Y + s * 4.78, h + 0.89, 13, 0.06, 0.075);
      for (let j = -6; j <= 6; j++) block('pine', X + j, Y + s * 4.78, h + 0.43, 0.064, 0.072, 0.94);
    }
    if (i % 2 === 0) {
      const top = h + 2.42;
      for (const u of [-1, 1])
        for (const s of [-1, 1]) rod('blue', [X + u, Y + s, h], [X + u, Y + s, top + 1.69], 0.086);
      block('marigold', X, Y, top, 2.3, 2.3, 0.18);
      rod('coral', [X, Y, top + 1.66], [X, Y, top + 3.13], 1.93, 0.12, 4);
      for (const edge of [-1, 1]) {
        for (let k = -3; k <= 3; k++)
          rod('blue', [X + k * 0.3, Y + edge, top], [X + k * 0.3, Y + edge, top + 1.1], 0.034);
        rod('marigold', [X - 1, Y + edge, top + 1.1], [X + 1, Y + edge, top + 1.1], 0.072);
      }
      for (let j = 0; j < 8; j++) block('marigold', X - 1.07, Y, h + 0.28 * j + 0.21, 0.08, 1.61, 0.098);
      const slide = new T.BoxGeometry(4.14, 0.11, 1.15).rotateZ(-0.58).translate(X + 2.8, h + 1.32, 140 - Y);
      // A sloped chute with rolled edges.
      for (const s of [-1, 1])
        rod('marigold', [X + 1, Y + s * 0.57, top + 0.18], [X + 4.6, Y + s * 0.57, h + 0.32], 0.123);
      block('coral', X + 4.86, Y, h + 0.22, 0.96, 1.2, 0.11);
      put('coral', slide);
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
