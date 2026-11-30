import { describe, expect, it } from "vitest";
import { BIGONZE_LOGO_URL, isXoyensBrandSurface } from "@/lib/bigonze-brand";

describe("BigOnze branding", () => {
  it("uses the transparent local wordmark", () => expect(BIGONZE_LOGO_URL).toBe("/brand/bigonze.svg"));
  it("targets former studio decals, not the Sindicato or unrelated materials", () => {
    expect(isXoyensBrandSurface("SDT_photo_garment_xoyens", "print_official_xoyens")).toBe(true);
    expect(isXoyensBrandSurface("flag", "print_official_xoyens")).toBe(true);
    expect(isXoyensBrandSurface("studio.floor", "wood")).toBe(false);
    expect(isXoyensBrandSurface("studio.photo-backdrop", "print_official_seal")).toBe(false);
  });
});
