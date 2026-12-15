import * as T from 'three';
import { hoop } from '../../../src/walk/activities.ts';
import { COURT, courtBlocks } from '../../../src/walk/interior.ts';

function courtPaint(c, w, h) {
  c.scale(w / 34, h / 20);
  c.translate(17, 10);
  for (let i = 0; i < 120; i++) {
    for (let j = -1; j < 12; j++) {
      const n = (17 * i + 29 * j + 53) % 25;
      c.fillStyle = `rgb(${189 + n},${130 + n},${73 + n * 0.7})`;
      c.fillRect(-17 + 3 * j + (i % 3), -10 + i / 6, 2.998, 0.162);
    }
  }
  const line = (x, y, X, Y) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  };
  const circle = (x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.stroke();
  };
  c.strokeStyle = '#fff4dc';
  c.lineWidth = 0.068;
  c.strokeRect(-14, -7.5, 28, 15);
  line(0, -7.5, 0, 7.5);
  c.fillStyle = '#175857';
  circle(0, 0, 1.83);
  c.fill();
  c.fillStyle = '#ffe8ad';
  c.font = 'bold .58px Georgia';
  c.textAlign = 'center';
  c.fillText('SPCC', 0, 0.2);
  for (let k = 0; k < 2; k++) {
    c.rotate(Math.PI);
    c.fillStyle = '#24595a';
    c.fillRect(8.2, -2.45, 5.8, 4.9);
    c.strokeRect(8.2, -2.45, 5.8, 4.9);
    circle(8.2, 0, 1.8);
    c.beginPath();
    c.arc(12.4, 0, 6.75, Math.PI * 0.57, Math.PI * 1.43);
    c.stroke();
    for (const s of [-1, 1]) line(10.93, s * 6.59, 14, s * 6.59);
    c.beginPath();
    c.arc(12.4, 0, 1.25, Math.PI * 0.5, Math.PI * 1.5);
    c.stroke();
  }
  c.strokeStyle = '#853f2bb0';
  c.lineWidth = 0.04;
  for (const center of [-8, 8]) {
    c.strokeRect(center - 3.05, -6.7, 6.1, 13.4);
    for (const k of [-1, 1]) {
      line(center - 3.05, k * 1.98, center + 3.05, k * 1.98);
      line(center - 3.05, k * 5.94, center + 3.05, k * 5.94);
      line(center, k * 1.98, center, k * 6.7);
      line(center + k * 2.59, -6.7, center + k * 2.59, 6.7);
    }
  }
}

export function sportsHall(kit) {
  const { box, solid, round, sign, painted, picture, scene, green, ivory, trim } = kit;
  const { x, y, w, d } = COURT;
  const floor = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshLambertMaterial({ map: painted(2048, 1200, courtPaint) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(x, 0, -y);
  scene.add(floor);
  box(x, y, 9, w, d, 0.2, ivory);
  for (const s of [-1, 1]) {
    const edge = y + (s * d) / 2;
    box(x, edge, 4.5, w, 0.16, 9, ivory);
    box(x, edge - s * 0.12, 1.42, w, 0.16, 2.84, green);
    for (let k = -15; k <= 15; k += 3) {
      box(x + k, edge - s * 0.12, 6.66, 2.7, 0.1, 2.35, 0xb0d7df);
      for (const dx of [-0.68, 0, 0.68]) box(x + k + dx, edge - s * 0.21, 6.66, 0.056, 0.12, 2.4, ivory);
      box(x + k, edge - s * 0.22, 6.6, 2.7, 0.1, 0.058, ivory);
      box(x + k, edge - s * 0.34, 5.4, 2.9, 0.4, 0.12, trim);
    }
    const end = x + (s * w) / 2;
    if (s < 0) box(end, y, 4.5, 0.2, d, 9, ivory);
    else {
      for (const k of [-1, 1]) box(end, y + k * 6, 4.5, 0.2, 8, 9, ivory);
      box(end, y, 6, 0.2, 4, 6, ivory);
      picture(sign('主樓　2/F', 'MAIN BLOCK'), end - 0.12, y, 3.65, 3.35, 0.86, -Math.PI / 2);
    }
    for (const k of [-1, 1]) {
      box(end - s * 0.13, y + k * 6.2, 1.08, 0.12, 7.42, 2.16, green);
      for (let j = 0; j < 3; j++) {
        const by = y + k * (4.44 + j * 1.72);
        const index = k * s > 0 ? 2 - j : j;
        const flag = painted(240, 640, (c, w, h) => {
          c.fillStyle = j % 2 ? '#983d2e' : '#245953';
          c.fillRect(0, 0, w, h);
          c.lineWidth = 4;
          c.strokeStyle = '#edcd86';
          c.strokeRect(10, 10, w - 20, h - 20);
          c.fillStyle = '#ffebbe';
          c.textAlign = 'center';
          c.font = 'bold 148px "Songti TC",serif';
          c.fillText(['信', '望', '愛'][index], 120, 341);
          c.font = 'bold 31px Georgia';
          c.fillText(['FAITH', 'HOPE', 'LOVE'][index], 120, 410);
        });
        box(end - s * 0.16, by, 7.55, 0.15, 1.49, 0.09, trim);
        picture(flag, end - s * 0.22, by, 5.82, 1.28, 3.36, (-s * Math.PI) / 2);
      }
    }
  }
  const lamp = painted(8, 8, (c) => {
    c.fillStyle = '#fff7d4';
    c.fillRect(0, 0, 8, 8);
  });
  for (let dx = -15; dx <= 15; dx += 5) {
    box(x + dx, y, 8, 0.17, d, 0.24, 0x364748);
    box(x + dx, y, 8.84, 0.19, d, 0.11, 0x364748);
    for (let i = -9; i <= 9; i += 2) {
      const brace = new T.BoxGeometry(0.1, 0.11, 2.15).rotateX(i % 4 === 1 || i % 4 === -3 ? 0.37 : -0.37);
      solid(brace, 0x445354, x + dx, y + i, 8.42);
    }
    for (const dy of [-6, 0, 6]) {
      box(x + dx, y + dy, 7.71, 0.71, 2.35, 0.29, 0x56605e);
      picture(lamp, x + dx, y + dy, 7.55, 0.68, 2.3).rotation.x = Math.PI / 2;
    }
  }
  for (const b of courtBlocks) {
    if (b.w > b.d) {
      const s = Math.sign(b.y - y);
      for (let n = 0; n < 4; n++) {
        const cy = y + s * (8.31 + n * 0.47);
        box(x, cy, 0.172 * (n + 1), b.w, 0.47, 0.344 * (n + 1), 0x925a35);
        box(x, cy, 0.344 * (n + 1), b.w, 0.48, 0.067, 0xd99e59);
        for (let j = -16; j <= 16; j++) {
          if (j % 6 === 0) continue;
          box(
            x + j * 0.66,
            cy + 0.09 * s,
            0.344 * (n + 1) + 0.14,
            0.59,
            0.15,
            0.26,
            n % 2 ? 0x296660 : 0x327972,
          );
        }
      }
      continue;
    }
    const s = Math.sign(b.x - x);
    box(b.x, y, 1.04, b.w, b.d, 2.08, green);
    box(b.x, y, 2.77, 0.21, 0.24, 1.58, trim);
    const back = x + s * 12.8;
    box((b.x + back) / 2, y, 3.48, 2.4, 0.19, 0.15, trim);
    box(back, y, 3.51, 0.078, 1.83, 1.08, 0xfff9d8);
    for (const k of [-1, 1]) {
      box(back - s * 0.045, y + k * 0.3, 3.31, 0.019, 0.046, 0.49, 0xc33c22);
      box(back - s * 0.045, y, 3.31 + 0.22 * k, 0.019, 0.64, 0.048, 0xc33c22);
    }
    const rim = x + s * hoop.offset;
    solid(new T.TorusGeometry(hoop.radius, 0.023, 8, 32).rotateX(Math.PI / 2), 0xeb4b1e, rim, y, hoop.height);
    box(back - s * 0.11, y, 3.05, 0.22, 0.15, 0.043, 0xdb461c);
    for (let j = 0; j < 14; j++) {
      const a = (j * Math.PI) / 7;
      round(rim + Math.cos(a) * 0.213, y + Math.sin(a) * 0.213, 2.856, 0.008, 0.387, ivory);
    }
    for (const h of [2.68, 2.81, 2.94])
      solid(new T.TorusGeometry(0.213, 0.008, 5, 20).rotateX(Math.PI / 2), ivory, rim, y, h);
  }
  const score = painted(1024, 368, (c, w, h) => {
    c.fillStyle = '#11292f';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.fillStyle = '#f1e8ce';
    c.font = 'bold 51px sans-serif';
    c.fillText('HOME', 169, 90);
    c.fillText('GUEST', 855, 90);
    c.fillStyle = '#f6bc55';
    c.font = 'bold 105px monospace';
    c.fillText('10:00', 512, 183);
    c.fillStyle = '#ff7548';
    c.font = 'bold 152px monospace';
    c.fillText('00', 169, 258);
    c.fillText('00', 855, 258);
    c.fillStyle = '#fff0d4';
    c.font = '37px Georgia';
    c.fillText('PERIOD   1', 512, 286);
  });
  picture(score, x, y + 9.7, 4.11, 5.83, 2.08);
  picture(sign('體　育　館', 'SPORTS HALL'), x, y - 9.7, 4.11, 6.1, 1.58, Math.PI);
}
