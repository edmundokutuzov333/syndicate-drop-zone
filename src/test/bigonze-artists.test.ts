import { describe, expect, it, vi } from "vitest";
import { ARTISTS } from "@/lib/artists";
import { getLiveArtists, getLiveArtistBySlug, getLiveArtistChannels } from "@/lib/public-content";

describe("BigOnze roster", () => {
  it("keeps all 17 artists in the approved order with distinct portraits and codes", () => {
    expect(ARTISTS.map((artist) => artist.name)).toEqual(["Kiba The Seven","Akon G","Purpleswagg","Yung Mypro","Huo","Valentino De La Vega","Djimetta","King Cizzy","EMMVR","Konfuzo","Nicko Journey","Viper Toy","$MOLLER","INF8M8US","Júnior LOukinho","Bruno The Goat","KongV12"]);
    expect(new Set(ARTISTS.map((artist) => artist.img)).size).toBe(17);
    expect(new Set(ARTISTS.map((artist) => artist.code)).size).toBe(17);
    expect(ARTISTS.every((artist) => !("zona" in artist))).toBe(true);
  });
  it("stores all 68 supplied links in order, including intentional shared videos", () => {
    const expected = [["kiba","4NGDH7MvxCOfKjmApOFDZg","gwFxtW3MU7M","VyFhDAJapmQ","pwLY3lkuLnA"],["akon-g","6L8aNVivrdfOvgbptgP0Fw","euRvAn-4GAw","a0mmGMZpMf8","uTfo5hknnCg"],["purpleswagg","5auZPL7y0Mm71JtWkMwX3I","gBj7bB1yKSU","BUY77ytq3rU","ifPrby4G2X4"],["yung-mypro","5JcRH3XbL0tnMKcH4nEbpP","HtZfa4eF6p8","lOuuMd14x_k","Pw75OyI-rtY"],["huo","4G8yghQ6IJiljVqrdKyjGv","ifPrby4G2X4","OihgxkvqalU","xJoKXnznT7Y"],["valentino-de-la-vega","1O48WCuq5mTat7fN2YVhdv","Qq7KL9vWHdg","xpy4nMXbXrs","gO9kpH2I-yM"],["djimetta","1v1FKWoa3qc7TZBySi0eCW","a0mmGMZpMf8","iI6Y1yc37gI","P4kQlL3kzoo"],["king-cizzy","3ZTBddrm597Yp0BM5aLLUN","7sGCfOTFjrI","5iILBOzzlWA","NHHYfsD9cWo"],["emmvr","4NRTBluAEQVhhSOA5yinWI","N5vdJx5kdvc","OWKlHEbSHnA","GMNdAHfxCog"],["konfuzo","1hv8A6A7fp40jTiuT3epeI","GXrV80XWUrQ","nzDNMTkcVAA","px_x-VCkyJ0"],["nicko-journey","1GonFrL9AhBv15ff62TujL","SVNcMVL_7YM","nS3375Di7oY","9Gw3oDnoHAU"],["viper-toy","4m1HnLrEVwPmAfNbSFdtzE","gddQQmTBoF8","ty43rm7CCLQ","zJrB8VNOmi0"],["smoller","46JMvSS4xWUrWtQ3zdMBnh","xKpZgj_slyY","0_JAFqvqiR8","cQaOPceGnQg"],["inf8m8us","3fJup9FWdh2kk2RVQ5BO9N","2NgmS_iWvas","DBeEiQKjf_w","Qr8IJ4UCL4s"],["junior-loukinho","5vixQE3oqMHYXM3AhjeWmK","Ya84sb6oY18","5pf__dPKDDU","v5zBju-bOvI"],["bruno-the-goat","0ZOd9IlBNOIDPKIYUKkPHp","UNRJZB2sd7o","RvPESv5C8I0","QKFQmEvAzKA"],["kong-v12","78YVPqfXcElqqfwbR1Egus","KJKkbNXcqfE","9a5hsYvddSw","TpPc2dIKcKY"]];
    expect(ARTISTS.map(a => [a.slug, a.spotifyArtistId, ...a.youtube.map(v => v.youtubeId)])).toEqual(expected);
    expect(ARTISTS.reduce((n, a) => n + 1 + a.youtube.length, 0)).toBe(68);
  });
  it("keeps profiles available if the shared backend is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    try {
      expect((await getLiveArtists()).map((artist) => artist.slug)).toEqual(ARTISTS.map((artist) => artist.slug));
      expect(await getLiveArtistBySlug("khriys")).toBeNull();
      expect(await getLiveArtistChannels("kiba")).toEqual({ spotifyArtistId: ARTISTS[0]!.spotifyArtistId, youtube: ARTISTS[0]!.youtube });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
