import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function assembly(parent, celFor, colors, prefix) {
  const parts = new Map();
  function put(name, g) {
    if (!parts.has(name)) parts.set(name, []);
    parts.get(name).push(g);
  }
  function box(name, x, y, z, w, h, d, matrix) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z);
    if (matrix) g.applyMatrix4(matrix);
    put(name, g);
  }
  function finish() {
    for (const [name, list] of parts) {
      const m = celFor({ name: prefix + name, color: new T.Color(colors[name]) }, 0);
      parent.add(new T.Mesh(mergeGeometries(list), m));
      for (const g of list) g.dispose();
    }
  }
  return { box, put, finish };
}

export function badge(text, sub, w, h) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#173532';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#d7ab66';
  ctx.lineWidth = 5;
  ctx.strokeRect(7, 7, 754, 178);
  ctx.fillStyle = '#ffefd1';
  ctx.textAlign = 'center';
  ctx.font = 'bold 78px "Songti TC",serif';
  ctx.fillText(text, 384, 98, 700);
  ctx.font = 'bold 47px Georgia';
  ctx.fillText(sub, 384, 159, 710);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, geometry: new T.PlaneGeometry(w, h) };
}

export function placard(parent, celFor, art, x, y, z, angle) {
  const m = celFor({ name: 'tram_sign', color: new T.Color(0xffffff), map: art.map }, 0);
  const board = new T.Mesh(art.geometry, m);
  board.position.set(x, y, z);
  board.rotation.y = angle;
  parent.add(board);
}
