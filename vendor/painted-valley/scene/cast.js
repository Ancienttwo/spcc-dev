import * as T from 'three';

export const profiles = {
  boy: ['headboyround', 'headboycrop', 'headboyfringe', 'headboywave', 'headboypart', 'headboyquiff'],
  girl: ['headgirlpony', 'headgirlbob', 'headgirltwins', 'headgirlbun', 'headgirlbraids', 'headgirlband'],
};
export const faculty = ['teacherjade', 'teachernavy', 'teacherwine', 'teachertan'];
export const castAssets = [...faculty, ...profiles.boy, ...profiles.girl];

const uniforms = new WeakMap();
// The source GLBs have one skinned mesh. Weld UV splits for connectivity
// only, then exclude complete head/hair islands, keeping the shirt and collar.
function uniform(mesh) {
  const source = mesh.geometry;
  if (uniforms.has(source)) return uniforms.get(source);
  const { position } = source.attributes;
  const groups = Int32Array.from({ length: position.count }, (_, i) => i);
  const root = (i) => {
    while (groups[i] !== i) {
      groups[i] = groups[groups[i]];
      i = groups[i];
    }
    return i;
  };
  const weld = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
    if (weld.has(key)) groups[i] = weld.get(key);
    else weld.set(key, i);
  }
  const idx = source.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const first = root(idx[i]);
    groups[root(idx[i + 1])] = first;
    groups[root(idx[i + 2])] = first;
  }
  const head = mesh.skeleton.bones.findIndex((b) => b.name === 'head');
  const local = mesh.skeleton.boneInverses[head].clone().multiply(mesh.bindMatrix);
  const vertex = new T.Vector3();
  const omit = new Set();
  for (let i = 0; i < position.count; i++) {
    if (vertex.fromBufferAttribute(position, i).applyMatrix4(local).y > -0.008) omit.add(root(i));
  }
  const geo = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) geo.setAttribute(name, attr);
  geo.setIndex(
    new T.BufferAttribute(
      idx.filter((i) => !omit.has(root(i))),
      1,
    ),
  );
  uniforms.set(source, geo);
  return geo;
}

const neckGeometry = new T.CylinderGeometry(0.04, 0.038, 0.103, 16).translate(0, -0.022, -0.008);

export function dressStudent(rig, kind, index, people, paint) {
  const name = profiles[kind][index];
  if (!people[name]) throw new Error('Missing Studio head ' + name + '. Repack the full character set.');
  const face = people[name].scene.clone();
  rig.traverse((o) => {
    if (o.isSkinnedMesh) o.geometry = uniform(o);
  });
  face.traverse((o) => {
    if (!o.isMesh) return;
    const map = o.material.map;
    o.material = paint
      ? paint(kind, map, false)
      : new T.MeshLambertMaterial({ map, color: new T.Color(1.15, 1.24, 1.3), side: T.DoubleSide });
  });
  const complexion = new T.Color([0xe3ab89, 0xe2a47a, 0xd29e79, 0xde9c75, 0xe6ac81, 0xeab18d][index]);
  const material = paint
    ? paint(kind, null, false, complexion)
    : new T.MeshLambertMaterial({ color: complexion });
  face.add(new T.Mesh(neckGeometry, material));
  face.rotation.x = -0.083;
  rig.getObjectByName('head').add(face);
  const scale = [0.966, 1.03, 0.985, 1.045, 1.012, 0.95][index];
  rig.scale.set(scale * [1, 0.95, 1.04, 0.98, 1.06, 1][index], scale, scale);
  return scale;
}

export function classCast(wing, level, side) {
  const offset = level + (wing === 'east' ? 2 : 0) + (side > 0 ? 3 : 0);
  return {
    student: (kind, slot) => T.MathUtils.euclideanModulo(offset + slot, profiles[kind].length),
    teacher: T.MathUtils.euclideanModulo(
      level + 1 + (wing === 'east' ? 1 : 0) + (side > 0 ? 1 : 0),
      faculty.length,
    ),
  };
}
