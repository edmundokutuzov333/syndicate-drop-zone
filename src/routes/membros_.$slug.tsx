import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArtistDossier } from "@/components/artists/ArtistDossier";
import { getArtistBySlug } from "@/lib/artist-content";
import { getLiveArtistBySlug, getLiveArtistChannels } from "@/lib/public-content";

export const Route = createFileRoute("/membros_/$slug")({
  head: ({ params, loaderData }) => {
    const artist = loaderData?.artist ?? getArtistBySlug(params.slug);
    return {
      meta: [
        {
          title: artist
            ? artist.name + " · Arquivo de Convocados — O Sindicato do Trap"
            : "Artista não encontrado — O Sindicato do Trap",
        },
        {
          name: "description",
          content: artist
            ? "Arquivo oficial de " + artist.name + " dentro do Sindicato do Trap."
            : "O convocado solicitado não existe no arquivo.",
        },
        ...(artist
          ? [
              { property: "og:title", content: artist.name + " · O Sindicato do Trap" },
              { property: "og:description", content: "Arquivo de convocados · " + artist.slug.toUpperCase() },
              { property: "og:image", content: new URL(artist.img, "https://syndicate-drop-zone-git-tupratu-kutuzov.vercel.app").href },
              { property: "og:type", content: "profile" },
            ]
          : []),
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  loader: async ({ params }) => {
    const artist = await getLiveArtistBySlug(params.slug);
    if (!artist) throw notFound();
    return { artist, channels: {spotifyArtistId:artist.spotifyArtistId,youtube:artist.youtube} };
  },
  component: ArtistProfile,
});

function ArtistProfile() {
  const data = Route.useLoaderData() as {
    artist: NonNullable<Awaited<ReturnType<typeof getLiveArtistBySlug>>>;
    channels: Awaited<ReturnType<typeof getLiveArtistChannels>>;
  } | undefined;
  if (!data) return null;
  return <ArtistDossier artist={data.artist} channels={data.channels} />;
}
