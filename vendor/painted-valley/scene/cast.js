// Local coordinates are metres, facing +Z. Each rigid part uses one draw
// with a nearest-filtered palette shared by its features.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ink = 0x25202a,
  ivory = 0xfff7de,
  gold = 0xe1b667;
const hair = [0x211d25, 0x372722, 0x19202b, 0x48312a, 0x242128, 0x2c2021];
const skin = [0xf0bc94, 0xffd3ae, 0xd99f77, 0xf4c59e, 0xeab28c, 0xf6caa4];
const v = (...coords) => new T.Vector3(...coords);
function sculpt() {
  const pieces = [],
    colors = [];
  function put(color, g) {
    if (!colors.includes(color)) colors.push(color);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, colors.indexOf(color) + 0.5, 0.5);
    pieces.push(g);
  }
  const oval = (c, x, y, z, w, h, d, rz = 0, rx = 0) =>
    put(c, new T.SphereGeometry(1, 14, 10).scale(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z));
  const block = (c, x, y, z, w, h, d, rz = 0) =>
    put(c, new T.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z));
  function line(c, points, r) {
    put(
      c,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => v(...p))),
        Math.max(4, points.length * 2),
        r,
        6,
        false,
      ),
    );
  }
  // Elliptical cross sections from bottom to top, with independent centre offsets.
  function loft(c, rows, n = 20) {
    const pos = [],
      index = [];
    for (const [j, [y, w, d, x = 0, z = 0]] of rows.entries()) {
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n;
        pos.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
        if (j) {
          const a = (j - 1) * n + i,
            b = (j - 1) * n + ((i + 1) % n);
          index.push(a, b, a + n, b, b + n, a + n);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    put(c, g);
  }
  function finish() {
    const geo = mergeGeometries(pieces);
    for (const g of pieces) g.dispose();
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / colors.length);
    const bytes = new Uint8Array(colors.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255, 255]));
    const map = new T.DataTexture(bytes, colors.length, 1);
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    return new T.Mesh(geo, new T.MeshLambertMaterial({ map, side: T.DoubleSide }));
  }
  return { put, oval, block, line, loft, finish };
}

// Six silhouettes per uniform. The assignment belongs to the seat, not
// the draw order, so rotating the camera never changes a pupil's identity.
export const profiles = {
  boy: ['part', 'crop', 'wave', 'brush', 'fringe', 'quiff'],
  girl: ['pony', 'bob', 'twins', 'bun', 'braids', 'band'],
};
const adultStyles = ['professor', 'chignon', 'lecturer', 'pixie'];
const heads = new Map();
function portrait(style, index, adult = false) {
  if (heads.has(style)) return heads.get(style).clone();
  const { oval, block, loft, line, put, finish } = sculpt();
  const c = skin[index],
    dark = style === 'professor' ? 0x494348 : hair[index];
  const tint = new T.Color(dark).lerp(new T.Color(0x946852), 0.13).getHex();
  const w = [0.103, 0.109, 0.099, 0.105, 0.106, 0.1][index],
    jaw = adult ? 0.079 : [0.067, 0.079, 0.062, 0.072, 0.074, 0.065][index];
  const eyeX = [0.044, 0.042, 0.047, 0.041, 0.045, 0.043][index],
    eyeY = adult ? 0.08 : 0.073;
  if (!adult)
    loft(c, [
      [-0.083, 0.034, 0.035, 0, -0.006],
      [0.024, 0.042, 0.042],
    ]);
  loft(
    c,
    [
      [-0.032, 0.006, 0.012, 0, 0.055],
      [-0.026, 0.036, 0.046, 0, 0.047],
      [0.004, jaw, 0.079, 0, 0.026],
      [0.052, w, 0.1, 0, 0.01],
      [0.104, w, 0.11],
      [0.16, w * 0.88, 0.098],
      [0.201, 0.064, 0.068],
      [0.22, 0.002, 0.003],
    ],
    28,
  );
  for (const s of [-1, 1]) {
    oval(c, s * w, 0.058, 0.001, 0.019, 0.031, 0.015);
    oval(0xc58670, s * (w + 0.006), 0.058, 0.014, 0.008, 0.016, 0.004);
    const ex = s * eyeX,
      ey = eyeY;
    const size = adult ? 0.83 : [0.94, 1.05, 1.11, 0.93, 0.98, 1.05][index];
    oval(0xfff9e9, ex, ey, 0.102, 0.018 * size, 0.012 * size, 0.006);
    oval(0x573831, ex, ey, 0.105, 0.009 * size, 0.011 * size, 0.004);
    oval(ink, ex, ey + 0.001, 0.108, 0.006 * size, 0.008 * size, 0.002);
    oval(0xffffff, ex - 0.003, ey + 0.005, 0.11, 0.0025, 0.0025, 0.001);
    line(
      dark,
      [
        [ex - s * 0.016, ey + 0.004, 0.103],
        [ex, ey + 0.012 * size, 0.109],
        [ex + s * 0.017, ey + 0.006, 0.1],
      ],
      0.0018,
    );
    line(
      dark,
      [
        [ex - s * 0.019, ey + 0.026, 0.109],
        [ex, ey + 0.031 + 0.002 * index, 0.104],
        [ex + s * 0.021, ey + 0.027, 0.091],
      ],
      adult ? 0.0038 : 0.0028,
    );
  }
  oval(c, 0, 0.054, 0.109, 0.009, 0.015, 0.01);
  line(
    0x984e45,
    [
      [-0.02, 0.018, 0.101],
      [0, 0.014, 0.104],
      [0.02, 0.018 + 0.001 * index, 0.101],
    ],
    0.0025,
  );
  if (['part', 'twins', 'fringe', 'band', 'professor', 'chignon'].includes(style)) {
    const frame = style === 'chignon' || style === 'twins' ? 0x763c3c : ink;
    for (const s of [-1, 1]) {
      put(
        frame,
        new T.TorusGeometry(0.032, 0.0032, 6, 28)
          .scale(1.08, style === 'part' ? 0.74 : 0.9, 1)
          .translate(s * eyeX, eyeY, 0.119),
      );
      line(
        frame,
        [
          [s * (eyeX + 0.034), eyeY + 0.007, 0.119],
          [s * 0.102, eyeY + 0.009, 0.072],
          [s * 0.108, 0.074, 0.003],
        ],
        0.003,
      );
    }
    line(
      frame,
      [
        [-0.013, eyeY + 0.004, 0.119],
        [0, eyeY + 0.01, 0.12],
        [0.013, eyeY + 0.004, 0.119],
      ],
      0.0032,
    );
  }

  // A shaped hairline leaves the face clear while covering the nape and temples.
  const cap = new T.PlaneGeometry(1, 1, 40, 18);
  const p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = cap.attributes.uv.getX(i) * Math.PI * 2;
    const front = Math.sin(a);
    const reach = 2.48 - 1.24 * Math.max(0, front) ** 2 + 0.08 * Math.sin(3 * a + index);
    const b = (1 - cap.attributes.uv.getY(i)) * reach;
    p.setXYZ(
      i,
      -Math.cos(a) * Math.sin(b) * (w + 0.014),
      0.104 + Math.cos(b) * 0.131,
      front * Math.sin(b) * 0.134 - 0.009,
    );
  }
  cap.computeVertexNormals();
  put(dark, cap);
  for (const s of [-1, 1]) oval(dark, s * (w - 0.003), 0.116, 0.038, 0.014, 0.05, 0.022, -s * 0.18);
  if (['bob', 'band', 'pixie'].includes(style)) {
    const bottom = style === 'pixie' ? 0.032 : style === 'bob' ? -0.083 : -0.043;
    oval(dark, 0, 0.07, -0.062, 0.124, 0.166, 0.092);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        oval(
          j === 2 ? tint : dark,
          s * (w + 0.001 + j * 0.003),
          (0.155 + bottom) / 2,
          0.046 - j * 0.042,
          0.023,
          (0.205 - bottom) / 2,
          0.047,
          s * 0.05,
        );
    }
    if (style === 'band')
      line(
        0x536694,
        Array.from({ length: 15 }, (_, i) => [
          0.122 * Math.cos((i * Math.PI) / 14),
          0.098 + 0.144 * Math.sin((i * Math.PI) / 14),
          0.005,
        ]),
        0.009,
      );
  }
  if (style === 'pony' || style === 'twins' || style === 'braids') {
    for (const s of style === 'pony' ? [0] : [-1, 1]) {
      const x = s * 0.103,
        z = s ? -0.064 : -0.134,
        y = s ? 0.046 : 0.153;
      oval(style === 'pony' ? 0x8c2734 : 0x355389, x, y, z, 0.033, 0.026, 0.038);
      for (let i = 0; i < 2; i++)
        oval(
          style === 'pony' ? 0x9d3546 : 0x506fa7,
          x + (i - 0.5) * 0.05,
          y + 0.008,
          z - 0.021,
          0.033,
          0.014,
          0.02,
          (i - 0.5) * 0.85,
        );
      if (style === 'braids') {
        for (let i = 0; i < 8; i++)
          oval(
            i % 2 ? dark : tint,
            x + s * (0.011 + 0.005 * (i % 2)),
            y - i * 0.025,
            z - i * 0.005,
            0.023 - i * 0.001,
            0.022,
            0.023,
            s * (i % 2 ? -0.5 : 0.5),
          );
      } else {
        loft(dark, [
          [y - 0.24, 0.009, 0.008, x + s * 0.051, z - 0.094],
          [y - 0.195, 0.033, 0.038, x + s * 0.04, z - 0.074],
          [y - 0.1, 0.044, 0.055, x + s * 0.03, z - 0.082],
          [y - 0.012, 0.036, 0.046, x + s * 0.013, z - 0.034],
          [y + 0.02, 0.017, 0.027, x, z - 0.014],
        ]);
      }
    }
  }
  if (style === 'bun' || style === 'chignon') {
    oval(dark, 0, style === 'bun' ? 0.222 : 0.068, -0.119, 0.081, 0.073, 0.074);
    oval(tint, 0, style === 'bun' ? 0.24 : 0.084, -0.151, 0.064, 0.047, 0.051);
    if (style === 'bun') oval(0x943c40, 0, 0.201, -0.104, 0.073, 0.018, 0.06);
  }
  if (['crop', 'brush', 'wave'].includes(style)) {
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4,
        r = Math.sqrt(k / 13);
      oval(
        k % 4 ? tint : dark,
        0.084 * r * Math.cos(a),
        0.216 - 0.044 * r * r,
        0.01 + 0.085 * r * Math.sin(a),
        0.046,
        style === 'crop' ? 0.023 : style === 'wave' ? 0.046 : 0.056,
        0.047,
        style === 'brush' ? -0.32 : 0.1,
      );
    }
  }
  if (style !== 'crop' && style !== 'brush') {
    const fringe = ['bob', 'fringe', 'twins'].includes(style);
    const sweep = ['part', 'pony', 'lecturer', 'pixie'].includes(style) ? 1 : -1;
    for (let j = -3; j <= 3; j++) {
      const a = j / 3;
      oval(
        j === 1 ? tint : dark,
        a * 0.026,
        0.174 + (fringe ? 0.009 * Math.cos(j * 1.7) : 0.025 * a * sweep),
        0.095 - 0.035 * a * a,
        0.032,
        fringe ? 0.049 : 0.056,
        0.03,
        fringe ? 0.14 : sweep * (style === 'quiff' ? 1.07 : 0.71),
      );
    }
  }
  if (style === 'professor')
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++)
        oval(0x968986, s * 0.106, 0.119 + j * 0.006, 0.031 - j * 0.015, 0.01, 0.036, 0.011, -s * 0.14);
    }
  if (style === 'wave' || style === 'quiff') {
    for (let j = 0; j < 4; j++)
      oval(j === 1 ? tint : dark, -0.046 + 0.023 * j, 0.216 - j * 0.003, 0.062, 0.033, 0.054, 0.052, -0.88);
  }
  if (style === 'braids' || style === 'bob') {
    for (let k = 0; k < 2; k++)
      block(k === 0 ? gold : 0x962f35, -0.089, 0.13 + 0.011 * k, 0.089, 0.038, 0.006, 0.009, 0.42);
  }
  const model = finish();
  model.scale.set(1, adult ? 1.04 : [1, 0.95, 1.03, 0.98, 1.02, 0.96][index], 1);
  heads.set(style, model);
  return model.clone();
}

const uniforms = new WeakMap();
// The source GLBs have one skinned mesh. Weld UV splits for connectivity
// only, then exclude complete head/hair islands, keeping the shirt and collar.
function uniform(mesh) {
  const source = mesh.geometry;
  if (uniforms.has(source)) return uniforms.get(source);
  const { position } = source.attributes;
  const groups = Int32Array.from({ length: position.count }, (_, i) => i);
  const root = (i) => {
    while (groups[i] !== i) {
      groups[i] = groups[groups[i]];
      i = groups[i];
    }
    return i;
  };
  const weld = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
    if (weld.has(key)) groups[i] = weld.get(key);
    else weld.set(key, i);
  }
  const idx = source.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const first = root(idx[i]);
    groups[root(idx[i + 1])] = first;
    groups[root(idx[i + 2])] = first;
  }
  const head = mesh.skeleton.bones.findIndex((b) => b.name === 'head');
  const local = mesh.skeleton.boneInverses[head].clone().multiply(mesh.bindMatrix);
  const vertex = new T.Vector3();
  const omit = new Set();
  for (let i = 0; i < position.count; i++) {
    if (vertex.fromBufferAttribute(position, i).applyMatrix4(local).y > -0.008) omit.add(root(i));
  }
  const geo = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) geo.setAttribute(name, attr);
  geo.setIndex(
    new T.BufferAttribute(
      idx.filter((i) => !omit.has(root(i))),
      1,
    ),
  );
  uniforms.set(source, geo);
  return geo;
}

export function dressStudent(rig, kind, index, paint) {
  const style = profiles[kind][index];
  const face = portrait(style, index);
  rig.traverse((o) => {
    if (o.isSkinnedMesh) o.geometry = uniform(o);
  });
  if (paint) face.material = paint(kind, face.material.map, false);
  face.rotation.x = -0.083;
  rig.getObjectByName('head').add(face);
  const scale = [0.966, 1.03, 0.985, 1.045, 1.012, 0.95][index];
  rig.scale.set(scale * [1, 0.95, 1.04, 0.98, 1.06, 1][index], scale, scale);
  return scale;
}

const faculty = [
  { coat: 0x334561, shirt: 0xe9e8df, accent: 0x923b46, legs: 0x2e3542, height: 1.01 },
  { coat: 0x257169, shirt: 0xf9e7cf, accent: 0xc38e44, legs: 0x333542, height: 0.944 },
  { coat: 0x705244, shirt: 0xd6e6eb, accent: 0x22445f, legs: 0x343938, height: 1.048 },
  { coat: 0x873e50, shirt: 0xffeddf, accent: 0xefd897, legs: 0x403242, height: 0.97 },
];

export function classCast(wing, level, side) {
  const offset = level + (wing === 'east' ? 2 : 0) + (side > 0 ? 3 : 0);
  return {
    student: (kind, slot) => T.MathUtils.euclideanModulo(offset + slot, profiles[kind].length),
    teacher: T.MathUtils.euclideanModulo(
      level + 1 + (wing === 'east' ? 1 : 0) + (side > 0 ? 1 : 0),
      faculty.length,
    ),
  };
}

export function teacherModel(index, scene, contact) {
  const root = new T.Group(),
    torso = new T.Group();
  const { coat, shirt, accent, legs, height } = faculty[index],
    c = skin[index],
    skirt = index % 2 === 1;
  const { oval, block, loft, line, finish } = sculpt();
  root.scale.setScalar(height);
  for (const side of [-1, 1]) {
    const x = side * 0.103;
    oval(ink, x, 0.058, 0.035, 0.063, 0.054, 0.134);
    oval(ink, x, 0.029, 0.034, 0.066, 0.026, 0.138);
    loft(skirt ? c : legs, [
      [0.053, 0.049, 0.05, x],
      [0.12, 0.055, 0.06, x],
      [0.31, 0.068, 0.077, x, -0.013],
      [0.49, 0.063, 0.068, x],
      [0.71, 0.086, 0.092, x * 0.9],
      [0.91, 0.096, 0.107, x * 0.84],
    ]);
  }
  if (skirt)
    loft(legs, [
      [0.49, 0.214, 0.143],
      [0.54, 0.214, 0.143],
      [0.88, 0.19, 0.141],
      [1.01, 0.155, 0.104],
    ]);
  else oval(legs, 0, 0.906, 0, 0.184, 0.114, 0.122);
  loft(coat, [
    [0.84, 0.202, 0.137],
    [0.905, 0.204, 0.141],
    [1.055, 0.17, 0.117],
    [1.222, 0.198, 0.132],
    [1.34, 0.229, 0.125],
    [1.4, 0.197, 0.098],
    [1.44, 0.078, 0.072],
  ]);
  loft(c, [
    [1.38, 0.062, 0.058],
    [1.52, 0.05, 0.051],
  ]);
  loft(shirt, [
    [1.39, 0.081, 0.08],
    [1.45, 0.071, 0.068],
  ]);
  loft(shirt, [
    [1.124, 0.005, 0.02, 0, 0.119],
    [1.35, 0.088, 0.035, 0, 0.101],
    [1.418, 0.061, 0.037, 0, 0.066],
  ]);
  for (const s of [-1, 1]) {
    line(
      coat,
      [
        [0.113 * s, 1.391, 0.085],
        [0.085 * s, 1.31, 0.124],
        [0.009 * s, 1.13, 0.128],
      ],
      0.018,
    );
    block(shirt, 0.046 * s, 1.382, 0.122, 0.05, 0.073, 0.022, -s * 0.63);
    oval(coat, s * 0.198, 1.333, 0, 0.076, 0.086, 0.094);
  }
  if (skirt) {
    line(
      accent,
      [
        [-0.068, 1.396, 0.102],
        [0, 1.295, 0.149],
        [0.068, 1.396, 0.102],
      ],
      0.009,
    );
    oval(gold, 0, 1.296, 0.151, 0.016, 0.022, 0.011);
  } else {
    block(accent, 0, 1.354, 0.15, 0.036, 0.035, 0.023, Math.PI / 4);
    loft(
      accent,
      [
        [1.15, 0.005, 0.006, 0, 0.144],
        [1.18, 0.029, 0.009, 0, 0.151],
        [1.338, 0.015, 0.009, 0, 0.151],
      ],
      8,
    );
  }
  for (let i = 0; i < 3; i++) oval(gold, 0, 1.08 - i * 0.082, 0.123 + i * 0.009, 0.009, 0.009, 0.007);
  block(0xfaf0cf, 0.111, 1.255, 0.132, 0.077, 0.037, 0.008);
  block(accent, 0.111, 1.264, 0.138, 0.056, 0.006, 0.005);
  // One hand cradles a mark book at the waist.
  loft(coat, [
    [1.02, 0.057, 0.063, 0.239, 0.075],
    [1.15, 0.067, 0.068, 0.238, 0.025],
    [1.345, 0.075, 0.086, 0.198],
  ]);
  line(
    coat,
    [
      [0.239, 1.06, 0.075],
      [0.204, 1.061, 0.169],
      [0.132, 1.056, 0.221],
    ],
    0.05,
  );
  oval(shirt, 0.125, 1.055, 0.224, 0.034, 0.049, 0.05);
  block(0x422e24, 0.054, 1.126, 0.206, 0.243, 0.032, 0.185, -0.11);
  block(ivory, 0.054, 1.135, 0.208, 0.23, 0.023, 0.178, -0.11);
  oval(c, 0.08, 1.073, 0.244, 0.06, 0.035, 0.047, -0.14);
  for (let i = 0; i < 4; i++) oval(c, 0.026 + i * 0.021, 1.098, 0.296, 0.011, 0.024, 0.014, -0.24);
  oval(c, 0.121, 1.106, 0.276, 0.016, 0.036, 0.019, 0.12);
  torso.add(finish());
  const head = portrait(adultStyles[index], index, true);
  head.position.set(0, 1.492, 0.012);
  torso.add(head);
  const arm = new T.Group(),
    sleeve = sculpt();
  arm.position.set(-0.21, 1.34, 0);
  sleeve.loft(coat, [
    [-0.305, 0.06, 0.06, -0.052],
    [-0.16, 0.067, 0.068, -0.03],
    [0.015, 0.071, 0.08],
  ]);
  sleeve.oval(coat, -0.052, -0.29, 0, 0.065, 0.069, 0.066);
  arm.add(sleeve.finish());
  const elbow = new T.Group(),
    hand = sculpt();
  elbow.position.set(-0.052, -0.29, 0);
  hand.loft(coat, [
    [-0.246, 0.044, 0.049],
    [-0.18, 0.053, 0.056],
    [0, 0.06, 0.063],
  ]);
  hand.oval(shirt, 0, -0.247, 0, 0.046, 0.02, 0.051);
  hand.oval(c, 0, -0.301, 0, 0.034, 0.056, 0.033);
  for (let i = 0; i < 4; i++) hand.oval(c, -0.014, -0.31 - i * 0.013, 0.019, 0.026, 0.009, 0.021, 0.16);
  hand.oval(c, 0.029, -0.301, 0.02, 0.019, 0.041, 0.02, 0.28);
  hand.block(ivory, -0.008, -0.37, 0.019, 0.012, 0.099, 0.012, -0.18);
  elbow.add(hand.finish());
  arm.add(elbow);
  torso.add(arm);
  const shadow = contact.clone();
  shadow.position.y = 0.012;
  root.add(torso, shadow);
  scene.add(root);
  return {
    root,
    place(p, origin, ground, time, teaching) {
      root.visible = true;
      root.position.set(origin + p.x, ground, -p.y);
      root.rotation.y = Math.PI - p.heading;
      const t = time + index * 1.71;
      head.rotation.y = 0.29 * Math.sin(t * 0.81);
      head.rotation.x = teaching ? 0.056 * Math.cos(t * 1.8) : 0.19;
      const wave = teaching ? 0.5 + 0.5 * Math.sin(t * 1.24) : 0;
      arm.rotation.x = -0.12 - 0.46 * wave;
      arm.rotation.z = -0.1 - 0.25 * wave;
      elbow.rotation.x = -0.68 - 1.28 * wave;
      elbow.rotation.z = 0.28 - 0.53 * wave;
    },
  };
}
