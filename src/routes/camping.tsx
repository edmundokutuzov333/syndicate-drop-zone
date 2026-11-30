import { createFileRoute, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Room } from "@/components/BunkerMap";
import { CampingStudioExperience } from "@/features/camping/scene/CampingStudioExperience";
import { LightmapDebugOverlay } from "@/features/camping/v3/LightmapDebugOverlay";
import "@/features/camping/scene/camping-route.css";
import { ArtistPresence } from "@/components/ArtistPresence";
import { CampingLive } from "@/components/CampingLive";
import { CampingSessions } from "@/components/CampingSessions";
import {
  getLiveCampingGallery,
  getLiveCampingSessions,
  getLiveFlags,
  subscribeCampingLive,
  campingDayRange,
  getRoomAlias,
} from "@/lib/camping-data";
import { getLiveRevelationMedia } from "@/lib/site-content";

export const Route = createFileRoute("/camping")({
  validateSearch: (search: Record<string, unknown>) => ({
    media: typeof search.media === "string" ? search.media : undefined,
  }),
  loader: async () => {
    // The immersive studio is the primary experience. Optional backend content
    // must never prevent /camping from rendering when a catalogue or media table
    // is temporarily unavailable.
    const [sessions, flags, gallery, revelation] = await Promise.all([
      getLiveCampingSessions().catch(() => []),
      getLiveFlags().catch(() => ({
        live: { on: false, url: "" },
        camp: { start: null, end: null },
      })),
      getLiveCampingGallery().catch(() => ({})),
      getLiveRevelationMedia().catch(() => []),
    ]);
    const galleryFallback = { ...gallery };
    if (!Object.keys(galleryFallback).length) {
      for (const item of revelation.filter((entry) => entry.type === "video" ? entry.poster : entry.src).slice(0, 30)) {
        const room = getRoomAlias(item.roll || item.tag || "estudio");
        galleryFallback[room.id] = galleryFallback[room.id] ?? [];
        if (galleryFallback[room.id].length < 3) {
          galleryFallback[room.id].push({
            id: item.id,
            src: item.type === "video" ? item.poster ?? "" : item.src!,
            caption: item.caption || item.alt,
            tag: item.tag || item.roll || room.tag,
          });
        }
      }
    }
    return { sessions, live: flags.live, camp: flags.camp, gallery: galleryFallback };
  },
  head: () => ({
    meta: [
      { title: "Camping — O Sindicato do Trap" },
      { name: "description", content: "A planta viva do bunker BigOnze: sessões, presença e transmissão." },
      { property: "og:title", content: "Camping — O Sindicato do Trap" },
      { property: "og:description", content: "O estúdio imersivo do Sindicato do Trap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Camping,
  errorComponent: CampingRouteErrorBoundary,
});

function CampingRouteErrorBoundary({ reset }: ErrorComponentProps) {
  return (
    <main className="grid min-h-screen place-items-center bg-black px-5 text-[#e8dac2]">
      <section role="alert" className="w-full max-w-lg border border-[#6b1717] bg-[#100d0a] p-6 text-center md:p-9">
        <p className="font-mono text-[10px] tracking-[0.24em] text-[#bd4840]">CAMPING / RECUPERAÇÃO</p>
        <h1 className="mt-3 font-gothic text-4xl md:text-6xl">O estúdio não arrancou</h1>
        <p className="mt-4 text-sm leading-6 text-[#b9aa94]">
          A experiência 3D encontrou uma falha inesperada. A entrada foi isolada para manter o resto do site disponível.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3 font-mono text-[10px] tracking-[0.12em]">
          <button
            type="button"
            onClick={() => {
              reset();
              window.location.reload();
            }}
            className="min-h-11 border border-[#bd4840] px-4 py-3 hover:bg-[#bd4840] hover:text-white"
          >
            TENTAR DE NOVO
          </button>
          <a href="/" className="min-h-11 border border-[#514638] px-4 py-3 text-[#cdbda6] hover:border-[#bd4840]">
            VOLTAR AO HUB
          </a>
        </div>
      </section>
    </main>
  );
}

function Camping() {
  const navigate = useNavigate({ from: "/camping" });
  const { sessions, camp, gallery, live: initialLive } = Route.useLoaderData();
  const [live, setLive] = useState(initialLive);
  const [selectedRoom, setSelectedRoom] = useState("estudio");
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => subscribeCampingLive(setLive), []);

  const day = campingDayRange(camp.start, camp.end, now);
  const currentSession = useMemo(
    () => sessions.find((session) => new Date(session.startsAt).getTime() <= now && new Date(session.endsAt).getTime() > now) ?? null,
    [now, sessions],
  );
  const nextSession = useMemo(
    () => sessions
      .filter((session) => new Date(session.startsAt).getTime() > now)
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] ?? null,
    [now, sessions],
  );

  useEffect(() => {
    if (currentSession?.roomId) setSelectedRoom(currentSession.roomId);
  }, [currentSession?.roomId]);

  const pickRoom = useCallback((room: Room) => setSelectedRoom(room.id), []);
  const toggleRecords = useCallback(() => setRecordsOpen((open) => !open), []);
  const closeRecords = useCallback(() => setRecordsOpen(false), []);
  const leaveCamping = useCallback(() => navigate({ to: "/" }), [navigate]);
  const selectedGallery = gallery[selectedRoom] ?? [];

  return (
    <main className="camping-studio-route">
      <CampingStudioExperience
        day={day ? { current: day.current, total: day.total } : null}
        recordsOpen={recordsOpen}
        onToggleRecords={toggleRecords}
        onClosePanels={closeRecords}
        onLeave={leaveCamping}
      />

      <LightmapDebugOverlay />

      <aside className="camping-records-drawer" hidden={!recordsOpen} aria-label="Registos operacionais do Camping">
        <header className="camping-records-drawer__header">
          <div>
            <p className="camping-records-drawer__eyebrow">CAMPING / CONTROL LOG</p>
            <h2>REGISTOS DO ESTÚDIO</h2>
            <p>Dados publicados a partir dos serviços existentes.</p>
          </div>
          <button type="button" onClick={closeRecords} aria-label="Fechar registos">×</button>
        </header>

        <div className="camping-records-drawer__body">
          <section className="camping-records-drawer__section">
            <p className="camping-records-drawer__section-label">01 / SESSÕES</p>
            <CampingSessions sessions={sessions} selectedRoomId={selectedRoom} onPickRoom={pickRoom} />
          </section>

          <section className="camping-records-drawer__section">
            <p className="camping-records-drawer__section-label">02 / TRANSMISSÃO</p>
            <CampingLive live={live} nextSession={nextSession} />
            {currentSession && (
              <div className="camping-records-drawer__current">
                <p>● AGORA / SESSÃO ACTIVA</p>
                <h3>{currentSession.title}</h3>
                <span>{currentSession.roomName}</span>
              </div>
            )}
          </section>

          <section className="camping-records-drawer__section">
            <p className="camping-records-drawer__section-label">03 / ARQUIVO VISUAL</p>
            <h3>{selectedRoom.toUpperCase()} / GALERIA</h3>
            {selectedGallery.length ? (
              <div className="camping-records-drawer__gallery">
                {selectedGallery.slice(0, 12).map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => navigate({ to: "/revelacao", search: { media: item.id } })}
                    aria-label={"Abrir registo " + item.caption}
                  >
                    <img src={item.src} alt={item.caption} loading="lazy" decoding="async" />
                    <span>{item.caption || item.tag}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="camping-records-drawer__empty">SEM REGISTOS PUBLICADOS NESTA SALA.</p>
            )}
          </section>

          <section className="camping-records-drawer__section">
            <p className="camping-records-drawer__section-label">04 / PRESENÇA</p>
            <ArtistPresence />
          </section>
        </div>
      </aside>
    </main>
  );
}
