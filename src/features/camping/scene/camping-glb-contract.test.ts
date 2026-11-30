import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function readStudioGlb() {
  // Use the repository root rather than import.meta.url, which Vitest's jsdom
  // transform may rewrite to an http: URL instead of a file: URL.
  const path = resolve(process.cwd(), "public/models/camping/xoyens-studio.glb");
  const buffer = readFileSync(path);

  if (buffer.toString("ascii", 0, 4) !== "glTF") {
    throw new Error("CAMPING studio asset is not a binary glTF file.");
  }
  if (buffer.readUInt32LE(4) !== 2) {
    throw new Error("CAMPING studio asset must use glTF 2.0.");
  }

  const jsonChunkLength = buffer.readUInt32LE(12);
  const jsonChunkType = buffer.readUInt32LE(16);
  if (jsonChunkType !== 0x4e4f534a) {
    throw new Error("CAMPING studio GLB is missing its JSON chunk.");
  }

  const jsonChunk = buffer.subarray(20, 20 + jsonChunkLength).toString("utf8").replace(/\0+\s*$/, "").trim();
  return { buffer, gltf: JSON.parse(jsonChunk) as {
    asset?: { version?: string; extras?: { campingSceneModel?: string } };
    nodes?: Array<{
      name?: string;
      mesh?: number;
      extras?: { elementId?: string; interactionId?: string };
    }>;
    meshes?: Array<{ primitives?: unknown[] }>;
    materials?: Array<{ name?: string; normalTexture?: unknown }>;
    extensionsUsed?: string[];
  } };
}

describe("CAMPING photo-reconstructed studio GLB", () => {
  it("ships a valid optimized glTF 2 asset with the full interior shell and flat reed ceiling", () => {
    const { buffer, gltf } = readStudioGlb();
    const nodes = gltf.nodes ?? [];
    const names = new Set(nodes.map((node) => node.name ?? ""));
    expect(gltf.asset?.version).toBe("2.0");
    expect(gltf.asset?.extras?.campingSceneModel).toBe("studio-photo-reconstruction-v1");
    expect(buffer.length).toBeLessThan(16 * 1024 * 1024);
    for (const name of ["studio.parquet", "SDT_shell_wall_entry", "SDT_shell_wall_rear", "SDT_shell_wall_left", "SDT_shell_wall_right", "SDT_shell_ceiling_flat"]) {
      expect(names.has(name), "missing interior node " + name).toBe(true);
    }
    expect(names.has("studio.vaulted-timber-ceiling")).toBe(false);
  });

  it("preserves every current Camping hotspot and all 17 artist slots", () => {
    const { gltf } = readStudioGlb();
    const nodes = gltf.nodes ?? [];
    const ids = new Set(nodes.flatMap((node) => [node.name, node.extras?.interactionId])
      .filter((value): value is string => typeof value === "string"));
    for (const id of ["studio.imac", "studio.artists-wall", "studio.audio-system", "studio.merch-rack", "studio.photo-backdrop", "studio.production-desk", "studio.chair", "studio.light-switch", "studio.red-switch", "studio.inner-door"]) {
      expect(ids.has(id), "missing interactive hotspot " + id).toBe(true);
    }
    for (let index = 1; index <= 17; index++) {
      expect(ids.has("studio.artist-slot-" + String(index).padStart(3, "0"))).toBe(true);
    }
  });

  it("retains optimized, textured geometry within the draw-call and transfer budgets", () => {
    const { gltf } = readStudioGlb();
    const primitiveCount = (gltf.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives?.length ?? 0), 0);
    const materials = gltf.materials ?? [];
    expect(primitiveCount).toBeGreaterThan(0);
    expect(primitiveCount).toBeLessThanOrEqual(260);
    expect(materials.length).toBeGreaterThanOrEqual(20);
    expect(materials.some((material) => material.normalTexture)).toBe(true);
    expect((gltf.extensionsUsed ?? [])).toEqual(expect.arrayContaining(["KHR_texture_basisu", "EXT_meshopt_compression"]));
  });
});
