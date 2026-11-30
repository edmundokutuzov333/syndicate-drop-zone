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
  { slug: "kiba", name: "Kiba", img: "/artists/bigonze/kiba.jpg" },
  { slug: "akon-g", name: "Akon G", img: "/artists/bigonze/akon-g.jpg" },
  { slug: "purpleswagg", name: "Purpleswagg", img: "/artists/bigonze/purpleswagg.png" },
  { slug: "yung-mypro", name: "Yung Mypro", img: "/artists/bigonze/yung-mypro.jpg" },
  { slug: "huo", name: "Huo", img: "/artists/bigonze/huo.png" },
  { slug: "valentino-de-la-vega", name: "Valentino De La Vega", img: "/artists/bigonze/valentino-de-la-vega.jpeg" },
  { slug: "djimetta", name: "Djimetta", img: "/artists/bigonze/djimetta.jpeg" },
  { slug: "king-cizzy", name: "King Cizzy", img: "/artists/bigonze/king-cizzy.jpeg" },
  { slug: "emmvr", name: "EMMVR", img: "/artists/bigonze/emmvr.png" },
  { slug: "konfuzo", name: "Konfuzo", img: "/artists/bigonze/konfuzo.jpg" },
  { slug: "nicko-journey", name: "Nicko Journey", img: "/artists/bigonze/nicko-journey.jpeg" },
  { slug: "viper-toy", name: "Viper Toy", img: "/artists/bigonze/viper-toy.jpg" },
  { slug: "smoller", name: "$MOLLER", img: "/artists/bigonze/smoller.jpg" },
  { slug: "inf8m8us", name: "INF8M8US", img: "/artists/bigonze/inf8m8us.jpg" },
  { slug: "junior-loukinho", name: "Junior Loukinho", img: "/artists/bigonze/junior-loukinho.jpeg" },
  { slug: "bruno-the-goat", name: "Bruno The Goat", img: "/__l5e/assets-v1/e2b96ec6-5924-44ba-8061-c168f64e134e/a03.jpg" },
  { slug: "kong-v12", name: "KongV12", img: "/__l5e/assets-v1/dcfd0297-cf1d-4909-878c-e565fe7cc304/a02.jpg" },
] as const;

export const ARTIST_PROFILES: ArtistProfile[] = ROSTER.map((profile) => ({
  ...profile,
  bio: "",
  frase: "",
  faixas: [],
  role: "",
  studio: "",
  edition: "01",
  presence: "",
  spotifyArtistId: "",
  youtube: [],
}));
