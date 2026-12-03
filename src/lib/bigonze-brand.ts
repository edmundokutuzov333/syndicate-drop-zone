export const BIGONZE_LOGO_URL = "/brand/tupratu.svg";

// Existing model contract names are preserved; only the visual brand changes.
export function isXoyensBrandSurface(meshName: string, materialName: string): boolean {
  const name = (meshName + " " + materialName).toLowerCase();
  return /print_official_xoyens|garment_xoyens|xoyens[._ -]*(logo|symbol|emblem|decal)|official[._ -]*xoyens|flag_yen[._ -]*(print|logo|decal)|(^|[\s._-])yen[._ -]*(logo|symbol|emblem|decal)/.test(name);
}
