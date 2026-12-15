// Prepare the named Studio H3.5 exports for the school rigs. Usage in tools/README.md.

import { spawnSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { compactPrimitive, dequantize, prune, transformMesh } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";
import { Matrix4 } from "three";

// Per-export dimensions in the normalized A-pose: collar cut, head pivot,
// neck depth, scale to the existing student skeleton.
const faces = {
  boyround: [0.692, 0.715, -0.006, 0.87],
  boycrop: [0.77, 0.802, -0.014, 1.18],
  boywave: [0.699, 0.72, 0.003, 0.865],
  boyfringe: [0.755, 0.785, -0.007, 1.11],
  boypart: [0.666, 0.692, 0.002, 0.79],
  boyquiff: [0.643, 0.675, 0.009, 0.75],
  girlpony: [0.782, 0.804, 0.024, 1.36],
  girlbob: [0.817, 0.837, 0.009, 1.32],
  girltwins: [0.786, 0.81, 0, 1.19],
  girlbraids: [0.825, 0.842, -0.018, 1.33],
  girlbun: [0.783, 0.8, 0, 1.29],
  girlband: [0.785, 0.815, -0.001, 1.21],
};
const faculty = { teacherjade: 1.65, teachernavy: 1.76, teacherwine: 1.63, teachertan: 1.78 };
const [input, work, output, mode, ...ids] = process.argv.slice(2);
if (mode && mode !== "--community") throw new Error("Expected --community");
const roster = mode
  ? JSON.parse(await readFile(new URL("../../data/walk/community.json", import.meta.url), "utf8"))
  : [];
const members = new Map(roster.map((member) => [member.id, member]));
const names = mode
  ? ids.length
    ? ids
    : [...members.keys()]
  : [...Object.keys(faculty), ...Object.keys(faces)];
if (!output) throw new Error("Expected export directory, working directory and output directory");
await mkdir(work, { recursive: true });
await mkdir(output, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });

function fitHead(mesh, [cut, pivot, depth, scale]) {
  const prim = mesh.listPrimitives()[0],
    indices = prim.getIndices(),
    src = indices.getArray();
  const pos = prim.getAttribute("POSITION").getArray();
  const kept = [];
  for (let j = 0; j < src.length; j += 3) {
    const a = src[j],
      b = src[j + 1],
      c = src[j + 2];
    if (Math.min(pos[3 * a + 1], pos[3 * b + 1], pos[3 * c + 1]) >= cut) kept.push(a, b, c);
  }
  indices.setArray(new src.constructor(kept));
  compactPrimitive(prim);
  const vertices = prim.getAttribute("POSITION").getArray();
  for (let i = 0; i < vertices.length; i += 3) {
    const y = vertices[i + 1],
      z = vertices[i + 2] - depth;
    vertices[i] *= scale;
    vertices[i + 1] = (y - pivot) * scale;
    vertices[i + 2] = z * scale;
  }
}

for (const name of names) {
  const member = members.get(name);
  if (mode && !member) throw new Error(`Unknown community member ${name}`);
  const doc = await io.read(join(input, `${name}.glb`));
  const root = doc.getRoot();
  for (const e of root.listExtensionsUsed())
    if (e.extensionName === "EXT_meshopt_compression") e.dispose();
  await doc.transform(dequantize());
  const mesh = root.listMeshes()[0];
  if (root.listMeshes().length !== 1 || mesh.listPrimitives().length !== 1)
    throw new Error(`Unexpected Studio mesh ${name}`);
  transformMesh(mesh, new Matrix4().makeRotationY(((member?.turn ?? -1) * Math.PI) / 2).elements);
  if (name in faces) {
    fitHead(mesh, faces[name]);
    await doc.transform(prune());
    await io.write(join(output, `spcc_head${name}.glb`), doc);
  } else {
    const model = join(work, `${name}.glb`);
    await io.write(model, doc);
    const role = member?.role ?? "teacher";
    const clips = ["idle-a"];
    if (member?.to) clips.push(role === "mother" ? "walk-female" : "walk-formal");
    if (member?.run) clips.push("run-female");
    const result = spawnSync(
      process.env.PYTHON ?? "python3",
      [
        "-I",
        "tools/characters/rig_m2m.py",
        "--",
        model,
        join(output, `spcc_${name}.glb`),
        String(member?.height ?? faculty[name]),
        "none",
        "vendor/mesh2motion/human",
        `--role=${role}`,
        `--clips=${clips.join(",")}`,
        "--texture=1024",
        ...(member ? ["--community"] : []),
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error(`Rig failed: ${name}`);
  }
}
