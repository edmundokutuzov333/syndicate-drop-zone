import { describe, expect, it, vi } from "vitest";
import { ARTISTS } from "@/lib/artists";
import { getLiveArtists, getLiveArtistBySlug, getLiveArtistChannels } from "@/lib/public-content";

describe("BigOnze roster", () => {
  it("keeps all 17 artists in the approved order with distinct portraits and codes", () => {
    expect(ARTISTS.map((artist) => artist.name)).toEqual(["Kiba","Akon G","Purpleswagg","Yung Mypro","Huo","Valentino De La Vega","Djimetta","King Cizzy","EMMVR","Konfuzo","Nicko Journey","Viper Toy","$MOLLER","INF8M8US","Junior Loukinho","Bruno The Goat","KongV12"]);
    expect(new Set(ARTISTS.map((artist) => artist.img)).size).toBe(17);
    expect(new Set(ARTISTS.map((artist) => artist.code)).size).toBe(17);
    expect(ARTISTS.every((artist) => !("zona" in artist))).toBe(true);
  });
  it("keeps profiles available if the shared backend is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    try {
      expect((await getLiveArtists()).map((artist) => artist.slug)).toEqual(ARTISTS.map((artist) => artist.slug));
      expect(await getLiveArtistBySlug("khriys")).toBeNull();
      expect(await getLiveArtistChannels("kiba")).toEqual({ spotifyArtistId: "", youtube: [] });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
