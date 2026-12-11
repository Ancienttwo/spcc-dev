// Packed terrain format shared by the pack step (tools/pack) and the walk page.
// height.d16.gz: gzip of little-endian int16, one row after another; each value is the difference
// from the cell to its west (the first cell of a row is taken against 0). Height in metres above the
// scene's zero = q * step + offset, with q the running sum along the row.
// gc.u8.gz: gzip of the ground classes, one byte per cell, unchanged.

export type TerrainFormat = {
  cols: number;
  rows: number;
  step: number;
  offset: number;
};

export const HEIGHT_STEP = 0.02;
export const HEIGHT_OFFSET = -70;

export function encodeHeight(height: Float32Array, format: TerrainFormat): Uint8Array {
  const { cols, rows, step, offset } = format;
  const out = new DataView(new ArrayBuffer(cols * rows * 2));
  for (let r = 0; r < rows; r++) {
    let prev = 0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const q = Math.round(((height[i] ?? 0) - offset) / step);
      if (q < 0 || q > 0xffff)
        throw new RangeError(`height ${height[i]} at cell ${i} is outside the packed range`);
      out.setInt16(i * 2, q - prev, true);
      prev = q;
    }
  }
  return new Uint8Array(out.buffer);
}

export function decodeHeight(bytes: Uint8Array, format: TerrainFormat): Float32Array {
  const { cols, rows, step, offset } = format;
  if (bytes.byteLength !== cols * rows * 2)
    throw new RangeError("packed height has the wrong size for its grid");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const height = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    let q = 0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      q += view.getInt16(i * 2, true);
      height[i] = q * step + offset;
    }
  }
  return height;
}

// Some static hosts add Content-Encoding: gzip for .gz files, and the browser then hands over the
// bytes already unpacked; only gzip data (magic 1f 8b) is unpacked here.
export async function gunzip(response: Response): Promise<Uint8Array> {
  if (!response.ok) throw new Error(`could not load ${response.url}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function loadTerrain(base: string, format: TerrainFormat) {
  const [h, gc] = await Promise.all([fetch(`${base}height.d16.gz`), fetch(`${base}gc.u8.gz`)]);
  const [hb, gcb] = await Promise.all([gunzip(h), gunzip(gc)]);
  if (gcb.byteLength !== format.cols * format.rows)
    throw new RangeError("ground classes have the wrong size for the grid");
  return { height: decodeHeight(hb, format), groundClass: gcb };
}
