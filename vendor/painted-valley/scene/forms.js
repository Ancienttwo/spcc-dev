// 天师府: the tree forms Painted Valley does not grow (taoverse_render v1, 2026-11-17). PV paints every tree as a
// round crown of clumps, each clump a ball of leaf sprays lit as a ball. These are the same clumps and sprays, laid
// out other ways: 圆柏 as a tapering column, 罗汉松 in flat tiers of cloud pads, 垂柳 as tresses hanging from arching
// limbs, 竹 as a clump of thin green culms with leaves on their upper halves. 荷 is pads and flowers, painted with the
// buildings' two-tone material. Every output has the same shape as trees.js growTree, so main_tsf.js instances,
// shades and casts them the same way.
import * as THREE from 'three';
import { COMMON } from '../lib/index.js';
import { mulberry } from './trees.js';

const TAU = Math.PI * 2;
const V3 = THREE.Vector3;
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;

/** Narrow leaves, white on black, the same channels as trees.js leafTexture (red: how light, green: leaf). */
export function narrowLeafTexture(kind) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  const random = mulberry(kind === 'willow' ? 91 : 97);
  const leaf = (x, y, angle, len, wid) => {
    g.fillStyle = `rgb(${130 + Math.floor(random() * 125)},255,0)`;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.35, -wid, len, 0);
    g.quadraticCurveTo(len * 0.35, wid, 0, 0);
    g.fill();
    g.restore();
  };
  if (kind === 'willow') {
    // strings of slender leaves hanging down the card (the card's v runs up, so they hang towards v = 0)
    for (let s = 0; s < 9; s++) {
      const x0 = 20 + s * 27 + (random() - 0.5) * 10;
      const top = 4 + random() * 30;
      const bottom = 200 + random() * 52;
      for (let y = top; y < bottom; y += 9 + random() * 5) {
        const x = x0 + Math.sin(y * 0.03 + s) * 6;
        leaf(x, y, Math.PI / 2 + (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.35), 22 + random() * 10, 3.2 + random() * 1.6);
      }
    }
  } else {
    // bamboo: fans of four to seven long blades from a twig
    for (let f = 0; f < 11; f++) {
      const cx = 40 + random() * 176;
      const cy = 40 + random() * 176;
      const dir = random() * TAU;
      const n = 4 + Math.floor(random() * 4);
      for (let i = 0; i < n; i++) leaf(cx, cy, dir + (i - (n - 1) / 2) * 0.32 + (random() - 0.5) * 0.15, 48 + random() * 26, 6 + random() * 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * Tubes and clumps to geometry, as growTree builds it. A clump may be squashed (sy, 1 = a ball) and its sprays may
 * hang (o.hang: the card stands upright, facing out). `shape` is the crown's centre and radii, which say how deep
 * in the crown a spray sits and so how dark it is.
 */
function assemble(random, tubes, clumps, o, shape) {
  const pos = [];
  const nor = [];
  const bark = [];
  const idx = [];
  for (const tube of tubes) {
    const curve = tube.curve ?? new THREE.CatmullRomCurve3(tube.pts);
    const rows = tube.rows ?? (tube.root ? 14 : 10);
    const frames = curve.computeFrenetFrames(rows, false);
    const first = pos.length / 3;
    const phase = random() * TAU;
    const along = curve.getLength();
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const p = curve.getPoint(t);
      for (let i = 0; i <= tube.sides; i++) {
        const a = (i / tube.sides) * TAU;
        let r = tube.r0 + (tube.r1 - tube.r0) * t;
        if (tube.root) r *= 1 + 0.7 * Math.exp(-t * 9) * (0.62 + 0.38 * Math.sin(a * 5 + phase) * Math.sin(a * 2 + 1)) + 0.05 * Math.sin(a * 3 + t * 6 + phase);
        const n = frames.normals[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[j], Math.sin(a));
        pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        nor.push(n.x, n.y, n.z);
        bark.push(i / tube.sides, t * along + (tube.offset ?? 0));
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < tube.sides; i++) {
        const a = first + j * (tube.sides + 1) + i;
        const b = a + tube.sides + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wood.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  wood.setAttribute('aBark', new THREE.Float32BufferAttribute(bark, 2));
  wood.setIndex(idx);

  const lp = [];
  const luv = [];
  const lball = [];
  const lrand = [];
  const lidx = [];
  const cp = [];
  const cball = [];
  const crand = [];
  const ico = new THREE.IcosahedronGeometry(1, o.coreDetail ?? 1).attributes.position; // coreDetail 0: the light far 竹海 kinds
  const { centre, rx, ry } = shape;
  const openAt = (p) => {
    const e = Math.hypot((p.x - centre.x) / rx, (p.y - centre.y) / ry, (p.z - centre.z) / rx);
    const low = smooth((p.y - centre.y) / ry, -0.9, 0.2);
    return clamp((0.22 + 0.78 * smooth(e, 0.4, 0.95)) * (0.55 + 0.45 * low), 0, 1);
  };
  const x = new V3();
  const y = new V3();
  const n = new V3();
  for (const clump of clumps) {
    const phase = random();
    const sy = clump.sy ?? 1;
    const cards = clump.cards ?? o.cards;
    const spray = clump.spray ?? o.spray;
    if (clump.core !== false) {
      const open = clump.open ?? openAt(clump.c);
      const tone = random();
      const r = clump.r * 0.7;
      for (let i = 0; i < ico.count; i++) {
        const nx = ico.getX(i);
        const ny = ico.getY(i);
        const nz = ico.getZ(i);
        const k = r * (0.9 + 0.2 * Math.sin(nx * 5 + phase * 9) * Math.sin(nz * 4 + ny * 3));
        cp.push(clump.c.x + nx * k, clump.c.y + ny * k * 0.82 * sy, clump.c.z + nz * k);
        // a squashed pad is lit as a squashed ball: its top faces the sky
        const ball = new V3(nx, ny / Math.max(sy, 0.2), nz).normalize();
        cball.push(ball.x, ball.y, ball.z);
        crand.push(tone, phase, open, clump.c.y);
      }
    }
    for (let k = 0; k < cards; k++) {
      const up = 1 - (2 * (k + 0.5)) / cards;
      const ring = Math.sqrt(1 - up * up);
      const a = k * 2.39996 + phase * TAU;
      const dir = new V3(Math.cos(a) * ring, up, Math.sin(a) * ring).add(new V3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.5)).normalize();
      const at = clump.c.clone().add(new V3(dir.x, dir.y * sy, dir.z).multiplyScalar(clump.r * (0.62 + 0.42 * random())));
      const size = spray * (0.75 + 0.6 * random());
      if (o.hang) {
        // the card hangs: its v axis is straight up, its face turned out from the clump, a little skewed
        y.set((random() - 0.5) * 0.25, 1, (random() - 0.5) * 0.25).normalize();
        n.set(dir.x, 0, dir.z).add(new V3(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.8));
        if (n.lengthSq() < 1e-4) n.set(1, 0, 0);
        n.normalize();
        x.crossVectors(y, n).normalize();
      } else {
        n.copy(dir).add(new V3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.1)).normalize();
        x.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(n).normalize();
        y.crossVectors(n, x);
      }
      const sw = size * (o.cardAspect ?? 1);
      const first = lp.length / 3;
      const open = clump.open ?? openAt(at);
      const tone = random();
      for (const [sx, sy2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        // a hanging card's top edge is at the clump, so the tress falls from it
        const oy = o.hang ? (sy2 + 1) * 0.5 - 0.85 : sy2 * 0.5;
        lp.push(at.x + x.x * sx * sw * 0.5 + y.x * oy * size, at.y + x.y * sx * sw * 0.5 + y.y * oy * size, at.z + x.z * sx * sw * 0.5 + y.z * oy * size);
        luv.push(sx * 0.5 + 0.5, sy2 * 0.5 + 0.5);
        lball.push(dir.x, dir.y, dir.z);
        lrand.push(tone, phase, open, at.y);
      }
      lidx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
  leaves.setAttribute('aBall', new THREE.Float32BufferAttribute(lball, 3));
  leaves.setAttribute('aRand', new THREE.Float32BufferAttribute(lrand, 4));
  leaves.setIndex(lidx);
  const core = new THREE.BufferGeometry();
  core.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  core.setAttribute('aBall', new THREE.Float32BufferAttribute(cball, 3));
  core.setAttribute('aRand', new THREE.Float32BufferAttribute(crand, 4));
  leaves.computeBoundingBox();
  const top = Math.max(leaves.boundingBox.max.y, shape.top ?? 0);
  return { wood, leaves, core, crown: shape.rx, crownY: centre.y, height: top };
}

/** 圆柏: one straight bole and a tapering column of clumps round it, widest a third of the way up, to a point. */
export function growColumn(seed, o) {
  const random = mulberry(seed);
  const H = o.height;
  const R = o.radius;
  const lean = random() * TAU;
  const top = new V3(Math.cos(lean) * H * 0.02, H * 0.94, Math.sin(lean) * H * 0.02);
  const tubes = [{ pts: [new V3(0, -0.5, 0), new V3(Math.cos(lean + 1.3) * o.girth * 0.3, H * 0.45, Math.sin(lean + 1.3) * o.girth * 0.3), top], r0: o.girth, r1: o.girth * 0.15, sides: 10, root: true }];
  const clumps = [];
  const base = o.skirt ?? 0.1;
  const widthAt = (t) => R * Math.pow(1 - t, 0.85) * (0.6 + 0.4 * smooth(t, 0, 0.3));
  for (let i = 0; i < o.clumps; i++) {
    const t = (i + random() * 0.8) / o.clumps;
    const h = H * (base + (0.97 - base) * t);
    const a = i * 2.39996 + random() * 0.5;
    const w = widthAt(t);
    const c = top.clone().multiplyScalar(h / top.y).add(new V3(Math.cos(a) * w * 0.55, 0, Math.sin(a) * w * 0.55));
    clumps.push({ c, r: Math.max(0.28, o.clump * (0.55 + 0.6 * (1 - t))) * (0.85 + 0.3 * random()), sy: 1.25 });
    // short limbs: you see a few where the column is thin
    if (i % 5 === 0 && t < 0.8) tubes.push({ pts: [c.clone().setX(c.x * 0.1).setZ(c.z * 0.1), c.clone().lerp(new V3(0, c.y, 0), 0.4), c], r0: o.girth * 0.25, r1: o.girth * 0.06, sides: 5, rows: 3 });
  }
  return assemble(random, tubes, clumps, o, { centre: new V3(0, H * 0.5, 0), rx: R, ry: H * 0.5, top: H });
}

/** 罗汉松: a slightly crooked bole, tiers of near-level branches, each ending in a flat pad of foliage (云片). */
export function growTiered(seed, o) {
  const random = mulberry(seed);
  const H = o.height;
  const R = o.radius;
  const bend = random() * TAU;
  const trunk = new THREE.CatmullRomCurve3([
    new V3(0, -0.5, 0),
    new V3(Math.cos(bend) * H * 0.05, H * 0.3, Math.sin(bend) * H * 0.05),
    new V3(-Math.cos(bend) * H * 0.03, H * 0.6, -Math.sin(bend) * H * 0.03),
    new V3(Math.cos(bend) * H * 0.02, H * 0.9, Math.sin(bend) * H * 0.02),
  ]);
  const tubes = [{ curve: trunk, r0: o.girth, r1: o.girth * 0.25, sides: 10, root: true }];
  const clumps = [];
  const pad = (c, size) => {
    const n = 4 + Math.round(size * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + random() * 0.5;
      const d = k === 0 ? 0 : size * (0.45 + 0.35 * random());
      clumps.push({ c: c.clone().add(new V3(Math.cos(a) * d, (random() - 0.3) * size * 0.12, Math.sin(a) * d)), r: size * (0.48 + 0.2 * random()), sy: 0.42 });
    }
  };
  const tiers = o.tiers;
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1);
    const h = H * (0.28 + 0.6 * f);
    const from = trunk.getPoint(h / (H * 0.9) * 0.97);
    const arms = k === tiers - 1 ? 1 : 2;
    for (let j = 0; j < arms; j++) {
      const a = k * 2.2 + j * Math.PI + (random() - 0.5) * 0.6;
      const len = R * (1 - 0.55 * f) * (0.75 + 0.3 * random());
      const end = from.clone().add(new V3(Math.cos(a) * len, len * (0.1 + 0.15 * random()), Math.sin(a) * len));
      const mid = from.clone().lerp(end, 0.5).add(new V3(0, -len * 0.06, 0));
      tubes.push({ pts: [from, mid, end], r0: o.girth * (0.42 - 0.2 * f), r1: o.girth * 0.08, sides: 6, rows: 6 });
      pad(end.add(new V3(0, o.pad * 0.25, 0)), o.pad * (1.05 - 0.4 * f));
    }
  }
  // the crown: a rounded pad on top
  pad(trunk.getPoint(1).add(new V3(0, o.pad * 0.3, 0)), o.pad * 0.85);
  return assemble(random, tubes, clumps, o, { centre: new V3(0, H * 0.6, 0), rx: R, ry: H * 0.45, top: H });
}

/** 垂柳: a short leaning bole, limbs arching up and out, and from them long tresses falling nearly to the ground. */
export function growWillow(seed, o) {
  const random = mulberry(seed);
  const H = o.height;
  const R = o.radius;
  const lean = random() * TAU;
  const top = new V3(Math.cos(lean) * o.trunk * 0.16, o.trunk, Math.sin(lean) * o.trunk * 0.16);
  const tubes = [{ pts: [new V3(0, -0.6, 0), new V3(Math.cos(lean) * o.trunk * 0.05, o.trunk * 0.5, Math.sin(lean) * o.trunk * 0.05), top], r0: o.girth, r1: o.girth * 0.7, sides: 12, root: true }];
  const clumps = [];
  for (let i = 0; i < o.limbs; i++) {
    const a = ((i + random() * 0.6) / o.limbs) * TAU;
    const len = R * (0.75 + 0.3 * random());
    const peak = H * (0.9 + 0.08 * random());
    const mid = top.clone().add(new V3(Math.cos(a) * len * 0.45, (peak - top.y) * 0.85, Math.sin(a) * len * 0.45));
    const end = top.clone().add(new V3(Math.cos(a) * len, (peak - top.y) * 0.62, Math.sin(a) * len));
    const limb = new THREE.CatmullRomCurve3([top.clone(), mid, end]);
    tubes.push({ curve: limb, r0: o.girth * 0.45, r1: o.girth * 0.08, sides: 7 });
    // a light cap of leaves along the limb's top
    for (let s = 0.35; s <= 1.0; s += 0.22) clumps.push({ c: limb.getPoint(s), r: o.clump * (1.0 + 0.3 * random()), sy: 0.6 });
    // tresses: from points along the limb, a little out, then straight down
    for (let s = 0; s < o.tresses; s++) {
      const t = 0.3 + 0.7 * random();
      const from = limb.getPoint(t);
      const out = new V3(Math.cos(a + (random() - 0.5) * 1.2), 0, Math.sin(a + (random() - 0.5) * 1.2)).multiplyScalar(0.3 + 0.6 * random());
      const drop = Math.min(from.y - 0.7, H * (0.42 + 0.3 * random()));
      const steps = Math.max(3, Math.round(drop / 0.42));
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const c = from.clone().addScaledVector(out, Math.sin(f * 1.4)).add(new V3(0, -drop * f, 0));
        clumps.push({ c, r: o.clump * 0.36 * (1 - 0.4 * f), sy: 1.6, cards: 4, spray: o.spray, core: true });
      }
    }
  }
  return assemble(random, tubes, clumps, { ...o, hang: true, cardAspect: 0.7 }, { centre: new V3(0, H * 0.62, 0), rx: R, ry: H * 0.45, top: H });
}

/** 竹: a clump of culms leaning a little out from the middle, their tops bowed, leaf fans on their upper halves. */
export function growBamboo(seed, o) {
  const random = mulberry(seed);
  const H = o.height;
  const tubes = [];
  const clumps = [];
  for (let i = 0; i < o.culms; i++) {
    const a = random() * TAU;
    const d = o.spread * Math.sqrt(random()) * 0.65;
    const base = new V3(Math.cos(a) * d, -0.3, Math.sin(a) * d);
    const h = H * (0.72 + 0.28 * random());
    const tilt = 0.06 + 0.12 * random() + d * 0.05;
    const out = new V3(Math.cos(a), 0, Math.sin(a));
    // lean: the whole clump bends toward local +x (an instance's yaw turns it toward the path), more at the top
    const lean = new V3((o.lean ?? 0) * (0.7 + 0.6 * random()), 0, 0);
    const mid = base.clone().addScaledVector(out, h * tilt * 0.5).addScaledVector(lean, h * 0.22).add(new V3(0, h * 0.55, 0));
    const tip = base.clone().addScaledVector(out, h * (tilt + 0.12)).addScaledVector(lean, h).add(new V3(0, h * 0.97, 0));
    const pts = [base, mid, tip];
    if (o.droop) {
      // 慈竹: the top arches over and hangs (a fourth point out and down)
      tip.y -= h * o.droop * 0.35;
      pts.push(tip.clone().addScaledVector(out, h * o.droop * 0.55).add(new V3(0, -h * o.droop * 0.5, 0)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    tubes.push({ curve, r0: o.girth * (0.8 + 0.4 * random()), r1: o.girth * 0.35, sides: o.sides ?? 6, rows: o.rows ?? 12, offset: random() * 0.3 });
    for (let s = o.leafFrom ?? 0.42; s < 1.0; s += (o.leafStep ?? 0.09) + 0.04 * random()) {
      const p = curve.getPoint(s);
      const side = new V3(Math.cos(a + (random() - 0.5) * 2.4), 0, Math.sin(a + (random() - 0.5) * 2.4));
      clumps.push({ c: p.addScaledVector(side, 0.25 + 0.2 * s).add(new V3(0, -0.15, 0)), r: o.clump * (0.65 + 0.5 * s) * (0.8 + 0.4 * random()), sy: 0.7 });
    }
  }
  return assemble(random, tubes, clumps, o, { centre: new V3(0, H * 0.7, 0), rx: o.spread + 0.8, ry: H * 0.35, top: H });
}

/** Culms: green, ringed at the nodes, lit like the wood of a tree but smoother. Replaces trees.js woodFragment. */
export const culmFragment = /* glsl */ `
${COMMON}
layout(location = 0) out vec4 outC;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vBark;
void main() {
  vec3 N = normalize(vNormal);
  float along = vBark.y;
  float node = 1.0 - smoothstep(0.0, 0.035, abs(fract(along / 0.38) - 0.5) * 2.0 - 0.93);
  float streak = texture(tNoise, vec2(vBark.x * 2.0, along * 0.3)).r;
  vec3 col = mix(vec3(0.07, 0.2, 0.05), vec3(0.16, 0.34, 0.08), smoothstep(0.35, 0.7, streak));
  col = mix(col, vec3(0.32, 0.36, 0.14), smoothstep(0.9, 0.98, streak) * 0.5);
  col *= 1.0 - 0.45 * node;
  float sun = smoothstep(-0.1, 0.5, dot(N, uSunDir));
  vec3 c = col * (uSunColor * sun * 0.6 + mix(uBounceColor * 2.0, uSkyColor, N.y * 0.5 + 0.5) * 0.85);
  outC = vec4(applyFog(c, vWorld), 1.0);
}
`;

/**
 * 荷: floating pads (a disc with a notch, a little cupped), some raised on stems and tipped, and pink flowers of two
 * rings of petals. Built in site three.js coordinates, one patch per entry: { x, z, y (water), rx, ry, seed }.
 * Returns geometries for the cel material: pads, stems, flowers.
 */
export function growLotus(patches) {
  const pads = [];
  const stems = [];
  const flowers = [];
  const disc = (out, cx, cy, cz, r, tilt, turn) => {
    const seg = 18;
    const gap = 0.32;
    const first = out.p.length / 3;
    const T = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(tilt));
    const v = new V3();
    const nn = new V3(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(T));
    v.set(0, -0.02 * r, 0).applyMatrix4(T);
    out.p.push(cx + v.x, cy + v.y, cz + v.z);
    out.n.push(nn.x, nn.y, nn.z);
    for (let i = 0; i <= seg; i++) {
      const a = gap / 2 + (i / seg) * (TAU - gap);
      const wob = 1 + 0.04 * Math.sin(a * 5 + cx);
      v.set(Math.cos(a) * r * wob, 0.06 * r, Math.sin(a) * r * wob).applyMatrix4(T);
      out.p.push(cx + v.x, cy + v.y, cz + v.z);
      out.n.push(nn.x, nn.y, nn.z);
      if (i > 0) out.i.push(first, first + i + 1, first + i);
    }
  };
  const tube = (out, a, b, r) => {
    const first = out.p.length / 3;
    const d = b.clone().sub(a).normalize();
    const s = new V3(1, 0, 0).cross(d).normalize();
    const t = d.clone().cross(s);
    for (let j = 0; j < 2; j++) {
      const c = j ? b : a;
      for (let i = 0; i <= 5; i++) {
        const ang = (i / 5) * TAU;
        const n = s.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t, Math.sin(ang));
        out.p.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
        out.n.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < 5; i++) out.i.push(first + i, first + 6 + i, first + i + 1, first + i + 1, first + 6 + i, first + 7 + i);
  };
  const petal = (out, c, len, wid, yaw, pitch) => {
    // a cupped, pointed petal: a fan of four triangles from the base
    const T = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(pitch));
    const pts = [[0, 0, 0], [len * 0.45, 0.05 * len, -wid], [len, 0.12 * len, 0], [len * 0.45, 0.05 * len, wid], [len * 0.5, -0.04 * len, 0]];
    const first = out.p.length / 3;
    const nrm = new V3(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(T));
    for (const q of pts) {
      const v = new V3(...q).applyMatrix4(T);
      out.p.push(c.x + v.x, c.y + v.y, c.z + v.z);
      out.n.push(nrm.x, nrm.y, nrm.z);
    }
    out.i.push(first, first + 1, first + 4, first + 1, first + 2, first + 4, first + 2, first + 3, first + 4, first + 3, first, first + 4);
  };
  const P = { p: [], n: [], i: [] };
  const S = { p: [], n: [], i: [] };
  const F = { p: [], n: [], i: [] };
  for (const patch of patches) {
    const random = mulberry(patch.seed);
    const area = Math.PI * patch.rx * patch.ry;
    const count = Math.round(area * 3.2);
    for (let k = 0; k < count; k++) {
      const a = random() * TAU;
      const d = Math.sqrt(random());
      const x = patch.x + Math.cos(a) * d * patch.rx;
      const z = patch.z + Math.sin(a) * d * patch.ry;
      const r = 0.26 + 0.22 * random();
      if (random() < 0.22) {
        const h = 0.35 + 0.6 * random();
        const top = new V3(x, patch.y + h, z);
        tube(S, new V3(x, patch.y - 0.1, z), top, 0.012);
        disc(P, x, patch.y + h, z, r * 1.15, 0.25 + 0.35 * random(), random() * TAU);
      } else {
        disc(P, x, patch.y + 0.015 + (k % 5) * 0.002, z, r, 0.02 * (random() - 0.5), random() * TAU);
      }
    }
    const blooms = Math.max(2, Math.round(area * 0.35));
    for (let k = 0; k < blooms; k++) {
      const a = random() * TAU;
      const d = Math.sqrt(random()) * 0.85;
      const x = patch.x + Math.cos(a) * d * patch.rx;
      const z = patch.z + Math.sin(a) * d * patch.ry;
      const h = 0.55 + 0.45 * random();
      const c = new V3(x, patch.y + h, z);
      tube(S, new V3(x, patch.y - 0.1, z), c, 0.01);
      const turn = random() * TAU;
      for (let i = 0; i < 8; i++) petal(F, c, 0.22, 0.085, turn + (i / 8) * TAU, 0.55);
      for (let i = 0; i < 6; i++) petal(F, c.clone().add(new V3(0, 0.02, 0)), 0.17, 0.065, turn + 0.4 + (i / 6) * TAU, 1.05);
    }
  }
  const geo = (o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((o.p.length / 3) * 2).fill(0), 2));
    g.setIndex(o.i);
    return g;
  };
  return { pads: geo(P), stems: geo(S), flowers: geo(F) };
}
