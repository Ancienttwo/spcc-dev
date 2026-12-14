import { readFileSync } from "node:fs";
import { Group, Mesh, PerspectiveCamera } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { afterEach, expect, it, vi } from "vitest";
import { classCast, dressStudent, profiles } from "../vendor/painted-valley/scene/cast.js";
import { schoolLife } from "../vendor/painted-valley/scene/schoolLife.js";

afterEach(() => vi.unstubAllGlobals());

it("gives adjacent classes distinct pupils without editing the playable uniform mesh", async () => {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }));
  for (const kind of ["boy", "girl"]) {
    const data = readFileSync(`assets/people/rigged/spcc_${kind}.glb`);
    const { scene } = await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      "",
    );
    const body = scene.getObjectByProperty("isSkinnedMesh", true);
    const before = body.geometry.index.count;
    const faces = new Set();
    for (const side of [-1, 1]) {
      const cast = classCast("main", 4, side);
      for (const seat of [0, 1, 2]) {
        const model = clone(scene);
        dressStudent(model, kind, cast.student(kind, seat));
        const uniform = model.getObjectByProperty("isSkinnedMesh", true);
        expect(uniform.geometry.index.count).toBeGreaterThan(before * 0.35);
        expect(uniform.geometry.index.count).toBeLessThan(before * 0.8);
        faces.add(model.getObjectByName("head").children.find((c) => c.isMesh).geometry);
      }
    }
    expect(faces.size).toBe(profiles[kind].length);
    expect(body.geometry.index.count).toBe(before);
  }
});

it("shows both teachers and animates their arms even without parent assets", () => {
  const scene = new Group();
  const update = schoolLife(scene, {}, new Mesh());
  const camera = new PerspectiveCamera();
  update(4, 0, 4, 32, false, camera);
  expect(scene.children.filter((o) => o.visible)).toHaveLength(2);
  const pose = () =>
    scene.children.map((o) => o.children[0].children.find((part) => part.isGroup).rotation.x);
  const before = pose();
  update(4, 0, 4, 33, false, camera);
  expect(pose()).not.toEqual(before);
});
