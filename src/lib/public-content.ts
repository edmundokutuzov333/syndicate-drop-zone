import { ARTISTS, type Artist } from "@/lib/artists";
import { getPublicSupabaseConfig } from "@/lib/supabase-public";

type DbArtist = {
  id: string;
  slug: string;
  code: string;
  name: string;
  bio: string;
  frase: string;
  faixas: string[];
  role: string;
  studio: string;
  edition: string;
  presence: string;
  spotify_artist_id: string;
  status: string;
};

async function getJson<T>(path: string): Promise<T> {
  const cfg = getPublicSupabaseConfig();
  if (!cfg) throw new Error("Supabase content configuration missing.");
  const response = await fetch(cfg.url + path, { headers: { apikey: cfg.key } });
  if (!response.ok) throw new Error("Supabase content request failed.");
  return (await response.json()) as T;
}

// Keep the new roster and portraits authoritative even when the shared
// XOYENS database has not yet received the new edition's content.
export async function getLiveArtists(): Promise<Artist[]> {
  try {
    const rows = await getJson<DbArtist[]>("/rest/v1/artists?select=*&status=eq.published&order=code.asc");
    return ARTISTS.map((artist) => {
      // Both identifiers must agree: never attach previous-edition material.
      const row = rows.find((item) => item.slug === artist.slug && item.code === artist.code);
      if (!row) return artist;
      return {
        ...artist,
        id: row.id,
        status: row.status,
        bio: row.bio ?? "",
        frase: row.frase ?? "",
        faixas: row.faixas ?? [],
        role: row.role ?? "",
        studio: row.studio ?? "",
        presence: row.presence ?? "",
        // The 68 explicitly supplied BigOnze links are canonical for this branch.
        spotifyArtistId: artist.spotifyArtistId,
        youtube: artist.youtube,
      };
    });
  } catch {
    return ARTISTS;
  }
}

export async function getLiveArtistBySlug(slug: string): Promise<Artist | null> {
  if (!ARTISTS.some((artist) => artist.slug === slug)) return null;
  return (await getLiveArtists()).find((artist) => artist.slug === slug) ?? null;
}

export async function getLiveArtistChannels(slug: string) {
  const artist = await getLiveArtistBySlug(slug);
  return artist ? { spotifyArtistId: artist.spotifyArtistId, youtube: artist.youtube } : null;
}
