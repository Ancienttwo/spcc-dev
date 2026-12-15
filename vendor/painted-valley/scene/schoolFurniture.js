// All solid furniture uses the footprint from the same plan as the player's collision tests.
import * as T from 'three';
import { pianoX, pianoSlots, phrases } from '../../../src/walk/activities.ts';
import { DESK_SEAT_OFFSET, HALF_HALL, HALF_WIDTH } from '../../../src/walk/interior.ts';

export function furnish(plan, kit) {
  const { solid, box, round, sign, picture, painted, shadow, green, ivory, oak, trim, brass } = kit;
  const honey = 0xc58a4f,
    iron = 0x353e39;
  const palette = [0x9e4836, 0x294756, 0xd3ac61, 0x637348, 0x6e3731, 0x2d5a52, 0xdbcaa0];
  function legs(x, y, w, d, h, color) {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        box(x + a * (w / 2 - 0.075), y + b * (d / 2 - 0.075), h / 2, 0.055, 0.055, h, color);
  }
  function book(x, y, h, i) {
    box(x, y, h, 0.24, 0.17, 0.031, palette[i % 7], 0.16);
    box(x, y, h, 0.238, 0.173, 0.019, ivory, 0.16);
  }
  function seat(x, y, w, d, direction = 1) {
    box(x, y, 0.45, w, d, 0.075, oak);
    box(x, y - direction * d * 0.44, 0.78, w, 0.062, 0.25, honey);
    for (const k of [-1, 1]) box(x + k * (w / 2 - 0.06), y - direction * d * 0.44, 0.63, 0.052, 0.05, 0.56, trim);
    legs(x, y, w, d, 0.44, iron);
  }
  for (const f of plan.furniture) {
    const { x, y, w, d, kind } = f;
    shadow(x, y, w * 1.42 + 0.4, d * 1.32 + 0.37);
    switch (kind) {
      case 'pingpong':
        legs(x, y, w, d, 0.72, iron);
        box(x, y, 0.74, w, d, 0.065, 0x145880);
        for (const side of [-1, 1]) {
          box(x, y + side * (d / 2 - 0.012), 0.775, w, 0.021, 0.008, ivory);
          box(x + side * (w / 2 - 0.01), y, 0.775, 0.021, d, 0.008, ivory);
        }
        box(x, y, 0.775, w, 0.012, 0.008, ivory);
        box(x, y, 0.85, 0.014, d + 0.18, 0.15, iron);
        box(x, y, 0.93, 0.018, d + 0.18, 0.014, ivory);
        break;
      case 'lockers':
        for (let i = 0; i < 12; i++) {
          const xx = x - w / 2 + ((i + 0.5) * w) / 12,
            s = y % 9 < 4.5 ? 1 : -1;
          box(xx, y, 1.02, w / 12 - 0.012, d, 2.04, i % 2 ? 0x497373 : 0x527e7b);
          box(xx - 0.14, y + (s * d) / 2, 1.02, 0.04, 0.04, 0.19, brass);
          for (let j = 0; j < 4; j++) box(xx, y + (s * d) / 2, 1.63 + j * 0.047, 0.32, 0.022, 0.016, iron);
        }
        break;
      case 'mat':
        box(x, y, 0.046, w, d, 0.092, 0x487f94);
        for (const s of [-1, 1]) box(x + s * 0.84, y, 0.098, 0.045, d, 0.01, ivory);
        break;
      case 'weights':
        legs(x, y, w, d, 0.86, iron);
        for (const h of [0.35, 0.83]) {
          box(x, y, h, w, d, 0.07, 0x54605f);
          for (let i = -1; i <= 1; i++) {
            box(x + i * 0.47, y, h + 0.14, 0.36, 0.044, 0.04, brass);
            for (const s of [-1, 1])
              solid(
                new T.CylinderGeometry(0.105, 0.105, 0.1, 10).rotateZ(Math.PI / 2),
                iron,
                x + i * 0.47 + s * 0.135,
                y,
                h + 0.14,
              );
          }
        }
        break;
      case 'bed':
        legs(x, y, w, d, 0.57, iron);
        box(x, y, 0.61, w, d, 0.19, ivory);
        box(x - 0.75, y, 0.77, 0.43, d * 0.72, 0.12, 0xffffff);
        box(x + 0.35, y, 0.736, 1.4, d, 0.063, 0x74a9ab);
        break;
      case 'computers':
        box(x, y + 0.21, 0.75, w, 0.78, 0.08, honey);
        legs(x, y + 0.21, w, 0.78, 0.72, trim);
        for (const dx of [-0.54, 0.54]) {
          seat(x + dx, y - 0.4, 0.48, 0.41);
          box(x + dx, y + 0.39, 1.08, 0.62, 0.39, 0.56, 0xcfc9a8);
          box(x + dx, y + 0.19, 1.1, 0.5, 0.02, 0.4, 0x244859);
          box(x + dx, y - 0.033, 0.817, 0.55, 0.176, 0.05, ivory);
          box(x + dx + 0.35, y - 0.04, 0.827, 0.093, 0.14, 0.066, ivory);
        }
        break;
      case 'plant':
        round(x, y, 0.27, 0.244, 0.52, 0xa85438, 0.16);
        round(x, y, 0.53, 0.265, 0.09, 0xc77651);
        round(x, y, 0.58, 0.23, 0.02, trim);
        for (let i = 0; i < 12; i++) {
          const angle = i * 2.4,
            length = 0.28 + i * 0.018;
          const leaf = new T.SphereGeometry(1, 6, 4).scale(0.082, length, 0.038).rotateZ(0.18 + i * 0.083);
          solid(
            leaf,
            [0x336148, 0x558148, 0x697b36][i % 3],
            x - 0.18 * Math.cos(angle),
            y - 0.18 * Math.sin(angle),
            0.86 + (i % 4) * 0.05,
            angle,
          );
        }
        break;
      case 'desk':
        box(x, y + 0.23, 0.76, w, 0.61, 0.07, honey);
        box(x, y + 0.23, 0.62, w - 0.09, 0.52, 0.2, oak);
        legs(x, y + 0.23, w, 0.55, 0.6, iron);
        seat(x, y - DESK_SEAT_OFFSET, 0.43, 0.4);
        book(x - 0.24, y + 0.18, 0.815, Math.round(Math.abs(x * 3 + y)));
        break;
      case 'shelf':
        box(x, y, 1.15, w, 0.08, 2.3, trim);
        for (const side of [-1, 1]) box(x + side * (w / 2 - 0.035), y, 1.15, 0.07, d, 2.3, oak);
        for (let i = 0; i <= 6; i++) {
          box(x, y, 0.15 + i * 0.36, w, d, 0.055, oak);
          if (i === 6) break;
          for (let j = 0; j < Math.floor((w - 0.16) / 0.086); j++) {
            const h = 0.21 + 0.096 * Math.abs(Math.cos(j * 3.7 + i));
            const bx = x - w / 2 + 0.13 + j * 0.086,
              by = y + (y < 4.5 ? 0.139 : -0.139);
            box(bx, by, 0.18 + i * 0.36 + h / 2, 0.079, 0.236, h, palette[(j * 3 + i * 2) % 7]);
            if (j % 3 !== 1) box(bx, by, 0.238 + i * 0.36, 0.078, 0.24, 0.018, brass);
          }
        }
        break;
      case 'bench':
        if (d > w) {
          box(x, y, 0.47, w, d, 0.11, honey);
          legs(x, y, w, d, 0.46, trim);
          box(x + Math.sign(x) * 0.27, y, 0.79, 0.09, d, 0.56, oak);
        } else {
          const reverse = plan.rooms.some(r => r.use === 'dining' && y > r.center && x * r.side > 0);
          seat(x, y, w, d, reverse ? -1 : 1);
        }
        break;
      case 'stage':
        box(x, y, 0.21, w, d, 0.42, oak);
        box(x, y, 0.45, w, d, 0.08, honey);
        for (const side of [-1, 1])
          for (let i = 0; i < 7; i++)
            round(x + side * (w / 2 - 0.14 - i * 0.155), y + 0.85, 2, 0.13, 3.24, i % 2 ? 0x892d32 : 0x672231);
        box(x - 1.64, y - 0.67, 0.99, 0.58, 0.36, 0.98, trim);
        box(x - 1.64, y - 0.67, 1.5, 0.73, 0.49, 0.09, honey);
        break;
      case 'piano':
        box(x, y + 0.12, 0.66, w, 0.63, 1.32, 0x302925);
        box(x, y - 0.31, 0.74, w, 0.42, 0.096, 0x211d1d);
        for (let i = 0; i < 42; i++) {
          const px = x + pianoX(i);
          box(px, y - 0.328, 0.807, 0.048, 0.31, 0.04, ivory);
          if (![2, 6].includes(i % 7)) box(px + 0.025, y - 0.25, 0.851, 0.03, 0.18, 0.05, 0x241c16);
        }
        for (const k of [-1, 1]) box(x + k * (w / 2 - 0.08), y - 0.32, 0.38, 0.12, 0.15, 0.75, trim);
        box(x, y - 0.215, 1.06, 0.67, 0.03, 0.39, ivory);
        picture(painted(660, 360, (ctx, width, height) => {
          ctx.fillStyle = '#fff8db';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#382f28';
          ctx.textAlign = 'center';
          ctx.font = 'italic 28px Georgia';
          ctx.fillText('Andante', width / 2, 42);
          for (const top of [84, 226]) {
            for (let i = 0; i < 5; i++) ctx.fillRect(32, top + 16 * i, width - 64, 2);
            for (const dx of [32, 330, 626]) ctx.fillRect(dx, top, 3, 66);
            phrases[0].forEach((note, i) => {
              const xx = 72 + 74 * i, yy = top + (top === 84 ? 80 - pianoSlots[note] * 8 : 48 - (i % 4) * 8);
              if (yy > top + 72) ctx.fillRect(xx - 17, yy, 34, 2);
              ctx.beginPath();
              ctx.ellipse(xx, yy, 11, 7, -.34, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillRect(xx + 8, yy - 46, 2.5, 46);
            });
          }
        }), x, y - .236, 1.06, .65, .36);
        break;
      case 'easel':
        for (const dx of [-0.37, 0.37]) box(x + dx, y, 0.91, 0.055, 0.075, 1.82, oak);
        box(x, y - 0.1, 1.35, 1.1, 0.06, 0.91, honey);
        picture(
          painted(340, 270, (c, w, h) => {
            c.fillStyle = '#eddcb5';
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#de8360';
            c.beginPath();
            c.arc(160 + 50 * Math.sin(x), 77, 36, 0, 7);
            c.fill();
            for (let i = 0; i < 3; i++) {
              c.fillStyle = ['#91a795', '#56756b', '#354e54'][i];
              c.beginPath();
              c.moveTo(0, h);
              for (let j = 0; j <= w; j += 4) c.lineTo(j, 124 + 42 * i + 31 * Math.sin(j * 0.014 + x + i));
              c.lineTo(w, h);
              c.fill();
            }
          }),
          x,
          y - 0.14,
          1.35,
          1.02,
          0.82,
        );
        break;
      case 'serving':
        box(x, y, .48, w-.06, d-.07, .96, green);
        box(x, y, .98, w, d, .075, ivory);
        for (const offset of [-.5,0,.5]) {
          box(x+offset, y, 1.05, .42, .55, .075, 0x949da1);
          box(x+offset, y, 1.095, .37, .49, .024, offset===0 ? 0x89a153 : offset<0 ? 0xca693b : 0xffe6b2);
        }
        break;
      case 'meal':
        legs(x, y, w, d, .74, iron);
        box(x, y, .76, w, d, .075, honey);
        for (const offset of [-1.5,-.5,.5,1.5]) {
          const xx=x+offset;
          box(xx,y,.81,.62,.43,.02,green);
          round(xx-.06,y,.87,.124,.095,ivory,.075);
          round(xx-.06,y,.92,.11,.015,0xe5b678);
          round(xx+.18,y+.09,.9,.054,.16,0x97c4bb);
          for(const dy of [-.14,-.115]) box(xx+.04,y+dy,.835,.26,.012,.012,oak);
        }
        break;
      case 'counter':
        box(x, y, 0.48, w - 0.09, d - 0.1, 0.94, oak);
        box(x, y, 0.98, w, d, 0.09, honey);
        for (let i = 0; i < 4; i++) book(x + 0.45, y, 1.05 + 0.033 * i, i);
        round(x - 0.55, y, 1.18, 0.08, 0.31, green);
        break;
      case 'lab':
      case 'table':
        box(x, y, 0.78, w, kind === 'lab' ? d : 0.83, 0.09, kind === 'lab' ? iron : honey);
        legs(x, y, w, 0.78, 0.76, trim);
        if (kind === 'lab') {
          box(x, y, 0.4, w - 0.09, d - 0.1, 0.72, green);
          for (let i = -2; i <= 2; i++) {
            round(x + i * 0.68, y, 0.98, 0.105, 0.31, palette[i + 2], 0.14);
            round(x + i * 0.68, y, 1.2, 0.044, 0.18, ivory);
            round(x + i * 0.68, y, 1.31, 0.05, 0.055, oak);
          }
        } else {
          for (const t of [-1, 1]) {
            seat(x + t * 0.64, y - 0.61, 0.47, 0.37);
            book(x + t * 0.66, y, 0.845, t + 3);
            round(x + t * 0.95, y + 0.23, 1, 0.022, 0.36, brass);
            round(x + t * 0.95, y + 0.23, 1.22, 0.105, 0.17, green, 0.2);
          }
        }
        break;
    }
  }
  for (const r of plan.rooms) {
    if (r.use === 'library' || r.use === 'office') continue;
    const x = ((HALF_HALL + HALF_WIDTH) / 2) * r.side,
      y = r.center + 4.33;
    if (r.use === 'classroom' || r.use === 'lab' || r.use === 'music') {
      box(x, y, 2, 5.08, 0.085, 1.82, oak);
      box(x, y - 0.063, 1.13, 5.12, 0.17, 0.085, honey);
      const chalk = painted(1400, 480, (c, w, h) => {
        c.fillStyle = '#244b40';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#f4efd3';
        c.font = '52px serif';
        if (r.use === 'music') {
          for (let row = 0; row < 2; row++) {
            for (let i = 0; i < 5; i++) c.fillRect(60, 98 + row * 195 + i * 24, 1270, 2);
            for (let i = 0; i < 12; i++) c.fillText('♩', 95 + i * 104, 180 + row * 195 - 24 * (i % 3));
          }
        } else {
          c.fillText(r.use === 'lab' ? '折 射　 Refraction' : '幾 何　 Geometry', 74, 98);
          c.font = 'italic 58px Georgia';
          c.fillText(r.use === 'lab' ? 'n₁ sin θ₁ = n₂ sin θ₂' : 'a² + b² = c²', 106, 267);
          c.strokeStyle = '#efe8b5';
          c.lineWidth = 5;
          if (r.use === 'lab') {
            c.fillRect(770, 240, 560, 4);
            c.setLineDash([16, 14]);
            c.fillRect(1048, 51, 3, 361);
            c.setLineDash([]);
            c.beginPath();
            c.moveTo(836, 52);
            c.lineTo(1050, 240);
            c.lineTo(1134, 408);
            c.stroke();
            return;
          }
          c.font = 'italic 42px Georgia';
          c.fillText('a', 745, 262);
          c.fillText('b', 1000, 430);
          c.fillText('c', 1055, 192);
          c.beginPath();
          c.moveTo(808, 95);
          c.lineTo(808, 372);
          c.lineTo(1220, 372);
          c.closePath();
          c.stroke();
          c.strokeRect(808, 337, 35, 35);
        }
      });
      picture(chalk, x, y - 0.049, 2, 4.9, 1.67);
    } else picture(sign(r.zh, r.en.toUpperCase()), x, y - 0.08, 2.51, 3.35, 0.93);
  }
}
