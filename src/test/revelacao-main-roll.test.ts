import { describe, expect, it } from "vitest";
import { mergeRevelationMedia, REVELATION_REFERENCES } from "@/lib/revelacao-references";
import type { RevelationMedia } from "@/lib/revelacao-media";

describe("Single revelation roll", () => {
  it("integrates all external videos into the main grid without artist names or invented dates", () => {
    const reserved: RevelationMedia = { id: "reserved", type: "image", src: null, alt: "Reserved", ratio: "4:3", downloadable: false };
    const merged = mergeRevelationMedia([reserved]);
    expect(merged).toHaveLength(10);
    expect(merged[9]).toEqual(reserved);
    const videos = merged.slice(0, 9);
    expect(videos.map(item => item.youtubeId)).toEqual(REVELATION_REFERENCES.map(item => item.youtubeId));
    expect(videos.every(item => item.externalReference && item.day === undefined && item.timecode === undefined && !item.downloadable)).toBe(true);
    expect(videos.map(item => item.caption)).toEqual(Array.from({length: 9}, (_, index) => "ARQUIVO " + String(index + 1).padStart(2, "0")));
  });
});
