// A short fictional shuttle on the part of the traced path beside the campus.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stops } from '../../../src/walk/tram.ts';

const colors = {
  ruby: 0xb42124,
  lower: 0x761d22,
  ivory: 0xffe6b1,
  roof: 0xe6d5af,
  steel: 0x778087,
  iron: 0x303237,
  glass: 0x254451,
  reflection: 0x577887,
  oak: 0x724836,
  gold: 0xf5b446,
  light: 0xffefae,
  green: 0x224f47,
};
const v = (x, y, z) => new T.Vector3(x, y, z);

function frame(a, b) {
  const back = a.clone().sub(b).normalize(),
    right = v(back.z, 0, -back.x).normalize();
  const up = back.clone().cross(right);
  return new T.Matrix4().makeBasis(right, up, back).setPosition(a.clone().lerp(b, 0.5));
}

// Batch the static track separately from the moving body, one draw per finish.
function assembly(parent, celFor) {
  const parts = new Map();
  function put(name, g) {
    if (!parts.has(name)) parts.set(name, []);
    parts.get(name).push(g);
  }
  function box(name, x, y, z, w, h, d, matrix) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z);
    if (matrix) g.applyMatrix4(matrix);
    put(name, g);
  }
  function finish() {
    for (const [name, list] of parts) {
      const m = celFor({ name: 'tram_' + name, color: new T.Color(colors[name]) }, 0);
      parent.add(new T.Mesh(mergeGeometries(list), m));
      for (const g of list) g.dispose();
    }
  }
  return { box, put, finish };
}

function badge(text, sub, w, h) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#173532';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#d7ab66';
  ctx.lineWidth = 5;
  ctx.strokeRect(7, 7, 754, 178);
  ctx.fillStyle = '#ffefd1';
  ctx.textAlign = 'center';
  ctx.font = 'bold 78px "Songti TC",serif';
  ctx.fillText(text, 384, 98, 700);
  ctx.font = 'bold 47px Georgia';
  ctx.fillText(sub, 384, 159, 710);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, geometry: new T.PlaneGeometry(w, h) };
}

function placard(parent, celFor, art, x, y, z, angle) {
  const m = celFor({ name: 'tram_sign', color: new T.Color(0xffffff), map: art.map }, 0);
  const board = new T.Mesh(art.geometry, m);
  board.position.set(x, y, z);
  board.rotation.y = angle;
  parent.add(board);
}

function carriage(celFor) {
  const car = new T.Group(),
    { box, put, finish } = assembly(car, celFor);
  box('iron', 0, 0.56, 0, 2.17, 0.41, 8.85);
  box('lower', 0, 0.86, 0, 2.47, 0.26, 9.22);
  box('ruby', 0, 1.35, 0, 2.54, 0.8, 9.25);
  box('ivory', 0, 1.76, 0, 2.58, 0.085, 9.29);
  box('gold', 0, 1.05, 0, 2.56, 0.046, 9.28);
  box('glass', 0, 2.31, 0, 2.45, 1.08, 9.08);
  box('ruby', 0, 2.96, 0, 2.55, 0.25, 9.24);
  box('roof', 0, 3.16, 0, 2.75, 0.18, 9.52);
  box('ivory', 0, 3.29, 0, 2.4, 0.12, 9.19);
  box('steel', 0, 3.4, 0, 1.58, 0.16, 5.45);
  for (let j = -6; j <= 6; j++) box('iron', 0, 3.49, j * 0.38, 1.25, 0.028, 0.12);
  for (const z of [-4.67, 4.67]) {
    box('iron', 0, 1.36, z, 0.6, 0.28, 0.04);
    box('gold', 0, 1.36, z * 1.006, 0.47, 0.062, 0.018);
  }
  const art = badge('山 頂 纜 車', 'THE PEAK TRAM', 2.56, 0.53),
    front = badge('山 頂 纜 車', 'PEAK TRAM', 1.53, 0.31);
  for (const s of [-1, 1]) {
    for (let j = -4; j <= 4; j++) box('ivory', s * 1.25, 2.31, j * 0.94, 0.085, 1.08, 0.08);
    for (let j = -4; j < 4; j++) {
      box('reflection', s * 1.229, 2.65, (j + 0.5) * 0.94, 0.022, 0.26, 0.85);
      box('oak', s * 1.254, 2.48, (j + 0.5) * 0.94, 0.055, 0.039, 0.89);
    }
    for (const z of [-4.18, 4.18]) {
      box('lower', s * 1.284, 1.88, z, 0.052, 1.98, 0.79);
      box('glass', s * 1.32, 2.26, z, 0.041, 0.9, 0.58);
      box('gold', s * 1.36, 1.64, z + 0.21, 0.047, 0.26, 0.04);
      box('iron', s * 1.28, 0.78, z, 0.33, 0.085, 0.88);
    }
    for (const z of [-3.16, 3.16])
      put(
        'iron',
        new T.CylinderGeometry(0.285, 0.285, 0.22, 16).rotateZ(Math.PI / 2).translate(s * 0.83, 0.43, z),
      );
    placard(car, celFor, art, s * 1.289, 1.395, 0, (s * Math.PI) / 2);
    box('reflection', 0, 2.66, s * 4.55, 2.34, 0.29, 0.028);
    for (const x of [-1.21, -0.41, 0.41, 1.21]) box('ivory', x, 2.31, s * 4.58, 0.07, 1.08, 0.088);
    box('iron', 0, 0.87, s * 4.72, 2.37, 0.175, 0.24);
    for (const x of [-0.86, 0.86]) {
      for (const [r, z, c] of [
        [0.158, 4.65, 'iron'],
        [0.12, 4.72, 'light'],
      ])
        put(c, new T.CylinderGeometry(r, r, 0.08, 20).rotateX(Math.PI / 2).translate(x, 1.37, s * z));
    }
    placard(car, celFor, front, 0, 2.86, s * 4.66, s === 1 ? 0 : Math.PI);
  }
  finish();
  return car;
}

export function peakTram(site, celFor, points, setEye, canvas) {
  const line = points.map(([x, y, z]) => v(x, y, z + 140));
  const distances = [0];
  const { box, finish } = assembly(site, celFor);
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      length = b.distanceTo(a),
      m = frame(a, b);
    distances.push(distances[i - 1] + length);
    for (const x of [-0.83, 0.83]) box('steel', x, 0.141, 0, 0.097, 0.109, length + 0.012, m);
    box('iron', 0, 0.08, 0, 0.058, 0.055, length + 0.012, m);
    for (const k of [-1, 0, 1]) box('oak', 0, 0.042, (k * length) / 3, 2.32, 0.085, 0.19, m);
  }
  function at(d) {
    const i = distances.findIndex((s) => s >= d);
    return line[i - 1].clone().lerp(line[i], (d - distances[i - 1]) / (distances[i] - distances[i - 1]));
  }
  const platforms = stops.map((stop, j) => {
    const delta = (p) => Math.hypot(stop.X - p.x, 140 - stop.Y - p.z);
    const i = line.reduce((best, p, k) => (delta(p) < delta(line[best]) ? k : best), 0);
    const m = frame(line[i - 1], line[i + 1]);
    const post = new T.Group();
    post.applyMatrix4(m);
    site.add(post);
    const z = j === 0 ? -3.4 : 3.4;
    box('green', 1.79, 1.24, z, 0.095, 2.79, 0.095, m);
    box('gold', 1.79, 2.68, z, 0.15, 0.115, 0.15, m);
    const board = badge(stop.zh, stop.en.toUpperCase(), 2.04, 0.59);
    placard(post, celFor, board, 1.86, 2.25, z, Math.PI / 2);
    box('green', 1.79, 2.25, z, 0.094, 0.64, 2.11, m);
    box('gold', 1.78, 0.032, 0, 0.079, 0.06, 9.3, m);
    return distances[i];
  });
  finish();
  const car = carriage(celFor);
  site.add(car);
  let lastPosition;
  return (position, destination, view) => {
    if (position === lastPosition && !view) return;
    lastPosition = position;
    const d = T.MathUtils.lerp(platforms[0], platforms[1], position);
    const m = frame(at(d - 3.16), at(d + 3.16));
    car.position.setFromMatrixPosition(m);
    car.quaternion.setFromRotationMatrix(m);
    if (!view) return;
    const sign = destination === 1 ? -1 : 1;
    const local = (x, y, z) =>
      v(x, y, z * sign)
        .applyMatrix4(m)
        .toArray();
    if (view === 'front')
      setEye(
        local(0, 2.4, 4.83),
        at(d - sign * 15)
          .add(v(0, 1.6, 0))
          .toArray(),
        68,
      );
    else if (canvas.width < canvas.height) setEye(local(2.7, 6.2, -12), local(0, 1.55, 0.08), 73);
    else setEye(local(4.35, 5.6, -10.7), local(0, 1.45, 1.4), 54);
  };
}
