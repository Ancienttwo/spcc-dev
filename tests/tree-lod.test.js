import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from "three";
import { expect, it } from "vitest";
import { treeBands } from "../vendor/painted-valley/scene/treeLod.js";

it("draws each tree at exactly one level and reuses buffers until the camera moves", () => {
  const x = [0, 59, 60, 179, 180, 250];
  const transforms = new Float32Array(x.length * 16);
  x.forEach((v, i) => {
    new Matrix4().makeTranslation(v, -3, 0).toArray(transforms, 16 * i);
  });
  const part = () => new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), x.length);
  const trunk = part(),
    leaves = part(),
    mid = part(),
    far = part();
  const update = treeBands(transforms, [[trunk, leaves], [mid], [far]]);
  const positions = (mesh) =>
    Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]);
  update(0, 0);
  expect([trunk, mid, far].map(positions)).toEqual([
    [0, 59],
    [60, 179],
    [180, 250],
  ]);
  expect(leaves.instanceMatrix).toBe(trunk.instanceMatrix);
  const version = trunk.instanceMatrix.version;
  update(4, 3);
  expect(trunk.instanceMatrix.version).toBe(version);
  update(250, 0);
  expect([trunk, mid, far].map(positions)).toEqual([[250], [179, 180], [0, 59, 60]]);
  update(0, 500);
  expect(trunk.visible).toBe(false);
  expect(positions(far)).toEqual(x);
  update(0, 0);
  expect(leaves.visible).toBe(true);
  expect(positions(leaves)).toEqual([0, 59]);
});
