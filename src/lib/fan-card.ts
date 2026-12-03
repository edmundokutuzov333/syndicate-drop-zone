import type { FanPublic } from "@/lib/fan-membership";

import { EDITION } from "@/lib/edition";

const WIDTH=1080,HEIGHT=1920;
export function drawFanCard(canvas:HTMLCanvasElement,fan:FanPublic,photo:HTMLImageElement,stamp?:HTMLImageElement|null):void {
 if(!photo)throw new Error("A fotografia é obrigatória para criar o cartão.");
 canvas.width=WIDTH;canvas.height=HEIGHT;
 const c=canvas.getContext("2d");if(!c)throw new Error("Não foi possível preparar o cartão.");
 const {yellow,ink,paper,blue,red}=EDITION;
 c.fillStyle=yellow;c.fillRect(0,0,WIDTH,HEIGHT);
 c.fillStyle=ink;c.fillRect(0,0,WIDTH,18);c.fillRect(0,1760,WIDTH,160);
 c.fillStyle=blue;c.fillRect(0,340,WIDTH,18);
 c.fillStyle=ink;c.fillRect(72,376,952,783);c.fillStyle=paper;c.fillRect(52,356,952,783);
 const x=72,y=376,w=912,h=743;const pw=photo.naturalWidth||photo.width,ph=photo.naturalHeight||photo.height;
 if(!pw||!ph)throw new Error("Fotografia indisponível.");
 const scale=Math.max(w/pw,h/ph),dw=pw*scale,dh=ph*scale;
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.filter="grayscale(55%) contrast(1.15)";c.drawImage(photo,x+(w-dw)/2,y+(h-dh)/2,dw,dh);c.filter="none";
 c.fillStyle="#11182718";c.fillRect(x,y,w,h);c.fillStyle="#0c0c131c";
 for(let yy=y;yy<y+h;yy+=7)for(let xx=x;xx<x+w;xx+=7){c.beginPath();c.arc(xx,yy,1,0,Math.PI*2);c.fill();}
 c.restore();
 c.fillStyle=ink;c.font='700 28px "Space Mono",monospace';c.fillText("EDIÇÃO ESPECIAL  /  MAPUTO",56,68);
 if(stamp?.naturalWidth){const ratio=stamp.naturalWidth/stamp.naturalHeight;const sw=340,sh=sw/ratio;c.drawImage(stamp,55,90,sw,sh);}
 c.fillStyle=ink;c.textAlign="right";c.font='900 78px Arial,sans-serif';c.fillText("FÃ",1024,180);c.font='700 29px "Space Mono",monospace';c.fillText("PRÉ-VISUALIZAÇÃO",1024,230);c.fillText("TUPRATU × PHANTOM",1024,274);c.textAlign="left";
 c.fillStyle=ink;c.fillRect(52,1085,976,219);c.fillStyle=blue;c.fillRect(52,1085,13,219);
 c.fillStyle=yellow;c.font='700 24px "Space Mono",monospace';c.fillText("NOME / APELIDO",88,1135);
 c.fillStyle=paper;let size=86;c.font='900 '+size+'px Arial,sans-serif';while(c.measureText(fan.alias).width>900&&size>30){size-=2;c.font='900 '+size+'px Arial,sans-serif';}c.fillText(fan.alias,88,1232);
 c.fillStyle=ink;c.font='700 24px "Space Mono",monospace';c.fillText("CÓDIGO "+fan.code,68,1343);c.textAlign="right";c.fillText(new Date(fan.since).toLocaleDateString("pt-PT"),1012,1343);c.textAlign="left";
 // Preserve the encoder waveform bounds and original soundtrack selection.
 c.fillStyle=ink;c.fillRect(68,1378,944,250);c.strokeStyle=red;c.lineWidth=4;c.strokeRect(68,1378,944,250);c.strokeStyle=yellow;c.lineWidth=7;
 for(let i=0;i<70;i++){const v=20+Math.abs(Math.sin(i*.42)*Math.cos(i*.19))*155;const px=94+i*12.7;c.beginPath();c.moveTo(px,1503-v/2);c.lineTo(px,1503+v/2);c.stroke();}
 c.fillStyle=ink;c.font='900 43px Arial,sans-serif';c.fillText("DA CONVERSA À CABINE.",68,1690);
 c.font='700 22px "Space Mono",monospace';c.fillText("FREQUÊNCIA 808 · CARTÃO DE FÃ",68,1734);
 c.fillStyle=paper;c.font='700 27px "Space Mono",monospace';c.fillText("TUPRATU PODCAST × PHANTOM",68,1833);
 c.fillStyle=yellow;c.font='700 20px "Space Mono",monospace';c.fillText("CARTÃO DE PREVIEW · NÃO É UM REGISTO OFICIAL",68,1876);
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
