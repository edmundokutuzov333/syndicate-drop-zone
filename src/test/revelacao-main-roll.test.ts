import { describe, expect, it } from "vitest";
import { mergeRevelationMedia, REVELATION_REFERENCES } from "@/lib/revelacao-references";
import type { RevelationMedia } from "@/lib/revelacao-media";

describe("Single revelation roll", () => {
  it("integrates 25 anonymous external videos across five editorial programmes", () => {
    const reserved: RevelationMedia = { id: "reserved", type: "image", src: null, alt: "Reserved", ratio: "4:3", downloadable: false };
    const merged = mergeRevelationMedia([reserved]);
    expect(merged).toHaveLength(26);
    expect(merged[25]).toEqual(reserved);
    const videos = merged.slice(0, 25);
    expect(new Set(videos.map(item => item.youtubeId))).toEqual(new Set(REVELATION_REFERENCES.map(item => item.youtubeId)));
    expect(videos.every(item => item.externalReference && item.day === undefined && item.timecode === undefined && !item.downloadable)).toBe(true);
    expect(videos.every(item => /^ARQUIVO \d{2}$/.test(item.caption ?? ""))).toBe(true);
    for (let day = 1; day <= 5; day++) {
      const group = videos.filter(item => item.referenceDay === day);
      expect(group).toHaveLength(5);
      expect(new Set(group.map(item => item.roll))).toEqual(new Set(["CABINE", "ESTAMPA", "BEAT", "VISUALIZER", "LIVES"]));
    }
    expect(videos.every((item, index) => index === 0 || item.roll !== videos[index - 1]!.roll)).toBe(true);
  });
});
