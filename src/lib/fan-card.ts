import type { FanPublic } from "@/lib/fan-membership";
import { EDITION } from "@/lib/edition";
import { renderHalftone } from "@/lib/halftone-canvas";
import { FAN_DESIGN } from "@/lib/fan-video-design";

export function drawFanCard(canvas:HTMLCanvasElement,fan:FanPublic,photo:HTMLImageElement,stamp?:HTMLImageElement|null):void {
 const {width,height,portrait:p}=FAN_DESIGN;
 if(!photo.naturalWidth||!photo.naturalHeight)throw new Error("Escolhe uma fotografia.");
 canvas.width=width;canvas.height=height;
 const c=canvas.getContext("2d");if(!c)throw new Error("Não foi possível preparar o vídeo.");
 const {yellow,ink,paper,blue}=EDITION;
 c.fillStyle=ink;c.fillRect(0,0,width,height);
 c.fillStyle=yellow;c.fillRect(0,0,width,250);
 // One compact, high-contrast co-brand above the oversized portrait.
 if(stamp?.naturalWidth){const w=285,h=w*stamp.naturalHeight/stamp.naturalWidth;c.drawImage(stamp,60,(250-h)/2,w,h);}
 else {c.fillStyle=ink;c.font="900 56px Arial,sans-serif";c.fillText("TUPRATU",60,140);}
 c.fillStyle=ink;c.font="900 56px Arial,sans-serif";c.textAlign="right";c.fillText("× PHANTOM",1020,150);c.textAlign="left";
 // Reuse exactly the artist portrait renderer and its normal preset.
 const portrait=document.createElement("canvas");
 renderHalftone(photo,portrait,p.w,p.h,{cell:5});
 c.fillStyle=blue;c.fillRect(p.x-12,p.y,p.w+24,p.h+12);
 c.drawImage(portrait,p.x,p.y);
 c.fillStyle=yellow;c.fillRect(0,1270,width,302);
 c.fillStyle=ink;c.font="900 104px Arial,sans-serif";
 c.fillText("ESSA É A MINHA",60,1392,960);
 c.fillText("PRÉVIA FAVORITA.",60,1500,960);
 c.fillStyle=yellow;c.font='700 32px "Space Mono",monospace';c.fillText("AKA",60,1630);
 c.fillStyle=paper;let size=96;c.font="900 "+size+"px Arial,sans-serif";
 while(c.measureText(fan.alias).width>960&&size>30){size-=2;c.font="900 "+size+"px Arial,sans-serif";}
 c.fillText(fan.alias,60,1732,960);
 c.strokeStyle=yellow;c.lineWidth=3;c.beginPath();c.moveTo(90,1812);c.lineTo(990,1812);c.stroke();
 c.fillStyle=yellow;c.fillRect(0,1902,width,18);
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Não foi possível preparar a imagem PNG.")), "image/png");
  });
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function downloadFanCard(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await canvasToPngBlob(canvas);
  saveBlob(blob, filename.endsWith(".png") ? filename : filename + ".png");
}

export async function shareFanCard(canvas: HTMLCanvasElement, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = await canvasToPngBlob(canvas);
  const safeName = filename.endsWith(".png") ? filename : filename + ".png";
  const file = new File([blob], safeName, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (navigator.share && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Cartão de Fã · O Sindicato do Trap", text: "Este é o meu cartão de fã do Sindicato do Trap." });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  saveBlob(blob, safeName);
  return "downloaded";
}

export function downloadVideoBlob(blob: Blob, filename: string): void {
  saveBlob(blob, filename.endsWith(".mp4") ? filename : filename + ".mp4");
}
