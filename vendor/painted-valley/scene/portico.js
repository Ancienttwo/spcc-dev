// Decorative interpretation of the pre-2008 portico. Local X follows the
// facade, Y is height above the step and Z points out to MacDonnell Road.
// Merge by finish so the window bars, stonework and doors cost eight draws.
import { gateInsignia } from './gateInsignia.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function addPortico(site, celFor, shadowCasters, sunLayer) {
  const detail = new THREE.Group();
  detail.position.set(15.4, 20.9, 146.2);
  detail.rotation.y = Math.atan2(0.27, 0.963);
  site.add(detail);
  gateInsignia(detail, celFor, shadowCasters, sunLayer);
  const batches = {};
  const box = (style, s, y, d, w, h, z) => {
    const geo = new THREE.BoxGeometry(w, h, z).translate(s, y, d);
    (batches[style] ??= []).push(geo);
  };
  const cream = 'sandstone',
    trim = 'ivory',
    glass = 'glazing',
    wood = 'joinery';
  const paints = {
    sandstone: 0xe0cdae,
    ivory: 0xf6e7cc,
    glazing: 0x395360,
    joinery: 0x53372b,
    bronze: 0xcfa550,
    dark: 0x1c2734,
    light: 0x62808c,
    iron: 0x333539,
  };
  function sash(x, h, d, w = 1.14, H = 2.08) {
    const y = h + H * 0.5;
    box('dark', x, y, d, w + 0.12, H + 0.11, 0.065);
    box(glass, x, y, d + 0.035, w, H, 0.02);
    box('light', x, y + H * 0.27, d + 0.047, w - 0.09, H * 0.42, 0.015);
    for (const f of [-1, 1]) {
      box(cream, x + f * (w / 2 + 0.085), y, d + 0.042, 0.135, H + 0.06, 0.195);
      box(trim, x + f * (w / 2 - 0.015), y, d + 0.085, 0.045, H, 0.05);
    }
    box(trim, x, y, d + 0.09, 0.047, H, 0.055);
    for (let j = 1; j <= 3; j++) box(trim, x, h + (H * j) / 4, d + 0.095, w, j === 2 ? 0.06 : 0.03, 0.045);
    box(cream, x, h - 0.06, d + 0.09, w + 0.42, 0.16, 0.32);
    box(cream, x, h + H + 0.12, d + 0.05, w + 0.43, 0.24, 0.27);
    box(trim, x, h + H + 0.245, d + 0.095, w + 0.52, 0.06, 0.32);
  }
  for (const s of [1.43, 9.06]) {
    for (const y of [1.24, 5.21]) sash(s, y, 0.092);
    box(cream, s, 1.11, 0.132, 2.86, 0.135, 0.165);
    box(cream, s, 0.45, 0.11, 2.81, 1.16, 0.19);
  }
  for (const [s, d] of [
    [-5.76, -1.55],
    [-2.16, -1.55],
    [12.28, -1.24],
  ])
    for (const y of [1.23, 5.16]) sash(s, y, d, 1.16, 1.78);
  for (const [x, w, z] of [
    [-4.55, 8.4, -0.31],
    [12, 2.96, -0.21],
  ]) {
    box(cream, x, 4.43, z, w, 1.24, 0.19);
    box(trim, x, 5.04, z + 0.04, w + 0.19, 0.14, 0.29);
    box(cream, x, 3.85, z + 0.055, w + 0.14, 0.135, 0.32);
  }
  box(cream, 5.21, 9.48, 0.087, 10.54, 0.56, 0.45);
  box(trim, 5.21, 9.79, 0.135, 10.7, 0.15, 0.5);
  box(cream, 5.22, 9.12, 0.122, 10.55, 0.11, 0.36);
  box(cream, 5.23, 3.9, 0.12, 10.46, 0.195, 0.25);
  box(cream, 5.23, 4.145, 0.14, 4.73, 0.84, 0.415);
  box(trim, 5.23, 4.55, 0.14, 4.98, 0.11, 0.65);
  box(cream, 5.24, 6.07, 0.004, 4.09, 0.09, 0.27);
  box(cream, 5.24, 3.37, 0.11, 4.79, 0.21, 0.45);
  for (const x of [3.55, 4.15, 6.34, 6.94]) {
    box(cream, x, 0.53, -0.25, 0.49, 0.16, 0.63);
    box(trim, x, 2.99, -0.25, 0.46, 0.14, 0.58);
  }
  for (const s of [4.78, 5.71]) {
    box(wood, s, 1.45, -1.335, 0.925, 2.63, 0.096);
    box('dark', s, 1.97, -1.275, 0.755, 1.28, 0.026);
    box(glass, s, 1.96, -1.254, 0.657, 1.18, 0.024);
    for (const v of [1.75, 2.17]) box('iron', s, v, -1.203, 0.657, 0.046, 0.024);
    box('iron', s, 1.96, -1.2, 0.041, 1.18, 0.04);
    box('bronze', s + (s < 5 ? 0.3 : -0.3), 1.21, -1.165, 0.034, 0.32, 0.054);
    for (const v of [0.34, 1.01]) box('sandstone', s, v, -1.275, 0.72, 0.02, 0.02);
  }
  sash(5.24, 5.44, -1.32, 1.85, 2.1);
  for (const [style, geos] of Object.entries(batches)) {
    const mesh = new THREE.Mesh(
      mergeGeometries(geos),
      celFor({ name: style, color: new THREE.Color(paints[style]) }, 0),
    );
    mesh.layers.enable(sunLayer);
    detail.add(mesh);
    shadowCasters.push(mesh);
  }
}
