import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "meshoptimizer";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BIGONZE_LOGO_URL, isXoyensBrandSurface } from "@/lib/bigonze-brand";
import sindicatoSeloAsset from "@/assets/brand/sindicato-selo.png.asset.json";
import { getLiveArtistsForSite } from "@/lib/site-content";
import {
  buildCampingArtistPortraitBindings,
  resolveCampingArtistMountPose,
} from "./camping-visual-contracts";
import { click, hiss } from "@/lib/sfx";
import {
  campingAccessReducer,
  initialCampingAccessState,
  isCampingWalkEnabled,
  type CampingAccessAction,
  type CampingAccessState,
  type CampingPhase,
} from "../interactions/access-machine";
import {
  canOccupyStudio,
  createStudioCollisionConfig,
  resolveStudioMovement,
  type PointXZ,
} from "../camera/camping-collision";
import {
  createCampingInteriorRoom,
  createCampingRoomLayout,
  getCampingRoomCollision,
  getCampingRoomEntry,
  type CampingInteriorRoomId,
  type CampingRoomId,
  type CampingRoomLayout,
} from "./CampingRoomWorld";
import { getRoomTransitionTarget } from "./camping-object-contracts";
import { applyCampingReferenceComposition, CAMPING_REFERENCE_COMPOSITION } from "./camping-reference-composition";
import { frequency } from "@/lib/frequency";
import { DynamicResolution } from "../v3/dynamic-resolution";
import { bindLightmaps } from "../v3/asset-loader";
import { createRenderPipeline, type RenderPipeline } from "../v3/render-pipeline";
import { createDawScreen } from "../v3/screen-texture";
import { renderEquirect, rgbaToDataUrl, createDifferenceImage } from "../v3/refmatch";
import { referenceMatchScore, sectorStats, type Rgba } from "../v3/sector-stats";
import { normalizeCampingModel } from "./camping-model-compatibility";
import {
  createCampingV3CollisionConfig,
  deriveCampingCameraPoses,
  deriveCampingEntryPoseFromSceneBounds,
  deriveCampingFloorBounds,
  deriveCampingPoseFloorBounds,
  inspectCampingFloorGeometry,
  type CampingCameraPose,
  type CampingCameraPoseName,
} from "./camping-camera-poses";
import { REFERENCE_SECTOR_STATS, REFERENCE_SOURCE_SHA256 } from "../v3/reference-sector-baseline";
import type { CampingDebugMetrics, CampingDebugPoseId, CampingReferenceMatch } from "../v3/debug-api";
import { pickTier, TIER_PROFILES, type Tier, type TierProfile } from "../v3/quality-tier";

function fitTexturedPlaneToImage(mesh: THREE.Mesh, texture: THREE.Texture, maxWidth: number, maxHeight: number): void {
  const image = texture.image as { width?: number; height?: number } | undefined;
  if (!image?.width || !image.height) return;
  const imageAspect = image.width / image.height;
  const frameAspect = maxWidth / maxHeight;
  // Keep transparent logo and stamp artwork geometrically honest instead of stretching it to the panel.
  if (imageAspect > frameAspect) {
    mesh.scale.y = frameAspect / imageAspect;
  } else if (imageAspect < frameAspect) {
    mesh.scale.x = imageAspect / frameAspect;
  }
}

type DoorWoodTextureSet = {
  lightColor: THREE.CanvasTexture;
  darkColor: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
};

function createDoorWoodTextureSet(resolution: 256 | 512 | 1024): DoorWoodTextureSet {
  const width = resolution;
  const height = resolution * 2;

  const drawColor = (ctx: CanvasRenderingContext2D, dark: boolean) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    if (dark) {
      gradient.addColorStop(0, "#211610");
      gradient.addColorStop(0.22, "#302015");
      gradient.addColorStop(0.5, "#1f1510");
      gradient.addColorStop(0.78, "#362318");
      gradient.addColorStop(1, "#211610");
    } else {
      gradient.addColorStop(0, "#51301d");
      gradient.addColorStop(0.18, "#68402a");
      gradient.addColorStop(0.43, "#432719");
      gradient.addColorStop(0.7, "#70452c");
      gradient.addColorStop(1, "#4b2b1a");
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const grain = dark
      ? ["rgba(8,5,3,0.23)", "rgba(98,61,36,0.12)", "rgba(3,3,2,0.19)", "rgba(125,79,47,0.08)"]
      : ["rgba(25,12,6,0.25)", "rgba(199,132,78,0.16)", "rgba(35,17,8,0.19)", "rgba(221,157,99,0.09)"];

    for (let line = 0; line < 112; line += 1) {
      const baseX = (line * 73) % width;
      ctx.beginPath();
      for (let y = 0; y <= height; y += 32) {
        const wave =
          Math.sin(y * 0.012 + line * 0.73) * (1.2 + (line % 5) * 0.9) +
          Math.sin(y * 0.0035 + line * 0.21) * 2.8;
        const x = baseX + wave;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = line % 9 === 0 ? 2.2 : line % 3 === 0 ? 1.1 : 0.55;
      ctx.strokeStyle = grain[line % grain.length];
      ctx.stroke();
    }

    // Knots and growth rings are subtle, irregular and deterministic.
    for (const knot of [{ x: 144, y: 248, rx: 13, ry: 31 }, { x: 374, y: 786, rx: 10, ry: 25 }]) {
      for (let ring = 0; ring < 5; ring += 1) {
        ctx.beginPath();
        ctx.ellipse(
          knot.x + Math.sin(ring * 1.3) * 2,
          knot.y + Math.cos(ring * 0.9) * 3,
          knot.rx + ring * 2.2,
          knot.ry + ring * 4.2,
          Math.sin(ring * 0.3) * 0.04,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = dark
          ? "rgba(5,3,2," + (0.13 - ring * 0.012) + ")"
          : "rgba(27,12,5," + (0.16 - ring * 0.014) + ")";
        ctx.lineWidth = ring % 2 ? 0.7 : 1.1;
        ctx.stroke();
      }
    }

    // Fine wear marks near the hand-height and lower edge, rather than uniform scratches everywhere.
    for (let mark = 0; mark < 68; mark += 1) {
      const x = (mark * 137 + 29) % width;
      const y = (mark * 181 + 73) % height;
      const length = 3 + (mark % 13) * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(mark * 0.7) * 1.2, y + length);
      ctx.strokeStyle = dark ? "rgba(215,170,118,0.10)" : "rgba(236,188,132,0.11)";
      ctx.lineWidth = mark % 4 === 0 ? 1.1 : 0.55;
      ctx.stroke();
    }
  };

  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = width;
  lightCanvas.height = height;
  const lightContext = lightCanvas.getContext("2d");
  const darkCanvas = document.createElement("canvas");
  darkCanvas.width = width;
  darkCanvas.height = height;
  const darkContext = darkCanvas.getContext("2d");
  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = width;
  normalCanvas.height = height;
  const normalContext = normalCanvas.getContext("2d");
  const roughnessCanvas = document.createElement("canvas");
  roughnessCanvas.width = width;
  roughnessCanvas.height = height;
  const roughnessContext = roughnessCanvas.getContext("2d");

  if (lightContext) drawColor(lightContext, false);
  if (darkContext) drawColor(darkContext, true);

  if (normalContext) {
    normalContext.fillStyle = "rgb(128,128,255)";
    normalContext.fillRect(0, 0, width, height);
    for (let line = 0; line < 112; line += 1) {
      const baseX = (line * 73) % width;
      normalContext.beginPath();
      for (let y = 0; y <= height; y += 32) {
        const x = baseX +
          Math.sin(y * 0.012 + line * 0.73) * (1.2 + (line % 5) * 0.9) +
          Math.sin(y * 0.0035 + line * 0.21) * 2.8;
        if (y === 0) normalContext.moveTo(x, y);
        else normalContext.lineTo(x, y);
      }
      normalContext.lineWidth = line % 9 === 0 ? 2.1 : 0.8;
      normalContext.strokeStyle = line % 2 ? "rgb(132,124,252)" : "rgb(124,132,255)";
      normalContext.stroke();
    }
  }

  if (roughnessContext) {
    roughnessContext.fillStyle = "rgb(202,202,202)";
    roughnessContext.fillRect(0, 0, width, height);
    for (let line = 0; line < 112; line += 1) {
      const baseX = (line * 73) % width;
      roughnessContext.beginPath();
      for (let y = 0; y <= height; y += 32) {
        const x = baseX +
          Math.sin(y * 0.012 + line * 0.73) * (1.2 + (line % 5) * 0.9) +
          Math.sin(y * 0.0035 + line * 0.21) * 2.8;
        if (y === 0) roughnessContext.moveTo(x, y);
        else roughnessContext.lineTo(x, y);
      }
      roughnessContext.lineWidth = line % 9 === 0 ? 2.1 : 0.8;
      roughnessContext.strokeStyle = line % 2 ? "rgb(163,163,163)" : "rgb(224,224,224)";
      roughnessContext.stroke();
    }
  }

  const makeTexture = (canvas: HTMLCanvasElement, colorSpace: THREE.ColorSpace) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = colorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };

  return {
    lightColor: makeTexture(lightCanvas, THREE.SRGBColorSpace),
    darkColor: makeTexture(darkCanvas, THREE.SRGBColorSpace),
    normal: makeTexture(normalCanvas, THREE.NoColorSpace),
    roughness: makeTexture(roughnessCanvas, THREE.NoColorSpace),
  };
}

type HoverTarget = { id: string; label: string; action: string } | null;

type EngineCallbacks = {
  onAccessChange: (state: CampingAccessState) => void;
  onHoverChange: (target: HoverTarget) => void;
  onMessage: (message: string | null, tone?: "neutral" | "danger" | "success") => void;
  onAssetState: (state: "idle" | "loading" | "ready" | "error") => void;
  onWebGLFailure: (message: string) => void;
  onCursor: (x: number, y: number, visible: boolean) => void;
  onEscape: () => void;
  onRoomChange: (roomId: CampingRoomId) => void;
};

type CameraTween = {
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromLook: THREE.Vector3;
  toLook: THREE.Vector3;
  startedAt: number;
  duration: number;
  onComplete?: () => void;
};

type Direction = "forward" | "back" | "left" | "right";

type RoomDoorMotion = {
  pivot: THREE.Object3D;
  fromRotationY: number;
  toRotationY: number;
  extraPivot?: THREE.Object3D;
  extraFromRotationY?: number;
  extraToRotationY?: number;
  startedAt: number;
  duration: number;
  onComplete: () => void;
};

type KeypadTarget = {
  kind: "keypad-digit" | "keypad-clear" | "keypad-enter";
  digit?: string;
};

const WALK_SPEED = 2.05;
const LOOK_SENSITIVITY = 0.0027;
const CAM_HEIGHT = 1.62;
const STUDIO_URL = "/models/camping/xoyens-studio.glb";
const STUDIO_METADATA_URL = "/models/camping/xoyens-studio.model.json";
const STUDIO_MANIFEST_URL = "/models/camping/manifest.json";

type CampingModelMetadata = {
  version: number;
  phase: number;
  productionPhase: number;
  surfacePhase: number;
  status: string;
  model: string;
  geometry: { sha256: string; bytes: number };
  frontendDelivery: { canonicalUrl: string; sha256: string; bytes: number };
};

type PublicManifestRecord = { path: string; role: string; tier: string; sha256: string; bytes: number };
type PublicModelManifest = { schema: number; phase: number; commit: string; files: PublicManifestRecord[] };

/** Reject old or internally inconsistent model metadata before issuing the GLB request. */
export function assertCampingModelMetadata(value: unknown): asserts value is CampingModelMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("CAMPING model metadata is missing or malformed; refusing to load an uncertified model.");
  }
  const metadata = value as Partial<CampingModelMetadata>;
  if (
    metadata.version !== 3 ||
    !Number.isInteger(metadata.phase) || metadata.phase! < 9 || metadata.phase! > 22 ||
    metadata.productionPhase !== metadata.phase ||
    metadata.surfacePhase !== 7 ||
    metadata.status !== "blender-v3-published" ||
    metadata.model !== STUDIO_URL ||
    metadata.frontendDelivery?.canonicalUrl !== STUDIO_URL
  ) {
    throw new Error(
      "CAMPING is refusing a stale public model: expected certified Phase 09+ metadata at " + STUDIO_URL + ".",
    );
  }

  const digest = metadata.geometry?.sha256;
  const bytes = metadata.geometry?.bytes;
  if (
    typeof digest !== "string" || !/^[a-f0-9]{64}$/i.test(digest) ||
    metadata.frontendDelivery?.sha256 !== digest ||
    !Number.isSafeInteger(bytes) || bytes! <= 0 ||
    metadata.frontendDelivery?.bytes !== bytes
  ) {
    throw new Error("CAMPING public model metadata has inconsistent SHA-256 or byte counts; refusing to load it.");
  }
}

/** Prove that the fetched canonical URL returned the exact model recorded in metadata. */
export function assertCampingModelBytesMatchMetadata(
  metadata: CampingModelMetadata,
  byteLength: number,
  digest: string,
): void {
  if (
    byteLength !== metadata.geometry.bytes || byteLength !== metadata.frontendDelivery.bytes ||
    digest !== metadata.geometry.sha256 || digest !== metadata.frontendDelivery.sha256
  ) {
    throw new Error("CAMPING served GLB is stale or differs from its certified SHA-256 metadata; refusing to render it.");
  }
}

export type CampingRenderProfile = {
  tier: Tier;
  pixelRatio: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  powerPreference: "high-performance";
};

/**
 * One render-quality contract for every device. The browser's native pixel ratio
 * controls physical display sampling only; it never changes shadows, textures,
 * materials, antialiasing, or the renderer's performance profile.
 */
export function createCampingMaxQualityProfile(devicePixelRatio: number, tier?: Tier): CampingRenderProfile {
  const pixelRatio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;

  const resolvedTier = tier ?? "high";
  const quality = TIER_PROFILES[resolvedTier];
  return {
    tier: resolvedTier,
    // Keep the public helper's historical diagnostics stable. The mounted
    // renderer applies the tier cap through resolveCampingEffectivePixelRatio.
    pixelRatio: tier ? Math.min(pixelRatio, quality.pixelRatioMax) : pixelRatio,
    antialias: quality.smaa,
    shadowsEnabled: quality.shadows !== "off",
    shadowMapSize: resolvedTier === "ultra" || resolvedTier === "high" ? 2048 : 1024,
    powerPreference: "high-performance",
  };
}

export function resolveCampingEffectivePixelRatio(devicePixelRatio: number): number {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) return 1;
  // Keep one consistent quality contract across devices while avoiding a
  // quadratic fill-rate explosion on 3x/4x-density displays.
  return Math.min(devicePixelRatio, 2);
}

export type CampingMaterialRenderPolicy = {
  envMapIntensity: number;
  roughnessFloor?: number;
  roughnessTarget?: number;
  metalnessCeiling?: number;
  normalScale?: number;
};

export function getCampingMaterialRenderPolicy(materialName: string): CampingMaterialRenderPolicy {
  const name = materialName.toLowerCase();
  if (/screen|display|logo|seal|emissive|led|glass|paper|label/.test(name)) {
    return { envMapIntensity: 0.06 };
  }
  if (/plaster|stucco|wall|paint|ceiling/.test(name)) {
    return { envMapIntensity: 0.14, roughnessFloor: 0.88, metalnessCeiling: 0, normalScale: 0.12 };
  }
  // The photography sweep is vinyl/paper and must remain matte even though it
  // is also a floor. Resolve that exception before the semi-polished studio parquet.
  if (/photo[-_. ]?(floor|backdrop)|vinyl|seamless/.test(name)) {
    return { envMapIntensity: 0.06, roughnessFloor: 0.92, roughnessTarget: 0.96, metalnessCeiling: 0 };
  }
  // The scene kit specifies a semi-polished wood floor, not the high-roughness
  // response appropriate to timber walls and furniture. Preserve the authored
  // roughness map for local variation while bringing the scalar into this range.
  if (/floor|parquet/.test(name)) {
    return { envMapIntensity: 0.28, roughnessFloor: 0.35, roughnessTarget: 0.48, metalnessCeiling: 0.02 };
  }
  if (/wood|timber|door|oak|plank/.test(name)) {
    return { envMapIntensity: 0.2, roughnessFloor: 0.68, metalnessCeiling: 0.05 };
  }
  if (/fabric|cloth|banner|curtain|textile/.test(name)) {
    return { envMapIntensity: 0.12, roughnessFloor: 0.82, metalnessCeiling: 0 };
  }
  if (/leather|sofa|seat|upholstery/.test(name)) {
    return { envMapIntensity: 0.17, roughnessFloor: 0.58, metalnessCeiling: 0.02 };
  }
  if (/metal|chrome|steel|iron|aluminium/.test(name)) {
    return { envMapIntensity: 0.26, roughnessFloor: 0.3 };
  }
  return { envMapIntensity: 0.2 };
}

export type CampingShadowPolicy = { castShadow: boolean; receiveShadow: boolean };

export function getCampingShadowPolicy(objectName: string): CampingShadowPolicy {
  const name = objectName.toLowerCase();
  const floorLike = /(^|[.\s_-])(floor|parquet)([.\s_-]|$)/.test(name);
  const nonCaster = /screen|display|logo|seal|emissive|led|diffuser|softbox|label|mural-colours|mural-eyes|mural-pupils|hanger-hooks|ac-grille|audio-grille/.test(name);
  const nonReceiver = /screen|display|logo|seal|emissive|led|diffuser|softbox|label|mural-colours|mural-eyes|mural-pupils|hanger-hooks|ac-grille|audio-grille|photo-backdrop/.test(name);
  return {
    castShadow: !floorLike && !nonCaster,
    receiveShadow: !nonReceiver,
  };
}

function createCampingRenderer(
  canvas: HTMLCanvasElement,
  profile: CampingRenderProfile,
): { renderer: THREE.WebGLRenderer; profile: CampingRenderProfile } {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: profile.antialias,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: false,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
  });

  const effectivePixelRatio = resolveCampingEffectivePixelRatio(profile.pixelRatio);
  renderer.setPixelRatio(effectivePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = profile.shadowsEnabled;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x100d0a, 1);

  canvas.dataset.campingWebglVersion = String(renderer.capabilities.isWebGL2 ? 2 : 1);
  canvas.dataset.campingRendererProfile = profile.tier;
  canvas.dataset.campingRenderPixelRatio = String(effectivePixelRatio);
  canvas.dataset.campingShadowMapSize = String(profile.shadowsEnabled ? profile.shadowMapSize : 0);
  canvas.dataset.campingWebglStatus = "ready";
  delete canvas.dataset.campingWebglError;
  return { renderer, profile: { ...profile, pixelRatio: effectivePixelRatio } };
}

function easeInOutCubic(value: number): number {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - value, 3);
}

function safeDisposeMaterial(material: THREE.Material): void {
  const record = material as THREE.Material & {
    map?: THREE.Texture | null;
    normalMap?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
    metalnessMap?: THREE.Texture | null;
    emissiveMap?: THREE.Texture | null;
    alphaMap?: THREE.Texture | null;
    bumpMap?: THREE.Texture | null;
  };
  const textures = [
    record.map,
    record.normalMap,
    record.roughnessMap,
    record.metalnessMap,
    record.emissiveMap,
    record.alphaMap,
    record.bumpMap,
  ];
  const unique = new Set(textures.filter((texture): texture is THREE.Texture => Boolean(texture)));
  unique.forEach((texture) => texture.dispose());
  material.dispose();
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

type SurfaceDetailKind = "wood" | "plaster" | "fabric" | "leather";

function surfaceDetailKind(materialName: string): SurfaceDetailKind | null {
  const name = materialName.toLowerCase();
  if (/screen|display|glass|logo|seal|paper|emissive|led|rubber|metal|chrome/.test(name)) return null;
  if (/wood|timber|parquet|floor|door|oak|plank/.test(name)) return "wood";
  if (/fabric|cloth|banner|curtain|textile/.test(name)) return "fabric";
  if (/leather|sofa|seat|upholstery/.test(name)) return "leather";
  if (/plaster|wall|stucco|paint|ceiling/.test(name)) return "plaster";
  return null;
}

/** Subtle deterministic micro-relief for GLB materials whose source lacks a bump/normal map. */
function createSurfaceDetailMap(kind: SurfaceDetailKind, resolution: 256 | 512 | 1024): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = resolution;
  canvas.height = resolution;
  const context = canvas.getContext("2d");
  if (!context) return new THREE.CanvasTexture(canvas);

  const image = context.createImageData(resolution, resolution);
  let seed = kind.split("").reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0x51f15e);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < resolution; y += 1) {
    for (let x = 0; x < resolution; x += 1) {
      const index = (y * resolution + x) * 4;
      const grain = kind === "wood"
        ? Math.sin(y * 0.11 + Math.sin(x * 0.017) * 2.4) * 13 + Math.sin(y * 0.035 + x * 0.004) * 8
        : kind === "fabric"
          ? Math.sin(x * 0.72) * 7 + Math.sin(y * 0.72) * 7
          : kind === "leather"
            ? Math.sin(x * 0.19 + Math.sin(y * 0.11) * 2) * 4
            : 0;
      const value = Math.max(0, Math.min(255, 128 + grain + (random() - 0.5) * (kind === "plaster" ? 26 : 18)));
      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function labelTexture(label: string): THREE.CanvasTexture {
  return makeCanvasTexture(256, 96, (ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "rgba(8, 8, 7, 0.96)";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(196, 157, 109, 0.75)";
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.font = "700 29px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#d8c6a4";
    ctx.fillText(label, width / 2, height / 2, width - 16);
  });
}

const CAMPING_DEBUG_POSES: Record<CampingDebugPoseId, { position: [number, number, number]; look: [number, number, number] }> = {
  entrada: {
    position: [...CAMPING_REFERENCE_COMPOSITION.entryPosition],
    look: [...CAMPING_REFERENCE_COMPOSITION.entryLookTarget],
  },
  producao: { position: [0.12, CAM_HEIGHT, -2.05], look: [-2.25, 1.75, -3.72] },
  foto: { position: [6.05, CAM_HEIGHT, 0.38], look: [3.95, 1.8, -4.18] },
  esquerda: { position: [-5.7, CAM_HEIGHT, 0.45], look: [-3.2, 1.72, -2.7] },
  direita: { position: [5.95, CAM_HEIGHT, 1.2], look: [6.45, 1.7, -2.0] },
  tecto: { position: [0.1, CAM_HEIGHT, 2.9], look: [0.1, 4.2, -1.4] },
  chao: { position: [0.1, CAM_HEIGHT, 2.9], look: [0.1, 0.03, -1.4] },
};

const CAMPING_TEXTURE_MATERIAL_KEYS = [
  "map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap",
  "bumpMap", "aoMap", "alphaMap", "envMap", "lightMap",
] as const;

function estimateCampingTextureBytes(scene: THREE.Scene): number {
  const textures = new Set<THREE.Texture>();
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const values = material as unknown as Record<string, unknown>;
      for (const key of CAMPING_TEXTURE_MATERIAL_KEYS) {
        const value = values[key];
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });

  let bytes = 0;
  for (const texture of textures) {
    const compressed = texture as THREE.CompressedTexture;
    if (compressed.isCompressedTexture && Array.isArray(compressed.mipmaps) && compressed.mipmaps.length) {
      bytes += compressed.mipmaps.reduce((sum, mip) => sum + (mip.data?.byteLength ?? 0), 0);
      continue;
    }
    const image = (texture.image ?? texture.source?.data) as
      | { width?: number; height?: number; data?: { byteLength?: number; length?: number } }
      | undefined;
    const width = image?.width ?? 0;
    const height = image?.height ?? 0;
    if (width <= 0 || height <= 0) {
      bytes += image?.data?.byteLength ?? 0;
      continue;
    }
    const channels = texture.format === THREE.RedFormat ? 1
      : texture.format === THREE.RGFormat ? 2
      : texture.format === THREE.RGBFormat ? 3 : 4;
    const bytesPerChannel = texture.type === THREE.FloatType ? 4
      : texture.type === THREE.HalfFloatType ? 2 : 1;
    const mipFactor = texture.generateMipmaps ? 4 / 3 : 1;
    bytes += width * height * channels * bytesPerChannel * mipFactor;
  }
  return bytes;
}

export class CampingStudioEngine {
  private readonly callbacks: EngineCallbacks;
  private canvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private renderPipeline: RenderPipeline | null = null;
  private renderProfile: CampingRenderProfile | null = null;
  private qualityTier: TierProfile = TIER_PROFILES.high;
  private reflectionTarget: THREE.WebGLRenderTarget | null = null;
  private readonly dynamicResolution = new DynamicResolution(1);
  private baseRenderPixelRatio = 1;
  private dawScreen: ReturnType<typeof createDawScreen> | null = null;
  private lastDawScreenDrawAt = 0;
  private debugFrozen = false;
  private debugRequestedPose: CampingDebugPoseId | null = null;
  private debugAppliedPose: CampingDebugPoseId | null = null;
  private debugReferenceImage: Rgba | null = null;
  private debugReferenceDataUrl: string | null = null;
  private performanceFps = 0;
  private artistDataPromise: ReturnType<typeof getLiveArtistsForSite> | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(68, 1, 0.05, 70);
  private cameraEyeHeight = CAM_HEIGHT;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(2, 2);
  private interactiveRoots: THREE.Object3D[] = [];
  private hitTargets: THREE.Object3D[] = [];
  private hoveredRoot: THREE.Object3D | null = null;
  private outline: THREE.BoxHelper | null = null;
  private studioRoot: THREE.Group | null = null;
  private modelSource: "blender-v3" | "legacy-glb" | null = null;
  private studioLoaded = false;
  private hemisphereLight: THREE.HemisphereLight | null = null;
  private warmLights: Array<{ light: THREE.Light; intensity: number }> = [];
  private redLights: THREE.PointLight[] = [];
  private roomLightingMode: "warm" | "off" | "red" = "warm";
  private readonly emissiveDefaults = new Map<THREE.Material, { color: THREE.Color; intensity: number }>();
  private chairSpin: { root: THREE.Object3D; startY: number; elapsed: number; duration: number } | null = null;
  private currentRoom: CampingRoomId = "studio";
  private roomLayout: CampingRoomLayout | null = null;
  private roomRoots = new Map<CampingInteriorRoomId, THREE.Group>();
  private roomTransitioning = false;
  private roomDoorMotion: RoomDoorMotion | null = null;
  private roomTransitionDoorPivot: THREE.Object3D | null = null;
  private roomTransitionDoorBaseRotation = 0;
  private loader: GLTFLoader | null = null;
  private ktx2Loader: KTX2Loader | null = null;
  private entryDoor: THREE.Group | null = null;
  private modelEntryDoor: THREE.Object3D | null = null;
  private keypadDisplay: THREE.Mesh | null = null;
  private lockLight: THREE.PointLight | null = null;
  private access = { ...initialCampingAccessState };
  private phaseStartedAt = performance.now();
  private doorOpened = false;
  private doorAngle = 0;
  private messageUntil = 0;
  private currentMessage: string | null = null;
  private currentTone: "neutral" | "danger" | "success" = "neutral";
  private animationFrame = 0;
  private lastFrameAt = 0;
  private resizeObserver: ResizeObserver | null = null;
  private keyState = new Set<string>();
  private virtualState = new Set<Direction>();
  private dragPointerId: number | null = null;
  private dragStart = { x: 0, y: 0 };
  private dragLast = { x: 0, y: 0 };
  private dragDistance = 0;
  private isLooking = false;
  private yaw = 0;
  private pitch = -0.015;
  private tween: CameraTween | null = null;
  private focusReturn: { position: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private phase: CampingPhase = "LOCKED";
  private disposed = false;
  private webglFailed = false;
  private collision = createStudioCollisionConfig();
  private performanceWindowStart = 0;
  private performanceFrameCount = 0;
  private performanceCpuTotalMs = 0;
  private performanceCpuMaxMs = 0;
  private readonly onWindowResize = () => this.resize();
  private readonly onDocumentVisibility = () => {
    this.lastFrameAt = performance.now();
    if (document.hidden) {
      if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
      return;
    }
    this.startFrameLoop();
  };
  private readonly onWebGLContextLost = (event: Event) => {
    event.preventDefault();
    this.webglFailed = true;
    if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    if (this.canvas) this.canvas.dataset.campingWebglStatus = "context-lost";
    this.callbacks.onWebGLFailure("O contexto WebGL foi interrompido. A aguardar recuperação do browser.");
    this.callbacks.onMessage("WEBGL CONTEXT LOST / A AGUARDAR RECUPERAÇÃO", "danger");
  };
  private readonly onWebGLContextRestored = () => {
    this.webglFailed = false;
    this.lastFrameAt = performance.now();
    if (this.canvas) {
      this.canvas.dataset.campingWebglStatus = "ready";
      delete this.canvas.dataset.campingWebglError;
    }
    this.callbacks.onWebGLFailure("");
    this.callbacks.onMessage("WEBGL CONTEXT RESTORED", "success");
    this.startFrameLoop();
  };
  private readonly onKeyDown = (event: KeyboardEvent) => this.handleKeyDown(event);
  private readonly onKeyUp = (event: KeyboardEvent) => this.handleKeyUp(event);
  private readonly onPointerDown = (event: PointerEvent) => this.handlePointerDown(event);
  private readonly onPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly onPointerUp = (event: PointerEvent) => this.handlePointerUp(event);
  private readonly onPointerCancel = () => this.clearPointer();
  private readonly onContextMenu = (event: Event) => event.preventDefault();

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.disposed = false;
    // Listen before asking the browser for a context. GPU/context loss during
    // renderer setup must be handled rather than left to the browser default.
    canvas.addEventListener("webglcontextlost", this.onWebGLContextLost);
    canvas.addEventListener("webglcontextrestored", this.onWebGLContextRestored);
    // Start loading the published roster while the visitor is still at the 808 door.
    // The physical portraits are bound to the GLB slots only after real backend records arrive.
    this.artistDataPromise = getLiveArtistsForSite().catch(() => []);
    this.phase = "LOCKED";
    this.currentRoom = "studio";
    this.roomLayout = null;
    this.roomRoots.clear();
    this.roomTransitioning = false;
    this.roomDoorMotion = null;
    this.roomTransitionDoorPivot = null;
    this.roomTransitionDoorBaseRotation = 0;
    this.camera.position.set(0.14, CAM_HEIGHT, 8.25);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.scene.background = new THREE.Color(0x100d0a);
    this.scene.fog = new THREE.Fog(0x100d0a, 15, 30);

    const probe = document.createElement("canvas");
    const webgl2 = Boolean(probe.getContext("webgl2"));
    const webgl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    const maxTextureSize = webgl ? Number(webgl.getParameter(webgl.MAX_TEXTURE_SIZE)) : 0;
    const rendererInfo = webgl?.getExtension("WEBGL_debug_renderer_info");
    const rendererName = rendererInfo && webgl ? String(webgl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)) : "";
    const softwareRenderer = /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(rendererName);
    canvas.dataset.campingSoftwareRenderer = String(softwareRenderer);
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    this.qualityTier = pickTier({
      gpuTier: maxTextureSize >= 8192 ? 3 : maxTextureSize >= 4096 ? 2 : maxTextureSize >= 2048 ? 1 : 0,
      isMobile: /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent),
      deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
      hardwareConcurrency: navigator.hardwareConcurrency || 4,
      webgl2,
      maxTextureSize,
      saveData: connection?.saveData === true,
      reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      softwareRenderer,
    });
    canvas.dataset.campingQualityTier = this.qualityTier.tier;
    webgl?.getExtension("WEBGL_lose_context")?.loseContext();
    const profile = createCampingMaxQualityProfile(window.devicePixelRatio || 1, this.qualityTier.tier);
    this.renderProfile = profile;

    try {
      const initialized = createCampingRenderer(canvas, profile);
      this.renderer = initialized.renderer;
      this.renderProfile = initialized.profile;
      this.baseRenderPixelRatio = initialized.profile.pixelRatio;
      this.canvas.dataset.campingRenderResolutionScale = "1";
      try {
        if (softwareRenderer) throw new Error("Direct rendering for software GPU");
        this.renderPipeline = createRenderPipeline(this.renderer, this.scene, this.camera, {
          bloom: this.qualityTier.bloom,
          smaa: this.qualityTier.smaa,
          noise: this.qualityTier.tier !== "pano",
        });
        this.canvas.dataset.campingRenderPipeline = "postprocessing-agx";
      } catch {
        // Keep the canonical Three.js renderer as a real fallback on constrained GPUs.
        this.renderPipeline = null;
        this.canvas.dataset.campingRenderPipeline = "three-fallback";
      }
      this.createStudioEnvironment();
      this.createLighting();
      this.createEntrySet();
      this.resize();
    } catch (error) {
      const reason = error instanceof Error
        ? error.message
        : "Falha desconhecida ao inicializar o renderer e o cenário CAMPING.";
      try {
        this.dispose();
      } catch {
        // Continue to the accessible recovery UI even if partial GPU resources fail to dispose.
      }
      canvas.dataset.campingWebglStatus = "startup-error";
      canvas.dataset.campingWebglError = reason.slice(0, 400);
      this.callbacks.onAssetState("error");
      this.callbacks.onWebGLFailure(reason);
      this.callbacks.onMessage("CAMPING 3D / INITIALIZATION FAILED", "danger");
      return;
    }

    this.canvas.addEventListener("keydown", this.onKeyDown);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerCancel);
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    this.canvas.style.touchAction = "none";
    window.addEventListener("resize", this.onWindowResize, { passive: true });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("visibilitychange", this.onDocumentVisibility);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(this.onWindowResize);
      if (this.canvas.parentElement) this.resizeObserver.observe(this.canvas.parentElement);
    }

    this.startFrameLoop();
    this.publishAccess();
    this.drawKeypadDisplay();
    this.callbacks.onAssetState("idle");
  }

  dispose(): void {
    this.disposed = true;
    this.debugFrozen = false;
    this.debugRequestedPose = null;
    this.debugAppliedPose = null;
    this.debugReferenceImage = null;
    this.debugReferenceDataUrl = null;
    if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener("resize", this.onWindowResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.removeEventListener("visibilitychange", this.onDocumentVisibility);
    this.animationFrame = 0;

    if (this.canvas) {
      this.canvas.removeEventListener("keydown", this.onKeyDown);
      this.canvas.removeEventListener("pointerdown", this.onPointerDown);
      this.canvas.removeEventListener("pointermove", this.onPointerMove);
      this.canvas.removeEventListener("pointerup", this.onPointerUp);
      this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
      this.canvas.removeEventListener("contextmenu", this.onContextMenu);
      this.canvas.removeEventListener("webglcontextlost", this.onWebGLContextLost);
      this.canvas.removeEventListener("webglcontextrestored", this.onWebGLContextRestored);
      this.canvas.style.touchAction = "";
    }

    this.keyState.clear();
    this.virtualState.clear();
    this.tween = null;
    this.loader = null;
    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
    this.interactiveRoots = [];
    this.hitTargets = [];
    this.hoveredRoot = null;

    const disposedMaterials = new Set<THREE.Material>();
    const disposedGeometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry && !disposedGeometries.has(mesh.geometry)) {
        disposedGeometries.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of materials) {
        if (!disposedMaterials.has(material)) {
          disposedMaterials.add(material);
          safeDisposeMaterial(material);
        }
      }
    });
    this.scene.environment = null;
    this.reflectionTarget?.dispose();
    this.reflectionTarget = null;
    this.renderPipeline?.dispose();
    this.renderPipeline = null;
    this.renderer?.dispose();
    this.renderer = null;
    this.scene.clear();
    this.dawScreen = null;
    this.lastDawScreenDrawAt = 0;
    this.studioRoot = null;
    this.roomRoots.clear();
    this.roomLayout = null;
    this.roomDoorMotion = null;
    this.roomTransitioning = false;
    this.roomTransitionDoorPivot = null;
    this.roomTransitionDoorBaseRotation = 0;
    this.entryDoor = null;
    this.modelEntryDoor = null;
    this.keypadDisplay = null;
  }

  setVirtualMovement(direction: Direction, active: boolean): void {
    if (!isCampingWalkEnabled(this.phase)) return;
    if (active) this.virtualState.add(direction);
    else this.virtualState.delete(direction);
  }

  guideTo(anchor: "entrance" | "studio" | "production" | "photography" | "clothing" | "artists"): void {
    if (this.phase !== "EXPLORATION" && this.phase !== "INTERACTION_FOCUS") return;
    if (this.phase === "INTERACTION_FOCUS") this.finishFocusState();
    if (this.currentRoom !== "studio") {
      const layout = this.ensureRoomLayout();
      const center = layout.centers[this.currentRoom];
      const anchors: Record<CampingInteriorRoomId, Record<typeof anchor, { side: number; normal: number; lookSide: number; lookNormal: number }>> = {
        archive: {
          studio: { side: -3, normal: -1.2, lookSide: 0, lookNormal: 1 },
          production: { side: -2.5, normal: -1.5, lookSide: -4.5, lookNormal: 0 },
          photography: { side: 2.7, normal: -1.2, lookSide: 0.7, lookNormal: -1.65 },
          clothing: { side: 3, normal: -1.2, lookSide: 4.1, lookNormal: 2.55 },
          artists: { side: -0.5, normal: 2.6, lookSide: -1.2, lookNormal: 1.0 },
        },
        listening: {
          studio: { side: -3, normal: -1, lookSide: 0, lookNormal: 0 },
          production: { side: -2.4, normal: 0.4, lookSide: -3.5, lookNormal: 3.45 },
          photography: { side: 0, normal: -2.7, lookSide: 0, lookNormal: 0 },
          clothing: { side: 3, normal: 0, lookSide: 3.55, lookNormal: 3.6 },
          artists: { side: -2.5, normal: 1.8, lookSide: -3.5, lookNormal: 3.45 },
        },
        secret: {
          studio: { side: -2, normal: 0, lookSide: 0, lookNormal: 0 },
          production: { side: -2.7, normal: -1, lookSide: 1.8, lookNormal: 2.8 },
          photography: { side: 0, normal: -2.5, lookSide: 0, lookNormal: 0 },
          clothing: { side: 2.8, normal: 0, lookSide: 1.8, lookNormal: 2.8 },
          artists: { side: -3, normal: 2, lookSide: -3.6, lookNormal: 3.6 },
        },
      };
      const target = anchors[this.currentRoom][anchor];
      const destination = new THREE.Vector3(
        center.x + layout.side.x * target.side + layout.normal.x * target.normal,
        CAM_HEIGHT,
        center.z + layout.side.z * target.side + layout.normal.z * target.normal,
      );
      const safeDestination = canOccupyStudio(
        { x: destination.x, z: destination.z },
        this.collision,
      ) ? destination : getCampingRoomEntry(this.currentRoom, layout).position;
      const look = new THREE.Vector3(
        center.x + layout.side.x * target.lookSide + layout.normal.x * target.lookNormal,
        1.5,
        center.z + layout.side.z * target.lookSide + layout.normal.z * target.lookNormal,
      );
      this.startTween(
        this.camera.position.clone(),
        safeDestination,
        this.currentLookTarget(),
        look,
        720,
        () => this.callbacks.onHoverChange(null),
      );
      return;
    }
    const anchors: Record<typeof anchor, { position: [number, number, number]; look: [number, number, number] }> = {
      entrance: { position: [0.08, CAM_HEIGHT, 3.25], look: [0, 1.45, 5.45] },
      studio: { position: [0.1, CAM_HEIGHT, 2.9], look: [0, 1.5, -1.5] },
      production: { position: [0.12, CAM_HEIGHT, -2.05], look: [-2.25, 1.75, -3.72] },
      photography: { position: [6.05, CAM_HEIGHT, 0.38], look: [3.95, 1.8, -4.18] },
      clothing: { position: [2.15, CAM_HEIGHT, -0.15], look: [3.05, 1.3, -1.55] },
      artists: { position: [5.25, CAM_HEIGHT, 0.35], look: [6.72, 2.1, 0.15] },
    };
    const poseForAnchor: Record<typeof anchor, CampingCameraPoseName> = {
      entrance: "entrada",
      studio: "entrada",
      production: "producao",
      photography: "foto",
      clothing: "vestuario",
      artists: "artistas",
    };
    const target = this.resolveCameraPose(poseForAnchor[anchor]) ?? anchors[anchor];
    const from = this.camera.position.clone();
    const fromLook = this.currentLookTarget();
    this.startTween(
      from,
      new THREE.Vector3(...target.position),
      fromLook,
      new THREE.Vector3(...target.look),
      720,
      () => this.callbacks.onHoverChange(null),
    );
  }

  returnToEntry(): void {
    if (this.phase !== "EXPLORATION" && this.phase !== "INTERACTION_FOCUS") return;
    if (this.roomDoorMotion || this.roomTransitioning || this.tween) return;
    if (this.currentRoom !== "studio") {
      this.enterRoom(this.currentRoom === "archive" ? "studio" : "archive");
      return;
    }
    if (this.phase === "INTERACTION_FOCUS") this.finishFocusState();
    this.focusReturn = null;
    this.callbacks.onHoverChange(null);
    const entryPose = this.modelSource === "blender-v3" ? this.resolveCameraPose("entrada") : null;
    this.startTween(
      this.camera.position.clone(),
      entryPose ? new THREE.Vector3(...entryPose.position) : new THREE.Vector3(0.14, CAM_HEIGHT, 3.18),
      this.currentLookTarget(),
      entryPose ? new THREE.Vector3(...entryPose.look) : new THREE.Vector3(0.05, 1.42, 5.47),
      880,
    );
  }

  enterRoom(nextRoom: CampingRoomId): void {
    if (this.phase !== "EXPLORATION" && this.phase !== "INTERACTION_FOCUS") return;
    if (this.currentRoom === nextRoom || this.roomTransitioning || this.roomDoorMotion) return;
    if (this.phase === "INTERACTION_FOCUS") this.finishFocusState();
    this.focusReturn = null;
    this.keyState.clear();
    this.virtualState.clear();
    this.callbacks.onHoverChange(null);
    this.callbacks.onMessage(null);
    click();

    if (nextRoom !== "studio") this.ensureInteriorRoom(nextRoom);
    const sourceDoor = this.getRoomTransitionDoor(this.currentRoom, nextRoom);
    const destinationDoor = this.getDestinationTransitionDoor(this.currentRoom, nextRoom);
    const getPivot = (door: THREE.Object3D | null): THREE.Object3D | null =>
      door ? ((door.userData.doorPivot as THREE.Object3D | undefined) ?? door.getObjectByName("door-pivot") ?? door) : null;
    const sourcePivot = getPivot(sourceDoor);
    const destinationPivot = getPivot(destinationDoor);
    const pivot = sourcePivot ?? destinationPivot;
    if (pivot) {
      const fromRotationY = pivot.rotation.y;
      const toRotationY = Math.abs(fromRotationY - Math.PI / 2) < 0.1 ? fromRotationY : Math.PI / 2;
      const extraFromRotationY = destinationPivot && destinationPivot !== pivot ? destinationPivot.rotation.y : undefined;
      const extraToRotationY = extraFromRotationY === undefined || Math.abs(extraFromRotationY - Math.PI / 2) < 0.1
        ? extraFromRotationY
        : Math.PI / 2;
      this.roomTransitionDoorPivot = sourcePivot;
      this.roomTransitionDoorBaseRotation = 0;
      this.roomDoorMotion = {
        pivot,
        fromRotationY,
        toRotationY,
        extraPivot: destinationPivot && destinationPivot !== pivot ? destinationPivot : undefined,
        extraFromRotationY,
        extraToRotationY,
        startedAt: performance.now(),
        duration: 420,
        onComplete: () => this.beginRoomTransition(nextRoom),
      };
      return;
    }
    this.roomTransitionDoorPivot = null;
    this.beginRoomTransition(nextRoom);
  }

  private ensureRoomLayout(): CampingRoomLayout {
    if (this.roomLayout) return this.roomLayout;
    let door = { x: 0, z: -3.8 };
    if (this.studioRoot) {
      this.studioRoot.updateMatrixWorld(true);
      const doorNode = this.studioRoot.getObjectByName("studio.inner-door");
      if (doorNode) {
        const bounds = new THREE.Box3().setFromObject(doorNode);
        const center = bounds.getCenter(new THREE.Vector3());
        door = { x: center.x, z: center.z };
      }
    }
    this.roomLayout = createCampingRoomLayout(door);
    return this.roomLayout;
  }

  private ensureInteriorRoom(roomId: CampingInteriorRoomId): THREE.Group {
    const existing = this.roomRoots.get(roomId);
    if (existing) return existing;
    const room = createCampingInteriorRoom(roomId, this.ensureRoomLayout());
    this.scene.add(room);
    this.roomRoots.set(roomId, room);
    return room;
  }

  private getTransitionDoor(fromRoom: CampingRoomId, toRoom: CampingRoomId): THREE.Object3D | null {
    let root: THREE.Object3D | null = null;
    let doorId = "";
    if (fromRoom === "studio" && toRoom === "archive") {
      root = this.studioRoot;
      doorId = "studio.inner-door";
    } else if (fromRoom === "archive" && toRoom === "studio") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.return-door";
    } else if (fromRoom === "archive" && toRoom === "listening") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.listening-door";
    } else if (fromRoom === "listening" && toRoom === "archive") {
      root = this.roomRoots.get("listening") ?? null;
      doorId = "room.listening.return-door";
    } else if (fromRoom === "archive" && toRoom === "secret") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.secret-door";
    } else if (fromRoom === "secret" && toRoom === "archive") {
      root = this.roomRoots.get("secret") ?? null;
      doorId = "room.secret.return-door";
    }
    return root?.getObjectByName(doorId) ?? null;
  }

  private advanceRoomDoorMotion(now: number): void {
    const motion = this.roomDoorMotion;
    if (!motion) return;
    const raw = Math.min(1, Math.max(0, (now - motion.startedAt) / motion.duration));
    const eased = easeOutCubic(raw);
    motion.pivot.rotation.y = THREE.MathUtils.lerp(motion.fromRotationY, motion.toRotationY, eased);
    if (motion.extraPivot && motion.extraFromRotationY !== undefined && motion.extraToRotationY !== undefined) {
      motion.extraPivot.rotation.y = THREE.MathUtils.lerp(motion.extraFromRotationY, motion.extraToRotationY, eased);
    }
    if (raw >= 1) {
      this.roomDoorMotion = null;
      motion.onComplete();
    }
  }

  private getDestinationTransitionDoor(fromRoom: CampingRoomId, toRoom: CampingRoomId): THREE.Object3D | null {
    let root: THREE.Object3D | null = null;
    let doorId = "";
    if (fromRoom === "studio" && toRoom === "archive") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.return-door";
    } else if (fromRoom === "archive" && toRoom === "studio") {
      root = this.studioRoot;
      doorId = "studio.inner-door";
    } else if (fromRoom === "archive" && toRoom === "listening") {
      root = this.roomRoots.get("listening") ?? null;
      doorId = "room.listening.return-door";
    } else if (fromRoom === "listening" && toRoom === "archive") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.listening-door";
    } else if (fromRoom === "archive" && toRoom === "secret") {
      root = this.roomRoots.get("secret") ?? null;
      doorId = "room.secret.return-door";
    } else if (fromRoom === "secret" && toRoom === "archive") {
      root = this.roomRoots.get("archive") ?? null;
      doorId = "room.archive.secret-door";
    }
    return root?.getObjectByName(doorId) ?? null;
  }

  private beginRoomTransition(nextRoom: CampingRoomId): void {
    const layout = this.ensureRoomLayout();
    if (nextRoom !== "studio") this.ensureInteriorRoom(nextRoom).visible = true;
    const sourceRoot = this.currentRoom === "studio"
      ? this.studioRoot
      : this.roomRoots.get(this.currentRoom);
    if (sourceRoot) sourceRoot.visible = true;
    if (nextRoom === "studio" && this.studioRoot) this.studioRoot.visible = true;
    if (nextRoom !== "studio") this.ensureInteriorRoom(nextRoom).visible = true;

    const entry = getCampingRoomEntry(nextRoom, layout);
    this.roomTransitioning = true;
    this.startTween(
      this.camera.position.clone(),
      entry.position,
      this.currentLookTarget(),
      entry.lookAt,
      1120,
      () => {
        this.roomTransitioning = false;
        if (this.roomTransitionDoorPivot) {
          this.roomTransitionDoorPivot.rotation.y = this.roomTransitionDoorBaseRotation;
          this.roomTransitionDoorPivot = null;
        }
        this.currentRoom = nextRoom;
        this.collision = getCampingRoomCollision(nextRoom, layout);
        if (this.studioRoot) this.studioRoot.visible = nextRoom === "studio";
        for (const [id, room] of this.roomRoots) room.visible = id === nextRoom;
        const fogNear = nextRoom === "studio" ? 15 : 7;
        const fogFar = nextRoom === "secret" ? 42 : nextRoom === "studio" ? 30 : 39;
        this.scene.fog = new THREE.Fog(0x100d0a, fogNear, fogFar);
        this.callbacks.onRoomChange(nextRoom);
        this.callbacks.onHoverChange(null);
        this.keyState.clear();
        this.virtualState.clear();
      },
    );
  }

  returnFromFocus(): void {
    if (this.phase !== "INTERACTION_FOCUS") return;
    const saved = this.focusReturn;
    this.finishFocusState();
    if (!saved) return;
    this.startTween(
      this.camera.position.clone(),
      saved.position,
      this.currentLookTarget(),
      saved.look,
      650,
    );
  }

  pressAccessibleKey(key: string): void {
    if (key === "BACK") {
      this.dispatch({ type: "BACKSPACE" });
      click();
    } else if (key === "CLR") {
      this.dispatch({ type: "CLEAR" });
      click();
    } else if (key === "ENTER") {
      this.submitCode();
    } else if (/^\d$/.test(key)) {
      this.inputDigit(key);
    }
  }

  retryStudioLoad(): void {
    if (this.phase !== "ERROR") return;
    this.dispatch({ type: "RETRY_LOAD" });
    this.callbacks.onAssetState("loading");
    this.loadStudio();
  }

  debugIsReady(): boolean {
    const requested = new URLSearchParams(window.location.search).get("pose");
    const knownPose = requested && Object.prototype.hasOwnProperty.call(CAMPING_DEBUG_POSES, requested)
      ? requested as CampingDebugPoseId
      : null;
    return Boolean(
      this.renderer &&
      this.studioLoaded &&
      this.phase === "EXPLORATION" &&
      this.currentRoom === "studio" &&
      !this.tween &&
      !this.debugRequestedPose &&
      (!knownPose || this.debugAppliedPose === knownPose),
    );
  }

  debugRequestPose(id: CampingDebugPoseId | null): void {
    if (!id || !(id in CAMPING_DEBUG_POSES)) return;
    this.debugFrozen = false;
    this.debugAppliedPose = null;
    this.debugRequestedPose = id;
    this.startFrameLoop();
  }

  debugFreeze(): void {
    this.debugFrozen = true;
    if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.renderFrame();
    if (this.canvas) this.canvas.dataset.campingDebugFrozen = "true";
  }

  debugMetrics(): CampingDebugMetrics | null {
    const renderer = this.renderer;
    if (!renderer || !this.canvas) return null;
    return {
      triangles: renderer.info.render.triangles,
      drawCalls: renderer.info.render.calls,
      textureMB: Number((estimateCampingTextureBytes(this.scene) / (1024 * 1024)).toFixed(2)),
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      fps: Number((this.performanceFps || Number(this.canvas.dataset.campingPerfFps) || 0).toFixed(1)),
      pixelRatio: Number(renderer.getPixelRatio().toFixed(3)),
      pose: this.debugAppliedPose,
    };
  }

  debugSetPose(id: CampingDebugPoseId): boolean {
    const applied = this.applyDebugPose(id, true);
    if (applied && new URLSearchParams(window.location.search).get("still") === "1") this.debugFreeze();
    return applied;
  }

  async debugSetReferenceImage(dataUrl: string): Promise<boolean> {
    if (!dataUrl.startsWith("data:image/")) return false;
    const image = new Image();
    image.decoding = "async";
    image.src = dataUrl;
    try {
      await image.decode();
    } catch {
      return false;
    }
    if (image.naturalWidth !== 1774 || image.naturalHeight !== 887) return false;
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    this.debugReferenceImage = { data: pixels.data, width: canvas.width, height: canvas.height };
    this.debugReferenceDataUrl = dataUrl;
    return true;
  }

  debugReferenceMatch(): CampingReferenceMatch {
    if (!this.renderer || this.disposed) return { score: null, worst: [], error: "Renderer 3D indisponível." };
    try {
      const rendered = renderEquirect(this.renderer, this.scene, this.camera.position, 1774, 887, 1024);
      const expected = this.debugReferenceImage ? sectorStats(this.debugReferenceImage) : REFERENCE_SECTOR_STATS;
      const result = referenceMatchScore(expected, sectorStats(rendered));
      const match: CampingReferenceMatch = {
        score: result.score,
        worst: result.worst,
        renderedDataUrl: rgbaToDataUrl(rendered),
        referenceSourceSha256: REFERENCE_SOURCE_SHA256,
      };
      if (this.debugReferenceImage && this.debugReferenceDataUrl) {
        match.referenceDataUrl = this.debugReferenceDataUrl;
        match.diffDataUrl = rgbaToDataUrl(createDifferenceImage(this.debugReferenceImage, rendered, 4));
      }
      return match;
    } catch (error) {
      return {
        score: null,
        worst: [],
        error: error instanceof Error ? error.message : "Falha na captura de fidelidade.",
      };
    }
  }

  private resolveCameraPose(id: CampingCameraPoseName): CampingCameraPose | null {
    if (this.modelSource === "blender-v3") {
      // The entry view must be based on the architectural shell, not a floor
      // candidate whose exported transform may be stale or vertically offset.
      // Wall bottoms provide the ground datum; CAM_HEIGHT then guarantees an
      // eye-level first-person view while +Z remains the declared entry axis.
      const architecturalEntry = id === "entrada" && this.studioRoot
        ? deriveCampingEntryPoseFromSceneBounds(this.studioRoot, CAM_HEIGHT)
        : null;
      const resolved = architecturalEntry ?? (this.studioRoot
        ? deriveCampingCameraPoses(this.studioRoot, CAM_HEIGHT)?.[id]
        : null);

      if (resolved) {
        const poseFloorBounds = this.studioRoot ? deriveCampingPoseFloorBounds(this.studioRoot) : null;
        if (id === "entrada") this.cameraEyeHeight = resolved.position[1];

        const eye = new THREE.Vector3(
          resolved.position[0],
          id === "entrada" ? this.cameraEyeHeight : resolved.position[1],
          resolved.position[2],
        );
        const look = new THREE.Vector3(...resolved.look);
        const direction = look.clone().sub(eye).normalize();
        const pitchDegrees = THREE.MathUtils.radToDeg(Math.atan2(
          look.y - eye.y,
          Math.hypot(look.x - eye.x, look.z - eye.z),
        ));

        if (this.canvas) {
          if (architecturalEntry) {
            this.canvas.dataset.campingCameraPoseSource = "blender-v3-architectural-envelope";
            // The entry pose may use the shell datum for stability even when a
            // genuine floor mesh was measured during model load. Preserve the
            // physical-floor diagnostic in that case; Playwright and debug
            // consumers use it to distinguish a real mesh from envelope-only
            // recovery.
            this.canvas.dataset.campingCameraGeometryStatus = this.canvas.dataset.campingModelFloorBoundsSource
              ? "floor-mesh-ready"
              : "architectural-envelope-entry";
            delete this.canvas.dataset.campingCameraPoseFallback;
          } else {
            const isRoomEnvelopeFallback = poseFloorBounds?.source === "room-envelope";
            this.canvas.dataset.campingCameraPoseSource = isRoomEnvelopeFallback
              ? "blender-v3-room-envelope"
              : "blender-v3-scene";
            if (isRoomEnvelopeFallback) {
              this.canvas.dataset.campingCameraPoseFallback = "room-envelope-derived";
              this.canvas.dataset.campingCameraGeometryStatus = "room-envelope-pose-fallback";
            } else {
              delete this.canvas.dataset.campingCameraPoseFallback;
            }
          }

          // Keep camera diagnostics tied to the exact position/target used by the tween.
          this.canvas.dataset.campingCameraPosition = JSON.stringify([eye.x, eye.y, eye.z]);
          this.canvas.dataset.campingCameraLookTarget = JSON.stringify(resolved.look);
          this.canvas.dataset.campingCameraPitchDeg = pitchDegrees.toFixed(2);
          this.canvas.dataset.campingCameraYawRad = Math.atan2(-direction.x, -direction.z).toFixed(3);
        }
        return resolved;
      }

      if (this.canvas) this.canvas.dataset.campingCameraPoseSource = "blender-v3-invalid-geometry";
      // No guessed legacy coordinates: invalid room envelopes still fail closed.
      return null;
    }

    const legacyPose = (CAMPING_DEBUG_POSES as Partial<Record<CampingCameraPoseName, CampingCameraPose>>)[id];
    if (!legacyPose) return null;
    return {
      position: [...legacyPose.position] as [number, number, number],
      look: [...legacyPose.look] as [number, number, number],
    };
  }

  private applyDebugPose(id: CampingDebugPoseId, renderNow: boolean): boolean {
    const pose = this.resolveCameraPose(id);
    if (!pose || !this.renderer || !this.studioLoaded || this.phase !== "EXPLORATION" || this.currentRoom !== "studio") return false;
    this.keyState.clear();
    this.virtualState.clear();
    this.tween = null;
    this.focusReturn = null;
    this.roomTransitioning = false;
    this.roomDoorMotion = null;
    this.camera.position.set(pose.position[0], this.cameraEyeHeight, pose.position[2]);
    if (this.canvas) {
      this.canvas.dataset.campingCameraPosition = JSON.stringify([
        pose.position[0], this.cameraEyeHeight, pose.position[2],
      ]);
      this.canvas.dataset.campingCameraLookTarget = JSON.stringify(pose.look);
    }
    const direction = new THREE.Vector3(...pose.look).sub(this.camera.position).normalize();
    this.yaw = Math.atan2(-direction.x, -direction.z);
    this.pitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
      THREE.MathUtils.degToRad(-12),
      THREE.MathUtils.degToRad(5),
    );
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    if (this.canvas) {
      this.canvas.dataset.campingCameraPitchDeg = THREE.MathUtils.radToDeg(this.pitch).toFixed(2);
      this.canvas.dataset.campingCameraYawRad = this.yaw.toFixed(3);
    }
    this.debugAppliedPose = id;
    this.debugRequestedPose = null;
    if (this.canvas) this.canvas.dataset.campingDebugPose = id;
    if (renderNow) this.renderFrame();
    return true;
  }

  private startFrameLoop(): void {
    if (this.disposed || this.webglFailed || this.debugFrozen || !this.renderer || document.hidden || this.animationFrame) return;
    this.animationFrame = window.requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.animationFrame = 0;
    if (this.disposed || this.webglFailed || this.debugFrozen || !this.renderer || document.hidden) {
      this.lastFrameAt = now;
      return;
    }
    const frameStartedAt = performance.now();

    this.advanceRoomDoorMotion(now);
    const rawFrameMs = this.lastFrameAt > 0 ? Math.max(0, now - this.lastFrameAt) : 16;
    const delta = this.lastFrameAt > 0
      ? Math.min(0.05, rawFrameMs / 1000)
      : 0.016;
    this.lastFrameAt = now;
    this.updateDynamicResolution(rawFrameMs);

    this.advanceAccessSequence(now);
    this.advanceDoor(now);
    this.advanceTween(now);
    this.advanceChairSpin(delta);
    if (this.debugRequestedPose && this.phase === "EXPLORATION" && this.studioLoaded && this.currentRoom === "studio") {
      const applied = this.applyDebugPose(this.debugRequestedPose, false);
      if (applied && new URLSearchParams(window.location.search).get("still") === "1") {
        this.debugFrozen = true;
        if (this.canvas) this.canvas.dataset.campingDebugFrozen = "true";
      }
    }
    this.advanceMovement(delta);
    this.camera.position.y = this.cameraEyeHeight;
    this.camera.rotation.order = "YXZ";
    if (!this.tween && isCampingWalkEnabled(this.phase)) {
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    }
    this.updateHoverOutline();
    this.updateDawScreen(now, delta);
    try {
      this.renderFrame(delta);
    } catch (error) {
      this.webglFailed = true;
      const reason = error instanceof Error ? error.message : "Falha durante a renderização 3D.";
      if (this.canvas) { this.canvas.dataset.campingWebglStatus = "render-error"; this.canvas.dataset.campingWebglError = reason.slice(0,400); }
      this.callbacks.onWebGLFailure(reason);
      this.dispatch({type:"LOAD_ERROR",message:reason});
      return;
    }
    this.advanceTransientMessage(now);
    this.publishRenderDiagnostics(now, performance.now() - frameStartedAt);
    if (!this.debugFrozen) this.animationFrame = window.requestAnimationFrame(this.tick);
  };

  private publishRenderDiagnostics(timestamp: number, frameCpuMs: number): void {
    const canvas = this.canvas;
    const renderer = this.renderer;
    if (!canvas || !renderer) return;

    if (this.performanceWindowStart <= 0) this.performanceWindowStart = timestamp;
    this.performanceFrameCount += 1;
    this.performanceCpuTotalMs += frameCpuMs;
    this.performanceCpuMaxMs = Math.max(this.performanceCpuMaxMs, frameCpuMs);

    const elapsed = timestamp - this.performanceWindowStart;
    if (elapsed < 1000) return;

    this.performanceFps = this.performanceFrameCount * 1000 / elapsed;
    canvas.dataset.campingPerfFps = this.performanceFps.toFixed(1);
    canvas.dataset.campingPerfCpuFrameMsAvg = (this.performanceCpuTotalMs / this.performanceFrameCount).toFixed(2);
    canvas.dataset.campingPerfCpuFrameMsMax = this.performanceCpuMaxMs.toFixed(2);
    canvas.dataset.campingPerfDrawCalls = String(renderer.info.render.calls);
    canvas.dataset.campingPerfTriangles = String(renderer.info.render.triangles);
    canvas.dataset.campingPerfGeometries = String(renderer.info.memory.geometries);
    canvas.dataset.campingPerfTextures = String(renderer.info.memory.textures);
    canvas.dataset.campingPerfSampledAt = String(Math.round(timestamp));

    this.performanceWindowStart = timestamp;
    this.performanceFrameCount = 0;
    this.performanceCpuTotalMs = 0;
    this.performanceCpuMaxMs = 0;
  }

  private updateDynamicResolution(frameMs: number): void {
    const renderer = this.renderer;
    if (!renderer || !this.canvas || !this.dynamicResolution.update(frameMs)) return;

    const ratio = Math.min(
      this.baseRenderPixelRatio,
      Math.max(0.5, this.baseRenderPixelRatio * this.dynamicResolution.scale),
    );
    renderer.setPixelRatio(ratio);
    this.resize();
    this.canvas.dataset.campingRenderPixelRatio = ratio.toFixed(3);
    this.canvas.dataset.campingRenderResolutionScale = this.dynamicResolution.scale.toFixed(2);
  }

  private updateDawScreen(timestamp: number, delta: number): void {
    if (!this.dawScreen || timestamp - this.lastDawScreenDrawAt < 80) return;
    const state = frequency.getState();
    const title = state.current
      ? state.current.title + " / " + state.current.artist
      : state.phase === "static"
        ? "FREQUÊNCIA 808 / SINAL"
        : "FREQUÊNCIA 808";
    // The moving meter is a playback indicator. It is not presented as an audio-amplitude measurement.
    const level = state.playing
      ? 0.24 + 0.2 * (0.5 + 0.5 * Math.sin(timestamp * 0.004))
      : 0.035;
    const elapsed = this.lastDawScreenDrawAt > 0
      ? Math.min(0.25, (timestamp - this.lastDawScreenDrawAt) / 1000)
      : delta;
    this.dawScreen.draw(level, title, elapsed);
    this.lastDawScreenDrawAt = timestamp;
  }

  private addDawScreen(root: THREE.Group): void {
    const screen = root.getObjectByName("studio.imac-screen");
    if (!screen) {
      if (this.canvas) this.canvas.dataset.campingDawScreenStatus = "missing";
      return;
    }

    const meshes: THREE.Mesh[] = [];
    screen.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
    });
    if (!meshes.length) {
      if (this.canvas) this.canvas.dataset.campingDawScreenStatus = "missing-geometry";
      return;
    }

    const daw = createDawScreen(1024, 576);
    daw.texture.anisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 8);

    let replaced = 0;
    for (const mesh of meshes) {
      const current = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const next = current.map((material) => {
        if (material instanceof THREE.MeshStandardMaterial) {
          const display = material.clone();
          // Do not retain other meshes' source textures on the cloned screen material.
          display.map = daw.texture;
          display.emissiveMap = daw.texture;
          display.normalMap = null;
          display.roughnessMap = null;
          display.metalnessMap = null;
          display.bumpMap = null;
          display.aoMap = null;
          display.alphaMap = null;
          display.color.setHex(0xffffff);
          display.emissive.setHex(0x253547);
          display.emissiveIntensity = 0.18;
          display.roughness = 0.42;
          display.metalness = 0;
          display.name = "CAMPING / live DAW screen";
          display.needsUpdate = true;
          replaced += 1;
          return display;
        }
        if (material instanceof THREE.MeshBasicMaterial) {
          const display = material.clone();
          display.map = daw.texture;
          display.color.setHex(0xffffff);
          display.name = "CAMPING / live DAW screen";
          display.needsUpdate = true;
          replaced += 1;
          return display;
        }
        return material;
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0]!;
    }

    if (!replaced) {
      daw.dispose();
      if (this.canvas) this.canvas.dataset.campingDawScreenStatus = "unsupported-material";
      return;
    }

    const state = frequency.getState();
    daw.draw(state.playing ? 0.3 : 0.035,
      state.current ? state.current.title + " / " + state.current.artist : "FREQUÊNCIA 808", 0);
    this.dawScreen = daw;
    if (this.canvas) this.canvas.dataset.campingDawScreenStatus = "ready";
  }

  private createStudioEnvironment(): void {
    if (!this.renderer) return;
    let room: RoomEnvironment | null = null;
    let generator: THREE.PMREMGenerator | null = null;
    try {
      generator = new THREE.PMREMGenerator(this.renderer);
      generator.compileEquirectangularShader();
      room = new RoomEnvironment();
      this.reflectionTarget = generator.fromScene(room, 0.04);
      this.scene.environment = this.reflectionTarget.texture;
      // Low intensity preserves the warm practical lights and black levels from the reference.
      this.scene.environmentIntensity = 0.28;
    } catch {
      // Reflections are an enhancement only. The studio must still render on limited GPUs.
      this.reflectionTarget?.dispose();
      this.reflectionTarget = null;
      this.scene.environment = null;
    } finally {
      if (room) {
        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        room.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.geometry) geometries.add(mesh.geometry);
          const objectMaterials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
          objectMaterials.forEach((material) => materials.add(material));
        });
        geometries.forEach((geometry) => geometry.dispose());
        materials.forEach(safeDisposeMaterial);
      }
      generator?.dispose();
    }
  }

  private createLighting(): void {
    this.hemisphereLight = new THREE.HemisphereLight(0xf4d4a5, 0x17100b, 1.45);
    this.scene.add(this.hemisphereLight);
    const key = new THREE.DirectionalLight(0xffd4a0, 2.0);
    key.position.set(-4, 7, 3);
    key.castShadow = true;
    const shadowSize = 2048;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.bias = -0.00015;
    key.shadow.normalBias = 0.035;
    key.shadow.radius = 2;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 25;
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    const fill = new THREE.PointLight(0xff8b3d, 25, 14, 2);
    fill.position.set(-4.5, 2.5, 1);
    const ceilingWarm = new THREE.PointLight(0xffbd73, 38, 11, 2);
    ceilingWarm.position.set(-0.4, 3.1, -1.7);
    const studioWarm = new THREE.PointLight(0xffb66b, 39, 9, 2);
    studioWarm.position.set(3.8, 2.8, -3.1);
    this.warmLights = [key, fill, ceilingWarm, studioWarm].map((light) => ({ light, intensity: light.intensity }));
    this.warmLights.forEach(({ light }) => this.scene.add(light));

    this.redLights = [
      new THREE.PointLight(0xff1028, 48, 14, 1.8),
      new THREE.PointLight(0xff1028, 42, 14, 1.8),
      new THREE.PointLight(0xff1028, 36, 12, 1.8),
    ];
    this.redLights[0]!.position.set(-3.7, 2.55, -0.4);
    this.redLights[1]!.position.set(0, 2.65, -1.5);
    this.redLights[2]!.position.set(3.4, 2.5, -0.2);
    for (const light of this.redLights) { light.intensity = 0; this.scene.add(light); }
  }

  private captureModelEmissives(root: THREE.Object3D): void {
    this.emissiveDefaults.clear();
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const emissive = material as THREE.Material & { emissive?: THREE.Color; emissiveIntensity?: number };
        if (!emissive.emissive) continue;
        this.emissiveDefaults.set(material, {
          color: emissive.emissive.clone(),
          intensity: typeof emissive.emissiveIntensity === "number" ? emissive.emissiveIntensity : 1,
        });
      }
    });
    this.applyEmissiveMode();
  }

  private applyEmissiveMode(): void {
    for (const [material, original] of this.emissiveDefaults) {
      const emissive = material as THREE.Material & { emissive?: THREE.Color; emissiveIntensity?: number };
      if (!emissive.emissive) continue;
      if (this.roomLightingMode === "off") emissive.emissiveIntensity = 0;
      else if (this.roomLightingMode === "red" && original.color.getHex() !== 0) {
        emissive.emissive.setHex(0xff1028);
        emissive.emissiveIntensity = Math.max(original.intensity, 0.45);
      } else {
        emissive.emissive.copy(original.color);
        emissive.emissiveIntensity = original.intensity;
      }
      emissive.needsUpdate = true;
    }
  }

  private setRoomLighting(mode: "warm" | "off" | "red"): void {
    this.roomLightingMode = mode;
    for (const { light, intensity } of this.warmLights) light.intensity = mode === "warm" ? intensity : 0;
    if (this.hemisphereLight) {
      this.hemisphereLight.intensity = mode === "warm" ? 1.45 : mode === "red" ? 0.42 : 0;
      this.hemisphereLight.color.setHex(mode === "red" ? 0x8f0716 : 0xf4d4a5);
      this.hemisphereLight.groundColor.setHex(mode === "red" ? 0x280006 : 0x17100b);
    }
    for (const light of this.redLights) light.intensity = mode === "red" ? (light.distance > 13 ? 48 : 36) : 0;
    this.scene.environmentIntensity = mode === "warm" ? 0.28 : mode === "red" ? 0.06 : 0;
    if (this.scene.fog) this.scene.fog.color.setHex(mode === "red" ? 0x210006 : 0x100d0a);
    this.applyEmissiveMode();
    this.updateSwitchIndicator("studio.light-switch", mode === "warm" ? 0xffb84d : 0x353331);
    this.updateSwitchIndicator("studio.red-switch", mode === "red" ? 0xff1832 : 0x353331);
  }

  private updateSwitchIndicator(rootName: string, color: number): void {
    const root = this.studioRoot?.getObjectByName(rootName);
    const indicator = root?.getObjectByName(rootName + ".indicator");
    if (!indicator) return;
    indicator.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const next = materials.map((material) => {
        const copy = material.clone();
        if ("color" in copy) (copy as THREE.MeshStandardMaterial).color.setHex(color);
        if ("emissive" in copy) (copy as THREE.MeshStandardMaterial).emissive.setHex(color);
        if ("emissiveIntensity" in copy) (copy as THREE.MeshStandardMaterial).emissiveIntensity = color === 0x353331 ? 0 : 0.85;
        return copy;
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0]!;
    });
  }

  private advanceChairSpin(deltaSeconds: number): void {
    if (!this.chairSpin) return;
    const motion = this.chairSpin;
    motion.elapsed = Math.min(motion.duration, motion.elapsed + deltaSeconds);
    const progress = motion.elapsed / motion.duration;
    motion.root.rotation.y = motion.startY + Math.PI * 2 * progress;
    if (progress >= 1) {
      motion.root.rotation.y = motion.startY + Math.PI * 2;
      this.chairSpin = null;
    }
  }

  private createEntrySet(): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.92 });
    const doorWoodTextures = createDoorWoodTextureSet(1024);
    const textureAnisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 16);
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorWoodTextures.lightColor,
      normalMap: doorWoodTextures.normal,
      roughnessMap: doorWoodTextures.roughness,
      roughness: 0.82,
      metalness: 0,
    });
    woodMat.normalScale.set(0.36, 0.36);
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorWoodTextures.darkColor,
      normalMap: doorWoodTextures.normal.clone(),
      roughnessMap: doorWoodTextures.roughness.clone(),
      roughness: 0.92,
      metalness: 0,
    });
    darkWoodMat.normalScale.set(0.26, 0.26);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, metalness: 0.12, roughness: 0.72 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x35322d, metalness: 0.74, roughness: 0.4 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0b, roughness: 0.8 });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: doorWoodTextures.darkColor.clone(),
      normalMap: doorWoodTextures.normal.clone(),
      roughnessMap: doorWoodTextures.roughness.clone(),
      roughness: 0.74,
      metalness: 0,
    });
    floorMat.normalScale.set(0.18, 0.18);
    for (const material of [woodMat, darkWoodMat, floorMat]) {
      for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
        if (!texture) continue;
        texture.anisotropy = textureAnisotropy;
        texture.needsUpdate = true;
      }
    }
    const box = (geometry: THREE.BoxGeometry, material: THREE.Material, position: [number, number, number]) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      return mesh;
    };

    const floor = box(new THREE.BoxGeometry(6.8, 0.12, 5.8), floorMat, [0, -0.12, 6.9]);
    floor.receiveShadow = true;
    box(new THREE.BoxGeometry(1.4, 3.25, 0.22), wallMat, [-2.05, 1.62, 5.25]);
    box(new THREE.BoxGeometry(1.8, 3.25, 0.22), wallMat, [1.78, 1.62, 5.25]);
    box(new THREE.BoxGeometry(2.55, 0.45, 0.22), wallMat, [-0.1, 3.0, 5.25]);
    box(new THREE.BoxGeometry(0.28, 3.15, 0.24), trimMat, [-1.12, 1.58, 5.61]);
    box(new THREE.BoxGeometry(0.28, 3.15, 0.24), trimMat, [0.86, 1.58, 5.61]);
    box(new THREE.BoxGeometry(2.2, 0.26, 0.24), trimMat, [-0.13, 3.08, 5.61]);
    box(new THREE.BoxGeometry(0.06, 2.75, 0.06), metalMat, [-1.04, 1.42, 5.43]);
    box(new THREE.BoxGeometry(0.06, 2.75, 0.06), metalMat, [0.77, 1.42, 5.43]);

    // A physical door slab on a real hinge pivot, facing the visitor.
    this.entryDoor = new THREE.Group();
    this.entryDoor.position.set(-0.96, 0.05, 5.55);
    this.scene.add(this.entryDoor);
    const panel = new THREE.Group();
    panel.position.set(0, 0, 0);
    this.entryDoor.add(panel);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.72, 0.13), woodMat);
    leaf.position.set(0.84, 1.36, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    panel.add(leaf);
    const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.44, 0.025), darkWoodMat);
    innerPanel.position.set(0.84, 1.36, 0.079);
    panel.add(innerPanel);

    // Apply the original managed Sindicato logo to the physical door, without redrawing it.
    const logoLoader = new THREE.TextureLoader();
    logoLoader.load(
      sindicatoSeloAsset.url,
      (texture) => {
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        const logo = new THREE.Mesh(
          new THREE.PlaneGeometry(0.94, 0.42),
          new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            toneMapped: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        );
        logo.position.set(0.84, 2.02, 0.102);
        logo.renderOrder = 2;
        panel.add(logo);
      },
      undefined,
      () => {
        // The door remains usable if the managed brand asset is unavailable.
      },
    );
    for (const y of [0.24, 2.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.035), trimMat);
      rail.position.set(0.84, y, 0.1);
      panel.add(rail);
    }
    for (const hingeY of [0.4, 1.32, 2.25]) {
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.22, 0.10), metalMat);
      hinge.position.set(0.035, hingeY, 0.085);
      panel.add(hinge);
    }
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 16, 10),
      new THREE.MeshStandardMaterial({ color: 0x9c8a68, metalness: 0.8, roughness: 0.3 }),
    );
    knob.position.set(1.42, 1.28, 0.13);
    panel.add(knob);

    // Weathered wall strips and a practical amber fixture.
    box(new THREE.BoxGeometry(0.65, 2.75, 0.08), darkWoodMat, [-2.52, 1.43, 5.68]);
    box(new THREE.BoxGeometry(0.55, 2.75, 0.08), darkWoodMat, [2.58, 1.43, 5.68]);
    const sconceBase = box(new THREE.BoxGeometry(0.18, 0.36, 0.12), metalMat, [-2.35, 2.56, 5.54]);
    const sconceGlow = new THREE.PointLight(0xffa95d, 22, 5, 2);
    sconceGlow.position.set(-2.25, 2.52, 5.12);
    this.scene.add(sconceGlow);
    void sconceBase;

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.80, 0.17),
      new THREE.MeshBasicMaterial({
        map: labelTexture("ENTER ACCESS CODE"),
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
    label.position.set(1.45, 2.46, 5.62);
    this.scene.add(label);

    const board = box(
      new THREE.BoxGeometry(0.86, 1.44, 0.12),
      blackMat,
      [1.45, 1.53, 5.48],
    );
    board.userData.kind = "keypad-board";
    this.hitTargets.push(board);

    const displayTexture = makeCanvasTexture(512, 192, (ctx, width, height) => {
      ctx.fillStyle = "#070908";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "#58462f";
      ctx.lineWidth = 7;
      ctx.strokeRect(5, 5, width - 10, height - 10);
    });
    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.24),
      new THREE.MeshBasicMaterial({ map: displayTexture, toneMapped: false }),
    );
    display.position.set(1.45, 2.0, 5.552);
    this.scene.add(display);
    this.keypadDisplay = display;

    const digits = [
      { digit: "1", x: -0.22, y: 1.77 }, { digit: "2", x: 0, y: 1.77 }, { digit: "3", x: 0.22, y: 1.77 },
      { digit: "4", x: -0.22, y: 1.55 }, { digit: "5", x: 0, y: 1.55 }, { digit: "6", x: 0.22, y: 1.55 },
      { digit: "7", x: -0.22, y: 1.33 }, { digit: "8", x: 0, y: 1.33 }, { digit: "9", x: 0.22, y: 1.33 },
    ];
    const keyMat = new THREE.MeshStandardMaterial({
      color: 0x282722,
      metalness: 0.38,
      roughness: 0.46,
    });
    for (const key of digits) {
      this.createKeyButton(
        key.x + 1.45,
        key.y,
        key.digit,
        { kind: "keypad-digit", digit: key.digit },
        keyMat,
      );
    }
    this.createKeyButton(1.23, 1.11, "CLR", { kind: "keypad-clear" }, keyMat, 0.19);
    this.createKeyButton(1.45, 1.11, "0", { kind: "keypad-digit", digit: "0" }, keyMat);
    this.createKeyButton(1.67, 1.11, "ENTER", { kind: "keypad-enter" }, keyMat, 0.19);

    this.lockLight = new THREE.PointLight(0x9c1b17, 3, 2.5, 2);
    this.lockLight.position.set(1.45, 2.26, 5.2);
    this.scene.add(this.lockLight);

    // The access corridor has real floor edges and a dark threshold.
    box(new THREE.BoxGeometry(3.7, 0.08, 0.34), metalMat, [-0.05, -0.02, 4.55]);
    for (let i = 0; i < 10; i++) {
      box(
        new THREE.BoxGeometry(0.32, 0.025, 0.055),
        i % 4 === 0 ? trimMat : darkWoodMat,
        [-1.55 + i * 0.32, -0.045, 7.45],
      );
    }
    this.updateEntryLights();
  }

  private createKeyButton(
    x: number,
    y: number,
    label: string,
    target: KeypadTarget,
    material: THREE.Material,
    width = 0.16,
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.135, 0.055),
      material.clone(),
    );
    mesh.position.set(x, y, 5.565);
    mesh.castShadow = true;
    mesh.userData.keypadTarget = target;
    this.scene.add(mesh);
    this.hitTargets.push(mesh);

    const texture = labelTexture(label);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.78, 0.063),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }),
    );
    face.position.set(x, y, 5.601);
    face.userData.keypadLabel = true;
    this.scene.add(face);
  }

  private drawKeypadDisplay(): void {
    const material = this.keypadDisplay?.material as THREE.MeshBasicMaterial | undefined;
    const texture = material?.map as THREE.CanvasTexture | undefined;
    const canvas = texture?.image as HTMLCanvasElement | undefined;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !texture) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#070908";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = this.access.phase === "ACCESS_GRANTED" || this.access.phase === "DOOR_OPENING" || this.access.phase === "ENTERING_STUDIO"
      ? "#b88d51" : this.access.message === "INVALID CODE" ? "#9b2421" : "#58462f";
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 22px monospace";
    ctx.fillStyle = this.access.message === "INVALID CODE" ? "#df7770" : "#c9b28c";
    const status = this.access.phase === "ACCESS_GRANTED" || this.access.phase === "DOOR_OPENING"
      ? "ACCESS GRANTED"
      : this.access.phase === "ENTERING_STUDIO"
        ? "ENTERING STUDIO"
        : this.access.phase === "EXPLORATION"
          ? "ACCESS OPEN"
          : this.access.message === "INVALID CODE"
            ? "ACCESS DENIED"
            : "ACCESS LOCKED";
    ctx.fillText(status, canvas.width / 2, 53);
    ctx.font = "700 48px monospace";
    ctx.fillStyle = "#f1e0bc";
    ctx.fillText(this.access.code ? this.access.code.padEnd(3, "•") : "•••", canvas.width / 2, 124);
    texture.needsUpdate = true;
  }

  private setTransientMessage(message: string, tone: "neutral" | "danger" | "success" = "neutral", duration = 1800): void {
    this.currentMessage = message;
    this.currentTone = tone;
    this.messageUntil = performance.now() + duration;
    this.callbacks.onMessage(message, tone);
  }

  private advanceTransientMessage(now: number): void {
    if (this.currentMessage && this.messageUntil > 0 && now >= this.messageUntil) {
      this.currentMessage = null;
      this.messageUntil = 0;
      this.callbacks.onMessage(null, "neutral");
      if (this.access.message && this.access.phase === "LOCKED") {
        this.access = { ...this.access, message: null };
        this.publishAccess();
      }
    }
  }

  private dispatch(action: CampingAccessAction): void {
    const previousPhase = this.access.phase;
    this.access = campingAccessReducer(this.access, action);
    this.publishAccess();
    this.drawKeypadDisplay();

    if (this.access.phase === "ACCESS_GRANTED" && previousPhase !== "ACCESS_GRANTED") {
      void frequency.start();
      this.beginGrantedSequence();
    }
    if (this.access.phase === "DOOR_OPENING" && previousPhase !== "DOOR_OPENING") {
      this.doorOpened = false;
      this.callbacks.onAssetState(this.studioLoaded ? "ready" : "loading");
      if (this.studioRoot) this.studioRoot.visible = true;
      this.updateEntryLights();
    }
    if (this.access.phase === "ENTERING_STUDIO" && previousPhase !== "ENTERING_STUDIO") {
      const entryPose = this.resolveCameraPose("entrada");
      if (this.modelSource === "blender-v3" && !entryPose) {
        const floorSource = this.canvas?.dataset.campingModelFloorBoundsSource || "not-found";
        const floorSize = this.canvas?.dataset.campingModelFloorSize || "unavailable";
        const floorY = this.canvas?.dataset.campingModelFloorY || "unavailable";
        const geometryError =
          "CAMERA GEOMETRY INVALID / floor=" + floorSource +
          " / size=" + floorSize +
          " / y=" + floorY +
          " / model=" + (this.canvas?.dataset.campingModelSource || "unknown");
        if (this.canvas) {
          this.canvas.dataset.campingCameraGeometryStatus = "entry-pose-invalid";
          this.canvas.dataset.campingCameraPoseError = geometryError.slice(0, 400);
        }
        // Surface the actual blocking stage. A blank generic fallback hid the
        // difference between a verified GLB and an entry-camera failure.
        this.callbacks.onWebGLFailure(geometryError);
        this.dispatch({ type: "LOAD_ERROR", message: geometryError });
        return;
      }
      this.startTween(
        this.camera.position.clone(),
        new THREE.Vector3(...(entryPose?.position ?? CAMPING_REFERENCE_COMPOSITION.entryPosition)),
        this.currentLookTarget(),
        new THREE.Vector3(...(entryPose?.look ?? CAMPING_REFERENCE_COMPOSITION.entryLookTarget)),
        1650,
        () => this.dispatch({ type: "EXPLORE" }),
      );
    }
    if (this.access.phase === "EXPLORATION" && previousPhase !== "EXPLORATION") {
      this.tween = null;
      this.camera.position.y = this.cameraEyeHeight;
      // Keep the camera orientation produced by the door-entry tween.
      this.callbacks.onHoverChange(null);
      this.callbacks.onMessage(null);
      this.currentMessage = null;
      this.currentTone = "neutral";
      this.messageUntil = 0;
      this.updateEntryLights();
    }
    if (this.access.phase === "ERROR") {
      this.callbacks.onAssetState("error");
      this.setTransientMessage(this.access.message || "STUDIO LOAD ERROR", "danger", 0);
    }
  }

  private publishAccess(): void {
    this.phase = this.access.phase;
    this.phaseStartedAt = performance.now();
    if (this.canvas) this.canvas.dataset.campingAccessPhase = this.access.phase;
    this.callbacks.onAccessChange({ ...this.access });
  }

  private beginGrantedSequence(): void {
    this.doorOpened = false;
    this.callbacks.onAssetState(this.studioLoaded ? "ready" : "loading");
    this.setTransientMessage("ACCESS GRANTED", "success", 2600);
    click();
    this.loadStudio();
    this.updateEntryLights();
  }

  private advanceAccessSequence(now: number): void {
    if (this.phase === "ACCESS_GRANTED" && now - this.phaseStartedAt >= 420) {
      this.dispatch({ type: "DOOR_OPENING" });
    }
    if (this.phase === "DOOR_OPENING" && !this.doorOpened && this.studioLoaded && now - this.phaseStartedAt >= 1450) {
      this.doorOpened = true;
      this.dispatch({ type: "ENTERING_STUDIO" });
    }
  }

  private advanceDoor(now: number): void {
    if (!this.entryDoor && !this.modelEntryDoor) return;
    if (this.phase === "DOOR_OPENING" || this.phase === "ENTERING_STUDIO" || this.phase === "EXPLORATION" || this.phase === "INTERACTION_FOCUS") {
      const progress = this.phase === "DOOR_OPENING"
        ? Math.min(1, Math.max(0, (now - this.phaseStartedAt) / 1450))
        : 1;
      const targetAngle = 1.38;
      this.doorAngle = targetAngle * easeOutCubic(progress);
      if (this.entryDoor) this.entryDoor.rotation.y = this.doorAngle;
      if (this.modelEntryDoor) this.modelEntryDoor.rotation.y = this.doorAngle;
    } else {
      if (this.entryDoor) this.entryDoor.rotation.y = 0;
      if (this.modelEntryDoor) this.modelEntryDoor.rotation.y = 0;
      this.doorAngle = 0;
    }
  }

  private prepareInnerDoorPivot(root: THREE.Group): void {
    root.updateMatrixWorld(true);
    const doorRoot = root.getObjectByName("studio.inner-door");
    if (!doorRoot || doorRoot.userData.doorPivot) return;
    const panel = root.getObjectByName("studio.door-panel");
    const handle = root.getObjectByName("studio.door-handle");
    const bounds = new THREE.Box3().setFromObject(panel ?? doorRoot);
    if (bounds.isEmpty()) return;

    // Build a real hinge at the left edge of the physical door while preserving
    // the current GLB world transforms of the door, panel and handle.
    const center = bounds.getCenter(new THREE.Vector3());
    const hingeWorld = new THREE.Vector3(bounds.min.x, center.y, center.z);
    const hingeLocal = root.worldToLocal(hingeWorld.clone());
    const pivot = new THREE.Group();
    pivot.name = "studio.inner-door.pivot";
    pivot.position.copy(hingeLocal);
    pivot.userData.isDoorPivot = true;
    root.add(pivot);
    root.updateMatrixWorld(true);

    const candidates = [doorRoot, panel, handle].filter(
      (item): item is THREE.Object3D => Boolean(item),
    );
    const topLevel = candidates.filter(
      (candidate) => !candidates.some(
        (other) => other !== candidate && other.getObjectById(candidate.id),
      ),
    );
    for (const item of topLevel) pivot.attach(item);
    doorRoot.userData.doorPivot = pivot;
    this.modelEntryDoor = pivot;
    root.updateMatrixWorld(true);
  }

  private async loadVerifiedStudio(loader: GLTFLoader): Promise<GLTF> {
    const stage = (value: string) => {
      if (this.canvas) {
        this.canvas.dataset.campingModelLoadStage = value;
        this.canvas.dataset.campingModelLoadStageAt = String(Math.round(performance.now()));
      }
    };
    const headers = {
      "Cache-Control": "no-cache, no-store, max-age=0",
      Pragma: "no-cache",
    };
    stage("metadata-request");
    const metadataUrl = new URL(STUDIO_METADATA_URL, window.location.origin);
    metadataUrl.searchParams.set("_sdt_runtime", String(Date.now()));
    const metadataController = new AbortController();
    const metadataTimer = window.setTimeout(() => metadataController.abort(), 15_000);
    let metadataResponse: Response;
    try {
      metadataResponse = await fetch(metadataUrl.toString(), { cache: "no-store", headers, signal: metadataController.signal });
    } catch (error) {
      if (metadataController.signal.aborted) throw new Error("CAMPING metadata request timed out after 15 seconds.");
      throw error;
    } finally {
      window.clearTimeout(metadataTimer);
    }
    if (!metadataResponse.ok) {
      throw new Error("CAMPING model metadata returned HTTP " + metadataResponse.status + ".");
    }
    const metadataValue: unknown = await metadataResponse.json();
    assertCampingModelMetadata(metadataValue);
    stage("metadata-validated");

    // Prefer the hash-addressed tier selected by the runtime. If the manifest is
    // not published yet, keep the verified canonical high asset as the only
    // acceptable fallback; never guess a filename or silently use a legacy GLB.
    let modelPath = STUDIO_URL;
    let expectedBytes = metadataValue.geometry.bytes;
    let expectedDigest = metadataValue.geometry.sha256;
    let selectedTier = "canonical";
    try {
      const manifestResponse = await fetch(`${STUDIO_MANIFEST_URL}?_sdt_runtime=${Date.now()}`, { cache: "no-store", headers, signal: AbortSignal.timeout(8000) });
      if (manifestResponse.ok) {
        const manifest = (await manifestResponse.json()) as PublicModelManifest;
        const requestedTier = this.qualityTier.tier === "ultra" ? "high" : this.qualityTier.tier;
        const record = manifest.schema === 1 && manifest.phase >= metadataValue.phase
          ? manifest.files.find((file) => file.role === "visual" && file.tier === requestedTier)
          : undefined;
        if (record && /^models\/camping\/xoyens-studio\.(high|mid|low)\.[0-9a-f]{8}\.glb$/i.test(record.path) &&
            /^[0-9a-f]{64}$/i.test(record.sha256) && Number.isSafeInteger(record.bytes) && record.bytes > 0) {
          modelPath = "/" + record.path;
          expectedBytes = record.bytes;
          expectedDigest = record.sha256.toLowerCase();
          selectedTier = requestedTier;
        }
      }
    } catch {
      // The canonical metadata/bytes gate below remains authoritative.
    }
    if (this.canvas) {
      this.canvas.dataset.campingModelTier = selectedTier;
      this.canvas.dataset.campingModelPath = modelPath;
    }

    // Tie the CDN cache key to the digest that will be checked below. A stale
    // object at the canonical route cannot pass validation just because its URL is unchanged.
    const modelUrl = new URL(modelPath, window.location.origin);
    modelUrl.searchParams.set("_sdt_sha256", expectedDigest);
    stage("glb-request");
    const modelController = new AbortController();
    const modelTimer = window.setTimeout(() => modelController.abort(), 45_000);
    let modelResponse: Response;
    let bytes: ArrayBuffer;
    try {
      modelResponse = await fetch(modelUrl.toString(), { cache: "no-store", headers, signal: modelController.signal });
      if (!modelResponse.ok) {
        throw new Error("CAMPING canonical GLB returned HTTP " + modelResponse.status + ".");
      }
      stage("glb-body");
      bytes = await modelResponse.arrayBuffer();
    } catch (error) {
      if (modelController.signal.aborted) throw new Error("CAMPING canonical GLB download timed out after 45 seconds.");
      throw error;
    } finally {
      window.clearTimeout(modelTimer);
    }
    stage("glb-downloaded");
    if (bytes.byteLength === 0 || bytes.byteLength > 16 * 1024 * 1024) {
      throw new Error("CAMPING canonical GLB is empty or exceeds the 16 MiB transfer budget.");
    }
    stage("hashing");
    const digestBuffer = await crypto.subtle.digest("SHA-256", bytes);
    const digest = Array.from(new Uint8Array(digestBuffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (selectedTier === "canonical") {
      assertCampingModelBytesMatchMetadata(metadataValue, bytes.byteLength, digest);
    } else if (bytes.byteLength !== expectedBytes || digest !== expectedDigest) {
      throw new Error("CAMPING selected tier bytes differ from the published manifest; refusing to render it.");
    }
    stage("hash-verified");

    if (this.canvas) {
      this.canvas.dataset.campingModelPhase = String(metadataValue.phase);
      this.canvas.dataset.campingModelSha256 = digest;
      this.canvas.dataset.campingModelCacheVerified = "true";
    }

    stage("gltf-parse");
    return await new Promise<GLTF>((resolve, reject) => {
      let settled = false;
      const parseTimer = window.setTimeout(() => {
        settled = true;
        stage("gltf-parse-timeout");
        reject(new Error("CAMPING GLB decode/KTX2 transcode timed out after 45 seconds."));
      }, 45_000);

      const disposeLateResult = (gltf: GLTF) => {
        gltf.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry?.dispose();
          const materials = Array.isArray(mesh.material)
            ? mesh.material
            : mesh.material
              ? [mesh.material]
              : [];
          materials.forEach(safeDisposeMaterial);
        });
      };

      try {
        loader.parse(
          bytes,
          new URL("/models/camping/", window.location.origin).toString(),
          (gltf) => {
            if (settled) {
              disposeLateResult(gltf);
              return;
            }
            settled = true;
            window.clearTimeout(parseTimer);
            stage("gltf-parsed");
            resolve(gltf);
          },
          (error) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(parseTimer);
            stage("gltf-parse-failed");
            reject(error);
          },
        );
      } catch (error) {
        settled = true;
        window.clearTimeout(parseTimer);
        stage("gltf-parse-failed");
        reject(error);
      }
    });
  }

  private loadStudio(): void {
    if (this.studioLoaded || this.loader || this.disposed) return;
    this.callbacks.onAssetState("loading");
    this.loader = new GLTFLoader();
    if (this.renderer) {
      this.ktx2Loader = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(this.renderer);
      this.loader.setKTX2Loader(this.ktx2Loader);
    }
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const loader = this.loader;
    void this.loadVerifiedStudio(loader).then(
      (gltf) => {
        if (this.disposed) {
          gltf.scene.traverse((object) => {
            const mesh = object as THREE.Mesh;
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
            mats.forEach(safeDisposeMaterial);
          });
          return;
        }
        const root = gltf.scene;
        void this.applyTierLightmaps(root);
        root.name = "CAMPING / XOYENS STUDIO GLB";
        root.visible = this.phase !== "LOCKED" && this.phase !== "CODE_ENTRY" && this.phase !== "ACCESS_GRANTED";
        const modelSource = normalizeCampingModel(root);
        this.modelSource = modelSource;
        if (this.canvas) this.canvas.dataset.campingModelSource = modelSource;
        this.collision = modelSource === "blender-v3"
          ? createCampingV3CollisionConfig(root) ?? createStudioCollisionConfig()
          : createStudioCollisionConfig();
        if (this.canvas) {
          this.canvas.dataset.campingModelSource = modelSource;
          this.canvas.dataset.campingModelVersion = modelSource === "blender-v3" ? "3" : "legacy";
        }
        if (modelSource === "legacy-glb") {
          const compositionReport = applyCampingReferenceComposition(root);
          if (this.canvas) {
            this.canvas.dataset.campingReferenceComposition = compositionReport.applied ? "applied" : "already-applied";
            this.canvas.dataset.campingReferenceFixes = compositionReport.correctedNodes.join(",");
            this.canvas.dataset.campingReferenceMissingNodes = compositionReport.missingNodes.join(",");
          }
        } else if (this.canvas) {
          this.canvas.dataset.campingReferenceComposition = "metric-authored-v3";
          this.canvas.dataset.campingReferenceFixes = "";
          this.canvas.dataset.campingReferenceMissingNodes = "";
        }
        this.prepareInnerDoorPivot(root);
        if (modelSource === "legacy-glb") this.prepareArtistWallMounting(root);
        if (modelSource === "legacy-glb") {
          this.addSyndicateBanner(root);
          this.addXoyensBacklitSign(root);
        }
        this.replaceEmbeddedXoyensBrand(root);
        this.addDawScreen(root);

        // Non-sensitive diagnostics let browser tests verify the real loaded scene,
        // not infer scene quality from the GLB request alone.
        const requiredSceneNodes = [
          "studio.floor",
          "studio.parquet",
          "SDT_shell_wall_entry",
          "SDT_shell_wall_rear",
          "SDT_shell_wall_left",
          "SDT_shell_wall_right",
          "studio.imac-screen",
          "studio.light-switch",
          "studio.red-switch",
          "studio.production-desk",
          "studio.photo-backdrop",
          ...(modelSource === "blender-v3"
            ? ["SDT_shell_ceiling_flat"]
            : ["studio.vaulted-timber-ceiling", "studio.ceiling-arches"]),
        ];
        const missingSceneNodes = requiredSceneNodes.filter((name) => !root.getObjectByName(name));
        const presentPortraitSlots = Array.from({ length: 17 }, (_, index) =>
          root.getObjectByName("studio.artist-slot-" + String(index + 1).padStart(3, "0")),
        ).filter(Boolean).length;
        if (this.canvas) {
          this.canvas.dataset.campingSceneStatus = missingSceneNodes.length ? "partial" : "ready";
          this.canvas.dataset.campingSceneMissingNodes = missingSceneNodes.join(",");
          this.canvas.dataset.campingArtistSlots = String(presentPortraitSlots);
          this.canvas.dataset.campingBannerStatus =
            root.getObjectByName("studio.syndicate-banner.fabric") &&
            root.getObjectByName("studio.syndicate-banner.official-seal")
              ? "ready"
              : root.getObjectByName("studio.photo-backdrop") ? "reference-model" : "missing";
          this.canvas.dataset.campingXoyensSignStatus = modelSource === "blender-v3"
            ? "not-in-reference"
            : root.getObjectByName("studio.xoyens-sign.official-logo") &&
              root.getObjectByName("studio.xoyens-sign.backlight") ? "ready" : "missing";
        }

        root.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.isMesh) {
            const shadowPolicy = getCampingShadowPolicy(mesh.name);
            mesh.castShadow = shadowPolicy.castShadow;
            mesh.receiveShadow = shadowPolicy.receiveShadow;
            const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
            const maxAnisotropy = Math.min(
              this.renderer?.capabilities.getMaxAnisotropy() ?? 1,
              8,
            );
            for (const material of materials) {
              const materialPolicy = getCampingMaterialRenderPolicy(mesh.name + " " + material.name);
              if ("envMapIntensity" in material) {
                (material as THREE.MeshStandardMaterial).envMapIntensity = materialPolicy.envMapIntensity;
              }
              const textured = material as THREE.MeshStandardMaterial;
              if (typeof textured.roughness === "number" && materialPolicy.roughnessFloor !== undefined) {
                textured.roughness = Math.max(textured.roughness, materialPolicy.roughnessFloor);
              }
              if (typeof textured.roughness === "number" && materialPolicy.roughnessTarget !== undefined) {
                textured.roughness = materialPolicy.roughnessTarget;
              }
              if (typeof textured.metalness === "number" && materialPolicy.metalnessCeiling !== undefined) {
                textured.metalness = Math.min(textured.metalness, materialPolicy.metalnessCeiling);
              }
              if (textured.normalMap && materialPolicy.normalScale !== undefined) {
                textured.normalScale.set(materialPolicy.normalScale, materialPolicy.normalScale);
              }
              const detailKind = surfaceDetailKind(material.name);
              if (detailKind && !textured.normalMap && !textured.bumpMap) {
                const resolution = 512;
                textured.bumpMap = createSurfaceDetailMap(detailKind, resolution);
                textured.bumpScale = detailKind === "wood" ? 0.018 : detailKind === "fabric" ? 0.012 : detailKind === "leather" ? 0.008 : detailKind === "plaster" ? 0.0018 : 0.006;
                if (detailKind === "wood") textured.bumpMap.repeat.set(1, 3);
                else if (detailKind === "fabric") textured.bumpMap.repeat.set(3, 3);
                else textured.bumpMap.repeat.set(2, 2);
              }
              const maps = [
                textured.map,
                textured.normalMap,
                textured.roughnessMap,
                textured.metalnessMap,
                textured.emissiveMap,
                textured.bumpMap,
              ];
              for (const texture of maps) {
                if (!texture) continue;
                texture.anisotropy = maxAnisotropy;
                texture.needsUpdate = true;
              }
              material.needsUpdate = true;
            }
          }
          const runtimeInteractionIds: Record<string, string> = {
            "studio.imac-screen": "studio.imac",
            "studio.imac-daw-track": "studio.imac",
            "studio.photo-backdrop-seal": "studio.photo-backdrop",
            "studio.garments": "studio.merch-rack",
            "studio.door-panel": "studio.inner-door",
            "studio.door-handle": "studio.inner-door",
            "studio.audio-grille": "studio.audio-system",
            "studio.audio-driver": "studio.audio-system",
          };
          // Hidden replacement geometry must not remain a raycast target.
          // The flat GLB seal is deliberately hidden beneath the new cloth banner.
          const runtimeId = object.visible ? runtimeInteractionIds[object.name] : undefined;
          if (runtimeId && !object.userData?.interactionId) {
            object.userData.interactionId = runtimeId;
          }
          const interactionId = object.visible ? object.userData?.interactionId : null;
          if (typeof interactionId === "string" && interactionId) this.interactiveRoots.push(object);
        });
        this.studioRoot = root;
        this.captureModelEmissives(root);
        if (this.canvas) {
          const floorDiagnostics = inspectCampingFloorGeometry(root);
          this.canvas.dataset.campingModelRootBounds = JSON.stringify(floorDiagnostics.rootBounds);
          this.canvas.dataset.campingFloorGeometryDiagnostics = JSON.stringify(floorDiagnostics.candidates);
          const physicalFloorBounds = deriveCampingFloorBounds(root);
          const poseFloorBounds = deriveCampingPoseFloorBounds(root);
          if (physicalFloorBounds) {
            this.collision = createCampingV3CollisionConfig(root) ?? createStudioCollisionConfig();
          } else {
            // Do not fabricate colliders from the room envelope. Keep the established,
            // bounded collision contract until a genuine flat floor mesh is identifiable.
            this.collision = createStudioCollisionConfig();
          }
          if (physicalFloorBounds) {
            this.canvas.dataset.campingModelFloorBounds = JSON.stringify([
              physicalFloorBounds.minX, physicalFloorBounds.minZ, physicalFloorBounds.maxX, physicalFloorBounds.maxZ,
            ]);
            this.canvas.dataset.campingModelFloorBoundsSource = physicalFloorBounds.source;
            this.canvas.dataset.campingModelFloorSize = JSON.stringify([physicalFloorBounds.width, physicalFloorBounds.depth]);
            this.canvas.dataset.campingModelFloorY = JSON.stringify([physicalFloorBounds.minY, physicalFloorBounds.maxY]);
          } else {
            // Do not label an inferred room plane as a physical floor mesh.
            delete this.canvas.dataset.campingModelFloorBounds;
            delete this.canvas.dataset.campingModelFloorBoundsSource;
            delete this.canvas.dataset.campingModelFloorSize;
            delete this.canvas.dataset.campingModelFloorY;
          }
          if (poseFloorBounds) {
            this.cameraEyeHeight = poseFloorBounds.maxY + CAM_HEIGHT;
            this.canvas.dataset.campingCameraPoseBounds = JSON.stringify([
              poseFloorBounds.minX, poseFloorBounds.minZ, poseFloorBounds.maxX, poseFloorBounds.maxZ,
            ]);
            this.canvas.dataset.campingCameraPoseBoundsSource = poseFloorBounds.source;
            this.canvas.dataset.campingCameraPoseBoundsSize = JSON.stringify([poseFloorBounds.width, poseFloorBounds.depth]);
            this.canvas.dataset.campingCameraPoseBoundsY = JSON.stringify([poseFloorBounds.minY, poseFloorBounds.maxY]);
            this.canvas.dataset.campingCameraEyeY = String(this.cameraEyeHeight);
            this.canvas.dataset.campingCameraPoseFloorHeight = String(poseFloorBounds.maxY - poseFloorBounds.minY);
            this.canvas.dataset.campingCameraGeometryStatus = physicalFloorBounds ? "floor-mesh-ready" : "room-envelope-pose-fallback";
          } else {
            this.canvas.dataset.campingCameraGeometryStatus = "invalid-floor-bounds";
          }
        }
        this.studioRoot.visible = this.phase !== "LOCKED" && this.phase !== "CODE_ENTRY" && this.phase !== "ACCESS_GRANTED";
        this.scene.add(root);
        // Keep the entry transition in "loading" until the real portrait texture requests
        // have settled, so the first interior view never races the mugshot wall.
        void this.applyArtistPortraits(root).then(({ requested, loaded }) => {
          if (this.disposed || this.studioRoot !== root) return;
          this.studioLoaded = true;
          this.loader = null;
          if (this.canvas) this.canvas.dataset.campingModelLoadStage = "ready";
          this.callbacks.onAssetState("ready");
          if (requested > 0 && loaded < requested) {
            this.setTransientMessage("PORTRAIT ASSETS / " + loaded + " OF " + requested, "danger", 3200);
          }
          if (this.phase === "DOOR_OPENING" && performance.now() - this.phaseStartedAt >= 1450) {
            this.doorOpened = true;
            this.dispatch({ type: "ENTERING_STUDIO" });
          }
        }).catch(() => {
          if (this.disposed || this.studioRoot !== root) return;
          this.studioLoaded = true;
          this.loader = null;
          if (this.canvas) this.canvas.dataset.campingModelLoadStage = "ready-with-portrait-errors";
          this.callbacks.onAssetState("ready");
          this.setTransientMessage("PORTRAIT ASSETS PARTIAL", "danger", 3200);
          if (this.phase === "DOOR_OPENING" && performance.now() - this.phaseStartedAt >= 1450) {
            this.doorOpened = true;
            this.dispatch({ type: "ENTERING_STUDIO" });
          }
        });
      },
      (error: unknown) => {
        if (this.disposed) return;
        this.loader = null;
        const reason = error instanceof Error ? error.message : "Não foi possível verificar ou carregar o modelo 3D.";
        if (this.canvas) {
          this.canvas.dataset.campingModelLoadStage = "failed";
          this.canvas.dataset.campingModelLoadError = reason.slice(0, 300);
        }
        this.dispatch({ type: "LOAD_ERROR", message: "MODEL LOAD FAILED" });
        this.callbacks.onWebGLFailure(reason);
      },
    );
  }

  private async applyTierLightmaps(root: THREE.Group): Promise<void> {
    const lightmapPx = this.qualityTier.lightmapPx;
    if (!this.ktx2Loader || lightmapPx <= 0) return;
    const groups = ["shell", "production", "photo", "left", "right"] as const;
    const lightmaps = new Map<string, THREE.Texture>();
    await Promise.all(groups.map(async (group) => {
      try {
        const texture = await this.ktx2Loader!.loadAsync(`/models/camping/lm/LM_${group}_${lightmapPx}.ktx2`);
        lightmaps.set(group, texture);
      } catch {
        // The authored AO/IBL path remains valid when an optional tier map is absent.
      }
    }));
    if (this.disposed || !lightmaps.size) return;
    bindLightmaps(root, lightmaps, this.renderer?.capabilities.getMaxAnisotropy() ?? 1);
    if (this.canvas) this.canvas.dataset.campingLightmapTier = String(lightmapPx);
  }


  private prepareArtistWallMounting(root: THREE.Group): void {
    if (root.getObjectByName("studio.artists-wall.physical-mounts")) return;

    const legacyRail = root.getObjectByName("studio.artists-wall");
    if (legacyRail) legacyRail.visible = false;

    // The GLB's decorative side-wall poster strip intersects the official 17-portrait
    // grid. Keep the left mural and the large banner, but clear this shared right-wall
    // area so each published mugshot is visible as an independent physical frame.
    for (const name of ["studio.wall-posters", "studio.poster-art"]) {
      const overlappingPoster = root.getObjectByName(name);
      if (overlappingPoster) {
        overlappingPoster.visible = false;
        overlappingPoster.userData.replacedByArtistsWall = true;
      }
    }

    for (let slot = 1; slot <= 17; slot += 1) {
      const name = "studio.artist-slot-" + String(slot).padStart(3, "0");
      const object = root.getObjectByName(name);
      if (!object) continue;
      const bounds = new THREE.Box3().setFromObject(object);
      if (bounds.isEmpty()) continue;

      // The GLB portrait primitives are authored in world-sized coordinates. Rotate
      // each frame from a front-facing plane to a true side-wall plane, facing -X,
      // and keep its back edge 5 mm off the plaster wall at x=6.95 m.
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const pose = resolveCampingArtistMountPose({
        centerX: center.x,
        centerY: center.y,
        centerZ: center.z,
        depth: size.z,
      });
      if (!pose) continue;
      const transform = new THREE.Matrix4()
        .makeTranslation(pose.centerX, pose.centerY, pose.centerZ)
        .multiply(new THREE.Matrix4().makeRotationY(pose.rotationY))
        .multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));

      object.traverse((candidate) => {
        if (!(candidate instanceof THREE.Mesh)) return;
        const geometry = candidate.geometry.clone();
        geometry.applyMatrix4(transform);
        // applyMatrix4 rotates the authored normals as well; keep them instead of
        // recomputing smooth normals across the frame's intentionally sharp edges.
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        candidate.geometry = geometry;
      });
      object.userData.wallMounted = true;
      object.userData.wallFacing = pose.wallFacing;
    }

    const mounts = new THREE.Group();
    mounts.name = "studio.artists-wall.physical-mounts";
    mounts.userData.interactionId = "studio.artists-wall";
    mounts.userData.action = "focus-on-wall";
    const mountMaterial = new THREE.MeshStandardMaterial({
      color: 0x282521,
      metalness: 0.66,
      roughness: 0.58,
    });
    const railLength = 5.55;
    const railCenterZ = 0.64;
    const railX = 6.925;
    const railYs = [2.955, 2.175, 1.395];

    for (const [index, y] of railYs.entries()) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, 0.022, railLength),
        mountMaterial,
      );
      rail.name = "studio.artists-wall.mount-rail-" + String(index + 1).padStart(2, "0");
      rail.position.set(railX, y, railCenterZ);
      rail.castShadow = true;
      rail.receiveShadow = true;
      rail.userData.interactionId = "studio.artists-wall";
      rail.userData.action = "focus-on-wall";
      mounts.add(rail);
    }

    // Small screw heads anchor the rails to the plaster without covering any picture.
    const screwMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a7962,
      metalness: 0.82,
      roughness: 0.34,
    });
    for (const y of railYs) {
      for (const z of [railCenterZ - railLength / 2 + 0.05, railCenterZ + railLength / 2 - 0.05]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), screwMaterial);
        screw.name = "studio.artists-wall.mount-screw";
        screw.rotation.z = Math.PI / 2;
        screw.position.set(railX - 0.017, y, z);
        mounts.add(screw);
      }
    }

    root.add(mounts);
    root.updateMatrixWorld(true);
  }

  private findStudioMaterial(root: THREE.Object3D, name: string): THREE.MeshStandardMaterial | null {
    let found: THREE.MeshStandardMaterial | null = null;
    root.traverse((object) => {
      if (found || !(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      found = materials.find(
        (material): material is THREE.MeshStandardMaterial =>
          material instanceof THREE.MeshStandardMaterial && material.name === name,
      ) ?? null;
    });
    return found;
  }

  private replaceEmbeddedXoyensBrand(root: THREE.Group): void {
    // GLTF models may contain the former logo as a baked decal. Replace its
    // named material at runtime across all quality tiers, without changing geometry.
    const targets: THREE.MeshStandardMaterial[] = [];
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const replacement = materials.map((material) => {
        if (!material || !isXoyensBrandSurface(mesh.name, material.name) || !("map" in material)) return material;
        const clone = (material as THREE.MeshStandardMaterial).clone();
        // Retain the existing texture until its replacement is loaded.
        clone.transparent = true;
        targets.push(clone);
        return clone;
      });
      if (replacement.some((material, i) => material !== materials[i])) {
        mesh.material = Array.isArray(mesh.material) ? replacement : replacement[0]!;
      }
    });
    if (!targets.length) {
      if (this.canvas) this.canvas.dataset.campingBigOnzeDecals = "0";
      return;
    }
    new THREE.TextureLoader().load(BIGONZE_LOGO_URL, (source) => {
      if (this.disposed) { source.dispose(); return; }
      // The original decals use square UVs. Letterbox the horizontal wordmark
      // on a transparent canvas to keep the letters and '26 proportions intact.
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (!ctx) { source.dispose(); return; }
      const image = source.image as HTMLImageElement;
      const scale = Math.min(1000 / image.width, 1000 / image.height);
      const w = image.width * scale, h = image.height * scale;
      ctx.drawImage(image, (1024 - w) / 2, (1024 - h) / 2, w, h);
      const texture = new THREE.CanvasTexture(canvas);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 8);
      for (const material of targets) {
        material.map = texture;
        material.color.set(0xffffff);
        material.opacity = 1;
        material.alphaTest = 0.025;
        material.depthWrite = false;
        material.needsUpdate = true;
      }
      source.dispose();
      if (this.canvas) this.canvas.dataset.campingBigOnzeDecals = String(targets.length);
    }, undefined, () => {
      if (this.canvas) this.canvas.dataset.campingBigOnzeDecals = "error";
    });
  }

  private addXoyensBacklitSign(root: THREE.Group): void {
    if (root.getObjectByName("studio.xoyens-backlit-sign")) return;

    const sign = new THREE.Group();
    sign.name = "studio.xoyens-backlit-sign";
    const x = -2.72;
    const y = 2.56;
    // A 4 cm stand-off leaves a physical gap for the warm backlight to spill onto the timber wall.
    const backZ = -4.295;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.64, 0.84, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x0b0a09,
        metalness: 0.58,
        roughness: 0.5,
      }),
    );
    plate.name = "studio.xoyens-sign.housing";
    plate.position.set(x, y, backZ);
    plate.castShadow = true;
    plate.receiveShadow = true;
    sign.add(plate);

    const frameMaterial = new THREE.MeshStandardMaterial({
      color: 0x393025,
      metalness: 0.78,
      roughness: 0.34,
    });
    const ledMaterial = new THREE.MeshStandardMaterial({
      color: 0x9b5c31,
      emissive: 0xff9b50,
      emissiveIntensity: 1.35,
      metalness: 0.2,
      roughness: 0.36,
    });
    const addSignPart = (
      name: string,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      position: [number, number, number],
    ) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      sign.add(mesh);
      return mesh;
    };

    const frameZ = backZ + 0.051;
    addSignPart("studio.xoyens-sign.frame.top", new THREE.BoxGeometry(1.62, 0.024, 0.022), frameMaterial, [x, y + 0.39, frameZ]);
    addSignPart("studio.xoyens-sign.frame.bottom", new THREE.BoxGeometry(1.62, 0.024, 0.022), frameMaterial, [x, y - 0.39, frameZ]);
    addSignPart("studio.xoyens-sign.frame.left", new THREE.BoxGeometry(0.024, 0.76, 0.022), frameMaterial, [x - 0.80, y, frameZ]);
    addSignPart("studio.xoyens-sign.frame.right", new THREE.BoxGeometry(0.024, 0.76, 0.022), frameMaterial, [x + 0.80, y, frameZ]);

    // A narrow amber LED channel sits behind the dark metal frame, not as a UI glow.
    const ledZ = backZ + 0.043;
    addSignPart("studio.xoyens-sign.led.top", new THREE.BoxGeometry(1.48, 0.012, 0.012), ledMaterial, [x, y + 0.355, ledZ]);
    addSignPart("studio.xoyens-sign.led.bottom", new THREE.BoxGeometry(1.48, 0.012, 0.012), ledMaterial, [x, y - 0.355, ledZ]);
    addSignPart("studio.xoyens-sign.led.left", new THREE.BoxGeometry(0.012, 0.66, 0.012), ledMaterial, [x - 0.735, y, ledZ]);
    addSignPart("studio.xoyens-sign.led.right", new THREE.BoxGeometry(0.012, 0.66, 0.012), ledMaterial, [x + 0.735, y, ledZ]);

    const textureLoader = new THREE.TextureLoader();
    const logoPlaneRef: { current: THREE.Mesh | null } = { current: null };
    const logoTexture = textureLoader.load(BIGONZE_LOGO_URL, (texture) => {
      if (this.disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 8);
      if (logoPlaneRef.current) fitTexturedPlaneToImage(logoPlaneRef.current, texture, 1.28, 0.58);
      texture.needsUpdate = true;
    });
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.28, 0.58),
      new THREE.MeshStandardMaterial({
        name: "CAMPING / official BigOnze sign",
        map: logoTexture,
        emissive: new THREE.Color(0x9b5b32),
        emissiveMap: logoTexture,
        emissiveIntensity: 0.28,
        roughness: 0.62,
        metalness: 0.08,
        transparent: true,
        alphaTest: 0.025,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    logo.name = "studio.xoyens-sign.official-logo";
    logo.position.set(x, y, backZ + 0.068);
    logo.renderOrder = 3;
    logoPlaneRef.current = logo;
    fitTexturedPlaneToImage(logo, logoTexture, 1.28, 0.58);
    sign.add(logo);

    const backLight = new THREE.PointLight(0xffa45d, 5.5, 2.3, 2);
    backLight.name = "studio.xoyens-sign.backlight";
    backLight.position.set(x, y, backZ - 0.06);
    sign.add(backLight);
    root.add(sign);
  }

  private addSyndicateBanner(root: THREE.Group): void {
    if (root.getObjectByName("studio.syndicate-banner.fabric")) return;

    const width = 5.25;
    const height = 2.78;
    const sealWidth = 3.65;
    const sealHeight = 2.3;
    const centerX = 3.95;
    const centerY = 1.82;
    const centerZ = -4.105;

    const fabricSource = this.findStudioMaterial(root, "fabric");
    const fabric = fabricSource?.clone() ?? new THREE.MeshStandardMaterial({ color: 0x11100f, roughness: 0.96 });
    fabric.name = "CAMPING / black woven banner";
    fabric.color.setHex(0x141414);
    fabric.roughness = 0.96;
    fabric.metalness = 0;
    fabric.side = THREE.DoubleSide;
    fabric.envMapIntensity = 0.12;

    const repeatTexture = (source: THREE.Texture | null, repeatX: number, repeatY: number) => {
      if (!source) return null;
      const texture = source.clone();
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.needsUpdate = true;
      return texture;
    };
    fabric.map = repeatTexture(fabricSource?.map ?? null, 4.8, 2.25);
    fabric.normalMap = repeatTexture(fabricSource?.normalMap ?? null, 4.8, 2.25);
    if (fabric.normalMap) fabric.normalScale.set(0.68, 0.68);
    fabric.needsUpdate = true;

    // The 5.25 x 2.78 m panel follows the existing photo-backdrop frame.
    // Subtle, subdivided folds create real parallax instead of a perfectly flat black card.
    const geometry = new THREE.PlaneGeometry(width, height, 48, 28);
    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let index = 0; index < positions.count; index += 1) {
      const px = positions.getX(index);
      const py = positions.getY(index);
      const u = (px + width / 2) / width;
      const v = (py + height / 2) / height;
      const verticalTension = 0.35 + 0.65 * Math.sin(Math.PI * v);
      const pleats =
        Math.sin(u * Math.PI * 8 + v * 1.7) * 0.018 +
        Math.sin(u * Math.PI * 3 - v * 2.4) * 0.012;
      positions.setZ(index, pleats * verticalTension);
      positions.setY(index, py - Math.pow(v, 2) * Math.sin(u * Math.PI * 5) * 0.009);
    }
    geometry.computeVertexNormals();

    const banner = new THREE.Mesh(geometry, fabric);
    banner.name = "studio.syndicate-banner.fabric";
    banner.position.set(centerX, centerY, centerZ);
    banner.castShadow = true;
    banner.receiveShadow = true;
    banner.userData.interactionId = "studio.photo-backdrop";
    banner.userData.action = "open-published-visuals";
    root.add(banner);

    const metal = new THREE.MeshStandardMaterial({ color: 0x1a1917, metalness: 0.74, roughness: 0.42 });
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.023, width + 0.2, 16),
      metal,
    );
    rail.name = "studio.syndicate-banner.rail";
    rail.rotation.z = Math.PI / 2;
    rail.position.set(centerX, centerY + height / 2 + 0.025, centerZ - 0.015);
    rail.castShadow = true;
    root.add(rail);

    const clampMaterial = new THREE.MeshStandardMaterial({ color: 0x252321, metalness: 0.72, roughness: 0.46 });
    for (const [index, offset] of [-width / 2 + 0.12, 0, width / 2 - 0.12].entries()) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.06), clampMaterial);
      clamp.name = "studio.syndicate-banner.clamp-" + String(index + 1).padStart(2, "0");
      clamp.position.set(centerX + offset, centerY + height / 2 - 0.015, centerZ + 0.015);
      clamp.castShadow = true;
      root.add(clamp);
    }

    // Print the original seal file onto the cloth. It remains a real, textured surface,
    // aligned with the existing 3.1 x 2.1 m mark in the reference panorama.
    const oldSeal = root.getObjectByName("studio.photo-backdrop-seal");
    if (oldSeal) oldSeal.visible = false;
    const sealPlaneRef: { current: THREE.Mesh | null } = { current: null };
    const sealTexture = new THREE.TextureLoader().load(sindicatoSeloAsset.url, (texture) => {
      if (this.disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 8);
      if (sealPlaneRef.current) fitTexturedPlaneToImage(sealPlaneRef.current, texture, sealWidth, sealHeight);
      texture.needsUpdate = true;
    });
    const seal = new THREE.Mesh(
      new THREE.PlaneGeometry(sealWidth, sealHeight),
      new THREE.MeshStandardMaterial({
        name: "CAMPING / official Sindicato banner print",
        map: sealTexture,
        color: 0xe5ded0,
        roughness: 0.96,
        metalness: 0,
        transparent: true,
        alphaTest: 0.035,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    seal.name = "studio.syndicate-banner.official-seal";
    seal.position.set(centerX, centerY, centerZ + 0.072);
    seal.renderOrder = 4;
    sealPlaneRef.current = seal;
    fitTexturedPlaneToImage(seal, sealTexture, sealWidth, sealHeight);
    root.add(seal);
  }

  private constrainPortraitTextureResolution(texture: THREE.Texture): THREE.Texture {
    const image = texture.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
    if (!image?.width || !image.height) return texture;

    const maxDimension = 1536;
    const currentMax = Math.max(image.width, image.height);
    if (currentMax <= maxDimension) return texture;

    const scale = maxDimension / currentMax;
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return texture;

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);

    const resized = new THREE.CanvasTexture(canvas);
    resized.colorSpace = THREE.SRGBColorSpace;
    resized.flipY = false;
    resized.wrapS = THREE.ClampToEdgeWrapping;
    resized.wrapT = THREE.ClampToEdgeWrapping;
    resized.generateMipmaps = true;
    resized.minFilter = THREE.LinearMipmapLinearFilter;
    resized.magFilter = THREE.LinearFilter;
    texture.dispose();
    return resized;
  }

  private async applyArtistPortraits(root: THREE.Group): Promise<{ requested: number; loaded: number }> {
    let artists: Awaited<ReturnType<typeof getLiveArtistsForSite>> = [];
    try {
      artists = await (this.artistDataPromise ?? getLiveArtistsForSite());
    } catch {
      artists = [];
    }
    if (this.disposed || this.studioRoot !== root) return { requested: 0, loaded: 0 };

    // The bundled artist profiles contain the real portrait assets.
    // Use them only for physical wall imagery when the live roster is unavailable;
    // dossier/content panels still resolve against the live backend and are not fabricated.
    const portraitSources = artists;
    const bindings = buildCampingArtistPortraitBindings(portraitSources);
    if (this.canvas) {
      this.canvas.dataset.campingPortraitsRequested = String(bindings.length);
      this.canvas.dataset.campingPortraitsLoaded = "0";
      this.canvas.dataset.campingPortraitsComplete = "false";
    }
    if (!bindings.length) return { requested: 0, loaded: 0 };

    let loadedCount = 0;
    const loader = new THREE.TextureLoader();
    const portraitLoads = Promise.all(bindings.map((binding) => new Promise<void>((resolve) => {
      const slotRoot = root.getObjectByName(binding.nodeName);
      if (!slotRoot) {
        resolve();
        return;
      }

      // GLTFLoader represents a mesh with several primitives as a Group containing
      // separate child meshes. Some exporters instead keep a three-material mesh.
      // In both cases, target only the inner black portrait surface, never the frame.
      const photoCandidates: Array<{ mesh: THREE.Mesh; materialIndex: number }> = [];
      slotRoot.traverse((candidate) => {
        if (!(candidate instanceof THREE.Mesh)) return;
        const candidateMaterials = Array.isArray(candidate.material) ? candidate.material : [candidate.material];
        if (candidateMaterials.length >= 3 && candidateMaterials.some((material) => material.name === "black")) {
          photoCandidates.push({ mesh: candidate, materialIndex: 2 });
          return;
        }
        if (candidateMaterials.length === 1 && candidateMaterials[0]?.name === "black") {
          photoCandidates.push({ mesh: candidate, materialIndex: 0 });
          return;
        }
        if (
          root.userData.campingModelVersion === 3 &&
          candidateMaterials.length === 1 &&
          /artist_slot_\d{3}_blank/i.test(candidate.name)
        ) {
          photoCandidates.push({ mesh: candidate, materialIndex: 0 });
        }
      });
      const photoTarget = photoCandidates[0];
      if (!photoTarget) {
        resolve();
        return;
      }

      const targetMesh = photoTarget.mesh;
      const targetMaterialIndex = photoTarget.materialIndex;
      loader.load(
        binding.src,
        (texture) => {
          if (this.disposed || this.studioRoot !== root) {
            texture.dispose();
            resolve();
            return;
          }
          const portraitTexture = this.constrainPortraitTextureResolution(texture);
          portraitTexture.colorSpace = THREE.SRGBColorSpace;
          // These are glTF-authored UVs, so keep the same vertical convention as GLTFLoader.
          portraitTexture.flipY = false;
          portraitTexture.wrapS = THREE.ClampToEdgeWrapping;
          portraitTexture.wrapT = THREE.ClampToEdgeWrapping;
          portraitTexture.anisotropy = Math.min(this.renderer?.capabilities.getMaxAnisotropy() ?? 1, 8);
          portraitTexture.generateMipmaps = true;
          portraitTexture.minFilter = THREE.LinearMipmapLinearFilter;
          portraitTexture.magFilter = THREE.LinearFilter;

          // Fill each physical portrait frame without stretching faces. Crop symmetrically
          // when the source image and the frame use different aspect ratios.
          targetMesh.geometry.computeBoundingBox();
          const frameBounds = targetMesh.geometry.boundingBox;
          const frameSize = frameBounds?.getSize(new THREE.Vector3());
          const image = portraitTexture.image as { width?: number; height?: number } | undefined;
          // A portrait may be mounted on either X-facing or Z-facing geometry.
          // Use the larger horizontal world axis so rotating the physical wall never
          // compresses the photograph into the frame's thickness.
          const frameWidth = frameSize ? Math.max(frameSize.x, frameSize.z) : 0;
          if (frameSize && frameWidth > 0 && frameSize.y > 0 && image?.width && image.height) {
            const frameAspect = frameWidth / frameSize.y;
            const imageAspect = image.width / image.height;
            if (imageAspect > frameAspect) {
              portraitTexture.repeat.set(frameAspect / imageAspect, 1);
              portraitTexture.offset.set((1 - portraitTexture.repeat.x) / 2, 0);
            } else if (imageAspect < frameAspect) {
              portraitTexture.repeat.set(1, imageAspect / frameAspect);
              portraitTexture.offset.set(0, (1 - portraitTexture.repeat.y) / 2);
            }
          }
          portraitTexture.needsUpdate = true;

          const materials = Array.isArray(targetMesh.material) ? [...targetMesh.material] : [targetMesh.material];
          if (targetMaterialIndex >= materials.length) {
            texture.dispose();
            resolve();
            return;
          }

          materials[targetMaterialIndex] = new THREE.MeshStandardMaterial({
            name: "CAMPING / published portrait / " + binding.code,
            map: portraitTexture,
            color: 0xffffff,
            roughness: 0.94,
            metalness: 0,
            side: THREE.DoubleSide,
          });
          targetMesh.material = Array.isArray(targetMesh.material) ? materials : materials[0]!;
          targetMesh.userData.artistCode = binding.code;
          targetMesh.userData.portraitTextureReady = true;
          slotRoot.userData.artistCode = binding.code;
          slotRoot.userData.portraitTextureReady = true;
          loadedCount += 1;
          if (this.canvas) {
            this.canvas.dataset.campingPortraitsLoaded = String(loadedCount);
            this.canvas.dataset.campingPortraitsComplete = String(loadedCount === bindings.length);
          }
          resolve();
        },
        undefined,
        () => resolve(),
      );
    })));
    // Do not leave the 808 door stuck if one third-party image request never settles.
    // Late image callbacks can still populate their physical frame after this fallback.
    const watchdog = { id: 0 };
    await Promise.race([
      portraitLoads,
      new Promise<void>((resolve) => {
        watchdog.id = window.setTimeout(resolve, 8000);
      }),
    ]);
    window.clearTimeout(watchdog.id);
    if (this.canvas) {
      this.canvas.dataset.campingPortraitsRequested = String(bindings.length);
      this.canvas.dataset.campingPortraitsLoaded = String(loadedCount);
      this.canvas.dataset.campingPortraitsComplete = String(loadedCount === bindings.length);
    }
    return { requested: bindings.length, loaded: loadedCount };
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const isTyping = target && (
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
      target.isContentEditable
    );
    if (isTyping) return;
    const digit = event.key.length === 1 && /^\d$/.test(event.key) ? event.key : null;
    if (digit && (this.phase === "LOCKED" || this.phase === "CODE_ENTRY")) {
      event.preventDefault();
      event.stopPropagation();
      this.inputDigit(digit);
      return;
    }
    if ((event.key === "Enter" || event.key === "NumpadEnter") && (this.phase === "LOCKED" || this.phase === "CODE_ENTRY")) {
      if (target && /^(BUTTON|A)$/.test(target.tagName)) return;
      event.preventDefault();
      event.stopPropagation();
      this.submitCode();
      return;
    }
    if (event.key === "Backspace" && (this.phase === "LOCKED" || this.phase === "CODE_ENTRY")) {
      event.preventDefault();
      event.stopPropagation();
      this.dispatch({ type: "BACKSPACE" });
      return;
    }
    if (event.key === "Escape") {
      if (this.phase === "INTERACTION_FOCUS") {
        event.preventDefault();
        this.returnFromFocus();
      } else {
        this.callbacks.onEscape();
      }
      return;
    }
    if (target && /^(BUTTON|A)$/.test(target.tagName)) return;
    if (this.phase !== "EXPLORATION") return;
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowleft", "arrowdown", "arrowright"].includes(key)) {
      event.preventDefault();
      this.keyState.add(key);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keyState.delete(event.key.toLowerCase());
  }

  private updatePointerFromEvent(event: PointerEvent): void {
    if (!this.canvas) return;
    const bounds = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
      -(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2 - 1),
    );
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.webglFailed) return;
    this.updatePointerFromEvent(event);
    if (event.pointerType !== "touch") {
      try { this.canvas?.focus({ preventScroll: true }); } catch { /* Pointer and browser APIs may be unavailable in embedded contexts. */ }
    }
    this.dragPointerId = event.pointerId;
    this.dragStart = { x: event.clientX, y: event.clientY };
    this.dragLast = { ...this.dragStart };
    this.dragDistance = 0;
    this.isLooking = false;
    try {
      this.canvas?.setPointerCapture(event.pointerId);
    } catch { /* Pointer and browser APIs may be unavailable in embedded contexts. */ }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (!this.canvas) return;
    this.updatePointerFromEvent(event);
    this.callbacks.onCursor(event.clientX, event.clientY, event.pointerType !== "touch");

    if (this.dragPointerId === event.pointerId) {
      const dx = event.clientX - this.dragLast.x;
      const dy = event.clientY - this.dragLast.y;
      this.dragDistance += Math.abs(dx) + Math.abs(dy);
      if (this.dragDistance > 5) this.isLooking = true;
      if (this.isLooking && (this.phase === "EXPLORATION" || this.phase === "INTERACTION_FOCUS" || this.phase === "LOCKED" || this.phase === "CODE_ENTRY")) {
        this.yaw -= dx * LOOK_SENSITIVITY;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * LOOK_SENSITIVITY * 0.85, -1.14, 1.1);
        if (!this.tween) this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
      }
      this.dragLast = { x: event.clientX, y: event.clientY };
    } else {
      this.updateRaycastHover();
    }
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId) return;
    this.updatePointerFromEvent(event);
    const wasClick = this.dragDistance < 7;
    this.dragPointerId = null;
    try {
      this.canvas?.releasePointerCapture(event.pointerId);
    } catch { /* Pointer and browser APIs may be unavailable in embedded contexts. */ }
    if (wasClick) this.activatePointerTarget();
    this.isLooking = false;
    this.dragDistance = 0;
  }

  private clearPointer(): void {
    this.dragPointerId = null;
    this.dragDistance = 0;
    this.isLooking = false;
  }

  private updateRaycaster(): THREE.Intersection[] {
    if (!this.camera) return [];
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const roots: THREE.Object3D[] = [...this.hitTargets];
    if (this.studioRoot?.visible) roots.push(this.studioRoot);
    for (const room of this.roomRoots.values()) {
      if (room.visible) roots.push(room);
    }
    return this.raycaster.intersectObjects(roots, true);
  }

  private updateRaycastHover(): void {
    const hits = this.updateRaycaster();
    const target = hits[0];
    const object = target?.object ?? null;
    if (!object || (!this.getKeypadTarget(object) && !this.findInteractiveRoot(object))) {
      this.setHoveredRoot(null);
      return;
    }
    const keypad = this.getKeypadTarget(object);
    if (keypad) {
      this.setHoveredRoot(object);
      const label = keypad.kind === "keypad-digit" ? keypad.digit || "ENTER" : keypad.kind === "keypad-clear" ? "CLEAR" : "ENTER";
      this.callbacks.onHoverChange({ id: "entry.keypad-808", label, action: "PRESS" });
      return;
    }
    const root = this.findInteractiveRoot(object);
    this.setHoveredRoot(root);
    if (root) {
      const id = String(root.userData.interactionId);
      this.callbacks.onHoverChange({
        id,
        label: this.labelForId(id),
        action: this.actionForId(id),
      });
    }
  }

  private activatePointerTarget(): void {
    const hits = this.updateRaycaster();
    const hit = hits[0];
    if (!hit || (!this.getKeypadTarget(hit.object) && !this.findInteractiveRoot(hit.object))) return;
    const keypad = this.getKeypadTarget(hit.object);
    if (keypad) {
      if (keypad.kind === "keypad-digit" && keypad.digit) this.inputDigit(keypad.digit);
      if (keypad.kind === "keypad-clear") {
        this.dispatch({ type: "CLEAR" });
        click();
      }
      if (keypad.kind === "keypad-enter") {
        this.submitCode();
      }
      return;
    }
    if (this.phase !== "EXPLORATION" || this.tween || this.roomTransitioning || this.roomDoorMotion) return;
    const root = this.findInteractiveRoot(hit.object);
    if (!root) return;
    const interactionId = String(root.userData.interactionId || root.name);
    const nextRoom = getRoomTransitionTarget(this.currentRoom, interactionId);
    if (nextRoom) {
      this.enterRoom(nextRoom);
      return;
    }
    if (interactionId === "studio.light-switch") {
      this.setRoomLighting(this.roomLightingMode === "off" ? "warm" : "off");
      this.setTransientMessage(this.roomLightingMode === "off" ? "STUDIO LIGHTS / OFF" : "STUDIO LIGHTS / WARM", "neutral", 1500);
      click();
      return;
    }
    if (interactionId === "studio.red-switch") {
      this.setRoomLighting(this.roomLightingMode === "red" ? "warm" : "red");
      this.setTransientMessage(this.roomLightingMode === "red" ? "RED LIGHT / ACTIVE" : "WARM LIGHT / ACTIVE", "neutral", 1500);
      click();
      return;
    }
    if (interactionId === "studio.chair") {
      this.chairSpin = { root, startY: root.rotation.y, elapsed: 0, duration: 0.95 };
      this.setTransientMessage("STUDIO CHAIR / ROTATION", "neutral", 1200);
      click();
      return;
    }
    this.focusObject(root);
  }

  private getKeypadTarget(object: THREE.Object3D): KeypadTarget | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      if (current.userData?.keypadTarget) return current.userData.keypadTarget as KeypadTarget;
      current = current.parent;
    }
    return null;
  }

  private findInteractiveRoot(object: THREE.Object3D): THREE.Object3D | null {
    let current: THREE.Object3D | null = object;
    while (current && current !== this.studioRoot) {
      if (typeof current.userData?.interactionId === "string") return current;
      current = current.parent;
    }
    return null;
  }

  private inputDigit(digit: string): void {
    const before = this.access.phase;
    this.dispatch({ type: "DIGIT", digit });
    if (this.access.phase === "CODE_ENTRY" && this.access.code.length === 3 && before !== "CODE_ENTRY") {
      // First full input can be reached from LOCKED; submit below as well.
      this.dispatch({ type: "SUBMIT" });
    } else if (this.access.phase === "CODE_ENTRY" && this.access.code.length === 3) {
      this.dispatch({ type: "SUBMIT" });
    }
    click();
    this.drawKeypadDisplay();
  }

  private submitCode(): void {
    if (this.phase !== "LOCKED" && this.phase !== "CODE_ENTRY") return;
    this.dispatch({ type: "SUBMIT" });
    if (this.access.message === "INVALID CODE") {
      hiss(0.16);
      this.setTransientMessage("INVALID CODE", "danger", 1700);
      if (this.lockLight) this.lockLight.color.setHex(0x9c1b17);
    }
    this.drawKeypadDisplay();
  }

  private focusObject(root: THREE.Object3D): void {
    const id = String(root.userData.interactionId || root.name);
    click();
    this.focusReturn = {
      position: this.camera.position.clone(),
      look: this.currentLookTarget(),
    };
    const bounds = new THREE.Box3().setFromObject(root);
    const center = bounds.getCenter(new THREE.Vector3());
    const outward = this.camera.position.clone().sub(center);
    if (outward.lengthSq() < 0.001) outward.set(0, 0, 1);
    outward.y = 0;
    if (outward.lengthSq() < 0.001) outward.set(0, 0, 1);
    outward.normalize();
    let destination = center.clone().add(outward.clone().multiplyScalar(1.9));
    destination.y = CAM_HEIGHT;
    let foundSafeSpot = canOccupyStudio(
      { x: destination.x, z: destination.z },
      this.collision,
    );
    const startingAngle = Math.atan2(outward.z, outward.x);
    for (let index = 1; index <= 12 && !foundSafeSpot; index += 1) {
      const angle = startingAngle + (Math.PI * 2 * index) / 12;
      const candidate = center.clone().add(new THREE.Vector3(
        Math.cos(angle) * 1.95,
        0,
        Math.sin(angle) * 1.95,
      ));
      foundSafeSpot = canOccupyStudio(
        { x: candidate.x, z: candidate.z },
        this.collision,
      );
      if (foundSafeSpot) destination = new THREE.Vector3(candidate.x, CAM_HEIGHT, candidate.z);
    }
    if (!foundSafeSpot) destination = this.camera.position.clone();
    this.setHoveredRoot(root);
    this.dispatch({ type: "FOCUS_OBJECT", id });
    this.startTween(
      this.camera.position.clone(),
      destination,
      this.currentLookTarget(),
      center,
      620,
    );
    this.setTransientMessage("OBJECT IDENTIFIED / " + id.toUpperCase().replace(/\./g, " / "), "neutral", 0);
  }

  private finishFocusState(): void {
    this.dispatch({ type: "CLOSE_FOCUS" });
    this.setHoveredRoot(null);
    this.callbacks.onHoverChange(null);
    this.currentMessage = null;
    this.messageUntil = 0;
    this.callbacks.onMessage(null);
  }

  private labelForId(id: string): string {
    if (id === "studio.light-switch") return this.roomLightingMode === "off" ? "LIGHTS ON" : "LIGHTS OFF";
    if (id === "studio.red-switch") return this.roomLightingMode === "red" ? "WARM LIGHT" : "RED LIGHT";
    if (id === "studio.chair") return "SPIN";
    if (id === "studio.imac") return "OPEN";
    if (id === "studio.secret-drawer" || id === "studio.secret-vault") return "DISCOVER";
    if (id === "room.archive.records") return "VIEW FILE";
    if (id === "studio.artists-wall" || id.startsWith("studio.artist-photo")) return "VIEW FILE";
    if (id === "studio.merch-rack") return "BUY";
    if (id === "studio.audio-system") return "LISTEN";
    if (id === "studio.photo-backdrop") return "VIEW";
    if (id === "studio.inner-door") return "ACCESS";
    return "INTERACT";
  }

  private actionForId(id: string): string {
    if (id === "studio.light-switch") return "TOGGLE STUDIO LIGHTS";
    if (id === "studio.red-switch") return "SWITCH TO RED LIGHT";
    if (id === "studio.chair") return "ROTATE CHAIR 360°";
    if (id === "studio.imac") return "OPEN COMPUTER";
    if (id === "studio.secret-drawer") return "UNLISTED ROOM / 808";
    if (id === "studio.secret-vault") return "RESTRICTED ACCESS";
    if (id === "room.archive.records") return "PUBLISHED ARCHIVE FILES";
    if (id === "studio.merch-rack") return "VIEW CLOTHING";
    if (id === "studio.audio-system") return "LISTEN";
    if (id === "studio.inner-door") return "ROOM ACCESS";
    if (id.startsWith("studio.artist-photo")) return "PERSONNEL FILE";
    return "VIEW OBJECT";
  }

  private setHoveredRoot(root: THREE.Object3D | null): void {
    if (this.hoveredRoot === root) return;
    this.hoveredRoot = root;
    if (this.outline) {
      this.scene.remove(this.outline);
      this.outline.geometry.dispose();
      const materials = Array.isArray(this.outline.material) ? this.outline.material : [this.outline.material];
      materials.forEach((material) => material.dispose());
      this.outline = null;
    }
    if (root) {
      this.outline = new THREE.BoxHelper(root, 0xc28c53);
      this.outline.material.transparent = true;
      this.outline.material.opacity = 0.72;
      this.scene.add(this.outline);
    }
  }

  private updateHoverOutline(): void {
    if (this.outline && this.hoveredRoot) this.outline.update();
  }

  private startTween(
    fromPosition: THREE.Vector3,
    toPosition: THREE.Vector3,
    fromLook: THREE.Vector3,
    toLook: THREE.Vector3,
    duration: number,
    onComplete?: () => void,
  ): void {
    this.tween = {
      fromPosition: fromPosition.clone(),
      toPosition: toPosition.clone(),
      fromLook: fromLook.clone(),
      toLook: toLook.clone(),
      startedAt: performance.now(),
      duration,
      onComplete,
    };
  }

  private advanceTween(now: number): void {
    if (!this.tween) return;
    const current = this.tween;
    const raw = Math.min(1, Math.max(0, (now - current.startedAt) / current.duration));
    const t = easeInOutCubic(raw);
    const interpolated = current.fromPosition.clone().lerp(current.toPosition, t);
    const constrained = !this.roomTransitioning && (this.phase === "EXPLORATION" || this.phase === "INTERACTION_FOCUS")
      ? resolveStudioMovement(
          { x: this.camera.position.x, z: this.camera.position.z },
          { x: interpolated.x - this.camera.position.x, z: interpolated.z - this.camera.position.z },
          this.collision,
        )
      : { x: interpolated.x, z: interpolated.z };
    this.camera.position.set(constrained.x, this.cameraEyeHeight, constrained.z);
    const look = current.fromLook.clone().lerp(current.toLook, t);
    this.camera.lookAt(look);
    if (raw >= 1) {
      this.tween = null;
      // Use the actual final eye position after height and movement constraints,
      // not the requested tween vector. This keeps yaw/pitch in sync with the rendered camera.
      const direction = current.toLook.clone().sub(this.camera.position).normalize();
      this.yaw = Math.atan2(-direction.x, -direction.z);
      this.pitch = THREE.MathUtils.clamp(
        Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
        THREE.MathUtils.degToRad(-18),
        THREE.MathUtils.degToRad(8),
      );
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
      if (this.canvas) {
        this.canvas.dataset.campingCameraPitchDeg = THREE.MathUtils.radToDeg(this.pitch).toFixed(2);
        this.canvas.dataset.campingCameraYawRad = this.yaw.toFixed(3);
        this.canvas.dataset.campingCameraPosition = JSON.stringify([
          this.camera.position.x, this.camera.position.y, this.camera.position.z,
        ]);
      }
      current.onComplete?.();
    }
  }

  private currentLookTarget(): THREE.Vector3 {
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    return this.camera.position.clone().add(direction.multiplyScalar(3.2));
  }

  private advanceMovement(delta: number): void {
    if (!isCampingWalkEnabled(this.phase) || this.tween || this.roomDoorMotion || this.roomTransitioning) return;
    let forward =
      (this.keyState.has("w") || this.keyState.has("arrowup") || this.virtualState.has("forward") ? 1 : 0) -
      (this.keyState.has("s") || this.keyState.has("arrowdown") || this.virtualState.has("back") ? 1 : 0);
    let lateral =
      (this.keyState.has("d") || this.keyState.has("arrowright") || this.virtualState.has("right") ? 1 : 0) -
      (this.keyState.has("a") || this.keyState.has("arrowleft") || this.virtualState.has("left") ? 1 : 0);
    if (!forward && !lateral) return;
    const length = Math.hypot(forward, lateral) || 1;
    forward /= length;
    lateral /= length;
    const dx = (Math.cos(this.yaw) * lateral - Math.sin(this.yaw) * forward) * WALK_SPEED * delta;
    const dz = (-Math.sin(this.yaw) * lateral - Math.cos(this.yaw) * forward) * WALK_SPEED * delta;
    const current: PointXZ = { x: this.camera.position.x, z: this.camera.position.z };
    const next = resolveStudioMovement(current, { x: dx, z: dz }, this.collision);
    this.camera.position.x = next.x;
    this.camera.position.z = next.z;
  }

  private updateEntryLights(): void {
    if (this.lockLight) {
      const unlocked = this.phase !== "LOCKED" && this.phase !== "CODE_ENTRY" && this.phase !== "ERROR";
      this.lockLight.color.setHex(unlocked ? 0xb78a4f : 0x9c1b17);
      this.lockLight.intensity = unlocked ? 9 : this.access.message === "INVALID CODE" ? 12 : 3;
    }
  }

  private resize(): void {
    if (!this.canvas || !this.renderer) return;
    const width = Math.max(1, this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || window.innerWidth);
    const height = Math.max(1, this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.renderPipeline?.resize(width, height, this.renderer.getPixelRatio());
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.debugFrozen) this.renderFrame();
  }

  private renderFrame(deltaSeconds = 0.016): void {
    if (!this.renderer) return;
    if (this.renderPipeline) {
      this.renderPipeline.render(deltaSeconds);
      return;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
