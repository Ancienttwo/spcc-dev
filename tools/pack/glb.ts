// Shrinks one raw scene glb for serving: drops the flat normals (the building shader works them out
// per pixel), welds, optionally simplifies, quantizes and meshopt-compresses (EXT_meshopt_compression,
// which the walk page's GLTFLoader decodes). People keep their normals: they are smooth and they bend.
import { type Document, NodeIO, type Transform } from "@gltf-transform/core";
import {
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import {
  dedup,
  meshopt,
  prune,
  quantize,
  simplify,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

export type Simplify = { ratio: number; error: number };

const dropNormals: Transform = (doc: Document) => {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const normal = prim.getAttribute("NORMAL");
      if (!normal) continue;
      prim.setAttribute("NORMAL", null);
      normal.dispose();
    }
  }
};

async function openGlb() {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, EXTTextureWebP])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
}

export async function packGlb(src: string, simplifyFar?: Simplify): Promise<Uint8Array> {
  const io = await openGlb();
  const doc = await io.read(src);
  const steps: Transform[] = [dropNormals, dedup(), weld()];
  if (simplifyFar) steps.push(simplify({ simplifier: MeshoptSimplifier, ...simplifyFar }));
  steps.push(prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  await doc.transform(...steps);
  return io.writeBinary(doc);
}

/** Keep the playable rigs at full geometry resolution. Classroom meshes share a 4 MB budget. */
export async function packPerson(
  src: string,
  role: "head" | "teacher" | "community" | "base" = "base",
): Promise<Uint8Array> {
  const io = await openGlb();
  const doc = await io.read(src);
  const size = { head: 640, teacher: 896, community: 768, base: 1024 }[role];
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], quality: 78 }),
    dedup(),
    weld(),
  );
  if (role !== "base") {
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: role === "teacher" ? 0.45 : 0.34,
        error: role === "teacher" ? 0.003 : 0.009,
      }),
    );
  }
  await doc.transform(prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  return io.writeBinary(doc);
}
