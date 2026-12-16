import { readFileSync } from "node:fs";
import { Group, Mesh, PerspectiveCamera } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { afterEach, expect, it, vi } from "vitest";
import { Crowd } from "../src/walk/crowd";
import { classCast, dressStudent, faculty, profiles } from "../vendor/painted-valley/scene/cast.js";
import { gateTraffic, schoolLife } from "../vendor/painted-valley/scene/schoolLife.js";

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
  const crowd = new Crowd();
  let visible = true;
  const update = schoolLife(scene, await loadCast(faculty), new Mesh(), crowd, () => visible);
  crowd.begin(4);
  update(4, 0, 4, 32, false);
  expect(scene.children.filter((o) => o.visible)).toHaveLength(2);
  const pose = () =>
    scene.children.map((o) => o.getObjectByName("lowerarm_r").quaternion.toArray());
  const before = pose();
  crowd.begin(4);
  update(4, 0, 4, 33, false);
  expect(pose()).not.toEqual(before);
  visible = false;
  crowd.begin(4);
  update(4, 0, 4, 34, false);
  expect(scene.children.some((o) => o.visible)).toBe(false);
  expect(crowd.clear(4, { X: 6.4, Y: 7 }, 6.4, 8.16)).toBe(false);
  visible = true;
  crowd.begin(4);
  update(4, 0, 4, 35, false);
  expect(scene.children.filter((o) => o.visible)).toHaveLength(2);
});

it("keeps community members on the correct floors, paths and stair surfaces", async () => {
  const { routeAt } = await import("../vendor/painted-valley/scene/community.js");
  const { indoorOpen } = await import("../src/walk/interior.ts");
  const { streetHeight } = await import("../src/walk/streets.ts");
  const { WalkGrid } = await import("../src/walk/grid.ts");
  const { gunzipSync } = await import("node:zlib");
  const grid = new WalkGrid(
    JSON.parse(readFileSync("data/walk/grid.json", "utf8")),
    gunzipSync(readFileSync("data/walk/grid.bits.gz")),
  );
  const members = JSON.parse(readFileSync("data/walk/community.json", "utf8"));
  for (const person of members) {
    const seconds = person.to ? routeAt(person, 0).cycle : 0;
    if (person.to) expect(seconds).toBeGreaterThan(0);
    let previous;
    for (let i = 0; i <= Math.ceil(seconds * 10); i++) {
      const { x, y } = routeAt(person, Math.min(i / 10, seconds));
      const open =
        person.floor === undefined ? grid.walkable(x, y) : indoorOpen(person.floor, x, y);
      if (!open) throw new Error(`${person.id} blocked at ${x}, ${y}`);
      if (!person.to) continue;
      const h = streetHeight(x, y);
      if (h === undefined || Math.abs(h - previous) > 0.15)
        throw new Error(`${person.id} left path at ${x}, ${y}`);
      previous = h;
    }
  }
});

it("pauses beside the greenhouse beds, faces them and resumes on the return leg", async () => {
  const { routeAt } = await import("../vendor/painted-valley/scene/community.js");
  const members = JSON.parse(readFileSync("data/walk/community.json", "utf8"));
  for (const id of ["botanist", "florist"]) {
    const staff = members.find((m) => m.id === id);
    const leg = routeAt(staff, 0).cycle / 2;
    const stop = routeAt(staff, leg - staff.pause / 2);
    expect(stop).toMatchObject({ moving: 0, heading: staff.face, x: staff.to[0], y: staff.to[1] });
    expect(routeAt(staff, leg - 0.1).distance).toBe(stop.distance);
    const returning = routeAt(staff, leg + 1);
    expect(returning.x).toBeLessThan(stop.x);
    expect(returning.moving).toBe(1);
    expect(routeAt(staff, 2 * leg - 0.1)).toMatchObject({
      moving: 0,
      x: staff.at[0],
      y: staff.at[1],
    });
  }
});

it("does not fetch the whole neighbourhood on arrival or when a request is pending", async () => {
  const { community } = await import("../vendor/painted-valley/scene/community.js");
  const loader = { loadAsync: vi.fn(() => new Promise(() => {})) };
  const walker = { w: 0 };
  const field = {
    uniforms: { uWalker: { value: walker } },
    ground: { uniforms: { uGuests: { value: [{}] } } },
  };
  const update = community(loader, "/scene/", field, new Crowd(), vi.fn());
  const camera = new PerspectiveCamera();
  camera.position.set(18, 23, 155);
  const frame = () => update(new Group(), camera, 0.02, undefined, 18, -12);
  frame();
  expect(loader.loadAsync).not.toHaveBeenCalled();
  walker.w = 1;
  frame();
  frame();
  expect(loader.loadAsync).toHaveBeenCalledTimes(2);
  expect(loader.loadAsync.mock.calls.map(([path]) => path)).not.toContain(
    "/scene/community/botanist.glb",
  );
});

it("ships the animation and stride used by each neighbourhood actor", () => {
  for (const person of JSON.parse(readFileSync("data/walk/community.json", "utf8"))) {
    const bytes = readFileSync(`assets/people/community/${person.id}.glb`);
    const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
    const clip = person.run ? "run" : person.to ? "walk" : "idle";
    expect(
      gltf.animations.map((a) => a.name),
      person.id,
    ).toContain(clip);
    if (person.to)
      expect(gltf.scenes[gltf.scene].extras[`${clip}_stride`], person.id).toBeGreaterThan(0);
  }
});

it("leaves one exposed slab at every open stair threshold", async () => {
  const { circulation } = await import("../vendor/painted-valley/scene/schoolStairs.js");
  const { bridges, buildings, elevation, HALF_HALL, LENGTH, STAIR_START, SPORTS } = await import(
    "../src/walk/interior.ts"
  );
  const boxes = [];
  circulation({
    box: (x, y, z, w, d, h) => boxes.push({ x, y, top: z + h / 2, w, d }),
    round() {},
    solid() {},
    picture() {},
    sign() {},
  });
  function check(wing, level, side) {
    const X = buildings[wing].x + side * (HALF_HALL - 0.02),
      Y = (LENGTH + STAIR_START) / 2;
    expect(
      boxes.filter(
        (b) =>
          Math.abs(b.x - X) < b.w / 2 &&
          Math.abs(b.y - Y) < b.d / 2 &&
          Math.abs(b.top - elevation(wing, level)) < 1e-5,
      ),
    ).toHaveLength(1);
  }
  for (const link of bridges) {
    check("main", link.main, 1);
    check("east", link.east, -1);
  }
  check("main", SPORTS, -1);
});

it("keeps arrivals near the entrance instead of looping back across the gate", async () => {
  const crowd = new Crowd();
  const scene = new Group();
  const people = await loadCast(["boy", profiles.boy[1]]);
  const update = gateTraffic(
    people,
    scene,
    { heightAt: () => 0, uniforms: { uWalker: { value: { x: 0, y: 0 } } } },
    () => new Mesh().material,
    crowd,
  );
  const camera = new PerspectiveCamera();
  camera.position.set(18, 23, 150);
  update(8.8, camera);
  const x = scene.children[0].position.x;
  update(9, camera);
  expect(Math.abs(scene.children[0].position.x - x)).toBeLessThan(0.3);
  update(20, camera);
  expect(scene.children[0].position.x).toBeCloseTo(19);
});

it("keeps both duty pupils visible across the maths bell and clears them away from the gate", async () => {
  const scene = new Group();
  const people = await loadCast(["boy", "girl", profiles.boy[1], profiles.girl[2]]);
  const crowd = new Crowd();
  const update = gateTraffic(
    people,
    scene,
    { heightAt: () => 0, uniforms: { uWalker: { value: { x: 0, y: 0 } } } },
    () => new Mesh().material,
    crowd,
  );
  const camera = new PerspectiveCamera();
  camera.position.set(18, 23, 150);
  let previous;
  for (const time of [80, 83.99, 84, 90]) {
    crowd.begin(null);
    update(time, camera);
    const visible = scene.children.filter((o) => o.visible);
    expect(visible).toHaveLength(2);
    const positions = visible.map((o) => o.position.x);
    if (time === 84)
      for (const [i, x] of positions.entries())
        expect(Math.abs(x - previous[i])).toBeLessThan(0.02);
    if (time === 90) expect(positions).not.toEqual(previous);
    previous = positions;
  }
  camera.position.x += 60;
  update(91, camera);
  expect(scene.children.some((o) => o.visible)).toBe(false);
});

it("builds both raised inscriptions and the textured crest on the game portico", async () => {
  const { Window } = await import("happy-dom");
  const { addPortico } = await import("../vendor/painted-valley/scene/portico.js");
  const window = new Window();
  vi.stubGlobal("DOMParser", window.DOMParser);
  vi.stubGlobal("document", window.document);
  const site = new Group();
  addPortico(site, (material) => material, [], 1);
  for (const name of ["聖保羅男女中學", "ST. PAUL'S CO-EDUCATIONAL COLLEGE"]) {
    const geometry = site.getObjectByName(name).geometry;
    geometry.computeBoundingBox();
    expect(geometry.boundingBox.max.z - geometry.boundingBox.min.z).toBeGreaterThan(0.02);
  }
  expect(site.getObjectByName("school-crest").material.map.isTexture).toBe(true);
  await window.happyDOM.close();
});

it("keeps the same pupils on the stair flight across the bell and yields to the player", async () => {
  const { insideHeight, indoorOpen } = await import("../src/walk/interior");
  const { pupilAt, pupilRoutes } = await import("../src/walk/pupilRoutes");
  const crowd = new Crowd(),
    scene = new Group();
  const people = await loadCast(["boy", "girl", profiles.boy[3], profiles.girl[3]]);
  const draw = schoolLife(scene, people, new Mesh(), crowd, () => true);
  for (const t of [107.9, 108, 108.1, 111, 112, 115]) {
    const pose = pupilAt(pupilRoutes[0], t);
    crowd.begin(pose.floor);
    draw(pose.floor, pose.x, pose.y, t, true);
    expect(scene.children.filter((o) => o.visible)).toHaveLength(2);
    const { x, y, z } = scene.children[0].position;
    expect(Math.hypot(x - pose.x, -z - pose.y)).toBeGreaterThanOrEqual(0.62);
    expect(indoorOpen(pose.floor, x, -z)).toBe(true);
    expect(y).toBeCloseTo(insideHeight(pose.floor, { X: x, Y: -z }));
  }
});

it("loads the courtyard pair on approach and keeps both on the walk grid", async () => {
  const { WalkGrid } = await import("../src/walk/grid");
  const { gunzipSync } = await import("node:zlib");
  const grid = new WalkGrid(
    JSON.parse(readFileSync("data/walk/grid.json", "utf8")),
    gunzipSync(readFileSync("data/walk/grid.bits.gz")),
  );
  const scene = new Group(),
    crowd = new Crowd(),
    camera = new PerspectiveCamera();
  const people = await loadCast([
    "boy",
    "girl",
    profiles.boy[1],
    profiles.girl[2],
    profiles.boy[4],
    profiles.girl[4],
  ]);
  const update = gateTraffic(
    people,
    scene,
    { heightAt: () => 0, uniforms: { uWalker: { value: { x: -10, y: 136 } } } },
    (_, map) => Object.assign(new Mesh().material, { map }),
    crowd,
  );
  expect(scene.children).toHaveLength(2);
  const player = people.boy.scene.getObjectByProperty("isSkinnedMesh", true);
  const texture = player.material.map;
  player.material = { isShaderMaterial: true, uniforms: { tBase: { value: texture } } };
  camera.position.set(-10, 15, 136);
  for (let t = 0; t < 32; t += 0.25) {
    crowd.begin(null);
    update(t, camera);
    const pair = scene.children.slice(2);
    expect(pair).toHaveLength(2);
    if (t === 0)
      expect(pair[0].getObjectByProperty("isSkinnedMesh", true).material.map).toBe(texture);
    for (const root of pair) {
      expect(root.visible).toBe(true);
      expect(grid.walkable(root.position.x, 140 - root.position.z)).toBe(true);
    }
  }
});
