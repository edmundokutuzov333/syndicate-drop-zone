import { ARTISTS, type Artist } from "@/lib/artists";
import { getPublicSupabaseConfig, publicSupabaseHeaders } from "@/lib/supabase-public";
type DbArtist = { id:string; slug:string; code:string; name:string; bio:string; frase:string; faixas:string[]; role:string; studio:string; edition:string; presence:string; spotify_artist_id:string|null; photo_url:string|null; status:string };
type DbRelease = { id:string; artist_id:string; position:number; title:string; youtube_id:string|null };
async function getJson<T>(path:string):Promise<T> {
  const cfg = getPublicSupabaseConfig();
  const response = await fetch(cfg.url + path, { headers:publicSupabaseHeaders(cfg.key), signal:AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Supabase content request failed.");
  return await response.json() as T;
}
export function mapBigOnzeArtists(rows:DbArtist[], releases:DbRelease[]):Artist[] {
  return rows.map(row => ({
    id:row.id, slug:row.slug, code:row.code, name:row.name, status:row.status,
    bio:row.bio ?? "", frase:row.frase ?? "", faixas:row.faixas ?? [], role:row.role ?? "",
    studio:row.studio ?? "", edition:row.edition ?? "01", presence:row.presence ?? "",
    img:row.photo_url || ARTISTS.find(a=>a.slug===row.slug)?.img || "",
    spotifyArtistId:row.spotify_artist_id ?? "",
    youtube:releases.filter(r=>r.artist_id===row.id && /^[A-Za-z0-9_-]{11}$/.test(r.youtube_id ?? "")).sort((a,b)=>a.position-b.position).map(r=>({id:r.id,youtubeId:r.youtube_id!,label:r.title}))
  }));
}
let lastPublishedArtists: { value: Artist[]; at: number } | undefined;
const ARTIST_CACHE_TTL = 5 * 60_000;
export async function getLiveArtists():Promise<Artist[]> {
  try {
    const [rows,releases] = await Promise.all([
      getJson<DbArtist[]>("/rest/v1/bigonze_artists?select=*&status=eq.published&order=position.asc,code.asc"),
      getJson<DbRelease[]>("/rest/v1/bigonze_artist_releases?select=id,artist_id,position,title,youtube_id&status=eq.published&order=position.asc")
    ]);
    const artists = mapBigOnzeArtists(rows,releases);
    lastPublishedArtists = {value:artists,at:Date.now()};
    return artists;
  } catch {
    if (lastPublishedArtists && Date.now()-lastPublishedArtists.at <= ARTIST_CACHE_TTL) return lastPublishedArtists.value;
    if (import.meta.env.DEV || import.meta.env.MODE==="test") return ARTISTS;
    throw new Error("Arquivo de artistas temporariamente indisponível. Tenta novamente.");
  }
}
export async function getLiveArtistBySlug(slug:string):Promise<Artist|null> {
  return (await getLiveArtists()).find(a=>a.slug===slug) ?? null;
}
export async function getLiveArtistChannels(slug:string) {
  const artist=await getLiveArtistBySlug(slug);
  return artist ? {spotifyArtistId:artist.spotifyArtistId,youtube:artist.youtube}:null;
}
