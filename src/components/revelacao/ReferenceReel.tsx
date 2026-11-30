import { useState } from "react";
import { YouTubePreview } from "@/components/artists/YouTubePreview";
import { REVELATION_REFERENCES, type ReferenceRoll } from "@/lib/revelacao-references";
import { cn } from "@/lib/utils";

const ROLLS = ["TODOS", "CABINE", "BEAT", "VISUALIZER", "LIVES"] as const;

export function ReferenceReel() {
  const [roll, setRoll] = useState<"TODOS" | ReferenceRoll>("TODOS");
  const visible = REVELATION_REFERENCES.filter(item => roll === "TODOS" || item.roll === roll);
  return (
    <section aria-labelledby="reference-reel-title" className="relative mt-12 overflow-hidden border border-border bg-card/80 p-4 md:p-7">
      <div className="border-b border-border pb-5">
        <p className="font-mono text-[9px] tracking-[0.28em] text-blood">ROLO 02 · ARQUIVO DE REFERÊNCIAS</p>
        <h2 id="reference-reel-title" className="mt-1 font-gothic text-5xl leading-none md:text-7xl">AFTER DARK</h2>
        <p className="mt-2 font-stamp text-xs text-muted-foreground">Sessões, produção, vídeos e palco. Curadoria externa de trap.</p>
        <div className="mt-5 flex gap-1 overflow-x-auto pb-1" aria-label="Filtrar referências">
          {ROLLS.map(value => (
            <button key={value} type="button" aria-pressed={roll === value} onClick={() => setRoll(value)}
              className={cn("shrink-0 border px-3 py-2 font-mono text-[9px] tracking-widest", roll === value ? "border-blood bg-blood text-primary-foreground" : "border-border text-muted-foreground hover:text-blood")}>
              {value} <span className="opacity-60">{value === "TODOS" ? REVELATION_REFERENCES.length : REVELATION_REFERENCES.filter(item => item.roll === value).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((item) => (
          <div key={item.id} className="min-w-0 border border-border bg-background p-2">
            <div className="mb-2 flex justify-between px-1 font-mono text-[9px] tracking-widest text-muted-foreground">
              <span className="text-blood">REF / {String(REVELATION_REFERENCES.indexOf(item) + 1).padStart(2, "0")}</span><span>{item.roll}</span>
            </div>
            <YouTubePreview artistName={item.artist} video={{id: item.id, youtubeId: item.youtubeId, label: item.title}} />
            <a href={item.source} target="_blank" rel="noopener noreferrer" className="mt-2 block px-1 font-mono text-[9px] tracking-widest text-muted-foreground hover:text-blood">FONTE ORIGINAL</a>
          </div>
        ))}
      </div>
    </section>
  );
}
