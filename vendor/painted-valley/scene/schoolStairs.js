import * as T from 'three';
import {
  buildings,
  levelName,
  elevation,
  HALF_HALL as A,
  LENGTH as L,
  STAIR_START as S,
  RUN,
  LANDING,
  BACK,
  bridges,
  SPORTS,
  EAST_X,
  GYM_DOOR,
  bridgeAt,
  hasGym,
} from '../../../src/walk/interior.ts';

function opensOntoLink(wing, n, side) {
  return (bridgeAt(wing, n) && side === (wing === 'main' ? 1 : -1)) || (hasGym(wing, n) && side === -1);
}

export function circulation(kit) {
  const { box, round, solid, sign, picture, ivory, brass, oak, trim } = kit;
  function rail(x, y, z, dy, dz, w, color) {
    const g = new T.BoxGeometry(w, w, Math.hypot(dy, dz)).rotateX(Math.atan2(dz, dy));
    solid(g, color, x, y + dy / 2, z + dz / 2);
  }
  function flight(x, h, rise, side, paint) {
    const count = Math.round(rise / 0.164),
      step = RUN / count,
      riser = rise / count;
    const asc = side < 0;
    for (let j = 0; j < count; j++) {
      const top = h + (asc ? j + 1 : count - j) * riser;
      const y = S + (j + 0.5) * step;
      // The tread and its nosing partition the surface. Even a few millimetres of
      // overlap with the landing produce coplanar triangles on the first step.
      const edge = 0.048,
        dir = asc ? 1 : -1;
      box(x + (side * A) / 2, y, top - 0.156, A - 0.08, step, 0.24, 0xbfab87);
      box(x + (side * A) / 2, y + (dir * edge) / 2, top - 0.018, A - 0.08, step - edge, 0.036, 0xf1dfbd);
      box(x + (side * A) / 2, y - (dir * (step - edge)) / 2, top - 0.018, A - 0.08, edge, 0.036, paint);
      round(x + side * 0.105, y, top + 0.43, 0.022, 0.86, trim);
    }
    for (const dx of [0.105, A - 0.11])
      rail(x + side * dx, S, h + 0.96 + (asc ? 0 : rise), RUN, asc ? rise : -rise, 0.085, oak);
  }
  for (const [wing, b] of Object.entries(buildings)) {
    const x = b.x,
      paint = wing === 'main' ? 0x265849 : 0x23546b;
    const bottom = elevation(wing, b.min),
      top = elevation(wing, b.max) + b.rise;
    box(x, BACK, (top + bottom) / 2, A * 2, 0.14, top - bottom, ivory);
    box(x, (BACK + L) / 2, top, A * 2, BACK - L, 0.12, ivory);
    for (let n = b.min; n <= b.max; n++) {
      const h = elevation(wing, n),
        half = b.rise / 2;
      box(x, (S + L) / 2, h - 0.075, A * 2, S - L, 0.15, 0xd8c6a0);
      box(x, L + 0.14, h + b.rise - 0.31, A * 2, 0.27, 0.31, paint);
      const route = hasGym(wing, n)
        ? ['← 體育館　東翼 →', 'GYM    •    EAST WING']
        : bridgeAt(wing, n)
          ? wing === 'main'
            ? ['東翼　→', 'EAST WING']
            : ['←　主樓', 'MAIN BLOCK']
          : ['樓梯', 'STAIRS'];
      picture(sign(...route), x, L - 0.01, h + b.rise - 0.33, 1.96, 0.34);
      for (const side of [-1, 1]) {
        const open = opensOntoLink(wing, n, side);
        const start = open ? S : L;
        // Under a doorway, bury the wall cap inside the slab, not flush with its walking face.
        const wall = (lo, hi, height) =>
          box(x + side * A, (lo + hi) / 2, h + height / 2, 0.13, hi - lo, height, ivory);
        if (!open && opensOntoLink(wing, n + 1, side)) {
          wall(L, S, b.rise - 0.075);
          wall(S, BACK, b.rise);
        } else wall(start, BACK, b.rise);
        box(x + side * (A - 0.075), (start + BACK) / 2, h + 0.52, 0.04, BACK - start, 1.04, paint);
        if (open) {
          const angle = (-side * Math.PI) / 2;
          box(x + side * A, (L + S) / 2, h + b.rise - 0.39, 0.18, S - L, 0.46, paint);
          const label =
            wing === 'east'
              ? ['主樓', 'MAIN BLOCK']
              : side < 0
                ? ['體育館', 'SPORTS HALL']
                : ['東翼', 'EAST WING'];
          picture(sign(...label), x + side * (A - 0.12), (L + S) / 2, h + b.rise - 0.39, 2, 0.44, angle);
        } else {
          picture(
            sign(levelName(n), wing === 'main' ? 'MAIN BLOCK' : 'EAST WING'),
            x + side * (A - 0.1),
            (L + S) / 2,
            h + 1.8,
            1.7,
            0.68,
            (-side * Math.PI) / 2,
          );
        }
        const next = n - side,
          closed = next > b.max || next < b.min;
        if (closed) box(x + (side * A) / 2, S, h + half, A, 0.16, b.rise, ivory);
        const title = closed ? '止步' : (side < 0 ? '↑  ' : '↓  ') + levelName(next);
        const sub = closed ? 'END' : side < 0 ? 'UP' : 'DOWN';
        box(x + (side * A) / 2, S, h + b.rise - 0.39, A, 0.2, 0.48, paint);
        picture(
          sign(title, sub, closed ? '#694635' : '#214b42'),
          x + (side * A) / 2,
          S - 0.12,
          h + b.rise - 0.39,
          1.52,
          0.45,
        );
      }
      if (n === b.max) continue;
      flight(x, h, half, -1, paint);
      flight(x, h + half, half, 1, paint);
      box(x, (LANDING + BACK) / 2, h + half - 0.09, 2 * A, BACK - LANDING, 0.18, 0xe5d7ba);
      box(x, BACK - 0.112, h + half + 0.52, 2 * A, 0.1, 1.05, paint);
      for (const side of [-1, 1]) {
        picture(
          sign(side < 0 ? '→  ' + levelName(n + 1) : levelName(n) + '  ←', side < 0 ? 'UP' : 'DOWN'),
          x + side * 1.14,
          BACK - 0.12,
          h + half + 1.67,
          1.81,
          0.61,
        );
      }
      box(x, BACK - 0.2, h + half + 2.56, 2.3, 0.18, 0.11, 0xfff3cf);
    }
  }
  function link(from, to, h0, h1, label, sub) {
    const length = to - from;
    const ramp = (x, y, z, w, d, h, c) => {
      const g = new T.BoxGeometry(w, h, d);
      g.applyMatrix4(new T.Matrix4().makeShear((h1 - h0) / length, 0, 0, 0, 0, 0));
      solid(g, c, x, y, h0 + z + ((h1 - h0) * (x - from)) / length);
    };
    const mid = (from + to) / 2;
    ramp(mid, 20, -0.08, length, 4, 0.16, 0xe2cea7);
    ramp(mid, 20, 2.97, length, 4, 0.16, 0xf2e9d2);
    for (const side of [-1, 1]) {
      const y = 20 + side * 2;
      ramp(mid, y, 0.49, length, 0.14, 0.98, 0x375f58);
      ramp(mid, y, 1, length, 0.21, 0.095, oak);
      ramp(mid, 20 + side * 1.66, 0.004, length, 0.05, 0.008, brass);
      for (let i = 0; i < length; i += 2.5) {
        ramp(from + i, y, 1.96, 0.104, 0.12, 1.9, ivory);
        if (side === 1) ramp(from + i, 20, 2.83, 0.105, 4, 0.115, oak);
      }
      ramp(mid, y, 2.04, length, 0.055, 0.066, ivory);
    }
    for (const side of [-1, 1]) {
      const x = mid + side * 0.09,
        z = (h0 + h1) / 2 + 2.61;
      picture(
        sign(side === -1 ? label[0] : label[1], side === -1 ? sub[0] : sub[1]),
        x,
        20,
        z,
        2.04,
        0.54,
        (side * Math.PI) / 2,
      );
    }
    ramp(mid, 20, 2.62, 0.14, 2.14, 0.63, trim);
  }
  // Low roofs, windows and camphor crowns beyond the covered walks.
  for (let i = 0; i < 16; i++) {
    const x = -15 + i * 3.7;
    const h = 21 + 5 * Math.sin(i * 4.2);
    box(x, 36, h - 7, 3.56, 4, 14, 0xc1b7a2);
    for (let r = 0; r < 6; r++)
      for (const dx of [-1, 0, 1]) box(x + dx, 33.96, h - r * 1.6 - 1, 0.68, 0.12, 1, 0x74949a);
    for (let j = 0; j < 6; j++) {
      const geo = new T.IcosahedronGeometry(1.85, 0).scale(1, 0.88, 1);
      solid(
        geo,
        [0x466758, 0x62814e, 0x799454][j % 3],
        x + Math.cos(j * 3.1),
        32.5 + Math.sin(j * 2),
        18 + 3.8 * Math.cos(i * 2) + j * 0.37,
        j,
      );
    }
  }
  for (const b of bridges)
    link(
      A,
      EAST_X - A,
      elevation('main', b.main),
      elevation('east', b.east),
      ['東翼　' + levelName(b.east), '主樓　' + levelName(b.main)],
      ['EAST WING', 'MAIN BLOCK'],
    );
  link(
    GYM_DOOR,
    -A,
    elevation('main', SPORTS),
    elevation('main', SPORTS),
    ['主樓　2/F', '體育館'],
    ['MAIN BLOCK', 'SPORTS HALL'],
  );
}
