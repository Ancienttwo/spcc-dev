// The two looks the prototype compares. "pv": Painted Valley's own colours. "zimo": the same renderer with its
// colour numbers moved towards 紫墨35 (taoverse_style_preview_v1/画风定稿参数.json main_ziyun35). Every number
// changed here is listed in PV方案_参数清单.json; nothing else in the pipeline differs between the two.
import { KEYS } from './sky.js';

// the locked palette, linear (画风定稿参数.json, main_ziyun35)
const Z = {
  skyTop: [0.2471, 0.3327, 0.4973],
  skyHor: [0.8814, 0.8289, 0.7255],
  fog: [0.7343, 0.7615, 0.7241],
  skyAmb: [0.287, 0.33, 0.4825],
  cloudCol: [0.9717, 0.9411, 0.8391],
  ink: [0.0197, 0.0166, 0.0447],
  wash: [0.6863, 0.6523, 0.7296],
  // 紫墨35's own natTint (画风规范 §草和树)
  natTint: [0.85, 0.97, 1.05],
  // 紫墨35's grass is a soft sage; PV's is a bright lime: keep 55% of its colour
  natSat: 0.55,
};
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** c's hue and saturation at the brightness of `like` */
const asBright = (c, like) => c.map((v) => (v * lum(like)) / lum(c));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// what each daytime key (sun 27 and 50 degrees up) becomes; golden hour and sunset move half as far
function zimoKey(k, strength) {
  const out = { ...k };
  out.amb = mix(k.amb, asBright(Z.skyAmb, k.amb), strength);
  out.zenith = mix(k.zenith, asBright(Z.skyTop, [0.18, 0.26, 0.5]), strength);
  out.mid = mix(k.mid, mix(Z.skyTop, Z.skyHor, 0.45), strength);
  out.horizon = mix(k.horizon, Z.skyHor, strength);
  out.fog = mix(k.fog, Z.fog, strength);
  out.fogSun = mix(k.fogSun, [0.98, 0.88, 0.72], strength);
  out.cloudLit = mix(k.cloudLit, Z.cloudCol.map((v) => v * 1.25), strength);
  out.cloudMid = mix(k.cloudMid, [0.74, 0.72, 0.78], strength);
  out.cloudShade = mix(k.cloudShade, [0.47, 0.45, 0.6], strength);
  out.cloudUnder = mix(k.cloudUnder, [0.38, 0.36, 0.52], strength);
  return out;
}

export const TSF_LOOK = {
  exposure: 1.0,
  apply() {
    for (let i = 0; i < KEYS.length; i++) Object.assign(KEYS[i], zimoKey(KEYS[i], KEYS[i].e >= 27 ? 1 : 0.5));
  },
  /** after createFrame / createField: the last pass and the growing things' tint */
  grade(frame, field, look) {
    if (look !== 'zimo') return;
    // ink: PV darkens the colour under the line to (0.2, 0.14, 0.15) of itself; 紫墨 wants it purple-black
    const ink = Z.ink.map((v) => v / Math.max(...Z.ink));
    frame.grade.uInkCol.value.set(0.22 * ink[0] + 0.02, 0.22 * ink[1] + 0.02, 0.26 * ink[2]);
    frame.grade.uSat.value = 1.0;
    frame.grade.uWash.value.set(...Z.wash, 0.077);
    frame.grade.uVignette.value = 0.24;
    field.uniforms.uNatTint.value.set(...Z.natTint);
    field.uniforms.uNatSat.value = Z.natSat;
  },
  pave(look) {
    return look === 'zimo' ? [132, 127, 122] : [128, 124, 116];
  },
  /** leaf colour ramps, darkest to lightest, linear. default = PV's own broadleaf ramp. */
  ramps() {
    return {
      default: [[0.014, 0.1, 0.1], [0.035, 0.2, 0.12], [0.1, 0.36, 0.12], [0.3, 0.56, 0.15]],
      camphor: [[0.016, 0.1, 0.09], [0.04, 0.21, 0.11], [0.12, 0.38, 0.12], [0.36, 0.6, 0.17]],
      huai: [[0.014, 0.1, 0.1], [0.035, 0.2, 0.12], [0.1, 0.36, 0.12], [0.3, 0.56, 0.15]],
      guihua: [[0.012, 0.07, 0.06], [0.03, 0.14, 0.09], [0.07, 0.26, 0.1], [0.2, 0.4, 0.13]],
      yuanbai: [[0.01, 0.06, 0.07], [0.02, 0.11, 0.1], [0.05, 0.2, 0.13], [0.14, 0.32, 0.18]],
      luohansong: [[0.012, 0.08, 0.07], [0.03, 0.15, 0.1], [0.08, 0.28, 0.12], [0.22, 0.44, 0.16]],
      // taoverse_render v1: the new forms (forms.js), in PV's own greens
      bamboo: [[0.016, 0.09, 0.05], [0.045, 0.21, 0.07], [0.13, 0.4, 0.09], [0.36, 0.62, 0.13]],
      chuiliu: [[0.02, 0.1, 0.05], [0.06, 0.25, 0.07], [0.18, 0.46, 0.1], [0.46, 0.68, 0.16]],
    };
  },
};
