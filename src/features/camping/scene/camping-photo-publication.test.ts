import { describe, expect, it } from "vitest";
import { verifyCampingFrontendPublication } from "../../../../scripts/camping-frontend-publication-guard";

describe("photo reference Camping publication gate", () => {
  it("accepts the Blender studio model only when its web contracts are complete", () => {
    expect(() => verifyCampingFrontendPublication()).not.toThrow();
  });
});
