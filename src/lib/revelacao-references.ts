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
  {"id":"print-grind","artist":"Baav Productions","title":"Screen printing production","youtubeId":"7L8FGsFQT70","roll":"ESTAMPA","source":"https://www.youtube.com/watch?v=7L8FGsFQT70"},
  {"id":"print-ink","artist":"Squeegee and Ink","title":"Streetwear screen printing","youtubeId":"zED-ObA-_Dw","roll":"ESTAMPA","source":"https://www.youtube.com/watch?v=zED-ObA-_Dw"},
  {"id":"print-bancsta","artist":"Ryonet","title":"Streetwear printing","youtubeId":"k0FHh24bSe0","roll":"ESTAMPA","source":"https://www.youtube.com/watch?v=k0FHh24bSe0"},
  {"id":"print-graffiti","artist":"Load - Graffiti","title":"Silk screen production","youtubeId":"CYp6ZOfsZM8","roll":"ESTAMPA","source":"https://www.youtube.com/watch?v=CYp6ZOfsZM8"},
  {"id":"print-merch","artist":"Quest for Gear","title":"DIY band shirts","youtubeId":"nvBMJTzrzag","roll":"ESTAMPA","source":"https://www.youtube.com/watch?v=nvBMJTzrzag"},
  {"id":"ken-evolution","artist":"Ken Carson","title":"Evolution studio session","youtubeId":"Jed0HdmI47A","roll":"CABINE","source":"https://www.youtube.com/watch?v=Jed0HdmI47A"},
  {"id":"fatt-perky","artist":"FattMack","title":"Perky Pill studio session","youtubeId":"I_AsDUxeHDU","roll":"CABINE","source":"https://www.youtube.com/watch?v=I_AsDUxeHDU"},
  {"id":"fatt-new","artist":"FattMack","title":"Recording studio session","youtubeId":"UMXPAs3q_xI","roll":"CABINE","source":"https://www.youtube.com/watch?v=UMXPAs3q_xI"},
  {"id":"fatt-crew","artist":"FattMack","title":"Studio session with crew","youtubeId":"FZ577Ow2fWM","roll":"CABINE","source":"https://www.youtube.com/watch?v=FZ577Ow2fWM"},
  {"id":"metro-drums","artist":"Metro Boomin","title":"Start with your drums","youtubeId":"M9CyJ3xMPG0","roll":"BEAT","source":"https://www.youtube.com/watch?v=M9CyJ3xMPG0"},
  {"id":"metro-cookup","artist":"Metro Boomin","title":"Good Cook Up Vol 4","youtubeId":"5CxxFe3Prwk","roll":"BEAT","source":"https://www.youtube.com/watch?v=5CxxFe3Prwk"},
  {"id":"metro-cybertruck","artist":"Metro Boomin & Don Toliver","title":"Beat cookup","youtubeId":"CF446H2jpTE","roll":"BEAT","source":"https://www.youtube.com/watch?v=CF446H2jpTE"},
  {"id":"carti-live","artist":"Playboi Carti","title":"Rolling Loud Orlando","youtubeId":"fdN6_tucmoI","roll":"LIVES","source":"https://www.youtube.com/watch?v=fdN6_tucmoI"},
  {"id":"ken-live","artist":"Ken Carson","title":"Rolling Loud Cali","youtubeId":"F7bazd93RJk","roll":"LIVES","source":"https://www.youtube.com/watch?v=F7bazd93RJk"},
  {"id":"travis-live","artist":"Travis Scott","title":"Circus Maximus Rome","youtubeId":"t_PsABsmkdk","roll":"LIVES","source":"https://www.youtube.com/watch?v=t_PsABsmkdk"},
  {"id":"hxg-live","artist":"Homixide Gang","title":"Rolling Loud Cali","youtubeId":"g9nZn_7ZPDo","roll":"LIVES","source":"https://www.youtube.com/watch?v=g9nZn_7ZPDo"},
];

import type { RevelationMedia } from "@/lib/revelacao-media";

// Keep the original source accessible without displaying artist names or invented recording dates.
export function mergeRevelationMedia(items: readonly RevelationMedia[]): RevelationMedia[] {
  // Five editorial programmes, independent of the date on which footage was recorded.
  const rolls: ReferenceRoll[] = ["CABINE", "ESTAMPA", "BEAT", "VISUALIZER", "LIVES"];
  const groups = rolls.map(roll => REVELATION_REFERENCES.filter(item => item.roll === roll));
  const references: RevelationMedia[] = REVELATION_REFERENCES.map((item, index) => ({
    id: "reference-" + String(index + 1).padStart(2, "0"),
    type: "video",
    src: "https://www.youtube.com/watch?v=" + item.youtubeId,
    poster: "https://i.ytimg.com/vi/" + item.youtubeId + "/hqdefault.jpg",
    youtubeId: item.youtubeId,
    externalReference: true,
    referenceDay: groups[rolls.indexOf(item.roll)]!.indexOf(item) + 1,
    alt: "Referência audiovisual " + String(index + 1).padStart(2, "0"),
    caption: "ARQUIVO " + String(index + 1).padStart(2, "0"),
    tag: item.roll,
    roll: item.roll,
    ratio: "4:3",
    downloadable: false,
  }));
  const ids = new Set(items.map(item => item.id));
  const available = references.filter(item => !ids.has(item.id));
  const ordered: RevelationMedia[] = [];
  for (let day = 1; day <= 5; day++) {
    // Rotate the first category so neighbouring programmes do not repeat their opening shot.
    const start = (day - 1) % rolls.length;
    const categories = [...rolls.slice(start), ...rolls.slice(0, start)];
    const own = items.filter(item => item.src && (item.day ?? 1) === day);
    const curated = categories.flatMap(roll => available.filter(item => item.referenceDay === day && item.roll === roll));
    for (let i = 0; i < Math.max(own.length, curated.length); i++) {
      if (curated[i]) ordered.push(curated[i]!);
      if (own[i]) ordered.push(own[i]!);
    }
  }
  return [...ordered, ...items.filter(item => item.src && (item.day ?? 1) > 5), ...items.filter(item => !item.src)];
}
