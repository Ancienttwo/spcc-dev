// 圣保罗男女中学 land for the Painted Valley renderer: the same exports as src/tsf/world.js, read from LandsD's
// 3D Visualisation Map terrain (rasterised to 1 m). Site frame: X = E - 834315,
// Y = N - 815195 (HK1980 grid); height = mPD - 62; three (x, z) = (X, 140 - Y), as in the 天师府 renderer.
// Preview only (school_metaverse pv_kit, 2026-12-11).
export const HERO = [-0.99967, 0.02579];
const [DX, DZ] = HERO;
export const START = [0, 140];
export const TREE = [9999, 9999];
export const VILLAGE = [99999, 99999];
export const TARN = { at: [99999, 99999], rx: 1, rz: 1, level: -999 };
export function fromValley(u, v) {
  return [u * DX - v * DZ, u * DZ + v * DX];
}
import { HEIGHT_OFFSET, HEIGHT_STEP, loadTerrain } from '../../../src/scene/terrainPack.ts';
const base = '/scene/';
const { cols: COLS, rows: ROWS, E0, N1 } = await (await fetch(base + 'grid.json')).json();
// spcc-dev: terrain is served packed (16-bit, row differences, gzip); see src/scene/terrainPack.ts
const { height: HEIGHT, groundClass: GC } = await loadTerrain(base, { cols: COLS, rows: ROWS, step: HEIGHT_STEP, offset: HEIGHT_OFFSET });
// data box in site X/Y
const X0 = E0 - 834315;
const X1 = X0 + COLS - 1;
const Y1 = N1 - 815195;
const Y0 = Y1 - ROWS + 1;
function bilinear(arr, cols, rows, c, r) {
  c = Math.min(cols - 1.001, Math.max(0, c));
  r = Math.min(rows - 1.001, Math.max(0, r));
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const fc = c - c0;
  const fr = r - r0;
  const i = r0 * cols + c0;
  return (arr[i] * (1 - fc) + arr[i + 1] * fc) * (1 - fr) + (arr[i + cols] * (1 - fc) + arr[i + cols + 1] * fc) * fr;
}
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function heightAt(x, z) {
  const X = x;
  const Y = 140 - z;
  let h = bilinear(HEIGHT, COLS, ROWS, X - X0, Y1 - Y);
  // beyond the two sheets: no data yet. South the hill keeps climbing toward the Peak, north it eases to the harbour
  if (Y < Y0) h += (Y0 - Y) * 0.32;
  if (Y > Y1) h -= Math.min(30, (Y - Y1) * 0.08);
  return h;
}
function inData(X, Y) {
  return X >= X0 && X <= X1 && Y >= Y0 && Y <= Y1;
}
/** our classes 0 lawn, 1 trees, 5 paved, 6 water, 7 building plan; 255 outside the data */
export function groundClass(x, z) {
  const X = x;
  const Y = 140 - z;
  if (!inData(X, Y)) return 255;
  const g = GC[Math.round(Y1 - Y) * COLS + Math.round(X - X0)];
  return g === 7 || g === 6 ? 5 : g;
}
export function waterAt() {
  return NaN;
}
export const WATER_GRID = { data: new Float32Array(4).fill(NaN), n: 2, step: 4, west: 0, north: 0 };
function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, seed);
  const b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed);
  const d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function fbm(x, z, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x, z, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 11.7;
    z = z * 2.03 - 5.3;
  }
  return sum / norm;
}
export function tarnDistance() {
  return 10;
}
export function riverDistance() {
  return 200;
}
export function fieldsAt() {
  return 0;
}
/** PV's far woods only outside our data (inside, the trees come from the orthophoto's green) */
export function forestAt(x, z) {
  const X = x;
  const Y = 140 - z;
  if (inData(X, Y)) return 0;
  return smooth(0.35, 0.5, fbm(x / 300, z / 300, 3, 91));
}
export function pathDistance() {
  return 1e3;
}
export function compound() {
  return 0;
}
const FOOT = [];
export function addFootprint(x0, x1, z0, z1) {
  FOOT.push([x0, x1, z0, z1]);
}
export function setZones() {}
export function zoneAt() {
  return '';
}
export function paved(x, z) {
  const g = groundClass(x, z);
  if (g === 5) return 1;
  for (const [x0, x1, z0, z1] of FOOT) if (x > x0 && x < x1 && z > z0 && z < z1) return 1;
  return 0;
}
export function paint(x, z) {
  const g = groundClass(x, z);
  const dry = 0.12 + 0.3 * smooth(0.52, 0.78, fbm(x / 90 + 2.2, z / 90 + 8.1, 3, 21));
  let growth = g === 0 ? 0.95 : g === 1 ? 0.35 : 0.8;
  if (paved(x, z)) growth = 0;
  const flowers = smooth(0.55, 0.72, fbm(x / 38 - 6, z / 38 + 3, 2, 55)) * 0.2;
  return { dry, growth, wet: 0, flowers };
}
