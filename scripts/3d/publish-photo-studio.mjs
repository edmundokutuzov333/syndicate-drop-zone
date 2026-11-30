#!/usr/bin/env node
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

const root = process.cwd();
const optimized = resolve(process.argv[2] || "art/out/optimized");
const publicDir = resolve(process.argv[3] || "public/models/camping");
const modelUrl = "/models/camping/xoyens-studio.glb";
const sourceCommit = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40}$/i.test(sourceCommit)) throw new Error("A valid source commit SHA is required to publish the studio tiers.");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const parseGlb = (bytes) => {
  if (bytes.length < 20 || bytes.toString("ascii", 0, 4) !== "glTF" || bytes.readUInt32LE(8) !== bytes.length) throw new Error("invalid GLB header or length");
  let offset = 12, gltf = null;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4), start = offset + 8;
    if (start + length > bytes.length) throw new Error("GLB chunk exceeds file length");
    if (type === 0x4e4f534a) gltf = JSON.parse(bytes.subarray(start, start + length).toString("utf8").replace(/\0+$/g, "").trim());
    offset = start + length;
  }
  if (offset !== bytes.length || gltf?.asset?.extras?.campingSceneModel !== "studio-photo-reconstruction-v1") throw new Error("source GLB is not the validated photo studio model");
  return gltf;
};
const counts = (gltf) => {
  let triangles = 0;
  for (const mesh of gltf.meshes ?? []) for (const primitive of mesh.primitives ?? []) {
    const accessor = gltf.accessors?.[primitive.indices ?? primitive.attributes?.POSITION];
    if (accessor) triangles += Math.floor((accessor.count ?? 0) / 3);
  }
  return { meshes: (gltf.meshes ?? []).length, primitives: (gltf.meshes ?? []).reduce((n, mesh) => n + (mesh.primitives ?? []).length, 0), triangles, materials: (gltf.materials ?? []).length, embeddedImages: (gltf.images ?? []).length };
};
mkdirSync(publicDir, { recursive: true });
const tiers = {};
for (const tier of ["high", "mid", "low"]) {
  const source = join(optimized, `xoyens-studio.${tier}.glb`);
  if (!existsSync(source)) throw new Error(`optimized ${tier} GLB missing: ${source}`);
  const bytes = readFileSync(source), gltf = parseGlb(bytes), digest = sha256(bytes), metrics = counts(gltf);
  const filename = `xoyens-studio.${tier}.${digest.slice(0, 8)}.glb`;
  copyFileSync(source, join(publicDir, filename));
  tiers[tier] = { filename, bytes: bytes.length, sha256: digest, metrics, gltf };
}
const highBytes = readFileSync(join(optimized, "xoyens-studio.high.glb"));
copyFileSync(join(optimized, "xoyens-studio.high.glb"), join(publicDir, "xoyens-studio.glb"));
const common = { version: 3, phase: 9, productionPhase: 9, surfacePhase: 7, status: "blender-v3-published", model: modelUrl, sourceCommit, assetType: "single-room-reference-studio", reconstruction: "photo-reference-v1", reference: "supplied creative-studio panorama and six-view grid", source: { application: "Blender", version: "4.5.14 LTS", optimizer: "glTF-Transform 4.5.1" }, designConstraints: { oneRoom: true, ceiling: "flat horizontal caniço on timber beams", walls: "four enclosed plaster walls with the authored entrance opening", camera: "interactive in-room first-person view; rectilinear perspective; flat roof", audio: "existing Frequencia radio service begins on the access-code user gesture", accessCode: "808" }, interactions: { "studio.imac": "open the existing macOS-inspired media/files panel; DAW screen remains live", "studio.artists-wall": "open the artist gallery and its live portraits", "studio.audio-system": "listen to the existing studio audio interaction", "studio.merch-rack": "open current merch products and purchase links", "studio.chair": "rotate the chair 360 degrees", "studio.light-switch": "toggle warm studio lights off/on", "studio.red-switch": "switch scene lighting between red and warm", "studio.production-desk": "open production/session interface", "studio.photo-backdrop": "inspect the studio photo and mural area", "studio.inner-door": "open the existing room access interaction" } };
const metadata = { ...common, geometry: { ...tiers.high.metrics, bytes: highBytes.length, sha256: sha256(highBytes), extensionsUsed: tiers.high.gltf.extensionsUsed ?? [], room: { sizeMeters: { width: 8.82, depth: 10.34, height: 3.22 }, walls: ["SDT_shell_wall_entry", "SDT_shell_wall_rear", "SDT_shell_wall_left", "SDT_shell_wall_right"], ceiling: "SDT_shell_ceiling_flat", floor: "studio.parquet" }, materialsPbr: { materials: tiers.high.metrics.materials, embeddedTextures: tiers.high.metrics.embeddedImages, normalMap: true, uv0: true, uv1: true } }, frontendDelivery: { generatedAt: new Date().toISOString(), sourceGlb: "art/source/xoyens-studio.raw.glb", canonicalUrl: modelUrl, hashAlgorithm: "SHA-256", sha256: sha256(highBytes), bytes: highBytes.length, browserLoader: "GLTFLoader + KTX2Loader + MeshoptDecoder" } };
writeFileSync(join(publicDir, "xoyens-studio.model.json"), JSON.stringify(metadata, null, 2) + "\n");
const manifest = { schema: 1, phase: 9, commit: sourceCommit, builtAt: new Date().toISOString(), files: Object.entries(tiers).map(([tier, item]) => ({ role: "visual", tier, path: `models/camping/${item.filename}`, sha256: item.sha256, bytes: item.bytes, ...item.metrics })), legacy: { publicStatus: "not-published" } };
writeFileSync(join(publicDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const obsolete = readdirSync(publicDir).filter((name) => /^xoyens-studio\.(high|mid|low)\.[a-f0-9]{8}\.glb$/i.test(name) && !Object.values(tiers).some((tier) => tier.filename === name));
for (const name of obsolete) unlinkSync(join(publicDir, name));
console.log(JSON.stringify({ modelUrl, sourceCommit, high: { bytes: highBytes.length, sha256: sha256(highBytes), ...tiers.high.metrics }, tierFiles: Object.fromEntries(Object.entries(tiers).map(([tier, item]) => [tier, { filename: item.filename, bytes: item.bytes, triangles: item.metrics.triangles }])), obsoleteTierFiles: obsolete }, null, 2));
