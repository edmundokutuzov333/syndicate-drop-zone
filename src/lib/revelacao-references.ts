// Public audiovisual references; not footage recorded at the BigOnze camping.
export type ReferenceRoll = "CABINE" | "BEAT" | "VISUALIZER" | "LIVES" | "ESTAMPA";
export type RevelationReference = {
  id: string;
  artist: string;
  title: string;
  youtubeId: string;
  roll: ReferenceRoll;
  source: string;
};

export const REVELATION_REFERENCES: RevelationReference[] = [
  {"id":"carti-2024","artist":"Playboi Carti","title":"2024","youtubeId":"YG3EhWlBaoI","roll":"VISUALIZER","source":"https://musicbrainz.org/release/05a8da3d-4b2f-4084-978c-e78bd34b98f1"},
  {"id":"21-gbp-bts","artist":"Central Cee & 21 Savage","title":"GBP · Behind the scenes","youtubeId":"KZ-swq9BDVU","roll":"VISUALIZER","source":"https://subsrank.com/video/_Cu9Df_9Zvg"},
  {"id":"travis-beat","artist":"Travis Scott","title":"In the studio · Beatmaking","youtubeId":"ZhLM39V2ECg","roll":"BEAT","source":"https://www.youtube.com/watch?v=ZhLM39V2ECg"},
  {"id":"ken-lone-paranoid","artist":"Ken Carson & Destroy Lonely","title":"Paranoid · Studio session","youtubeId":"FpXF67LnplE","roll":"CABINE","source":"https://www.youtube.com/watch?v=FpXF67LnplE"},
  {"id":"ken-mdma","artist":"Ken Carson & Destroy Lonely","title":"MDMA · Official video","youtubeId":"Gbqa9n1XOes","roll":"VISUALIZER","source":"https://www.youtube.com/watch?v=Gbqa9n1XOes"},
  {"id":"hxg-free","artist":"Homixide Gang","title":"Free Agents · Official video","youtubeId":"P7CQvheut_0","roll":"VISUALIZER","source":"https://www.hxg55555.com/videos/"},
  {"id":"boi1da-mafia","artist":"Boi-1da / Travis Scott","title":"MAFIA · Production breakdown","youtubeId":"WW0wvj4LwuA","roll":"BEAT","source":"https://www.youtube.com/watch?v=WW0wvj4LwuA"},
  {"id":"lone-live","artist":"Destroy Lonely","title":"Rolling Loud Orlando 2026 · Live","youtubeId":"cvGcxExpORs","roll":"LIVES","source":"https://www.youtube.com/watch?v=cvGcxExpORs"},
  {"id":"21-ha","artist":"21 Savage","title":"HA · Official video","youtubeId":"fvvEkicKuPo","roll":"VISUALIZER","source":"https://www.youtube.com/watch?v=fvvEkicKuPo"},
];

import type { RevelationMedia } from "@/lib/revelacao-media";

// Keep the original source accessible without displaying artist names or invented recording dates.
export function mergeRevelationMedia(items: readonly RevelationMedia[]): RevelationMedia[] {
  const references: RevelationMedia[] = REVELATION_REFERENCES.map((item, index) => ({
    id: "reference-" + String(index + 1).padStart(2, "0"),
    type: "video",
    src: "https://www.youtube.com/watch?v=" + item.youtubeId,
    poster: "https://i.ytimg.com/vi/" + item.youtubeId + "/hqdefault.jpg",
    youtubeId: item.youtubeId,
    externalReference: true,
    alt: "Referência audiovisual " + String(index + 1).padStart(2, "0"),
    caption: "ARQUIVO " + String(index + 1).padStart(2, "0"),
    tag: item.roll,
    roll: item.roll,
    ratio: "4:3",
    downloadable: false,
  }));
  const ids = new Set(items.map(item => item.id));
  return [...items.filter(item => item.src), ...references.filter(item => !ids.has(item.id)), ...items.filter(item => !item.src)];
}
