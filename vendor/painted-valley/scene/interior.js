// Imagined pre-rebuild main block. Plan coordinates are metres, looking down -Z on entry.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  HALF_HALL,
  HALF_WIDTH,
  LENGTH,
  DOOR,
  buildings,
  wingAt,
  layoutAt,
  elevation,
  insideHeight,
  reachable,
  nextLevel,
  levelName,
  SPORTS,
  bridgeAt,
  GYM_DOOR,
  LANDING,
  STAIR_START,
} from '../../../src/walk/interior.ts';
import { circulation } from './schoolStairs.js';
import { sportsHall } from './sportsHall.js';
import { schoolLife } from './schoolLife.js';
import { practiceView } from './practice.js';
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
  return painted(512, 144, (c, w, h) => {
    c.scale(w / 768, h / 216);
    w = 768;
    h = 216;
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

function model(green, draw) {
  const scene = new T.Group();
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
  draw({ scene, solid, box, round, picture, painted, sign, green, ivory, oak, trim, brass });
  const merged = mergeGeometries(parts);
  scene.add(new T.Mesh(merged, new T.MeshLambertMaterial({ vertexColors: true })));
  for (const g of parts) g.dispose();
  return scene;
}

function batchPlanes(scene, planes, material) {
  scene.add(new T.Mesh(mergeGeometries(planes), material));
  for (const plane of planes) plane.dispose();
}

function build(plan, kit) {
  const { scene, solid, box, round, picture, green, ivory, oak, trim, brass } = kit;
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
  const shadows = [], patches = [];
  const shade = new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false });
  function shadow(x, y, w, d) {
    shadows.push(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.008, -y));
  }
  const W = HALF_WIDTH,
    A = HALF_HALL,
    L = LENGTH,
    H = 3.85;
  floor(0, L / 2, 2 * A, L, tile);
  // The adjoining storey is visible on stairs. Leave clearance beneath its floor.
  box(0, L / 2, H - 0.02, 2 * W, L, 0.06, 0xfff1cc);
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
    // Scenery stays on the far side of each window, clear of the gym and bridge.
    for (let j = -2; j <= 7; j++) {
      const h = 3 + random() * 7;
      const bx = side * (W + 4.5 + random()),
        by = Math.min(j * 2.5, L - 1.5);
      box(bx, by, h / 2 - 2, 1.7, 2.4, h + 4, j % 2 ? 0xc0c8c6 : 0xe8d7be);
      for (let k = 0; k < h - 0.4; k += 1.2)
        for (const dy of [-0.64, 0, 0.64]) box(bx - side * 0.86, by + dy, k, 0.04, 0.43, 0.68, sky);
      const top = 1 + random() * 1.5;
      round(side * (W + 2), by, top - 1.6, 0.1, 3.2, trim);
      for (let k = 0; k < 8; k++) {
        const geo = new T.IcosahedronGeometry(1, 0).scale(0.78, 0.83, 1.12);
        solid(
          geo,
          [0x487666, 0x638c58, 0x799658, 0x8aa15d][k % 4],
          side * (W + 2) + random() - 0.5,
          by + random() * 1.6 - 0.8,
          top + random() - 0.6,
          k,
        );
      }
    }
    for (const x of [1.65, 1.78]) box(x * side, L / 2, 0.003, x === 1.65 ? 0.075 : 0.032, L, 0.005, green);
    for (let y = 1.5; y < L; y += 3) {
      const x = side * (W - 0.15);
      patches.push(new T.PlaneGeometry(4.8, 3.3)
        .rotateZ(side < 0 ? Math.PI : 0).rotateX(-Math.PI / 2)
        .translate(x - side * 2.4, 0.005, -y));
      for (const dy of [-1.22, -0.61, 0, 0.61, 1.22])
        box(x - side * 0.045, y + dy, 2.14, 0.12, 0.055, 2.4, ivory);
      for (const h of [1, 1.75, 2.5, 3.3]) box(x - side * 0.045, y, h, 0.13, 2.5, 0.06, ivory);
      box(x - side * 0.08, y, 0.96, 0.31, 2.62, 0.1, oak);
    }
  }
  for (const side of [-1, 1]) wall((side * (W + A)) / 2, L, W - A, 0.16);
  wall(0, 0, 2 * W, 0.16);
  const exit = plan.wing === 'main' && (plan.floor === 3 || plan.floor === 2);
  if (exit) {
    const end = 0;
    const f = -1;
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
    const label = plan.floor === 3 ? ['正　門', 'MACDONNELL ROAD'] : ['庭　院', 'COURTYARD'];
    picture(sign(...label), 0, 0.318, 2.92, 2.02, 0.5, Math.PI);
  } else {
    picture(
      sign(levelName(plan.floor), plan.wing === 'east' ? 'EAST WING' : 'MAIN BLOCK'),
      0,
      0.1,
      1.96,
      2.5,
      0.78,
      Math.PI,
    );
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
  batchPlanes(scene, patches, sunPatch);
  // Only the shell follows the storey height. Furniture and actors share metre units.
  const furniture = model(green, (parts) => furnish(plan, { ...parts, shadow }));
  furniture.scale.y = buildings.main.rise / buildings[plan.wing].rise;
  scene.add(furniture);
  batchPlanes(scene, shadows, shade);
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

function release(group) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    resources.add(o.geometry);
    resources.add(o.material);
    if (o.material.map) resources.add(o.material.map);
  });
  for (const resource of resources) resource.dispose();
}

export function interiorView(renderer,people,nearbyPeople,crowd) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xcbe5ef);
  scene.fog = new T.FogExp2(0xfff2de, 0.022);
  scene.add(new T.HemisphereLight(0xfff7ee, 0xeac69e, 1.93));
  const sun = new T.DirectionalLight(0xffedc3, 1.36);
  sun.position.set(-5, 7, 3);
  scene.add(sun);
  const floors = new Map();
  const camera = new T.PerspectiveCamera(72, 1, 0.045, 70);
  let core, coreSigns, gym;
  function show(wing, n) {
    const key = wing + n;
    let group = floors.get(key);
    if (!group) {
      const color =
        wing === 'east' ? 0x326977 : n === 3 ? 0x38665b : n === 2 ? 0x435f77 : n < 0 ? 0x57675b : 0x674b3d;
      group = model(color, (kit) => build(layoutAt(wing, n), kit));
      group.position.set(buildings[wing].x, elevation(wing, n), 0);
      group.scale.y = buildings[wing].rise / buildings.main.rise;
      scene.add(group);
    }
    group.visible = true;
    floors.delete(key);
    floors.set(key, group);
  }
  // The same rig and mixer travel between scenes. Outdoor cel materials depend
  // on the exterior frame buffers, so keep a lit indoor material per mesh.
  const materials = new WeakMap();
  let avatar = null,
    outside = null,
    shoulder = 0,
    distance = 3;
  function leave() {
    if (!avatar) return;
    avatar.traverse((o) => {
      if (o.isMesh) o.material = materials.get(o).outdoor;
    });
    outside.add(avatar);
    avatar = null;
    shoulder = 0;
    distance = 3;
  }
  function enter(model) {
    if (avatar === model) return;
    leave();
    outside = model.parent;
    avatar = model;
    scene.add(model);
    avatar.traverse((o) => {
      if (!o.isMesh) return;
      if (!materials.has(o)) {
        const u = o.material.uniforms;
        const c = u.uBase.value;
        const indoor = new T.MeshLambertMaterial({
          map: u.tBase.value,
          color: new T.Color(c.x, c.y, c.z),
          side: T.DoubleSide,
        });
        materials.set(o, { outdoor: o.material, indoor });
      }
      o.material = materials.get(o).indoor;
    });
  }
  const shade = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 5, 64, 64, 64);
    g.addColorStop(0, '#311a0f96');
    g.addColorStop(1, '#311a0f00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.06, 0.69),
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  scene.add(contact);
  // A conservative whole-body box includes swinging hands, seated legs and the
  // contact shadow. Individual skinned meshes cannot use their bind-pose bounds.
  const frustum = new T.Frustum();
  const projection = new T.Matrix4();
  const body = new T.Box3();
  function inView(x, y, h) {
    body.min.set(x - .8, h - .1, -y - .8);
    body.max.set(x + .8, h + 2.1, -y + .8);
    return frustum.intersectsBox(body);
  }
  const updateLife = schoolLife(scene, people, contact, crowd, inView);
  function draw(level, x, y, heading, pitch, student, dt,elapsed) {
    enter(student);

    if (!core) {
      core = model(0x366154, circulation);
      coreSigns = core.children.filter(o => o.material.map);
      scene.add(core);
    }
    const wing = wingAt(x);
    const localX = x - buildings[wing].x;
    for (const f of floors.values()) f.visible = false;
    if (x >= GYM_DOOR - 4) show(wing, level);
    const link = bridgeAt(wing, level);
    if (link && y > LENGTH - 1) {
      show('main', link.main);
      show('east', link.east);
    }
    if (y > STAIR_START && Math.abs(localX) < HALF_HALL) {
      const other = level + (localX < 0 ? 1 : -1);
      if (other >= buildings[wing].min && other <= buildings[wing].max) show(wing, other);
    }
    // Retain the active floor, the next landing and the far end of the bridge.
    while (floors.size > 3) {
      const oldest = floors.keys().next().value;
      release(floors.get(oldest));
      floors.delete(oldest);
    }
    const nearCourt = wing === 'main' && level === SPORTS && (y > LENGTH - 3 || x < GYM_DOOR);
    if (nearCourt && !gym) {
      gym = model(0x285745, sportsHall);
      gym.position.y = elevation('main', SPORTS);
      scene.add(gym);
    }
    if (gym) gym.visible = nearCourt;
    const feet = insideHeight(level, { X: x, Y: y });
    const onSteps = y > STAIR_START && y < LANDING && Math.abs(localX) < HALF_HALL;
    contact.visible = !onSteps;
    contact.position.set(x, feet + 0.016, -y);
    const sin = Math.sin(heading),
      cos = Math.cos(heading);
    const player = { X: x, Y: y };
    const portrait = renderer.domElement.width < renderer.domElement.height;
    const back = portrait ? 3.23 : 3.05;
    let clearance = 0;
    // Trace the whole arm to keep the camera on the player's side of door frames.
    for (let d = 0.08; d <= back; d += 0.08) {
      const X = x - d * sin,
        Y = y - d * cos;
      if (!reachable(level, player, X, Y, true)) break;
      clearance = d;
    }
    distance = Math.min(clearance, distance + 5 * dt);
    const eye = { X: x - distance * sin, Y: y - distance * cos };
    // Slide along a wall if the arm is compressed. Trace the diagonal too,
    // otherwise a free camera endpoint could still look through a door post.
    const reach = 1.65 * (1 - T.MathUtils.smoothstep(distance, .28, 1.85));
    if (reach > 0) {
      const side = shoulder < 0 ? -1 : 1;
      function available(sign) {
        let span = 0;
        for (let d = .08; d <= reach; d += .08) {
          if (!reachable(level, player, eye.X + sign*d*cos, eye.Y - sign*d*sin, true)) break;
          span = d;
        }
        return span;
      }
      const space = available(side);
      const other = space < .5 ? available(-side) : 0;
      const target = other > space + .3 ? -side*other : side*space;
      shoulder += T.MathUtils.clamp(target - shoulder, -dt*5, dt*5);
      shoulder = T.MathUtils.clamp(shoulder, -reach, reach);
      const steps = Math.ceil(Math.hypot(distance, shoulder)/.08);
      for (let i = 1; i <= steps; i++) {
        const t = i/steps;
        if (!reachable(level, player, x + (shoulder*cos-distance*sin)*t, y - (shoulder*sin+distance*cos)*t, true)) {
          shoulder = 0;
          break;
        }
      }
      eye.X += shoulder*cos;
      eye.Y -= shoulder*sin;
    } else shoulder = 0;
    const eyeLevel = nextLevel(level, player, eye);
    const eyeFloor = insideHeight(eyeLevel, eye);
    // The shared stairwell contains both wings at every height. Only signs
    // on the occupied and adjoining storeys can be seen through the slabs.
    const low = Math.min(feet, eyeFloor) - buildings.main.rise;
    const high = Math.max(feet, eyeFloor) + 2 * buildings.main.rise;
    for (const sign of coreSigns) sign.visible = sign.position.y >= low && sign.position.y <= high;
    // With very little space behind the player, look down toward the body
    // rather than framing an empty room above the back of the head.
    const close = 1 - T.MathUtils.smoothstep(Math.hypot(distance, shoulder), 0.35, 2.1);
    const eyeWing = wingAt(eye.X);
    const rise = buildings[eyeWing].rise;
    const jamb = Math.abs(Math.abs(eye.X - buildings[eyeWing].x) - HALF_HALL);
    // Stay under the lintel as the arm crosses a doorway, including East's lower headers.
    const ceiling = eye.Y < LENGTH
      ? T.MathUtils.lerp(2.44 * rise / buildings.main.rise, rise - 0.76, T.MathUtils.smoothstep(jamb, .2, 1.1))
      : rise - 0.76;
    const height = Math.min(ceiling, Math.max(1.75, 1.99 + pitch * 1.3) + 0.65 * close);
    camera.aspect = renderer.domElement.width / renderer.domElement.height;
    camera.fov = (portrait ? 83 : 69) + 12 * close;
    camera.updateProjectionMatrix();
    camera.position.set(eye.X, eyeFloor + height, -eye.Y);
    const ahead = 0.72 - 0.22 * close;
    camera.lookAt(x + sin * ahead, feet + 1.28 - pitch * (1.16 - close) - 0.22 * close, -y - cos * ahead);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    crowd.begin(level);
    updateLife(level,x,y,elapsed,portrait);
    nearbyPeople(scene, camera, dt, level, x, y, contact, true, inView);
    renderer.info.reset();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }
  function practice(venue) {
    return practiceView(renderer, scene, people, venue, [core, gym, ...floors.values()]);
  }
  return { draw, leave, practice };
}
