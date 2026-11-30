import { describe, expect, it } from "vitest";
import { REVELATION_REFERENCES } from "@/lib/revelacao-references";
describe("External revelation reference reel", () => {
  it("has distinct valid YouTube references and source attribution", () => {
    expect(REVELATION_REFERENCES).toHaveLength(25);
    expect(new Set(REVELATION_REFERENCES.map(r => r.youtubeId)).size).toBe(25);
    expect(REVELATION_REFERENCES.every(r => /^[A-Za-z0-9_-]{11}$/.test(r.youtubeId) && r.source.startsWith("https://"))).toBe(true);
  });
});
