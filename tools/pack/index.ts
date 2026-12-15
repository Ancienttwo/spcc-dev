// Turns the raw scene from tools/scene/build_kit.py into the files the walk page serves, then checks
// them against the download budget. Exits 1 if anything is over.
// The walk grid (data/walk) is served as walk.json and walk.bits.gz; rigged people (<raw>/people) as people/.
// Usage: bun tools/pack/index.ts <raw scene dir> <served dir, normally public/scene>
import { access, copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import roster from "../../data/walk/community.json";
import { encodeHeight, HEIGHT_OFFSET, HEIGHT_STEP } from "../../src/scene/terrainPack.ts";
import { checkBudget, formatReport, type SizedFile } from "./budget.ts";
import { packGlb, packPerson, type Simplify } from "./glb.ts";

// Far ring: keep about half the triangles, never moving a vertex more than ~1 m
// (meshopt's error is relative to the mesh's extent, about 2 km here).
const FAR: Simplify = { ratio: 0.5, error: 0.0005 };

type Grid = { cols: number; rows: number };

async function packTerrain(raw: string, out: string) {
  const grid = JSON.parse(await readFile(join(raw, "grid.json"), "utf8")) as Grid;
  const buf = await readFile(join(raw, "height.f32"));
  const height = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const format = { cols: grid.cols, rows: grid.rows, step: HEIGHT_STEP, offset: HEIGHT_OFFSET };
  await writeFile(join(out, "height.d16.gz"), gzipSync(encodeHeight(height, format), { level: 9 }));
  await writeFile(
    join(out, "gc.u8.gz"),
    gzipSync(await readFile(join(raw, "gc.u8")), { level: 9 }),
  );
}

async function packGlbs(raw: string, out: string) {
  await mkdir(join(out, "glb"), { recursive: true });
  for (const name of await readdir(join(raw, "glb"))) {
    if (!name.endsWith(".glb")) continue;
    const bytes = await packGlb(
      join(raw, "glb", name),
      name === "spcc_city_far.glb" ? FAR : undefined,
    );
    await writeFile(join(out, "glb", name), bytes);
  }
}

// The rigged people (assets/people/rigged, copied into <raw>/people) are optional: without <raw>/people the walk draws a stand-in student.
async function packPeople(raw: string, out: string) {
  const dir = join(raw, "people");
  if (
    !(await access(dir).then(
      () => true,
      () => false,
    ))
  )
    return;
  await mkdir(join(out, "people"), { recursive: true });
  for (const name of await readdir(dir))
    if (name !== "spcc_principal.glb" && /^spcc_[a-z]+\.glb$/.test(name))
      await writeFile(
        join(out, "people", name),
        await packPerson(
          join(dir, name),
          name.startsWith("spcc_head")
            ? "head"
            : name.startsWith("spcc_teacher")
              ? "teacher"
              : "base",
        ),
      );
}

// Community rigs are packed separately and fetched only near their assigned location.
async function copyCommunity(out: string) {
  const dir = fileURLToPath(new URL("../../assets/people/community/", import.meta.url));
  await mkdir(join(out, "community"), { recursive: true });
  for (const { id } of roster) {
    const file = `${id}.glb`;
    await copyFile(join(dir, file), join(out, "community", file));
  }
}

async function copyJson(raw: string, out: string) {
  for (const name of await readdir(raw))
    if (name.endsWith(".json")) await copyFile(join(raw, name), join(out, name));
}

// The walk grid is small and kept in git (tools/scene/walk_grid.py writes it), so it comes from the repo, not the raw scene.
const WALK = fileURLToPath(new URL("../../data/walk/", import.meta.url));

async function copyWalk(out: string) {
  await copyFile(join(WALK, "grid.json"), join(out, "walk.json"));
  await copyFile(join(WALK, "grid.bits.gz"), join(out, "walk.bits.gz"));
}

async function listFiles(dir: string, root = dir): Promise<SizedFile[]> {
  const found: SizedFile[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await listFiles(path, root)));
    else found.push({ path: relative(root, path), bytes: (await stat(path)).size });
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

const [raw, out] = process.argv.slice(2);
if (!raw || !out) throw new Error("usage: bun tools/pack/index.ts <raw scene dir> <served dir>");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await Promise.all([
  packTerrain(raw, out),
  packGlbs(raw, out),
  packPeople(raw, out),
  copyCommunity(out),
  copyJson(raw, out),
]);
await copyWalk(out);
const files = (await listFiles(out)).filter((f) => f.path !== "manifest.json");
const report = checkBudget(files);
await writeFile(join(out, "manifest.json"), `${JSON.stringify({ files, ...report }, null, 1)}\n`);
process.stdout.write(`${formatReport(report)}\n`);
if (report.problems.length) {
  process.stderr.write(`over budget:\n${report.problems.join("\n")}\n`);
  process.exit(1);
}
