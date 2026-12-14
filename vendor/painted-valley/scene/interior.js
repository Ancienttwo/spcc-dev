// Imagined pre-rebuild main block. Plan coordinates are metres, looking down -Z on entry.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plans, HALF_HALL, HALF_WIDTH, LENGTH, DOOR } from '../../../src/walk/interior.ts';
import { furnish } from './schoolFurniture.js';

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function sign(title, sub, bg = '#15483d', fg = '#ffebbc') {
  return painted(768, 216, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.lineWidth = 3;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.textAlign = 'center';
    c.fillStyle = fg;
    c.font = 'bold 82px "Songti TC",serif';
    c.fillText(title, w / 2, 111, w - 60);
    c.font = '500 44px Georgia,serif';
    c.fillText(sub, w / 2, 177, w - 58);
  });
}

function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function paving(wood) {
  const rand = seeded(wood ? 19 : 67);
  const map = painted(512, 512, (c, w, h) => {
    c.fillStyle = wood ? '#815332' : '#978774';
    c.fillRect(0, 0, w, h);
    const rows = wood ? 12 : 4;
    for (let i = 0; i < rows; i++)
      for (let j = -1; j < 4; j++) {
        const x = wood ? j * 256 + (i % 3) * 85 : j * 128;
        const n = (i * 13 + j * 23 + 30) % 15;
        c.fillStyle = wood ? `rgb(${184 + n} ${124 + n} ${73 + n})` : `rgb(${208 + n} ${194 + n} ${166 + n})`;
        c.fillRect(x, (i * h) / rows, wood ? 254 : 126, h / rows - 1.5);
      }
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = i % 2 ? '#50250812' : '#fffcdd26';
      c.fillRect(rand() * w, rand() * h, wood ? rand() * 45 : 2, wood ? 0.7 : 2);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Warm patches of window light on the boards, split by the sash bars.
function daylight() {
  return painted(512, 384, (c, w, h) => {
    c.filter = 'blur(5px)';
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#ffeaad09');
    g.addColorStop(1, '#fff5c581');
    c.fillStyle = g;
    c.transform(1, -0.18, 0, 1, 0, 92);
    for (let x = 0; x < 3; x++) for (let y = 0; y < 4; y++) c.fillRect(166 * x, 72 * y, 151, 65);
  });
}

function build(plan) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xcbe5ef);
  scene.fog = new T.FogExp2(0xfff2de, 0.029);
  scene.add(new T.HemisphereLight(0xfff7ee, 0xeac69e, 1.93));
  const sun = new T.DirectionalLight(0xffedc3, 1.36);
  sun.position.set(-5, 7, 3);
  scene.add(sun);
  const green = plan.floor === 3 ? 0x38665b : 0x435f77;
  const ivory = 0xf7e8c7,
    oak = 0x824929,
    trim = 0x573421,
    brass = 0xd89c47;
  const parts = [];
  function solid(g, color, x, y, z, turn = 0) {
    g.rotateY(turn);
    g.translate(x, z, -y);
    const tint = new T.Color(color);
    const pos = g.attributes.position;
    const rgb = [];
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i),
        v = pos.getZ(i);
      const light = (0.77 + 0.25 * Math.max(0, Math.min(1, h / 0.99))) * (0.94 + 0.06 * Math.cos(v * 1.4));
      rgb.push(tint.r * light, tint.g * light, tint.b * light);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const box = (x, y, z, w, d, h, color, turn) => solid(new T.BoxGeometry(w, h, d), color, x, y, z, turn);
  const round = (x, y, z, r, h, color, bottom = r) =>
    solid(new T.CylinderGeometry(r, bottom, h, 12), color, x, y, z);
  function picture(map, x, y, z, w, h, turn = 0) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    o.position.set(x, z, -y);
    o.rotation.y = turn;
    scene.add(o);
    return o;
  }
  const wood = paving(true),
    tile = paving(false);
  function floor(x, y, w, d, texture) {
    const geo = new T.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 2, (uv.getY(i) * d) / 2);
    const o = new T.Mesh(geo, new T.MeshLambertMaterial({ map: texture }));
    o.position.set(x, 0, -y);
    scene.add(o);
  }
  const ao = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 5, 64, 64, 64);
    g.addColorStop(0, '#32160199');
    g.addColorStop(0.7, '#32160155');
    g.addColorStop(1, '#32160100');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shade = new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false });
  function shadow(x, y, w, d) {
    const o = new T.Mesh(new T.PlaneGeometry(w, d), shade);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, 0.008, -y);
    scene.add(o);
  }
  const W = HALF_WIDTH,
    A = HALF_HALL,
    L = LENGTH,
    H = 3.85;
  floor(0, L / 2, 2 * A, L, tile);
  box(0, L / 2, H, 2 * W, L, 0.1, 0xfff1cc);
  function wall(x, y, w, d) {
    box(x, y, H / 2, w, d, H, ivory);
    box(x, y, 0.53, w + 0.026, d + 0.026, 1.06, green);
    for (const h of [0.09, 1.07, 3.62])
      box(x, y, h, w + 0.074, d + 0.074, h === 0.09 ? 0.18 : 0.08, h === 1.07 ? oak : trim);
  }
  for (const b of plan.walls) wall(b.x, b.y, b.w, b.d);
  const sunPatch = new T.MeshBasicMaterial({ map: daylight(), transparent: true, depthWrite: false });
  const sky = 0xbad8ec;
  const random = seeded(1998);

  for (const side of [-1, 1]) {
    floor((side * (W + A)) / 2, L / 2, W - A, L, wood);
    box(side * W, L / 2, 0.47, 0.19, L, 0.94, green);
    box(side * W, L / 2, 3.58, 0.19, L, 0.61, ivory);
    for (let y = 0; y <= L; y += 3) box(side * W, y, 2.1, 0.19, 0.56, 2.4, ivory);
    for (let j = -7; j < 15; j++) {
      const h = 2 + random() * 9;
      const bx = side * (W + 13 + random() * 7),
        by = j * 3;
      box(bx, by, h / 2 - 4, 3, 2.75, h + 8, j % 2 ? 0xc0c8c6 : 0xe8d7be);
      for (let k = -3; k < h - 0.55; k += 1.2)
        for (const dy of [-0.74, 0, 0.74]) box(bx - side * 1.51, by + dy, k, 0.05, 0.48, 0.69, sky);
    }
    for (let j = -3; j < 9; j++) {
      const bx = side * (W + 3 + random() * 4),
        by = j * 3.3;
      const top = plan.floor === 3 ? -0.28 + random() * 2 : 1.28 + random() * 2;
      round(bx, by, top - 3, 0.18, 6, trim);
      for (let k = 0; k < 17; k++) {
        const geo = new T.IcosahedronGeometry(1, 0).scale(1.48, 1.26, 1.42);
        solid(
          geo,
          [0x487666, 0x638c58, 0x799658, 0x8aa15d][k % 4],
          bx + random() * 2 - 1,
          by + random() * 3 - 1.5,
          top + random() * 1.5 - 1,
          k,
        );
      }
    }
    for (const x of [1.65, 1.78]) box(x * side, L / 2, 0.003, x === 1.65 ? 0.075 : 0.032, L, 0.005, green);
    for (let y = 1.5; y < L; y += 3) {
      const x = side * (W - 0.15);
      const patch = new T.Mesh(new T.PlaneGeometry(4.8, 3.3), sunPatch);
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = side < 0 ? Math.PI : 0;
      patch.position.set(x - side * 2.4, 0.005, -y);
      scene.add(patch);
      for (const dy of [-1.22, -0.61, 0, 0.61, 1.22])
        box(x - side * 0.045, y + dy, 2.14, 0.12, 0.055, 2.4, ivory);
      for (const h of [1, 1.75, 2.5, 3.3]) box(x - side * 0.045, y, h, 0.13, 2.5, 0.06, ivory);
      box(x - side * 0.08, y, 0.96, 0.31, 2.62, 0.1, oak);
    }
  }
  for (const end of [0, L]) {
    wall(0, end, 2 * W, 0.16);
    const f = end ? 1 : -1,
      rot = end ? 0 : Math.PI;
    for (const side of [-1, 1]) {
      const x = side * 0.56;
      box(x, end - f * 0.16, 1.34, 1.1, 0.14, 2.68, trim);
      box(x, end - f * 0.24, 1.81, 0.91, 0.05, 1.42, 0x8aa69c);
      box(x, end - f * 0.24, 0.58, 0.86, 0.05, 0.72, oak);
      for (const dx of [-0.15, 0.15]) box(x + dx, end - f * 0.28, 1.81, 0.03, 0.05, 1.42, trim);
      box(x, end - f * 0.28, 1.81, 0.94, 0.05, 0.04, trim);
      box(side * 0.16, end - f * 0.325, 1.08, 0.045, 0.09, 0.39, brass);
      box(side * 1.19, end - f * 0.16, 1.44, 0.14, 0.3, 2.88, oak);
    }
    box(0, end - f * 0.16, 2.92, 2.78, 0.29, 0.57, trim);
    const label = end
      ? plan.floor === 3
        ? ['樓梯　↓  2/F', 'STAIRS  •  COURTYARD']
        : ['樓梯　↑  3/F', 'STAIRS  •  MAIN ENTRANCE']
      : plan.floor === 3
        ? ['正　門', 'MACDONNELL ROAD']
        : ['庭　院', 'COURTYARD'];
    picture(sign(...label), 0, end - f * 0.318, 2.92, 2.02, 0.5, rot);
  }
  for (let y = 0; y <= L; y += 3) {
    box(0, y, 3.66, 2 * A + 0.25, 0.24, 0.27, ivory);
  }
  for (const { x, y, w, d } of plan.columns) {
    box(x, y, 1.83, 0.29, 0.35, 3.66, ivory);
    for (const h of [0.14, 3.38, 3.52]) box(x, y, h, w, d, 0.16, h < 1 ? trim : ivory);
  }
  for (let y = 1.5; y < L; y += 3) {
    round(0, y, 3.59, 0.021, 0.45, trim);
    round(0, y, 3.39, 0.13, 0.09, brass);
    round(0, y, 3.23, 0.14, 0.26, 0xfff8c3, 0.18);
    round(0, y, 3.09, 0.18, 0.035, brass);
    for (const x of [-7.9, -4.9, 4.9, 7.9]) {
      box(x, y, 3.64, 1.62, 0.32, 0.11, 0x9a8569);
      box(x, y, 3.56, 1.5, 0.25, 0.07, 0xfff9cb);
    }
  }
  for (const r of plan.rooms) {
    const x = r.side * A,
      y = r.center;
    box(x, y, 3.24, 0.19, DOOR, 1.22, ivory);
    for (const dy of [-1, 1]) box(x, y + (dy * DOOR) / 2, 1.33, 0.3, 0.13, 2.66, trim);
    box(x, y, 2.65, 0.32, DOOR + 0.18, 0.14, oak);
    const plaque = sign(r.zh, r.en.toUpperCase());
    for (const k of [-1, 1]) {
      if (k === r.side) picture(plaque, x + k * 0.124, y, 3.05, 1.87, 0.51, (k * Math.PI) / 2);
      else
        for (let j = -2; j <= 2; j++) {
          box(x, y + j * 0.434, 3.12, 0.23, 0.412, 0.64, 0x75948f);
          box(x, y + j * 0.434, 3.12, 0.25, 0.036, 0.64, oak);
        }
      const boardY = y + k * 2.18;
      box(x - r.side * 0.15, boardY, 1.95, 0.1, 1.26, 1.22, oak);
      picture(notice(r, k), x - r.side * 0.212, boardY, 1.95, 1.16, 1.11, (-r.side * Math.PI) / 2);
    }
    // Projecting room signs can be read along the corridor in either direction.
    const sx = x - r.side * 0.74;
    box(sx, y, 2.89, 1.29, 0.08, 0.42, trim);
    for (const k of [-1, 1]) picture(plaque, sx, y + k * 0.047, 2.89, 1.25, 0.38, k < 0 ? 0 : Math.PI);
    for (const dx of [-0.48, 0.48]) round(sx + dx, y, 3.44, 0.013, 0.72, brass);
    const light = new T.PointLight(0xffefc5, 2.7, 9);
    light.position.set(r.side * 7.4, 2.64, -y);
    scene.add(light);
  }
  furnish(plan, { solid, box, round, sign, picture, painted, shadow, green, ivory, oak, trim, brass });
  const merged = mergeGeometries(parts);
  scene.add(new T.Mesh(merged, new T.MeshLambertMaterial({ vertexColors: true })));
  for (const g of parts) g.dispose();
  return scene;
}

function notice(room, k) {
  return painted(384, 360, (c, w, h) => {
    c.fillStyle = '#38584f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffebc7';
    c.font = 'bold 27px serif';
    c.fillText(k > 0 ? '校 園 消 息' : '課 外 活 動', 20, 40);
    for (let i = 0; i < 5; i++) {
      const x = 18 + (i % 3) * 118,
        y = 61 + Math.floor(i / 3) * 145;
      c.save();
      c.translate(x, y);
      c.rotate(0.044 * Math.sin(i + room.center));
      c.fillStyle = ['#fff8db', '#edd095', '#b7d7d2', '#edb89b', '#fff6dc'][i];
      c.fillRect(0, 0, 102, 126);
      c.fillStyle = '#4c625a';
      c.fillRect(11, 15, 56, 7);
      for (let j = 0; j < 7; j++) c.fillRect(11, 32 + j * 11, j % 3 ? 80 : 58, 2);
      c.fillStyle = '#a73d28';
      c.fillRect(46, 2, 7, 7);
      c.restore();
    }
  });
}

export function interiorView(renderer) {
  const floors = new Map();
  const camera = new T.PerspectiveCamera(72, 1, 0.045, 55);
  return (level, x, y, heading, pitch) => {
    if (!floors.has(level)) floors.set(level, build(plans[level]));
    camera.aspect = renderer.domElement.width / renderer.domElement.height;
    camera.fov = camera.aspect < 1 ? 85 : 71;
    camera.updateProjectionMatrix();
    camera.position.set(x, 1.56, -y);
    camera.rotation.set(-pitch, -heading, 0, 'YXZ');
    renderer.setRenderTarget(null);
    renderer.render(floors.get(level), camera);
  };
}
