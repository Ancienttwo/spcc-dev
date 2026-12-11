import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type WalkGrid as Grid, loadWalk, WalkGrid, type WalkHeader } from "../src/walk/grid";

type Check = { at: [number, number]; why: string; joins?: string };
const header = JSON.parse(readFileSync("data/walk/grid.json", "utf8")) as WalkHeader;
const checks = JSON.parse(readFileSync("data/walk/spots.json", "utf8")) as {
  reach: Check[];
  blocked: Check[];
};
const grid = new WalkGrid(
  header,
  new Uint8Array(gunzipSync(readFileSync("data/walk/grid.bits.gz"))),
);

/** every cell joined to the given one by 4-way steps over open cells */
function joinedTo(g: Grid, from: number): Uint8Array {
  const { cols, rows } = g.header;
  const seen = new Uint8Array(cols * rows);
  const queue = [from];
  seen[from] = 1;
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i] ?? 0;
    const next = [c - cols, c + cols, c % cols ? c - 1 : -1, (c + 1) % cols ? c + 1 : -1];
    for (const n of next)
      if (n >= 0 && n < cols * rows && !seen[n] && g.isOpen(n)) {
        seen[n] = 1;
        queue.push(n);
      }
  }
  return seen;
}

describe("Given the walk grid kept in the repo", () => {
  it("When each teleport spot is looked up, Then the student lands on open ground", () => {
    for (const s of header.spots) expect(grid.walkable(...s.at), s.id).toBe(true);
  });

  it("When a reach point is checked, Then it can be walked to from the spot it names", () => {
    const from = new Map<string, Uint8Array>();
    for (const r of checks.reach) {
      const id = r.joins ?? header.start;
      if (!from.has(id)) from.set(id, joinedTo(grid, grid.cellAt(...grid.spot(id).at)));
      expect(from.get(id)?.[grid.cellAt(...r.at)], `${r.why} ${r.at}`).toBe(1);
    }
  });

  it("When the back gate is left, Then the tram side, the road and the park are all reachable on foot", () => {
    const fromGate = joinedTo(grid, grid.cellAt(...grid.spot("back_gate").at));
    for (const id of ["tram_side", "road", "aviary", "park_top"])
      expect(fromGate[grid.cellAt(...grid.spot(id).at)], id).toBe(1);
  });

  it("When a blocked point is checked, Then no student can stand there", () => {
    for (const b of checks.blocked) expect(grid.walkable(...b.at), `${b.why} ${b.at}`).toBe(false);
  });

  it("When the bits do not fit the grid, Then the grid is refused", () => {
    expect(() => new WalkGrid(header, new Uint8Array(10))).toThrow(RangeError);
  });

  it("When a spot name is unknown, Then looking it up fails instead of teleporting anywhere", () => {
    expect(() => grid.spot("nowhere")).toThrow(/nowhere/);
  });
});

describe("Given the walk page loads the served walk grid", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("When walk.json and walk.bits.gz are served, Then the same grid comes back", async () => {
    const files: Record<string, BodyInit> = {
      "/scene/walk.json": JSON.stringify(header),
      "/scene/walk.bits.gz": new Uint8Array(
        gzipSync(gunzipSync(readFileSync("data/walk/grid.bits.gz"))),
      ),
    };
    vi.stubGlobal("fetch", async (url: string) => new Response(files[url] ?? null));
    const loaded = await loadWalk("/scene/");
    for (const s of header.spots) expect(loaded.walkable(...s.at)).toBe(true);
    for (const b of checks.blocked) expect(loaded.walkable(...b.at)).toBe(false);
  });

  it("When walk.json is missing, Then loading fails", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadWalk("/scene/")).rejects.toThrow(/could not load/);
  });
});
