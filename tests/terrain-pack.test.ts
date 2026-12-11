import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decodeHeight,
  encodeHeight,
  HEIGHT_OFFSET,
  HEIGHT_STEP,
  loadTerrain,
} from "../src/scene/terrainPack";

const format = { cols: 3, rows: 2, step: HEIGHT_STEP, offset: HEIGHT_OFFSET };

describe("Given terrain heights from the Lands Department grid", () => {
  it("When packed and unpacked, Then each height comes back within half a step", () => {
    const height = new Float32Array([-2.38, 0, 12.345, 410.66, 409.99, -64.38]);
    const back = decodeHeight(encodeHeight(height, format), format);
    for (let i = 0; i < height.length; i++)
      expect(Math.abs((back[i] ?? 0) - (height[i] ?? 0))).toBeLessThanOrEqual(
        HEIGHT_STEP / 2 + 1e-4,
      );
  });

  it("When a height is below the packed range, Then packing stops with an error", () => {
    const height = new Float32Array([0, 0, 0, 0, 0, -71]);
    expect(() => encodeHeight(height, format)).toThrow(RangeError);
  });

  it("When the packed bytes do not fit the grid, Then unpacking stops with an error", () => {
    expect(() => decodeHeight(new Uint8Array(10), format)).toThrow(RangeError);
  });
});

describe("Given the walk page loads packed terrain", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("When both files are served gzipped, Then it returns the heights and the ground classes", async () => {
    const height = new Float32Array([1, 2, 3, 4, 5, 6]);
    const files: Record<string, Uint8Array<ArrayBuffer>> = {
      "/scene/height.d16.gz": new Uint8Array(gzipSync(encodeHeight(height, format))),
      "/scene/gc.u8.gz": new Uint8Array(gzipSync(new Uint8Array([1, 5, 6, 7, 1, 5]))),
    };
    vi.stubGlobal(
      "fetch",
      async (url: string) => new Response(files[url] ?? null, { status: files[url] ? 200 : 404 }),
    );
    const { height: h, groundClass } = await loadTerrain("/scene/", format);
    expect(Array.from(groundClass)).toEqual([1, 5, 6, 7, 1, 5]);
    expect(h[5]).toBeCloseTo(6, 1);
  });

  it("When the host has already unpacked the gzip, Then the plain bytes are used as they are", async () => {
    const height = new Float32Array([1, 2, 3, 4, 5, 6]);
    const files: Record<string, Uint8Array<ArrayBuffer>> = {
      "/scene/height.d16.gz": new Uint8Array(encodeHeight(height, format)),
      "/scene/gc.u8.gz": new Uint8Array([1, 5, 6, 7, 1, 5]),
    };
    vi.stubGlobal("fetch", async (url: string) => new Response(files[url] ?? null));
    const { height: h } = await loadTerrain("/scene/", format);
    expect(h[0]).toBeCloseTo(1, 1);
  });

  it("When a file is missing, Then loading fails instead of drawing flat ground", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadTerrain("/scene/", format)).rejects.toThrow(/could not load/);
  });
});
