import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import roster from "../../data/walk/community.json";
import { packPerson } from "./glb";

const [raw, out, ...ids] = process.argv.slice(2);
if (!raw || !out) throw new Error("Expected a rig directory and a destination for community GLBs");
await mkdir(out, { recursive: true });
for (const id of ids.length ? ids : roster.map((member) => member.id)) {
  if (!roster.some((m) => m.id === id)) throw new Error(`Unknown member ${id}`);
  const bytes = await packPerson(join(raw, `spcc_${id}.glb`), "community");
  await writeFile(join(out, `${id}.glb`), bytes);
}
