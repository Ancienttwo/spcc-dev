import { readFileSync } from "node:fs";
import { Group, Mesh, PerspectiveCamera } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { afterEach, expect, it, vi } from "vitest";
import { classCast, dressStudent, faculty, profiles } from "../vendor/painted-valley/scene/cast.js";
import { schoolLife } from "../vendor/painted-valley/scene/schoolLife.js";

afterEach(() => vi.unstubAllGlobals());

async function loadCast(names) {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }));
  const people = {};
  for (const name of names) {
    const data = readFileSync(`assets/people/rigged/spcc_${name}.glb`);
    people[name] = await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      "",
    );
  }
  return people;
}

it("gives adjacent classes distinct pupils without editing the playable uniform mesh", async () => {
  for (const kind of ["boy", "girl"]) {
    const people = await loadCast([kind, ...profiles[kind]]);
    const { scene } = people[kind];
    const body = scene.getObjectByProperty("isSkinnedMesh", true);
    const before = body.geometry.index.count;
    const faces = new Set();
    for (const side of [-1, 1]) {
      const cast = classCast("main", 4, side);
      for (const seat of [0, 1, 2]) {
        const model = clone(scene);
        dressStudent(model, kind, cast.student(kind, seat), people);
        const uniform = model.getObjectByProperty("isSkinnedMesh", true);
        expect(uniform.geometry.index.count).toBeGreaterThan(before * 0.35);
        expect(uniform.geometry.index.count).toBeLessThan(before * 0.8);
        const face = model.getObjectByName("head").children.find((c) => c.isGroup);
        faces.add(face.getObjectByProperty("isMesh", true).geometry);
      }
    }
    expect(faces.size).toBe(profiles[kind].length);
    expect(body.geometry.index.count).toBe(before);
  }
});

it("shows both teachers and animates their arms even without parent assets", async () => {
  const scene = new Group();
  const update = schoolLife(scene, await loadCast(faculty), new Mesh());
  const camera = new PerspectiveCamera();
  update(4, 0, 4, 32, false, camera);
  expect(scene.children.filter((o) => o.visible)).toHaveLength(2);
  const pose = () =>
    scene.children.map((o) => o.getObjectByName("lowerarm_r").quaternion.toArray());
  const before = pose();
  update(4, 0, 4, 33, false, camera);
  expect(pose()).not.toEqual(before);
});
