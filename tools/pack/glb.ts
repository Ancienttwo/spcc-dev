// Shrinks one raw scene glb for serving: drops the flat normals (the building shader works them out
// per pixel), welds, optionally simplifies, quantizes and meshopt-compresses (EXT_meshopt_compression,
// which the walk page's GLTFLoader decodes). People keep their normals: they are smooth and they bend.
import { type Document, NodeIO, type Transform } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, quantize, simplify, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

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
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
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

/** a rigged person (tools/characters/rig_student.py): welded, quantized and compressed, skin and clips kept */
export async function packPerson(src: string): Promise<Uint8Array> {
  const io = await openGlb();
  const doc = await io.read(src);
  await doc.transform(
    dedup(),
    weld(),
    prune(),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  return io.writeBinary(doc);
}
