// Sparse branches and individual leaf cards matter close up. Use a trunk and ten
// clumps from 60 m, then just the silhouette from 180 m. Distances are in site metres.
import * as THREE from 'three';

const NEAR = 60;
const FAR = 180;
const REFRESH = 6;

// Parts in a band always have the same transforms. Share a single GPU buffer
// between them and only repack after walking a few metres (or teleporting).
export function treeBands(transforms, bands) {
  let lastX = Infinity;
  let lastZ = Infinity;
  for (const parts of bands) {
    const buffer = parts[0].instanceMatrix;
    buffer.setUsage(THREE.DynamicDrawUsage);
    for (const mesh of parts) mesh.instanceMatrix = buffer;
  }
  return (x, z) => {
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < REFRESH ** 2) return;
    lastX = x;
    lastZ = z;
    const counts = [0, 0, 0];
    for (let i = 0; i < transforms.length; i += 16) {
      const d2 = (transforms[i + 12] - x) ** 2 + (transforms[i + 14] - z) ** 2;
      const band = d2 < NEAR ** 2 ? 0 : d2 < FAR ** 2 ? 1 : 2;
      const buffer = bands[band][0].instanceMatrix.array;
      const offset = counts[band]++ * 16;
      for (let j = 0; j < 16; j++) buffer[offset + j] = transforms[i + j];
    }
    bands.forEach((parts, i) => {
      const buffer = parts[0].instanceMatrix;
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, counts[i] * 16);
      buffer.needsUpdate = true;
      for (const mesh of parts) {
        mesh.count = counts[i];
        mesh.visible = mesh.count > 0;
        mesh.boundingSphere = null;
      }
    });
  };
}

// Match the leaf shader's tone / phase / openness / height attributes and
// the shape of this species, using 20 triangles per clump.
function canopy(kind, rise, lumps) {
  const positions = [],
    normals = [],
    tones = [];
  const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (let i = 0; i < lumps; i++) {
    const theta = i * 2.39996; // golden angle
    const r = i === 0 ? 0 : 0.61;
    const h = i === 0 ? 0.1 : Math.sin(theta * 2) * 0.09 - 0.025;
    const scale = i === 0 ? (lumps === 1 ? 1.02 : 0.81) : 0.42 + 0.05 * Math.sin(3 * theta);
    for (let j = 0; j < ico.count; j++) {
      const x = ico.getX(j),
        y = ico.getY(j),
        z = ico.getZ(j);
      positions.push(
        kind.crown * (r * Math.cos(theta) + x * scale),
        kind.crownY + rise * (h + y * scale * 0.5),
        kind.crown * (r * Math.sin(theta) + z * scale),
      );
      normals.push(x, y, z);
      tones.push(0.35 + 0.28 * Math.sin(theta), 0.31 * i, 0.85, kind.crownY);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aBall', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aRand', new THREE.Float32BufferAttribute(tones, 4));
  return geo;
}

export function addTreeLod(group, transforms, kind, { girth, rise = kind.height }, wood, core, leaves, sunLayer) {
  const { glslVersion, vertexShader, fragmentShader, uniforms } = core.material;
  const crown = new THREE.ShaderMaterial({
    glslVersion,
    vertexShader,
    fragmentShader,
    uniforms,
    defines: { SOLID_CANOPY: 1 },
  });
  const trunk = new THREE.CylinderGeometry(girth * 0.7, girth, kind.crownY + 0.65, 6, 1, true);
  trunk.translate(0, (kind.crownY - 0.65) / 2, 0);
  trunk.setAttribute('aBark', trunk.attributes.uv);
  const midTrunk = new THREE.InstancedMesh(trunk, wood.material, wood.count);
  const mid = new THREE.InstancedMesh(canopy(kind, rise, 10), crown, wood.count);
  const far = new THREE.InstancedMesh(canopy(kind, rise, 1), crown, wood.count);
  for (const part of [wood, core, midTrunk, mid, far]) part.layers.enable(sunLayer);
  group.add(wood, core, leaves, midTrunk, mid, far);
  return treeBands(transforms, [[wood, core, leaves], [midTrunk, mid], [far]]);
}
