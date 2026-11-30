import { useEffect, useRef, useState } from "react";
import { renderHalftone, type HalftoneOpts } from "@/lib/halftone-canvas";
import { cn } from "@/lib/utils";
import { Halftone } from "./Halftone";

type Mode = "normal" | "noturna" | "raiox";

const PRESETS: Record<Mode, HalftoneOpts> = {
  normal: {},
  noturna: { ink: "#9dff8a", paper: "#06130a", contrast: 1.7 },
  raiox: { invert: true, ink: "#d8d2c4", paper: "#240a0a", contrast: 1.8 },
};

const cache = new Map<string, HTMLCanvasElement>();
const CACHE_PIXEL_BUDGET=8_000_000;
let cachedPixels=0;
function cacheCanvas(key:string, canvas:HTMLCanvasElement) {
  const previous=cache.get(key); if(previous) {cachedPixels-=previous.width*previous.height;cache.delete(key);}
  const pixels=canvas.width*canvas.height;
  if(pixels>CACHE_PIXEL_BUDGET) return;
  while(cachedPixels+pixels>CACHE_PIXEL_BUDGET && cache.size) {
    const first=cache.entries().next().value as [string,HTMLCanvasElement]|undefined;
    if(!first)break;
    cachedPixels-=first[1].width*first[1].height;cache.delete(first[0]);
  }
  cache.set(key,canvas);cachedPixels+=pixels;
}

const lite = () =>
  typeof document !== "undefined" &&
  document.documentElement.hasAttribute("data-lite");

export function HalftoneCanvas({
  src,
  alt,
  mode = "normal",
  className,
}: {
  src: string;
  alt: string;
  mode?: Mode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || !src) return;

    let dead = false;
    setReady(false);
    if(typeof IntersectionObserver==="undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        io.disconnect();

        const scale = Math.min(
          window.devicePixelRatio || 1,
          lite() ? 1 : 1.5,
        );
        const cap = Math.min(1,1600/Math.max(1,el.clientWidth*scale,el.clientHeight*scale));
        const w = Math.round(el.clientWidth * scale * cap);
        const h = Math.round(el.clientHeight * scale * cap);
        if (!w || !h) return;

        const key = src + "|" + mode + "|" + w + "x" + h + "|" + lite();
        const paint = (canvas: HTMLCanvasElement) => {
          const target = cv.current;
          if (!target || dead) return;
          target.width = canvas.width;
          target.height = canvas.height;
          const context=target.getContext("2d");
          if(!context)return;
          context.drawImage(canvas,0,0);
          setReady(true);
        };

        const cached = cache.get(key);
        if (cached) {
          paint(cached);
          return;
        }

        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = src;
        img
          .decode()
          .then(() => {
            if (dead) return;
            const out = document.createElement("canvas");
            renderHalftone(img, out, w, h, {
              ...PRESETS[mode],
              cell: lite() ? 8 : 5,
            });
            cacheCanvas(key, out);
            paint(out);
          })
          .catch(() => undefined);
      },
      { rootMargin: "200px" },
    );

    io.observe(el);

    return () => {
      dead = true;
      io.disconnect();
    };
  }, [src, mode]);

  return (
    <div
      ref={box}
      className={cn("relative overflow-hidden bg-background", className)}
    >
      <Halftone src={src} alt={alt} mode={mode} className="h-full w-full" />
      <canvas
        ref={cv}
        aria-hidden="true"
        className={cn(
          "absolute inset-0 h-full w-full transition-opacity duration-500",
          ready ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}
