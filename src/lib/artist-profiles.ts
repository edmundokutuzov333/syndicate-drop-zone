export type ArtistVideo = {
  id: string;
  youtubeId: string;
  label: string;
};

export type ArtistProfile = {
  slug: string;
  name: string;
  bio: string;
  frase: string;
  faixas: string[];
  role: string;
  studio: string;
  edition: string;
  presence: string;
  spotifyArtistId: string;
  youtube: ArtistVideo[];
  img: string;
};

// Branch-specific roster; original XOYENS profiles remain in the XOYENS branch.
const ROSTER = [
  { slug: "kiba", name: "Kiba The Seven", img: "/artists/bigonze/kiba.jpg", spotifyArtistId: "4NGDH7MvxCOfKjmApOFDZg", videos: ["gwFxtW3MU7M", "VyFhDAJapmQ", "pwLY3lkuLnA"] },
  { slug: "akon-g", name: "Akon G", img: "/artists/bigonze/akon-g.jpg", spotifyArtistId: "6L8aNVivrdfOvgbptgP0Fw", videos: ["euRvAn-4GAw", "a0mmGMZpMf8", "uTfo5hknnCg"] },
  { slug: "purpleswagg", name: "Purpleswagg", img: "/artists/bigonze/purpleswagg.png", spotifyArtistId: "5auZPL7y0Mm71JtWkMwX3I", videos: ["gBj7bB1yKSU", "BUY77ytq3rU", "ifPrby4G2X4"] },
  { slug: "yung-mypro", name: "Yung Mypro", img: "/artists/bigonze/yung-mypro.jpg", spotifyArtistId: "5JcRH3XbL0tnMKcH4nEbpP", videos: ["HtZfa4eF6p8", "lOuuMd14x_k", "Pw75OyI-rtY"] },
  { slug: "huo", name: "Huo", img: "/artists/bigonze/huo.png", spotifyArtistId: "4G8yghQ6IJiljVqrdKyjGv", videos: ["ifPrby4G2X4", "OihgxkvqalU", "xJoKXnznT7Y"] },
  { slug: "valentino-de-la-vega", name: "Valentino De La Vega", img: "/artists/bigonze/valentino-de-la-vega.jpeg", spotifyArtistId: "1O48WCuq5mTat7fN2YVhdv", videos: ["Qq7KL9vWHdg", "xpy4nMXbXrs", "gO9kpH2I-yM"] },
  { slug: "djimetta", name: "Djimetta", img: "/artists/bigonze/djimetta.jpeg", spotifyArtistId: "1v1FKWoa3qc7TZBySi0eCW", videos: ["a0mmGMZpMf8", "iI6Y1yc37gI", "P4kQlL3kzoo"] },
  { slug: "king-cizzy", name: "King Cizzy", img: "/artists/bigonze/king-cizzy.jpeg", spotifyArtistId: "3ZTBddrm597Yp0BM5aLLUN", videos: ["7sGCfOTFjrI", "5iILBOzzlWA", "NHHYfsD9cWo"] },
  { slug: "emmvr", name: "EMMVR", img: "/artists/bigonze/emmvr.png", spotifyArtistId: "4NRTBluAEQVhhSOA5yinWI", videos: ["N5vdJx5kdvc", "OWKlHEbSHnA", "GMNdAHfxCog"] },
  { slug: "konfuzo", name: "Konfuzo", img: "/artists/bigonze/konfuzo.jpg", spotifyArtistId: "1hv8A6A7fp40jTiuT3epeI", videos: ["GXrV80XWUrQ", "nzDNMTkcVAA", "px_x-VCkyJ0"] },
  { slug: "nicko-journey", name: "Nicko Journey", img: "/artists/bigonze/nicko-journey.jpeg", spotifyArtistId: "1GonFrL9AhBv15ff62TujL", videos: ["SVNcMVL_7YM", "nS3375Di7oY", "9Gw3oDnoHAU"] },
  { slug: "viper-toy", name: "Viper Toy", img: "/artists/bigonze/viper-toy.jpg", spotifyArtistId: "4m1HnLrEVwPmAfNbSFdtzE", videos: ["gddQQmTBoF8", "ty43rm7CCLQ", "zJrB8VNOmi0"] },
  { slug: "smoller", name: "$MOLLER", img: "/artists/bigonze/smoller.jpg", spotifyArtistId: "46JMvSS4xWUrWtQ3zdMBnh", videos: ["xKpZgj_slyY", "0_JAFqvqiR8", "cQaOPceGnQg"] },
  { slug: "inf8m8us", name: "INF8M8US", img: "/artists/bigonze/inf8m8us.jpg", spotifyArtistId: "3fJup9FWdh2kk2RVQ5BO9N", videos: ["2NgmS_iWvas", "DBeEiQKjf_w", "Qr8IJ4UCL4s"] },
  { slug: "junior-loukinho", name: "Júnior LOukinho", img: "/artists/bigonze/junior-loukinho.jpeg", spotifyArtistId: "5vixQE3oqMHYXM3AhjeWmK", videos: ["Ya84sb6oY18", "5pf__dPKDDU", "v5zBju-bOvI"] },
  { slug: "bruno-the-goat", name: "Bruno The Goat", img: "/__l5e/assets-v1/e2b96ec6-5924-44ba-8061-c168f64e134e/a03.jpg", spotifyArtistId: "0ZOd9IlBNOIDPKIYUKkPHp", videos: ["UNRJZB2sd7o", "RvPESv5C8I0", "QKFQmEvAzKA"] },
  { slug: "kong-v12", name: "KongV12", img: "/__l5e/assets-v1/dcfd0297-cf1d-4909-878c-e565fe7cc304/a02.jpg", spotifyArtistId: "78YVPqfXcElqqfwbR1Egus", videos: ["KJKkbNXcqfE", "9a5hsYvddSw", "TpPc2dIKcKY"] },
] as const;

export const ARTIST_PROFILES: ArtistProfile[] = ROSTER.map(({ videos, ...profile }) => ({
  ...profile,
  bio: "",
  frase: "",
  faixas: [],
  role: "",
  studio: "",
  edition: "01",
  presence: "",
  youtube: videos.map((youtubeId, index) => ({
    id: profile.slug + "-" + String(index + 1).padStart(2, "0"),
    youtubeId,
    label: "Lançamento " + String(index + 1).padStart(2, "0"),
  })),
}));
