// 圣保罗男女中学 preview (copy of main_tsf.js: LandsD massing, our tram, trees from the orthophoto). 天师府 in the Painted Valley renderer: a prototype to judge the look (PV方案调研, 2026-11-17).
// Our terrain v2.3 and river, our 36 building glbs lit by a two-tone cel material with PV's inked outline, PV's
// grass, sky, clouds, far hills and code-grown trees standing where zhiwu_v1 put ours. spcc-dev: the walk page
// (src/walk) drives the camera and a student through window.__tsf; a test page can still set views by hand.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bakeGround, COMMON, createField, createFrame } from '../lib/index.js';
import { createFarWoods } from './farwoods.js';
import { createHorizon } from './horizon.js';
import { createSky, createSkyParts } from './sky.js';
import { createStrokes } from './strokes.js';
import { coreFragment, growTree, leafFragment, leafTexture, leafVertex, woodFragment, woodVertex } from './trees.js';
import { culmFragment, growBamboo, growColumn, growLotus, growTiered, growWillow, narrowLeafTexture } from './forms.js';
import { createRiver } from './water.js';
import { addFootprint, heightAt, paint, setZones, START, zoneAt } from './world.js';
import { castAssets } from './cast.js';
import { Crowd } from '../../../src/walk/crowd.ts';
import { community } from './community.js';
import { weather } from './weather.js';
import { phaseAt, timetable } from '../../../src/walk/schoolDay.ts';
import { gateTraffic } from './schoolLife.js';
import { interiorView } from './interior.js';
import { clearPaths } from '../../../src/walk/pathClearance.ts';
import { hongKongPark } from './park.js';
import { peakTram } from './peakTram.js';
import { addPortico } from './portico.js';
import { addTreeLod } from './treeLod.js';
import { TSF_LOOK } from './look.js';

const params = new URLSearchParams(location.search);
const touchScreen = matchMedia('(pointer: coarse)').matches;
const quality = params.get('quality') ?? (touchScreen ? 'low' : 'medium');
const look = params.get('look') ?? 'zimo'; // pv: Painted Valley as it comes; zimo: tuned to 紫墨35
const hour0 = params.has('hour') ? Number(params.get('hour')) : phaseAt(0).session.hour;
const timings = {};
let lap = performance.now();
const mark = (name) => {
  const now = performance.now();
  timings[name] = Math.round(now - lap);
  lap = now;
};
const $ = (id) => document.getElementById(id);
const say = (zh, en) => {
  $('loading').textContent = params.get('lang') === 'en' ? en : zh;
};

const EXTENT = 1920;
const GROUND = { extent: EXTENT, extentRes: 1280, centre: [0, 80] };

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.get('capture') === '1' });
renderer.setPixelRatio(params.has('dpr') ? Number(params.get('dpr')) : Math.min(window.devicePixelRatio || 1, touchScreen ? 1.25 : 1.5));
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
resize();
window.addEventListener('resize', resize);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 40000);

if (look === 'zimo') TSF_LOOK.apply();

say('正在繪製天空…', 'Painting the sky…');
const skyParts = createSkyParts(renderer, {
  cloudSize: quality === 'low' ? 512 : 1024,
  cloudSteps: quality === 'low' ? 150 : 200,
  liveClouds: false,
  backdropWidth: 4096,
});
await skyParts.clouds.compile();
await skyParts.backdrop.compile();
skyParts.backdrop.paint();
skyParts.light(hour0);
mark('sky');

say('正在載入半山地形…', 'Loading the Mid-Levels…');
// the glbs first: their ground plans keep the grass off courtyards and floors (world.js paved)
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const base = '/scene/';
// The SPCC pack has neither of the optional upstream garden layers.
const before = params.get('zones') !== '1';
const list = (await (await fetch(base + 'buildings.json')).json()).filter((b) => !(before && /pudi|zhujing/.test(b.file)));
// ?interior=tsf_xuantandian: also load that hall's interior glb (same placement), for checking what's inside
if (params.get('interior')) {
  const nm = params.get('interior');
  const b = list.find((x) => x.name === nm);
  if (b) list.push({ file: 'glb/' + nm + '_interior.glb', t: b.t, name: nm + '_interior' });
}
const loaded = await Promise.all(list.map((b) => loader.loadAsync(base + b.file)));
{
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  loaded.forEach((g, i) => {
    if (/fuqiang|yongdao|pudi/.test(list[i].file)) return; // the long wall, the paths and the paving have their own plans
    const root = g.scene;
    root.position.set(list[i].t[0], list[i].t[1], list[i].t[2] + 140);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || (o.name && /_col|_lod[12]/.test(o.name))) return;
      if (o.isInstancedMesh) {
        o.computeBoundingBox();
        tmp.copy(o.boundingBox).applyMatrix4(o.matrixWorld);
      } else {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      }
      const cx = (tmp.min.x + tmp.max.x) / 2;
      const cz = (tmp.min.z + tmp.max.z) / 2;
      // only what stands on the ground (floors, platforms, courtyard paving, walls round a yard), not roofs
      if (tmp.min.y > heightAt(cx, cz) + 1.2) return;
      if ((tmp.max.x - tmp.min.x) * (tmp.max.z - tmp.min.z) > 6000) return;
      box.copy(tmp).expandByScalar(0.4);
      addFootprint(box.min.x, box.max.x, box.min.z, box.max.z);
    });
  });
}
mark('plans');
// 铺地分区 (pudi_zones.json, from tianshifu/pudi_v*): which ground is stone, kept lawn, grove floor or meadow
const zones = before ? null : await fetch(base + 'pudi_zones.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
let lawnMask = null;
// 府外竹海 (tianshifu/zhuhai_v1/zhuhai.json): its floor is a grove zone too (leaf litter, little grass). ?zhuhai=0 leaves it out
const zhuhai = before || params.get('zhuhai') === '0' ? null : await fetch(base + 'zhuhai.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (zones && zhuhai) zones.zones = [{ type: 'grove_sea', poly: zhuhai.floor }, ...zones.zones];
if (zones) {
  setZones(zones.zones);
  // kept lawn as a mask the grass reads (glsl tallAt): 0.5 m texels over the compound
  const LX0 = -90, LX1 = 80, LY0 = -70, LY1 = 315, LR = 0.5;
  const w = Math.round((LX1 - LX0) / LR), h = Math.round((LY1 - LY0) / LR);
  const d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const z = 140 - (LY1 - (j + 0.5) * LR); // three z rows from north (small z) to south
    for (let i = 0; i < w; i++) {
      const X = LX0 + (i + 0.5) * LR;
      if (zoneAt(X, 140 - z) === 'lawn') d[j * w + i] = 255;
    }
  }
  lawnMask = new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  lawnMask.minFilter = lawnMask.magFilter = THREE.LinearFilter;
  lawnMask.unpackAlignment = 1;
  lawnMask.needsUpdate = true;
  lawnMask.box = [LX0, 140 - LY1, 1 / (LX1 - LX0), 1 / (LY1 - LY0)];
  console.log('zones', zones.zones.length);
}
const baked = await bakeGround({ heightAt, paint, ...GROUND });
clearPaths(baked, GROUND);
mark('bake');
// bare ground in the compound is paving: grey stone, not the meadow's earth
const one = (r, g, b, srgb) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const PAVE = TSF_LOOK.pave(look);
const field = createField({
  heightAt,
  paint,
  ...GROUND,
  size: 256,
  baked,
  textures: { soil: one(70, 48, 34, true), soilNormal: one(128, 128, 255), dirt: one(...PAVE, true), dirtNormal: one(128, 128, 255) },
  density: quality === 'low' ? 0.45 : quality === 'medium' ? 0.7 : 1,
  height: 0.5,
  seed: 3,
});
scene.add(field.group);
if (lawnMask) {
  field.uniforms.tLawn.value = lawnMask;
  field.uniforms.uLawnBox.value.set(...lawnMask.box);
  if (params.has('lawncut')) field.uniforms.uLawnCut.value = Number(params.get('lawncut'));
}
field.uniforms.tStrokes.value = createStrokes(renderer);
{
  const RES = 512;
  const data = new Uint8Array(RES * RES * 2);
  const step = EXTENT / RES;
  const byte = (slope) => Math.round(255 * Math.min(1, Math.max(0, 0.5 + slope * 2)));
  for (let j = 0, k = 0; j < RES; j++) {
    const z = -EXTENT / 2 + (j + 0.5) * step;
    for (let i = 0; i < RES; i++) {
      const x = -EXTENT / 2 + (i + 0.5) * step;
      data[k++] = byte((field.heightAt(x + 24, z) - field.heightAt(x - 24, z)) / 48);
      data[k++] = byte((field.heightAt(x, z + 24) - field.heightAt(x, z - 24)) / 48);
    }
  }
  const slope = new THREE.DataTexture(data, RES, RES, THREE.RGFormat, THREE.UnsignedByteType);
  slope.minFilter = slope.magFilter = THREE.LinearFilter;
  slope.unpackAlignment = 1;
  slope.needsUpdate = true;
  field.uniforms.tSlope.value = slope;
  field.uniforms.uHeroEye.value.set(START[0], 1.68, START[1]);
}
mark('field');

const frame = createFrame(renderer, field, { samples: quality === 'low' ? 0 : 4, bloom: 0.1 });
const sky = createSky(renderer, field, { parts: skyParts });
const farWoods = createFarWoods(field);
scene.add(sky.mesh, createHorizon(field, EXTENT / 2), farWoods.group, createRiver(field, sky));
TSF_LOOK.grade(frame, field, look);
frame.paint = params.has('paint') ? Number(params.get('paint')) : quality === 'low' ? 0 : 2;
mark('sky+horizon');

// ---------------------------------------------------------------- buildings: our glbs, cel-lit, inked
const buildingVertex = /* glsl */ `
${COMMON}
out vec3 vWorld;
out vec3 vN;
out vec2 vUv;
void main() {
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = mat3(m) * normal; // spcc-dev: zero for packed glbs, which carry no normals
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const buildingFragment = /* glsl */ `
${COMMON}
uniform vec3 uBase;
uniform int uFinish;
uniform float uParkTime;
uniform float uInk;
uniform float uHasMap;
uniform sampler2D tBase;
uniform vec3 uShadeTint;
uniform float uLitGain;
uniform sampler2D tSunDepth;
uniform mat4 uSunVP;
uniform vec3 uSunMap;   // texel size, depth bias, on (1) / off (0)
in vec3 vWorld;
in vec3 vN;
in vec2 vUv;
layout(location = 0) out vec4 outC;
// the buildings' own shade: under eaves, in corridors, on walls behind a hall (a depth map seen from the sun)
float sunVisible(vec3 w, vec3 N) {
  if (uSunMap.z < 0.5) return 1.0;
  vec4 c = uSunVP * vec4(w + N * 0.06 + uSunDir * 0.04, 1.0);
  vec3 s = c.xyz / c.w * 0.5 + 0.5;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  float vis = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++)
      vis += step(s.z - uSunMap.y, texture(tSunDepth, s.xy + vec2(i, j) * uSunMap.x).r);
  return smoothstep(0.15, 0.85, vis / 9.0);
}
void main() {
  // spcc-dev: packed glbs drop their flat normals; the face's own comes from the screen-space slope,
  // and like a flipped back-face normal it already points at the camera
  vec3 N = dot(vN, vN) > 1e-6 ? normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0) : normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 base = uBase;
  // The portico frame, as in portico.js. Use metre-scale courses on both faces.
  vec2 p = vWorld.xz - vec2(15.4, 146.2);
  float X = dot(p, vec2(.963, -.270));
  float Z = dot(p, vec2(.27, .963));
  float Y = vWorld.y - 20.90;
  float edge = 0.0;
  float fade = 1. - smoothstep(24., 63., distance(vWorld, uCamPos));
  if (uFinish == 1) { // red brick
    base = vec3(.36, .091, .048);
    vec2 st = vec2(abs(N.z) > .5 ? X : Z, Y) / vec2(.244, .09);
    st.x += .5 * mod(floor(st.y), 2.);
    vec2 f = fract(st);
    vec2 d = min(f, 1. - f);
    vec2 aa = max(fwidth(st) * .75, vec2(.02));
    vec2 joint = smoothstep(vec2(-.016, -.047) - aa, vec2(.016, .047) + aa, d - vec2(.019, .055));
    float brick = hash12(floor(st));
    float blotch = texture(tNoise, vec2(X, Y) * .012).g;
    base *= 1. + fade * (-.25 + .41 * brick + .16 * (blotch - .5));
    base = mix(base, vec3(.54, .31, .2), .52 * (1. - joint.x * joint.y) * fade);
    edge = .12 * exp(-abs(Y - 1.06) * 5.) + .17 * exp(-abs(Y - 3.77) * 3.);
  }
  if (uFinish == 2) { // stone
    base *= vec3(.95, .901, .815) * (.964 + .072 * hash12(floor(vec2(X, Y) * 95.)));
  }
  if (uFinish == 3) { // window glass
    base *= .59 + .29 * fract(Y * .45) + .19 * sin(X * 4. + Y * 1.7);
    base += vec3(.024, .045, .062) * smoothstep(.05, .95, abs(dot(N, normalize(vWorld - uCamPos))));
  }
  if (uHasMap > 0.5) base *= texture(tBase, vUv).rgb;
  // Warm light and cooler fill so the recess stays legible.
  float lit = smoothstep(-.15, .49, dot(N, uSunDir)) * (.8 + .2 * max(N.y, 0.));
  lit *= sunVisible(vWorld, N);
  vec3 sun = (uSunColor * 0.42 + uSkyColor * 0.3) * uLitGain;
  float grey = dot(uSkyColor, vec3(0.333));
  vec3 sky = (mix(uSkyColor, vec3(grey), 0.7) * 1.1 + 0.16) * uShadeTint;
  sky *= (0.69 + 0.2 * N.y + .13 * N.z) * vec3(1.05, .98, .95);
  sun *= vec3(1.12, 1., .93);
  vec3 col = mix(base * sky, base * sun, lit) * (1. - edge);
  if (uFinish == 4) { // distant city
    vec2 grid = vec2(abs(N.z) > .5 ? vWorld.x : vWorld.z, vWorld.y) / vec2(2.8, 3.75);
    vec2 g = abs(fract(grid) - .5);
    float pane = step(g.x, .314) * step(g.y, .28) * step(abs(N.y), .15);
    float contrast = (.34 + .66 * hash12(floor(grid))) * (1. - smoothstep(150., 380., distance(vWorld, uCamPos)));
    col = mix(col, vec3(.58, .655, .71), .71) - vec3(.098, .084, .075) * pane * contrast;
  }
  if (uFinish == 6) {
    vec2 q = vWorld.xz * vec2(.23,1.42);
    float r = texture(tNoise,q*.054 + uParkTime*vec2(.007,.018)).g;
    float wave = sin(q.y*4.6+9.*r+uParkTime*1.7+sin(q.x*3.2));
    float glint = smoothstep(.84,.99,wave)*smoothstep(.45,.79,r);
    float fresnel = pow(1.-abs(normalize(uCamPos-vWorld).y),3.);
    col = mix(col*(.69+.58*r),uSkyColor*.68,.47*fresnel)+vec3(.34,.42,.38)*glint;
  }
  if (uFinish == 7) {
    float streak = texture(tNoise,vec2(vWorld.x*.42,vWorld.y*.045+uParkTime*.16)).g;
    col=mix(col,vec3(.92,.98,1.),smoothstep(.38,.74,streak));
  }
  if (uFinish == 5) { // glazed bays
    vec2 gf = vec2(abs(N.z) > .5 ? vWorld.x : vWorld.z, vWorld.y - 7.4);
    vec2 g = abs(fract(gf / vec2(.85, 1.55)) - .5);
    float frame = max(smoothstep(.439, .47, g.x), smoothstep(.47, .49, g.y));
    vec3 reflection = vec3(.038, .057, .065) * smoothstep(-1., 1., sin(gf.x * 1.1 + gf.y));
    col = mix(vec3(.048, .1, .125) + reflection, vec3(.49, .46, .387), frame);
  }
  if (uFinish >= 1 && uFinish <= 3) {
    col *= mix(.62, 1., smoothstep(-.1, .48, Y));
    if (X > 3.16 && X < 7.32 && Z < .1 && Y < 3.28) col *= .66 + .26 * clamp(Z + .72, 0., 1.);
  }
#ifdef SUN_DEBUG
  { vec4 c = uSunVP * vec4(vWorld, 1.0); vec3 sp = c.xyz / c.w * 0.5 + 0.5; float d = texture(tSunDepth, sp.xy).r; float v = sunVisible(vWorld, N);
    col = d > 0.9999 ? vec3(0.0, 0.0, 3.0) : v > 0.5 ? vec3(0.4) : vec3(3.0, 0.0, 0.0);
    if (sp.z - d > 2.0 / 600.0) col.g = 2.0; }
#endif
  outC = vec4(applyFog(col, vWorld), uInk);
}
`;
// one ink number per kind of paint, so a line is drawn where roof meets wall and round every outline
const INK = { m_pave_pebble: 0.02, m_pave_huajie: 0.02, m_pave_slab: 0.02, m_pave_brick: 0.02, m_pave_litter: 0.02, m_stone: 0.02, m_brick_grey: 0.02, m_soil: 0.02, m_tile_grey: 0.046, m_tile_green: 0.046, m_roof_metal: 0.046, m_wall_red: 0.072, m_plaster_white: 0.098, m_wood_red: 0.124, m_beam_paint: 0.15, m_gold: 0.176, m_plaque_black: 0.202, m_foliage: 0.15, m_trunk: 0.124, lotus_pad: 0.15, lotus_stem: 0.15, lotus_flower: 0.176 };
// the sun's depth map: what the buildings (and tree crowns) hide from the sun
const SUN_RES = quality === 'low' ? 2048 : 4096;
const sunTarget = new THREE.WebGLRenderTarget(SUN_RES, SUN_RES, { depthBuffer: true });
sunTarget.depthTexture = new THREE.DepthTexture(SUN_RES, SUN_RES);
sunTarget.depthTexture.type = THREE.UnsignedIntType;
const sunMap = {
  tSunDepth: { value: sunTarget.depthTexture },
  uSunVP: { value: new THREE.Matrix4() },
  uSunMap: { value: new THREE.Vector3(1 / SUN_RES, 0.0004, params.get('selfshade') === '0' ? 0 : 1) },
};
const SUN_LAYER = 1;
const shadeTint = new THREE.Vector3(1, 1, 1);
const litGain = { value: 1 };
const parkTime = { value: 0 };
function finishFor(name, index) {
  if (name === 'park_lake') return 6;
  if (name === 'park_falls') return 7;
  const building = list[index]?.name;
  if (building === 'spcc_city_near' || building === 'spcc_city_far') return 4;
  if (building === 'spcc_school' && name === 'm_wall_red') return 1;
  if (name === 'm_granite' || name === 'sandstone') return 2;
  if (name === 'm_glass_blue') return 5;
  if (name === 'glazing' || name === 'light' || name.startsWith('m_glass')) return 3;
  return 0;
}
const materials = new Map();
// spcc-dev: skinned = true paints a rigged person (figureVertex adds the bones to the same vertex step)
function celFor(src, building, skinned = false, cache = true) {
  const name = src.name || 'x';
  // The city, tram and school reuse paint names for different surfaces.
  const key = [name, building, src.color?.getHex(), src.map?.uuid, skinned].join('|');
  if (cache && materials.has(key)) return materials.get(key);
  const c = src.color ? src.color.clone() : new THREE.Color(0.5, 0.5, 0.5);
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: skinned ? figureVertex : buildingVertex,
    fragmentShader: buildingFragment,
    uniforms: {
      ...field.uniforms,
      uBase: { value: new THREE.Vector3(c.r, c.g, c.b) },
      uParkTime: parkTime,
      uFinish: { value: finishFor(name, building) },
      uInk: { value: (INK[name] ?? 0.11) + (building % 2) * 0.012 },
      uHasMap: { value: src.map ? 1 : 0 },
      tBase: { value: src.map ?? null },
      uShadeTint: { value: shadeTint },
      uLitGain: litGain,
      ...sunMap,
    },
    side: THREE.DoubleSide,
    defines: params.get('sundebug') === '1' ? { SUN_DEBUG: 1 } : {},
  });
  if (cache) materials.set(key, m);
  return m;
}

const site = new THREE.Group();
scene.add(site);
// 府门 rev14 v4 自带北踏跺（2026-11-18），甬道文件里的临时北踏跺不再显示
const hidden = (name) => /_col$/.test(name) || /_colgroup$/.test(name) || /_lod[12]$/.test(name) || /_lod[12]_/.test(name);
const shadowCasters = [];
async function addGlb(g, t, index, keep) {
  const root = g.scene;
  root.position.set(t[0], t[1], t[2] + 0); // gltf (X, Z, -Y)
  // site Y -> three z = 140 - Y; gltf z is -Y, so shift by 140
  root.position.z += 140;
  root.traverse((o) => {
    if (o.name && hidden(o.name)) o.visible = false;
  });
  root.traverse((o) => {
    if (!o.isMesh) return;
    let p = o;
    let show = true;
    while (p) {
      if (p.visible === false) show = false;
      p = p.parent;
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!show || (keep && !keep(o)) || mats.some((m) => m.name === 'm_foliage' || m.name === 'm_trunk') && !keep) {
      o.visible = false;
      return;
    }
    o.material = Array.isArray(o.material) ? o.material.map((m) => celFor(m, index)) : celFor(o.material, index);
    o.layers.enable(SUN_LAYER);
    shadowCasters.push(o);
  });
  site.add(root);
}
say('正在繪製校舍和樹木…', 'Drawing the campus and trees…');
await Promise.all(list.map((b, i) => addGlb(loaded[i], b.t, i)));
if (list.some((b) => b.name === 'spcc_school')) addPortico(site, celFor, shadowCasters, SUN_LAYER);
const tramLine = await (await fetch(base + 'tram.json')).json();
const animatePark = hongKongPark(site, celFor);
const updateTram = peakTram(site, celFor, tramLine, setEye, canvas);
let inCabin = false;
function setTram(trip) {
  inCabin = trip.view === 'inside';
  updateTram(trip);
}
setTram({ from: 0, to: 0, progress: 1, view: null });
mark('buildings');

// ---------------------------------------------------------------- ?figures=1: characters and statues for a colour check
// (taoverse_render v1: do the flat-painted figures sit with PV's own colours?) A line-up in the 二门 courtyard.
const figureVertex = /* glsl */ `
${COMMON}
#include <skinning_pars_vertex>
out vec3 vWorld;
out vec3 vN;
out vec2 vUv;
void main() {
  vec3 transformed = vec3(position);
  vec3 objectNormal = vec3(normal);
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 w = m * vec4(transformed, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(m) * objectNormal);
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
if (params.get('figures') === '1') {
  const FIG = [
    ['nvzhu_rigify_v3.glb', -5.6], ['nanzhu_rigify_v3.glb', -4.0], ['daozhang_rigify_v3.glb', -2.4], ['xiaofan_rigify_v3.glb', -0.8],
    ['azi_quad_v1.glb', 0.6], ['tsf_statue_wangchang.glb', 2.2], ['tsf_statue_zhaosheng.glb', 3.8], ['statue.glb', 5.8],
  ];
  const ray = new THREE.Raycaster();
  const groundTop = (x, z, from = 6) => {
    ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
    ray.far = from + 2;
    const hits = ray.intersectObjects(shadowCasters.filter((o) => {
      const b = o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox;
      if (!b) return true;
      const w = b.clone().applyMatrix4(o.matrixWorld);
      return x >= w.min.x && x <= w.max.x && z >= w.min.z && z <= w.max.z && w.min.y < 3;
    }), false);
    return hits.length ? hits[0].point.y : heightAt(x, z);
  };
  site.updateMatrixWorld(true);
  // ?figpos=X,Y,yaw;X,Y,yaw;...: put the people (not the statues) at these site places instead of the 二门 line-up
  const figpos = params.get('figpos') ? params.get('figpos').split(';').map((s) => s.split(',').map(Number)) : null;
  for (const [k, [file, X]] of FIG.entries()) {
    if (figpos && !figpos[k]) continue;
    const g = await loader.loadAsync(base + 'fig/' + file);
    const root = g.scene;
    const x = figpos ? figpos[k][0] : X;
    const z = 140 - (figpos ? figpos[k][1] : 96);
    if (figpos && figpos[k][2] != null) root.rotation.y = figpos[k][2];
    root.position.set(x, groundTop(x, z, figpos ? 1.2 : 6) + 0.01, z); // under a roof or a crown: cast from just above head height
    if (g.animations.length) {
      const mixer = new THREE.AnimationMixer(root);
      const clip = g.animations.find((a) => a.name === 'idle') ?? g.animations[0];
      mixer.clipAction(clip).play();
      mixer.update(0.4);
    }
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const made = mats.map((src) => {
        const c = src.color ? src.color : new THREE.Color(1, 1, 1);
        return new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: o.isSkinnedMesh ? figureVertex : buildingVertex,
          fragmentShader: buildingFragment,
          uniforms: {
            ...field.uniforms,
            uBase: { value: new THREE.Vector3(c.r, c.g, c.b) },
            uInk: { value: 0.23 },
            uHasMap: { value: src.map ? 1 : 0 },
            tBase: { value: src.map ?? null },
            uShadeTint: { value: shadeTint },
            uLitGain: litGain,
            ...sunMap,
          },
          side: THREE.DoubleSide,
        });
      });
      o.material = Array.isArray(o.material) ? made : made[0];
      o.frustumCulled = false;
      o.layers.enable(SUN_LAYER);
    });
    scene.add(root);
    const bb = new THREE.Box3().setFromObject(root), sz = bb.getSize(new THREE.Vector3());
    console.log('figure', file, sz.x.toFixed(2), sz.y.toFixed(2), sz.z.toFixed(2));
  }
  mark('figures');
}

// ---------------------------------------------------------------- trees: PV's grown trees, our places and kinds
const SPECIES = {
  camphor: { o: { trunk: 4.5, girth: 0.62, crown: 7.5, rise: 13, limbs: 7, clump: 2.5, fill: 26, cards: 70, spray: 1.05 }, seed: 11 },
  huai: { o: { trunk: 4.2, girth: 0.32, crown: 3.6, rise: 5.2, limbs: 5, clump: 1.5, fill: 11, cards: 40, spray: 0.95 }, seed: 23 }, // a clear bole, as the 甬道 槐 are
  guihua: { o: { trunk: 0.8, girth: 0.14, crown: 2.2, rise: 4.2, limbs: 5, clump: 1.05, fill: 12, cards: 34, spray: 0.7 }, seed: 37 },
  // forms PV does not grow (forms.js)
  yuanbai: { grow: growColumn, o: { height: 9, radius: 1.8, girth: 0.26, clumps: 54, clump: 1.05, cards: 22, spray: 0.55 }, seed: 51 },
  luohansong: { grow: growTiered, o: { height: 7, radius: 2.0, girth: 0.24, tiers: 5, pad: 1.3, cards: 24, spray: 0.55 }, seed: 61 },
  chuiliu: { grow: growWillow, o: { height: 7, radius: 3.0, trunk: 2.6, girth: 0.3, limbs: 7, tresses: 16, clump: 1.15, cards: 16, spray: 0.85 }, seed: 71, leaf: 'willow' },
  bamboo: { grow: growBamboo, o: { height: 6.2, culms: 9, spread: 1.1, girth: 0.035, clump: 0.42, cards: 8, spray: 0.55 }, seed: 81, leaf: 'bamboo', culm: true },
  // 幽篁径: 毛竹 (tall, clear lower stems, leaves only in the top third, leaning toward the path) and 慈竹 (dense, arching)
  moso: { grow: growBamboo, o: { height: 15, culms: 7, spread: 1.5, girth: 0.06, clump: 0.75, cards: 10, spray: 0.7, lean: 0.1, leafFrom: 0.58, leafStep: 0.065 }, seed: 83, leaf: 'bamboo', culm: true },
  cizhu: { grow: growBamboo, o: { height: 8, culms: 16, spread: 0.9, girth: 0.035, clump: 0.6, cards: 10, spray: 0.65, droop: 0.22, leafFrom: 0.45 }, seed: 87, leaf: 'bamboo', culm: true },
};
const RAMPS = TSF_LOOK.ramps(look);
const { trees } = await (await fetch(base + 'params_trees.json')).json();
const placed = trees.filter((t) => SPECIES[t.species]);
const leafTex = leafTexture();
const leafTexOf = { willow: narrowLeafTexture('willow'), bamboo: narrowLeafTexture('bamboo') };
const ramp = (frag, r) =>
  frag
    .replace('vec3 col = mix(vec3(0.014, 0.1, 0.1), vec3(0.035, 0.2, 0.12), smoothstep(0.3, 0.42, tone));', 'vec3 col = mix(uR0, uR1, smoothstep(0.3, 0.42, tone));')
    .replace('col = mix(col, vec3(0.1, 0.36, 0.12), smoothstep(0.56, 0.68, tone));', 'col = mix(col, uR2, smoothstep(0.56, 0.68, tone));')
    .replace('col = mix(col, vec3(0.3, 0.56, 0.15), smoothstep(0.84, 0.92, tone));', 'col = mix(col, uR3, smoothstep(0.84, 0.92, tone));')
    .replace('vec3 col = mix(vec3(0.014, 0.1, 0.1), vec3(0.035, 0.19, 0.115), smoothstep(0.3, 0.42, tone));', 'vec3 col = mix(uR0, uR1 * 0.95, smoothstep(0.3, 0.42, tone));')
    .replace('col = mix(col, vec3(0.09, 0.33, 0.11), smoothstep(0.58, 0.7, tone));', 'col = mix(col, uR2 * 0.92, smoothstep(0.58, 0.7, tone));')
    .replace('layout(location = 0) out vec4 outC;', 'layout(location = 0) out vec4 outC;\nuniform vec3 uR0, uR1, uR2, uR3;');
const treeGroup = new THREE.Group();
scene.add(treeGroup);
const kinds = {};
const updateTrees = [];
const cards = quality === 'low' ? 0.6 : quality === 'medium' ? 0.8 : 1;
const matrix = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
for (const [name, sp] of Object.entries(SPECIES)) {
  const mine = placed.filter((t) => t.species === name);
  if (!mine.length) continue;
  const kind = (sp.grow ?? growTree)(sp.seed, { ...sp.o, cards: Math.max(2, Math.round(sp.o.cards * cards)) });
  const nominal = kind.height; // the grown tree's own height, so H in params_zhiwu.json is the height you see
  kinds[name] = { kind, nominal };
  const r = RAMPS[name] ?? RAMPS.default;
  const ru = { uR0: { value: new THREE.Vector3(...r[0]) }, uR1: { value: new THREE.Vector3(...r[1]) }, uR2: { value: new THREE.Vector3(...r[2]) }, uR3: { value: new THREE.Vector3(...r[3]) } };
  const leafM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: leafVertex, fragmentShader: ramp(leafFragment, r), uniforms: { ...field.uniforms, tLeaf: { value: leafTexOf[sp.leaf] ?? leafTex }, ...ru }, side: THREE.DoubleSide, alphaToCoverage: true });
  const coreM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: leafVertex, fragmentShader: ramp(coreFragment, r), uniforms: { ...field.uniforms, tLeaf: { value: leafTex }, ...ru }, side: THREE.DoubleSide });
  const woodM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: woodVertex, fragmentShader: sp.culm ? culmFragment : woodFragment, uniforms: field.uniforms });
  const leaves = new THREE.InstancedMesh(kind.leaves, leafM, mine.length);
  const wood = new THREE.InstancedMesh(kind.wood, woodM, mine.length);
  const core = new THREE.InstancedMesh(kind.core, coreM, mine.length);
  const transforms = new Float32Array(mine.length * 16);
  mine.forEach((t, i) => {
    const x = t.site[0];
    const z = 140 - t.site[1];
    const H = t.size.H ?? nominal;
    const s = H / nominal;
    // the crown as wide as zhiwu_v1 says (R), within reason of the height's scale
    const nw = t.size.R ? THREE.MathUtils.clamp(t.size.R / kind.crown / s, 0.7, 1.4) : 1;
    t.three = [x, z, s, name, nw];
    // yaw: given (radians, site frame, toward +X at 0, +Y at π/2) or a scatter; local +x is three +x, site +Y is three -z
    q.setFromAxisAngle(up, t.yaw != null ? t.yaw : ((i * 2.399) % 6.283) + t.site[0]);
    matrix.compose(new THREE.Vector3(x, Math.max(field.heightAt(x, z), t.z ?? -Infinity), z), q, new THREE.Vector3(s * nw, s * (0.95 + 0.1 * ((i * 7) % 5) * 0.25), s * nw));
    matrix.toArray(transforms, i * 16);
  });
  updateTrees.push(addTreeLod(treeGroup, transforms, kind, sp.o, wood, core, leaves, SUN_LAYER));
}
const view = { eye: new THREE.Vector3(15.45, 23.2, 161.8), at: new THREE.Vector3(15.65, 25.55, 145.25), fov: 46 };
for (const update of updateTrees) update(view.eye.x, view.eye.z);
if (zhuhai) {
  // 府外竹海: thousands of 毛竹 clumps, in 40 m chunks. Each chunk is a THREE.LOD: the full 幽篁径 毛竹 near the
  // camera, a lighter one (4 culms, fewer leaf cards) beyond NEAR_M. Chunks are culled by the frustum.
  const LEVELS = [70, 190]; // full 毛竹 nearer than 70 m, a light one to 190 m, a very light one beyond
  const sp = SPECIES.moso;
  const grow = (o) => growBamboo(sp.seed, { ...o, cards: Math.max(2, Math.round(o.cards * cards)) });
  const full = kinds.moso?.kind ?? grow(sp.o);
  // the lighter kinds make up in crown what they lose in culms: bigger, solid leaf balls, so the sea stays a sea from above
  const lite = grow({ ...sp.o, culms: 4, spread: 1.4, clump: 1.6, cards: 5, leafFrom: 0.55, leafStep: 0.09, sides: 4, rows: 6, coreDetail: 0 });
  const far = grow({ ...sp.o, culms: 3, spread: 1.4, clump: 2.7, cards: 3, leafFrom: 0.55, leafStep: 0.1, sides: 3, rows: 2, coreDetail: 0 });
  const r = RAMPS.moso ?? RAMPS.default;
  const ru = { uR0: { value: new THREE.Vector3(...r[0]) }, uR1: { value: new THREE.Vector3(...r[1]) }, uR2: { value: new THREE.Vector3(...r[2]) }, uR3: { value: new THREE.Vector3(...r[3]) } };
  const leafM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: leafVertex, fragmentShader: ramp(leafFragment, r), uniforms: { ...field.uniforms, tLeaf: { value: leafTexOf.bamboo }, ...ru }, side: THREE.DoubleSide, alphaToCoverage: true });
  const coreM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: leafVertex, fragmentShader: ramp(coreFragment, r), uniforms: { ...field.uniforms, tLeaf: { value: leafTex }, ...ru }, side: THREE.DoubleSide });
  const woodM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: woodVertex, fragmentShader: culmFragment, uniforms: field.uniforms });
  const nominal = full.height;
  const centre = new THREE.Vector3();
  const sea = new THREE.Group();
  let n = 0;
  for (const ids of Object.values(zhuhai.chunks)) {
    const cs = ids.map((k) => zhuhai.clumps[k]);
    centre.set(0, 0, 0);
    for (const c of cs) centre.add(new THREE.Vector3(c[0], c[2], 140 - c[1]));
    centre.divideScalar(cs.length);
    const lod = new THREE.LOD();
    lod.position.copy(centre);
    for (const [kind, dist] of [[full, 0], [lite, LEVELS[0]], [far, LEVELS[1]]]) {
      const g = new THREE.Group();
      const parts = [new THREE.InstancedMesh(kind.wood, woodM, cs.length), new THREE.InstancedMesh(kind.core, coreM, cs.length), new THREE.InstancedMesh(kind.leaves, leafM, cs.length)];
      cs.forEach((c, i) => {
        const s = c[3] / nominal;
        q.setFromAxisAngle(up, c[4]);
        matrix.compose(new THREE.Vector3(c[0] - centre.x, Math.max(field.heightAt(c[0], 140 - c[1]), c[2]) - centre.y, 140 - c[1] - centre.z), q, new THREE.Vector3(s, s, s));
        for (const m of parts) m.setMatrixAt(i, matrix);
      });
      for (const m of parts) m.computeBoundingSphere();
      parts[0].layers.enable(SUN_LAYER);
      parts[1].layers.enable(SUN_LAYER);
      g.add(...parts);
      lod.addLevel(g, dist);
    }
    sea.add(lod);
    n += cs.length;
  }
  treeGroup.add(sea);
  // their shade on the ground, with the other trees' (cast() below reads placed[].three)
  if (kinds.moso) for (const c of zhuhai.clumps) placed.push({ three: [c[0], 140 - c[1], c[3] / nominal, 'moso', 1] });
  console.log('zhuhai', n, 'clumps in', Object.keys(zhuhai.chunks).length, 'chunks');
}
{
  // 荷: pads and flowers in the 百花池 patches, painted like the buildings
  const patches = trees
    .filter((t) => t.species === 'lotus')
    .map((t, i) => ({ x: t.site[0], z: 140 - t.site[1], y: t.z ?? 0, rx: t.size.rx ?? 2, ry: t.size.ry ?? 1.5, seed: 400 + i }));
  if (patches.length) {
    const g = growLotus(patches);
    const LOTUS = { pads: ['lotus_pad', 0.12, 0.3, 0.08], stems: ['lotus_stem', 0.16, 0.3, 0.07], flowers: ['lotus_flower', 0.9, 0.42, 0.52] };
    for (const [k, [name, r, gg, b]] of Object.entries(LOTUS)) {
      const mesh = new THREE.Mesh(g[k], celFor({ name, color: new THREE.Color(r, gg, b) }, 98));
      mesh.frustumCulled = false;
      treeGroup.add(mesh);
    }
  }
}
mark('trees');

// ---------------------------------------------------------------- shade on the ground: trees (R), buildings (G)
const RES = 2048;
const shadeData = new Uint8Array(RES * RES * 2);
const shade = new THREE.DataTexture(shadeData, RES, RES, THREE.RGFormat, THREE.UnsignedByteType);
shade.minFilter = shade.magFilter = THREE.LinearFilter;
shade.unpackAlignment = 1;
field.uniforms.tShade.value = shade;
const extentMin = field.uniforms.uExtentMin.value;
const texel = EXTENT / RES;
function cast(sunDir) {
  shadeData.fill(0);
  const flat = Math.hypot(sunDir.x, sunDir.z) || 1e-3;
  const sx = sunDir.x / flat;
  const sz = sunDir.z / flat;
  const slope = flat / Math.max(sunDir.y, 0.12);
  // crowns: as PV's trees.js lays them
  for (const t of placed) {
    if (!t.three) continue;
    const [x, z, s, name, nw] = t.three;
    const { kind } = kinds[name];
    const r = kind.crown * s * nw * 1.02;
    const long = Math.hypot(r, kind.height * 0.28 * s * slope);
    const cx = x - sx * kind.crownY * s * slope;
    const cz = z - sz * kind.crownY * s * slope;
    const reach = long + 2;
    const i0 = Math.max(0, Math.floor((cx - reach - extentMin.x) / texel));
    const i1 = Math.min(RES - 1, Math.ceil((cx + reach - extentMin.x) / texel));
    const j0 = Math.max(0, Math.floor((cz - reach - extentMin.y) / texel));
    const j1 = Math.min(RES - 1, Math.ceil((cz + reach - extentMin.y) / texel));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = extentMin.x + (i + 0.5) * texel - cx;
        const dz = extentMin.y + (j + 0.5) * texel - cz;
        const al = (dx * sx + dz * sz) / long;
        const ac = (-dx * sz + dz * sx) / r;
        const d = Math.hypot(al, ac);
        if (d >= 1.08) continue;
        const ang = Math.atan2(ac, al);
        const edge = 0.9 + 0.09 * Math.sin(ang * 5 + x) + 0.06 * Math.sin(ang * 9 + z);
        const v = 255 * (1 - THREE.MathUtils.smoothstep(d, edge - 0.16, edge + 0.04));
        const at = (i + j * RES) * 2;
        if (v > shadeData[at]) shadeData[at] = v;
      }
    }
  }
  // buildings: every triangle above the paving, pushed down the sun's line onto the ground, filled
  const v = new THREE.Vector3();
  const P = [0, 0, 0, 0, 0, 0];
  const ux = -sunDir.x / sunDir.y;
  const uz = -sunDir.z / sunDir.y;
  const fill = (ax, az, bx, bz, cx, cz) => {
    const minx = Math.max(0, Math.floor((Math.min(ax, bx, cx) - extentMin.x) / texel));
    const maxx = Math.min(RES - 1, Math.ceil((Math.max(ax, bx, cx) - extentMin.x) / texel));
    const minz = Math.max(0, Math.floor((Math.min(az, bz, cz) - extentMin.y) / texel));
    const maxz = Math.min(RES - 1, Math.ceil((Math.max(az, bz, cz) - extentMin.y) / texel));
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    for (let j = minz; j <= maxz; j++) {
      const pz = extentMin.y + (j + 0.5) * texel;
      for (let i = minx; i <= maxx; i++) {
        const px = extentMin.x + (i + 0.5) * texel;
        const w0 = (bx - px) * (cz - pz) - (bz - pz) * (cx - px);
        const w1 = (cx - px) * (az - pz) - (cz - pz) * (ax - px);
        const w2 = (ax - px) * (bz - pz) - (az - pz) * (bx - px);
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) shadeData[(i + j * RES) * 2 + 1] = 255;
      }
    }
  };
  const inst = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  site.updateMatrixWorld(true);
  for (const o of shadowCasters) {
    const g = o.geometry;
    const pos = g.attributes.position;
    const index = g.index;
    const n = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < n; k++) {
      world.copy(o.matrixWorld);
      if (o.isInstancedMesh) {
        o.getMatrixAt(k, inst);
        world.multiply(inst);
      }
      const tris = index ? index.count / 3 : pos.count / 3;
      for (let t = 0; t < tris; t++) {
        let high = 0;
        for (let c = 0; c < 3; c++) {
          const vi = index ? index.getX(t * 3 + c) : t * 3 + c;
          v.fromBufferAttribute(pos, vi).applyMatrix4(world);
          const ground = heightAt(v.x, v.z);
          const h = v.y - ground;
          if (h > high) high = h;
          P[c * 2] = v.x + ux * h;
          P[c * 2 + 1] = v.z + uz * h;
        }
        if (high < 0.3) continue;
        fill(P[0], P[1], P[2], P[3], P[4], P[5]);
      }
    }
  }
  shade.needsUpdate = true;
}

// Keep the depth map local so that sash bars and columns cast readable shadows.
// The large baked ground shade remains valid over the entire site.
const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
sunCam.layers.set(SUN_LAYER);
const sunDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
const siteBox = new THREE.Box3();
const shadowCentre = new THREE.Vector3(10, 19, 132);
const shadowSize = new THREE.Vector3(118, 38, 66);
function sunShadow(sunDir) {
  const centre = shadowCentre;
  siteBox.setFromCenterAndSize(centre, shadowSize);
  const radius = siteBox.getSize(new THREE.Vector3()).length() / 2;
  sunCam.position.copy(centre).addScaledVector(sunDir, radius + 20);
  sunCam.up.set(0, 1, 0);
  sunCam.lookAt(centre);
  sunCam.updateMatrixWorld(true);
  // fit the frustum to the box's corners, seen from the sun
  const inv = sunCam.matrixWorldInverse;
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? siteBox.max.x : siteBox.min.x, i & 2 ? siteBox.max.y : siteBox.min.y, i & 4 ? siteBox.max.z : siteBox.min.z).applyMatrix4(inv);
    lo.min(p);
    hi.max(p);
  }
  sunCam.left = lo.x - 2;
  sunCam.right = hi.x + 2;
  sunCam.bottom = lo.y - 2;
  sunCam.top = hi.y + 2;
  sunCam.near = Math.max(0.1, -hi.z - 30);
  sunCam.far = -lo.z + 5;
  sunCam.updateProjectionMatrix();
  sunMap.uSunVP.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
  // 4 cm of depth, whatever the range
  sunMap.uSunMap.value.y = (params.has('sunbias') ? Number(params.get('sunbias')) : 0.04) / (sunCam.far - sunCam.near);
  timings.sunRange = Math.round(sunCam.far - sunCam.near);
  const before = renderer.getRenderTarget();
  const auto = renderer.autoClear;
  renderer.setRenderTarget(sunTarget);
  renderer.autoClear = true;
  renderer.clear(true, true, true);
  scene.overrideMaterial = sunDepthMaterial;
  renderer.render(scene, sunCam);
  scene.overrideMaterial = null;
  renderer.setRenderTarget(before);
  renderer.autoClear = auto;
  return { texel: (sunCam.right - sunCam.left) / SUN_RES, range: sunCam.far - sunCam.near };
}

sky.setHour(hour0);
if (look === 'zimo') {
  frame.grade.uInkCol.value.set(0.48, 0.39, 0.36);
  frame.grade.uSat.value = 1.08;
}
cast(sky.sunDir);
const sunInfo = sunShadow(sky.sunDir);
timings.sunTexelCm = Math.round(sunInfo.texel * 1000) / 10;
mark('shade');
field.setWind(Math.atan2(0.03, -1) + 0.9, 3.5);

function place() {
  for (const update of updateTrees) update(view.eye.x, view.eye.z);
  const eye = view.eye;
  if (Math.abs(eye.x - shadowCentre.x) > 42 || Math.abs(eye.z - shadowCentre.z) > 30 || Math.abs(eye.y - shadowCentre.y) > 14) {
    shadowCentre.copy(eye);
    sunShadow(sky.sunDir);
  }
  camera.position.copy(view.eye);
  camera.lookAt(view.at);
  camera.fov = view.fov;
  camera.aspect = renderer.domElement.width / renderer.domElement.height;
  camera.updateProjectionMatrix();
}
const people = {};
const crowd = new Crowd();
const nearbyPeople = community(loader,base,field,crowd,(name,map)=>celFor({name:'m_person_'+name,map,color:new THREE.Color(1,1,1)},0,true,false));
const indoors = interiorView(renderer,people,nearbyPeople,crowd);
function drawInside(level, x, y, heading, pitch, student, dt, elapsed) {
  for (const mixer of mixers) mixer.update(dt);
  indoors.draw(level, x, y, heading, pitch, student.model, dt, elapsed);
}
const updateWeather = weather(scene, field, quality === 'low');
let conditions = 'sun';
const setWeather = mode => { conditions = mode; };
let campusHour = hour0;
function tick(dt, elapsed = 0) {
  indoors.leave();
  for (const mixer of mixers) mixer.update(dt);
  place();
  parkTime.value += dt;
  animatePark(dt,camera);
  const { session } = phaseAt(elapsed);
  // Rebuilding the city-wide shadow texture for each short period stalls mobile frames.
  const hour = session.id === 'math' ? timetable[0].hour : session.id === 'science' ? timetable[2].hour : session.hour;
  const relit = !params.has('hour') && hour !== campusHour;
  if (relit) {
    campusHour = hour;
    sky.setHour(campusHour, true);
    cast(sky.sunDir);
    sunShadow(sky.sunDir);
  }
  updateWeather(conditions,camera,dt,relit,inCabin);
  crowd.begin(null);
  updateGate(elapsed,camera);
  const pickup = session.id === 'arrival' || session.id === 'home';
  for (const [slot, name] of ['principal', 'father', 'mother'].entries()) {
    if (!made[name]) continue;
    const present = name === 'principal' ? session.id === 'arrival' : pickup;
    const root = made[name].root;
    root.visible = present;
    if (present) crowd.add(root.position.x, 140 - root.position.z);
    field.ground.uniforms.uGuests.value[slot].w = present ? 1.4 : 0;
  }
  const walker=field.uniforms.uWalker.value;
  nearbyPeople(scene,camera,dt,undefined,walker.x,140-walker.y,undefined,pickup);
  field.update(dt, camera);
  frame.update(dt, camera);
  sky.update(dt, camera);
  frame.exposure = sky.exposure * (look === 'zimo' ? TSF_LOOK.exposure : 1);
  renderer.info.autoReset = false;
  renderer.info.reset();
  frame.render(scene, camera);
}
/** Site coordinates (Blender: X east, Y north, Z up) and a Blender lens (mm, 36 mm film across) to the camera. */
function setView(eye, target, lens) {
  view.eye.set(eye[0], eye[2], 140 - eye[1]);
  view.at.set(target[0], target[2], 140 - target[1]);
  const aspect = renderer.domElement.width / renderer.domElement.height;
  const hf = 2 * Math.atan(18 / lens);
  view.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / aspect));
}
/** spcc-dev: camera straight from three coordinates (the walk page's follow camera) */
function setEye(eye, at, fov) {
  view.eye.set(eye[0], eye[1], eye[2]);
  view.at.set(at[0], at[1], at[2]);
  if (fov) view.fov = fov;
}
// spcc-dev PR 5: a stand-in student built from simple shapes. Since the people change it is used only when the packed scene
// has no people/ files (see tools/README). 1.62 m tall,
// facing +z in its own frame; place() turns it to a heading (0 = north, clockwise) and pose() swings arms and legs.
const STUDENT_PAINT = {
  boy: { shirt: [0.92, 0.92, 0.89], lower: [0.1, 0.11, 0.17], dress: false }, // white shirt, dark navy trousers
  girl: { shirt: [0.12, 0.22, 0.62], lower: [0.12, 0.22, 0.62], dress: true }, // cobalt-blue cheongsam
};
const SKIN = [0.87, 0.71, 0.6];
// a different ink number for each paint, so an outline is drawn where shirt meets skin or trousers
Object.assign(INK, { m_student_shirt: 0.228, m_student_lower: 0.254, m_student_skin: 0.28, m_student_black: 0.306, m_student_sock: 0.332 });
const studentPaint = (name, rgb) => celFor({ name, color: new THREE.Color(...rgb) }, 0);
function limb(radius, length, mat) {
  const g = new THREE.CylinderGeometry(radius, radius * 0.9, length, 10);
  g.translate(0, -length / 2, 0); // hangs from its top, so it swings at the hip or shoulder
  return new THREE.Mesh(g, mat);
}
function makeDrawnStudent(kind) {
  const p = STUDENT_PAINT[kind];
  const shirt = studentPaint('m_student_shirt', p.shirt);
  const lower = studentPaint('m_student_lower', p.lower);
  const skin = studentPaint('m_student_skin', SKIN);
  const black = studentPaint('m_student_black', [0.08, 0.08, 0.09]);
  const sock = studentPaint('m_student_sock', [0.95, 0.95, 0.93]);
  const body = new THREE.Group();
  const legs = [-0.09, 0.09].map((x) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.84, 0);
    hip.add(limb(0.072, 0.78, p.dress ? skin : lower));
    if (p.dress) {
      const s = limb(0.062, 0.2, sock);
      s.position.y = -0.58;
      hip.add(s);
    }
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), black);
    shoe.position.set(0, -0.8, 0.04);
    hip.add(shoe);
    body.add(hip);
    return hip;
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.56, 12), shirt);
  torso.position.y = 1.1;
  body.add(torso);
  if (p.dress) {
    // a cheongsam is straight and ends just below the knee
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.48, 14), shirt);
    skirt.position.y = 0.62;
    body.add(skirt);
  } else {
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 12), lower);
    hips.position.y = 0.82;
    body.add(hips);
  }
  const arms = [-0.21, 0.21].map((x) => {
    const sh = new THREE.Group();
    sh.position.set(x, 1.34, 0);
    sh.add(limb(0.055, 0.24, shirt));
    const fore = limb(0.045, 0.42, skin);
    fore.position.y = -0.24;
    sh.add(fore);
    body.add(sh);
    return sh;
  });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), skin);
  head.position.y = 1.5;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * (p.dress ? 0.72 : 0.55)), black);
  hair.position.set(0, 1.51, -0.01);
  if (p.dress) {
    const accessory = (radius, scale, position, mat) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), mat);
      mesh.scale.set(...scale);
      mesh.position.set(...position);
      body.add(mesh);
    };
    accessory(0.124, [1.03, 1.27, 0.95], [0, 1.49, -0.037], black);
    accessory(0.068, [1, 0.97, 0.93], [0, 1.465, -0.137], black);
    accessory(0.076, [0.7, 1.88, 0.78], [0, 1.36, -0.175], black);
    accessory(0.165, [1.15, 0.48, 0.94], [0, 1.335, 0], shirt);
    accessory(0.087, [1, 0.81, 1], [0, 1.378, 0], shirt);
    const bag = studentPaint('bag', [0.036, 0.063, 0.088]);
    const flap = studentPaint('flap', [0.08, 0.121, 0.174]);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.017, 6, 24), bag);
      m.position.set(side * 0.13, 1.2, -0.048);
      m.rotation.y = Math.PI * 0.5;
      body.add(m);
    }
    accessory(0.17, [0.93, 1.18, 0.49], [0, 1.11, -0.187], bag);
    accessory(0.135, [1, 0.7, 0.33], [0, 1.14, -0.239], flap);
    accessory(0.026, [1, 0.81, 0.26], [0, 1.108, -0.282], studentPaint('buckle', [0.7, 0.49, 0.19]));
  }
  body.add(head, hair, new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), skin).translateY(1.4));
  body.traverse((o) => (o.frustumCulled = false));
  body.visible = false;
  scene.add(body);
  return {
    model: body,
    place(x, y, z, heading) {
      body.position.set(x, y, z);
      body.rotation.y = Math.PI - heading;
      body.visible = true;
      field.uniforms.uWalker.value.set(x, z, 0.83, 1.43);
    },
    pose(phase, amount) {
      const a = Math.sin(phase) * 0.55 * amount;
      legs[0].rotation.x = a;
      legs[1].rotation.x = -a;
      arms[0].rotation.x = -a * 0.8;
      arms[1].rotation.x = a * 0.8;
      body.position.y += Math.abs(Math.cos(phase)) * 0.03 * amount;
    },
    hide() {
      body.visible = false;
      field.uniforms.uWalker.value.w = 0;
    },
    strides: { walk: 1.15, run: 2.2 },
  };
}

// spcc-dev people: the Tripo people, rigged by tools/characters/rig_m2m.py on the Mesh2Motion skeleton (CC0) with
// its idle, walk and run clips; each glb's scene extras give the metres one walk and one run cycle cover. They face +z in their own frame and are painted with the
// buildings' two-tone shader plus skinning. They stay off the sun layer: they cast simple ground shadows instead.
const PEOPLE = ['boy', 'girl', 'principal', 'father', 'mother', ...castAssets];
Object.assign(INK, { m_person_boy: 0.358, m_person_girl: 0.384, m_person_principal: 0.41, m_person_father: 0.436, m_person_mother: 0.462 });
const served = new Set(((await (await fetch(base + 'manifest.json')).json()).files ?? []).map((f) => f.path));
await Promise.all(
  PEOPLE.filter((n) => served.has(`people/spcc_${n}.glb`)).map(async (n) => {
    people[n] = await loader.loadAsync(`${base}people/spcc_${n}.glb`);
  }),
);
mark('people');
function personMaterial(name,map,skinned=true,color=new THREE.Color(1,1,1)){
  return celFor({ name: 'm_person_' + name, map, color }, 0, skinned);
}
const updateGate=gateTraffic(people,scene,field,personMaterial,crowd);
const mixers = [];
const made = {};
function makePerson(name) {
  if (made[name]) return made[name];
  const g = people[name];
  g.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.material = personMaterial(name,o.material.map);
    o.frustumCulled = false;
  });
  const mixer = new THREE.AnimationMixer(g.scene);
  mixers.push(mixer);
  const act = Object.create(null);
  for (const clip of g.animations) {
    // Tripo exports can contain Blender suffixes such as "idle.001".
    const key = clip.name.replace(/\.\d+$/, '').toLowerCase();
    if (act[key] || !['idle', 'walk', 'run'].includes(key)) continue;
    act[key] = mixer.clipAction(clip);
    act[key].play().setEffectiveWeight(key === 'idle' ? 1 : 0);
  }
  scene.add(g.scene);
  made[name] = { root: g.scene, act };
  return made[name];
}
// a person who stands in one place: site X, Y and a heading (0 = north, clockwise), idling from a given moment
function standPerson(name, X, Y, heading, t) {
  const { root, act } = makePerson(name);
  const z = 140 - Y;
  root.position.set(X, field.heightAt(X, z), z);
  root.rotation.y = Math.PI - heading;
  if (act.idle) act.idle.time = t;
  const slot = ['principal', 'father', 'mother'].indexOf(name);
  field.ground.uniforms.uGuests.value[slot].set(X, z, 0.75, 1.4);
}
const TURN = Math.PI * 2;
const smooth = (a) => a * a * (3 - 2 * a);
// The walk and run clips share one cycle (the left foot lands a quarter of the way in), so they are posed at the
// same share of their cycle: the walk page moves the phase on by the distance walked over this person's strides,
// and the feet keep to the ground at any speed, against a wall too. Only the idle runs on the clock.
function makeStudent(kind) {
  if (!people[kind]) return makeDrawnStudent(kind);
  const { root, act } = makePerson(kind);
  root.visible = false;
  if (!act.idle || !act.walk || !act.run) return makeDrawnStudent(kind);
  for (const a of [act.walk, act.run]) a.setEffectiveTimeScale(0);
  return {
    model: root,
    place(x, y, z, heading) {
      root.position.set(x, y, z);
      root.rotation.y = Math.PI - heading;
      root.visible = true;
      field.uniforms.uWalker.value.set(x, z, 0.83, 1.43);
    },
    pose(phase, amount, run = 0) {
      const at = ((phase / TURN) % 1 + 1) % 1;
      const w = smooth(amount);
      act.walk.time = at * act.walk.getClip().duration;
      act.run.time = at * act.run.getClip().duration;
      act.idle.setEffectiveWeight(1 - w);
      act.walk.setEffectiveWeight(w * (1 - run));
      act.run.setEffectiveWeight(w * run);
    },
    hide() {
      root.visible = false;
      field.uniforms.uWalker.value.w = 0;
    },
    strides: { walk: root.userData.walk_stride, run: root.userData.run_stride },
  };
}
// The principal welcomes whoever comes in at the MacDonnell Road front gate; two parents wait beside her.
if (people.principal) standPerson('principal', 18, -10.2, Math.PI, 0.5);
if (people.father) standPerson('father', 16.3, -12.6, Math.atan2(1.7, 2.4), 1.2);
if (people.mother) standPerson('mother', 19.8, -12.8, Math.atan2(-1.8, 2.6), 2.1);
tick(1 / 30);
$('loading').style.display = 'none';
window.__tsf = { practice: indoors.practice, crowd, setWeather, setTram, drawInside, relight: (h) => { sky.setHour(h); cast(sky.sunDir); sunShadow(sky.sunDir); }, ready: true, timings, renderer, scene, camera, field, frame, sky, setView, setEye, heightAt: field.heightAt, makeStudent, tick, people: () => Object.keys(people), info: () => renderer.info };
