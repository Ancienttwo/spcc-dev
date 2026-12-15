import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type WalkGrid as Grid, loadWalk, WalkGrid, type WalkHeader } from "../src/walk/grid";
import { continuousGround, slide } from "../src/walk/move";
import { clearPaths } from "../src/walk/pathClearance";
import {
  clearsRail,
  flight,
  landings,
  parkSections,
  sections,
  streetHeight,
} from "../src/walk/streets";
import { Tram } from "../src/walk/tram";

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
    for (const id of [
      "macdonnell_station",
      "kennedy_station",
      "tram_side",
      "road",
      "aviary",
      "park_top",
      "lake",
      "waterfall",
      "playground",
      "conservatory",
    ])
      expect(fromGate[grid.cellAt(...grid.spot(id).at)], id).toBe(1);
  });

  it("walks the station route in both directions and only boards on the landings", () => {
    const tram = new Tram();
    for (const id of ["back_gate", "tram_side"]) {
      const [X, Y] = grid.spot(id).at;
      expect(tram.report({ X, Y })).toBeNull();
    }
    const route = sections.filter((s) => s.name !== "Kennedy Road");
    for (const reverse of [false, true]) {
      const [X, Y] = grid.spot(reverse ? "kennedy_station" : "macdonnell_station").at;
      let pos = { X, Y };
      for (const s of reverse ? [...route].reverse() : route) {
        const end = reverse ? s.a : s.b;
        const count = Math.ceil(s.length / 0.12);
        const dx = (end.x - pos.X) / count,
          dy = (end.y - pos.Y) / count;
        for (let i = 0; i < count; i++) pos = slide(grid, pos, dx, dy);
        expect(pos.X).toBeCloseTo(end.x, 4);
        expect(pos.Y).toBeCloseTo(end.y, 4);
        expect(streetHeight(pos.X, pos.Y)).toBeCloseTo(end.h, 3);
      }
      expect(tram.report(pos)?.state).toBe("board");
    }
  });

  it("walks every park path without crossing the lake, planted beds or play equipment", () => {
    for (const { a, b, length } of parkSections) {
      const n = Math.ceil(length / 0.12);
      let pos = { X: a.x, Y: a.y };
      for (let i = 0; i < n; i++) pos = slide(grid, pos, (b.x - a.x) / n, (b.y - a.y) / n);
      expect(pos.X).toBeCloseTo(b.x, 4);
      expect(pos.Y).toBeCloseTo(b.y, 4);
      expect(streetHeight(pos.X, pos.Y)).toBeCloseTo(b.h, 3);
    }
    expect(grid.walkable(390, 235)).toBe(false);
    expect(grid.walkable(430, 184)).toBe(false);
    expect(grid.walkable(214, 122)).toBe(false);
  });

  it("leaves a level landing between flights with non-overlapping openings", () => {
    for (const node of landings) {
      let last = -Infinity;
      for (const [index, m] of node.mouths.entries()) {
        const path = flight(m.section);
        const edge = m.start ? path.a : path.b;
        expect(streetHeight(edge.x, edge.y)).toBeCloseTo(node.h, 4);
        const spread = Math.atan2(m.half, m.trim);
        if (index === 0) {
          const final = node.mouths.at(-1);
          if (!final) throw new Error("Empty junction");
          last = final.angle + Math.atan2(final.half, final.trim) - Math.PI * 2;
        }
        expect(m.angle - spread).toBeGreaterThan(last);
        last = m.angle + spread;
      }
    }
  });

  it("only opens the playground fence on the stair landing and keeps the far edge closed", () => {
    for (let y = 122; y <= 172; y += 10) {
      expect(grid.walkable(207.5, y + 0.5)).toBe(true);
      expect(grid.walkable(207.5, y - 1)).toBe(false);
      expect(grid.walkable(220.5, y)).toBe(false);
    }
  });

  it("keeps the hillside below the outer tread at the aviary bend after terrain resampling", () => {
    // A 1.5 m height texture over the downhill flight, with high ground on the south side.
    const n = 32,
      heights = new Float32Array(n * n).fill(-36),
      map = new Uint8Array(4 * n * n).fill(255);
    for (let j = 16; j < n; j++) heights.fill(-17, j * n, (j + 1) * n);
    clearPaths({ heights, map }, { extent: 48, extentRes: n, centre: [313, -41] });
    const flightEdge = streetHeight(313, 179.5);
    if (flightEdge === undefined) throw new Error("Missing aviary flight");
    // The edge is halfway between columns 15/16 and rows 16/17.
    const cells = [16 * n + 15, 16 * n + 16, 17 * n + 15, 17 * n + 16];
    const surface = cells.reduce((sum, k) => sum + Number(heights[k]) / 4, 0);
    expect(surface).toBeLessThan(flightEdge - 0.09);
    expect(map[(16 * n + 15) * 4 + 1]).toBe(0);
    expect(heights[n * n - 1]).toBe(-17);
  });

  it("stops at Kennedy Road’s raised edge even when the neighbouring grid cell is open", () => {
    const deck = { X: 34, Y: 81 },
      bank = { X: 34, Y: 81.5 };
    const ground = (x: number, y: number) => streetHeight(x, y) ?? -16.32;
    expect(grid.walkable(bank.X, bank.Y)).toBe(true);
    expect(continuousGround(deck, bank.X, bank.Y, ground)).toBe(false);
    expect(continuousGround(bank, deck.X, deck.Y, ground)).toBe(false);
    for (const section of [...sections, ...parkSections]) {
      const { a, b } = flight(section);
      expect(continuousGround({ X: a.x, Y: a.y }, b.x, b.y, ground), section.name).toBe(true);
    }
  });
  it("rejects a steep bank over a full probe without stepping over a narrow dip", () => {
    const start = { X: 0, Y: 0 };
    for (const length of [0.25, 0.27, 0.36, 0.5]) {
      expect(continuousGround(start, length, 0, (x) => -1.3 * x)).toBe(false);
      expect(continuousGround(start, 0, length, (_, y) => 0.71 * y)).toBe(true);
    }
    expect(continuousGround(start, 0.25, 0, (x) => (x > 0.08 && x < 0.2 ? -0.45 : 0))).toBe(false);
  });
  it("blocks rails on the lake, landing bends and garden stairs while keeping the paths open", () => {
    expect(clearsRail(385, 216.4)).toBe(false);
    expect(clearsRail(385, 212.6)).toBe(true);
    expect(clearsRail(243, 121.32)).toBe(false);
    expect(clearsRail(218.7, 85.2)).toBe(false);
    for (const { a, b, length, name } of [...sections, ...parkSections]) {
      const steps = Math.ceil(length / 0.12);
      for (let i = 0; i <= steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / steps,
          y = a.y + ((b.y - a.y) * i) / steps;
        if (!clearsRail(x, y)) throw new Error(`Rail blocks ${name} at ${x}, ${y}`);
      }
    }
  });
  it("leaves Kennedy Road crossings open and joins the garden stairs to solid ground", () => {
    expect(clearsRail(34, 81)).toBe(false);
    expect(clearsRail(40, 77.3)).toBe(true);
    expect(clearsRail(170, 87.7)).toBe(true);
    const n = 31,
      heights = new Float32Array(n * n).fill(-15);
    clearPaths(
      { heights, map: new Uint8Array(n * n * 4) },
      { extent: n, extentRes: n, centre: [220, -84 + 140] },
    );
    const ground = (x: number, y: number) =>
      streetHeight(x, y) ?? Number(heights[15 * n + 15 + Math.round(x - 220)]);
    expect(continuousGround({ X: 219, Y: 84 }, 221, 84, ground)).toBe(true);
    expect(continuousGround({ X: 221, Y: 84 }, 219, 84, ground)).toBe(true);
  });
  it("levels the courtyard spawn while keeping the far hillside untouched", () => {
    const n = 31,
      heights = Float32Array.from({ length: n * n }, (_, i) => Math.floor(i / n));
    clearPaths(
      { heights, map: new Uint8Array(n * n * 4) },
      { extent: n, extentRes: n, centre: [-10, 138] },
    );
    for (let j = 12; j <= 18; j++) expect(heights[j * n + 15]).toBe(15);
    expect(heights[28 * n + 15]).toBe(28);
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
