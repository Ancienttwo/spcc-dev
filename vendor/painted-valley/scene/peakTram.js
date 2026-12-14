import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sections } from '../../../src/walk/streets.ts';
import { stops } from '../../../src/walk/tram.ts';

const colors = {
  paving: 0xb7afa1,
  granite: 0xaca699,
  sand: 0xe4cf96,
  asphalt: 0x545660,
  ruby: 0xc11e26,
  lower: 0x761d22,
  ivory: 0xffe6b1,
  roof: 0xbcc2c0,
  steel: 0x778087,
  iron: 0x303237,
  oak: 0x894e2d,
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

// Both saloons face uphill (+Z). Only the driving ends are mirrored.
function carriage(celFor, end) {
  const car = new T.Group(),
    { box, put, finish } = assembly(car, celFor);
  box('iron', 0, 0.54, 0, 2.18, 0.36, 9.8);
  box('lower', 0, 0.8, 0, 2.53, 0.23, 10);
  box('steel', 0, 0.929, 0, 2.4, 0.04, 9.96);
  for (let i = -6; i <= 6; i++) box('iron', i * 0.052, 0.954, 0, 0.021, 0.01, 9.9);
  box('roof', 0, 3.32, 0, 1.35, 0.11, 10);
  for (const s of [-1, 1]) {
    for (const z of [-3.45, 3.45]) {
      put('iron', new T.CylinderGeometry(0.31, 0.31, 0.18, 20).rotateZ(Math.PI / 2).translate(s * 0.76, 0.5, z));
      box('iron', s * 1.05, 0.47, z, 0.2, 0.29, 1.28);
    }
    box('ruby', s * 1.238, 1.32, 0, 0.096, 0.83, 9.95);
    box('ruby', s * 1.237, 3.02, 0, 0.1, 0.22, 9.95);
    box('steel', s * 1.26, 1.76, 0, 0.094, 0.056, 9.95);
    box('roof', s * 1.226, 3.15, 0, 0.22, 0.086, 10.04);
    box('light', s * 0.62, 3.24, 0, 0.055, 0.042, 9.5);
    const slope = new T.Matrix4().makeRotationZ(-s * 0.26).setPosition(s * 0.948, 3.235, 0);
    for (let j = -4; j <= 4; j++) box('roof', 0, 0, j * 1.08, 0.63, 0.08, 0.09, slope);
    for (const z of [-4.67, 4.67]) box('roof', 0, 0, z, 0.63, 0.08, 0.65, slope);
    for (let i = -2; i <= 2; i++) {
      const z = i * 1.32;
      for (const y of [1.04, 1.61]) box('gold', s * 1.292, y, z, 0.014, 0.016, 1.21);
      for (const edge of [-1, 1]) {
        box('gold', s * 1.292, 1.325, z + edge * 0.603, 0.014, 0.58, 0.016);
        box('steel', s * 1.275, 2.34, z + edge * 0.609, 0.046, 1.14, 0.03);
      }
      box('steel', s * 1.27, 2.86, z, 0.04, 0.052, 1.23);
      box('steel', s * 1.235, 2.58, z, 0.047, 0.03, 1.27);
    }
    for (let j = 0; j <= 5; j++) box('ruby', s * 1.231, 2.35, (j - 2.5) * 1.32, 0.105, 1.23, 0.078);
    for (const [r, x, c] of [
      [0.223, 1.308, 'gold'],
      [0.189, 1.323, 'lower'],
    ])
      put(c, new T.CylinderGeometry(r, r, 0.022, 24).rotateZ(Math.PI / 2).translate(s * x, 1.325, 0));
    for (const j of [-1, 0, 1]) box('gold', s * 1.34, 1.325, j * 0.069, 0.016, 0.24 - Math.abs(j) * 0.09, 0.03);
    for (const z of [-4.08, 4.08]) {
      for (const dz of [-0.68, -0.33, 0, 0.33, 0.68]) box('lower', s * 1.28, 1.91, z + dz, 0.088, 2.05, 0.065);
      box('iron', s * 1.27, 0.81, z, 0.27, 0.066, 1.42);
      box('gold', s * 1.13, 1.91, z + 0.68, 0.044, 1.95, 0.045);
    }
    for (const z of [-4.89, 4.89]) box('ruby', s * 1.22, 2.33, z, 0.15, 1.32, 0.22);
    for (let j = -3; j <= 3; j++) {
      const z = j * 0.91;
      box('iron', s * 0.78, 1.135, z, 0.12, 0.4, 0.41);
      for (let k = 0; k < 5; k++) {
        box('oak', s * 0.78, 1.34, z + k * 0.09 - 0.19, 0.827, 0.065, 0.081);
        box('oak', s * 0.78, 1.44 + k * 0.093, z - 0.24 - k * 0.013, 0.827, 0.083, 0.056);
      }
      for (const x of [0.397, 1.166]) box('steel', s * x, 1.6, z - 0.29, 0.036, 0.63, 0.039);
      box('gold', s * 0.78, 1.907, z - 0.29, 0.84, 0.038, 0.04);
    }
  }
  const nose = (c, x, y, z, w, h, d) => box(c, x, y, end * z, w, h, d);
  nose('ruby', 0, 1.326, 5, 2.36, 0.86, 0.12);
  nose('ruby', 0, 3.016, 5, 2.39, 0.23, 0.12);
  nose('steel', 0, 0.89, 5.11, 2.48, 0.138, 0.16);
  nose('iron', 0, 1.74, 4.85, 2.23, 0.08, 0.36);
  for (const s of [-1, 1]) {
    nose('lower', s * 0.835, 2.34, 5, 0.067, 1.2, 0.089);
    nose('iron', s * 0.81, 0.68, 5.125, 0.29, 0.22, 0.24);
    for (const [r, x, c] of [
      [0.168, 0, 'steel'],
      [0.121, 0, 'light'],
      [0.053, 0.71, 'light'],
      [0.045, 0.87, 'green'],
    ]) {
      if (x === 0 && s === -1) continue;
      put(
        c,
        new T.CylinderGeometry(r, r, 0.079, 24)
          .rotateX(Math.PI / 2)
          .translate(s * x, 1.35, end * (c === 'steel' ? 5.09 : 5.14)),
      );
    }
  }
  put('iron', new T.BoxGeometry(0.027, 0.92, 0.031).rotateZ(0.66).translate(0.11, 2.11, end * 5.08));
  for (let j = 0; j < 5; j++)
    nose('iron', 0, 1.97, -5.02 - j * 0.065, 2.23 - (j % 2) * 0.12, 2.29 - (j % 2) * 0.11, 0.07);
  finish();
  return car;
}

// Local -Z points along the pavement. Keep posts vertical on the steep flights.
function streets(site, celFor, { box, put }) {
  for (const { a, b, dx, dy, width, length, steps, name, index, station } of sections) {
    const m = new T.Matrix4()
      .makeBasis(v(dy, 0, dx), v(0, 1, 0), v(-dx, 0, dy))
      .setPosition(a.x, a.h, 140 - a.y);
    const slope = (b.h - a.h) / length;
    const edge = width / 2 - 0.08;
    const road = name === 'Kennedy Road' && a.x >= 20;
    const junction = a.x === 4 && a.y === 86;
    function beam(color, x, y, start, end, w, h) {
      const mid = (start + end) / 2;
      const g = new T.BoxGeometry(w, h, (end - start) * Math.hypot(1, slope))
        .rotateX(Math.atan(slope))
        .translate(x, y + slope * mid, -mid);
      put(color, g.applyMatrix4(m));
    }
    const count = steps || Math.ceil(length / 1.2),
      tread = length / count;
    for (let k = 0; k < count; k++) {
      const d = (k + 0.5) * tread,
        top = slope * d;
      if (steps) {
        box(k % 2 ? 'granite' : 'paving', 0, top - 0.19, -d, width, 0.38, tread + 0.004, m);
        box('sand', 0, top + 0.007, -d - tread * 0.5 + 0.038, width - 0.1, 0.014, 0.056, m);
      } else {
        beam(k % 2 ? 'granite' : 'paving', 0, -0.184, k * tread, (k + 1) * tread - 0.005, width, 0.36);
      }
    }
    // Small landings close the outside wedges at bends and the fork.
    if (station) {
      const begin = index === 0;
      const end = begin ? 0 : -length;
      const outward = begin ? 1 : -1;
      box('granite', 0, -0.192, end + outward * 0.85, width, 0.372, 1.7, m);
      box('green', 0, 0.94, end + outward * 1.62, width, 0.081, 0.084, m);
      for (const side of [-1, 1]) {
        box('green', side * edge, 0.45, end + outward * 1.62, 0.093, 1.12, 0.094, m);
        box('gold', side * edge, -0.002, end, 0.115, 0.019, 3.35, m);
      }
    } else if (index || name === 'Kennedy Road') {
      const landing = new T.CylinderGeometry(width / 2, width / 2, 0.33, 16);
      landing.scale(1, 1, junction ? 0.44 : 0.15);
      put('granite', landing.translate(0, -0.19, 0).applyMatrix4(m));
    }
    if (road) {
      beam('asphalt', width / 2 + 3.2, -0.24, 0, length, 6.4, 0.32);
      for (const x of [width / 2 + 0.16, width / 2 + 0.32]) beam('gold', x, -0.068, 0, length, 0.075, 0.012);
      for (let d = 0; d < length - 2; d += 4) beam('ivory', width / 2 + 3.2, -0.064, d, d + 1.9, 0.103, 0.012);
    }
    for (const side of [-1, 1]) {
      const x = side * edge;
      const start = junction ? 2.5 : 0,
        finish = b.x === 4 ? length - 1.7 : length;
      const gate = name === 'Tramway Path' && (a.x === -41 || b.x === -41);
      const lo = gate && side === 1 && a.x === -41 ? 2.3 : start;
      const hi = gate && side === 1 && b.x === -41 ? length - 2.3 : finish;
      if ((road || station) && side === -1) continue;
      const spans = Math.ceil((hi - lo) / 1.55);
      for (let k = 0; k <= spans; k++) {
        const d = lo + ((hi - lo) * k) / spans;
        box('green', x, 0.44 + slope * d, -d, 0.064, 1.2, 0.064, m);
        box('steel', x, 0.09 + slope * d, -d, 0.114, 0.21, 0.114, m);
      }
      for (const y of [0.33, 0.64, 1.04]) beam('green', x, y, lo, hi, 0.065, 0.065);
      beam('steel', x, -0.12, lo, hi, 0.16, 0.28);
    }
    if (a.x !== -4 && a.x !== 4 && a.x !== -6) {
      box('steel', 0, -3.78, -0.22, 0.51, 7.2, 0.5, m);
      box('steel', 0, -0.44, -0.22, width - 0.13, 0.25, 0.52, m);
    }
    if (index % 3 === 2 && !station) {
      box('green', edge, 1.65, -0.12, 0.106, 3.4, 0.106, m);
      box('green', edge - 0.32, 3.32, -0.12, 0.76, 0.1, 0.13, m);
      box('iron', edge - 0.66, 3.25, -0.12, 0.43, 0.11, 0.32, m);
      box('light', edge - 0.66, 3.168, -0.12, 0.37, 0.064, 0.27, m);
    }
    function sign(zh, en, d, side, facing) {
      const post = new T.Group();
      post.applyMatrix4(m);
      site.add(post);
      const x = side * edge,
        y = slope * d;
      box('green', x, y + 1.43, -d, 0.089, 2.92, 0.089, m);
      const centre = side * (edge - 0.7);
      box('green', centre, y + 2.63, -d, 1.83, 0.57, 0.088, m);
      placard(
        post,
        celFor,
        badge(zh, en, 1.78, 0.53),
        centre,
        y + 2.63,
        -d + facing * 0.053,
        facing === 1 ? 0 : Math.PI,
      );
      if (station)
        placard(
          post,
          celFor,
          badge('纜車徑', 'TRAMWAY PATH', 1.78, 0.53),
          centre,
          y + 2.63,
          -d - facing * 0.053,
          facing === 1 ? Math.PI : 0,
        );
    }
    if (name === 'Tramway Path') {
      if (station) sign('麥當勞道站', 'MACDONNELL ROAD', -0.93, 1, -1);
      if (b.x === -41) sign('↑ 麥當勞道站', 'MACDONNELL ROAD', length - 5, 1, -1);
      if (a.x === -41) sign('↑ 纜車徑', 'TRAMWAY PATH', 5, 1, 1);
      if (a.x === -14) sign('↑ 堅尼地道站', 'KENNEDY ROAD', length - 1, 1, 1);
      if (a.x === -4) sign('香港公園 ↗', 'HONG KONG PARK', length - 2, 1, 1);
    } else if (name === 'Kennedy Road station') {
      if (index === 0) sign('↑ 堅尼地道站', 'KENNEDY ROAD', 4, -1, 1);
      else if (station) sign('堅尼地道站', 'KENNEDY ROAD', length + 0.94, 1, 1);
    } else if (a.x === 20 || a.x === 100) {
      sign('堅尼地道', 'KENNEDY ROAD', 8, 1, -1);
      sign('香港公園 →', 'HONG KONG PARK', 3, 1, 1);
    }
  }
}

export function peakTram(site, celFor, { points, platforms, offset }, setEye, canvas) {
  const line = points.map(([x, y, z]) => v(x, y, z + 140));
  const distances = [0];
  for (let i = 1; i < line.length; i++) distances.push(distances[i - 1] + line[i].distanceTo(line[i - 1]));
  const stations = platforms.map((i) => distances[i]);
  const sum = stations[0] + stations.at(-1);
  const infrastructure = assembly(site, celFor);
  streets(site, celFor, infrastructure);
  const { box, finish } = infrastructure;
  const lanes = [1, -1].map((side) =>
    line.map((p, i) => {
      const dir = (line[i - 1] ?? p).clone().sub(line[i + 1] ?? p);
      return p.clone().addScaledVector(v(dir.z, 0, -dir.x).normalize(), side * offset[i]);
    }),
  );
  for (const [lane, path] of lanes.entries()) {
    for (let i = 1; i < path.length; i++) {
      if (lane && !offset[i - 1] && !offset[i]) continue;
      const a = path[i - 1],
        b = path[i],
        length = a.distanceTo(b),
        m = frame(a, b);
      for (const x of [-0.76, 0.76]) box('steel', x, 0.14, 0, 0.091, 0.11, length + 0.035, m);
      box('iron', 0, 0.119, 0, 0.061, 0.06, length + 0.01, m);
      if (!lane || offset[i] > 1.16) {
        for (const k of [-1, 0, 1]) box('oak', 0, 0.041, (k * length) / 3, 2.27, 0.082, 0.18, m);
      }
    }
  }
  function at(d, lane = 0) {
    const i = distances.findIndex((s) => s >= d);
    const path = lanes[lane];
    return path[i - 1].clone().lerp(path[i], (d - distances[i - 1]) / (distances[i] - distances[i - 1]));
  }
  for (const [j, d] of stations.entries()) {
    const station = stops[j],
      m = frame(at(d - 6), at(d + 6));
    const shelter = new T.Group();
    shelter.applyMatrix4(m);
    site.add(shelter);
    const terminal = j === 0 || j === stations.length - 1;
    const length = terminal ? 23 : 13;
    box('green', -2.93, 3.96, 0, 3.11, 0.19, length, m);
    box('ivory', -2.93, 3.83, 0, 3.08, 0.082, length, m);
    for (let k = -11; k <= 11; k++) {
      box('roof', -2.94, 0.39, k, 2.97, 0.87, 0.998, m);
      box('gold', -1.6, 0.837, k, 0.099, 0.022, 0.998, m);
      if (k % 3 === 0) {
        box('steel', -3.7, -3.07, k, 0.36, 6.2, 0.36, m);
        box('steel', -2.94, -0.19, k, 2.86, 0.32, 0.34, m);
      }
      if (k % 3 === 0 && Math.abs(k) <= length / 2) {
        box('green', -4.22, 2.31, k, 0.102, 3.1, 0.102, m);
        box('green', -3.04, 3.73, k, 2.64, 0.112, 0.11, m);
      }
    }
    for (const z of [-11, -9, 9, 11]) box('green', -4.22, 1.28, z, 0.08, 0.96, 0.08, m);
    box('green', -4.22, 1.73, 0, 0.091, 0.09, 22, m);
    for (const z of [-4, 4]) {
      box('oak', -3.71, 1.3, z, 0.57, 0.1, 2.51, m);
      box('oak', -3.96, 1.61, z, 0.083, 0.64, 2.51, m);
      for (const dz of [-1, 1]) box('iron', -3.71, 1.05, z + dz, 0.053, 0.46, 0.084, m);
    }
    // Signs perpendicular to the track are readable from both approaching cabs.
    const board = badge(station.zh, station.en.toUpperCase(), 2.61, 0.78);
    for (const side of [-1, 1]) {
      const z = side * 9.78;
      for (const x of [-4.2, -1.83]) box('green', x, 1.91, z, 0.081, 2.38, 0.081, m);
      box('green', -3.02, 2.78, z, 2.7, 0.88, 0.104, m);
      placard(shelter, celFor, board, -3.02, 2.78, z + side * 0.061, side > 0 ? 0 : Math.PI);
    }
    if (terminal) {
      box('green', 0.15, 5.14, 0, 11, 0.28, 26, m);
      box('ivory', 0.15, 4.96, 0, 10.95, 0.075, 26, m);
      for (const z of [-11, -5, 1, 7, 12]) {
        box('green', 0.15, 4.8, z, 10.95, 0.24, 0.22, m);
        box('light', 0, 4.65, z, 2.5, 0.05, 0.13, m);
        for (const side of [-1, 1]) {
          box('ivory', side * 5, -0.52, z, 0.5, 10.74, 0.5, m);
          box('green', side * 5, 4.44, z, 0.72, 0.42, 0.72, m);
        }
      }
    }
    box('green', -3.89, 2.68, 0, 0.13, 0.9, 3.62, m);
    placard(
      shelter,
      celFor,
      badge(station.zh, station.en.toUpperCase(), 3.56, 0.86),
      -3.81,
      2.68,
      0,
      Math.PI / 2,
    );
  }
  finish();
  const cars = [carriage(celFor, 1), carriage(celFor, -1)];
  const trains = [cars, cars.map((c) => c.clone())];
  site.add(...trains.flat());
  let last;
  return ({ from, to, progress, view }) => {
    const d = T.MathUtils.lerp(stations[from], stations[to], progress);
    if (d === last && !view) return;
    last = d;
    const sign = to > from ? -1 : 1;
    let lead;
    for (const [lane, pair] of trains.entries()) {
      for (const [j, car] of pair.entries()) {
        const end = j === 0 ? 1 : -1;
        const centre = (lane ? sum - d : d) - end * 5.24;
        const m = frame(at(centre - 3.45, lane), at(centre + 3.45, lane));
        car.position.setFromMatrixPosition(m);
        car.quaternion.setFromRotationMatrix(m);
        if (!lane && sign === end) lead = m;
      }
    }
    if (!view) return;
    const mobile = canvas.width < canvas.height;
    const local = (x, y, z) =>
      v(x, y, z * sign)
        .applyMatrix4(lead)
        .toArray();
    if (view === 'front') setEye(local(0, 2.44, 5.37), local(0, 1.67, 15), mobile ? 83 : 67);
    else if (view === 'inside') setEye(local(0, 2.43, -3.52), local(0.29, 2.04, 2), mobile ? 89 : 69);
    else {
      const approach = 1 - T.MathUtils.smoothstep(Math.abs(stations[to] - d), 0, 18);
      const x = mobile ? 2.5 : 3.35 + 0.75 * approach;
      setEye(
        local(x, 4.32 - 0.56 * approach, 10.92 + (mobile ? 2.6 * approach : 0)),
        local((mobile ? -1.32 : -0.82) * approach, 1.63, 1.92),
        mobile ? 83 : 52,
      );
    }
  };
}
