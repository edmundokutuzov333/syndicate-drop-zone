import type { FanPublic } from "@/lib/fan-membership";
import { EDITION } from "@/lib/edition";
import { renderHalftone } from "@/lib/halftone-canvas";
import { FAN_DESIGN } from "@/lib/fan-video-design";

export type FanMarks={syndicate:HTMLImageElement;tupratu:HTMLImageElement;phantom:HTMLImageElement};
function fit(c:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number){
 if(!img.naturalWidth||!img.naturalHeight)throw Error("Não foi possível carregar a marca.");
 const k=Math.min(w/img.naturalWidth,h/img.naturalHeight),dw=img.naturalWidth*k,dh=img.naturalHeight*k;
 c.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}
export function drawFanCard(canvas:HTMLCanvasElement,fan:FanPublic,photo:HTMLImageElement,marks:FanMarks):void{
 const {width,height,portrait:p}=FAN_DESIGN;
 if(!photo.naturalWidth||!photo.naturalHeight)throw Error("Escolhe uma fotografia.");
 if(!/^[1-9]\d{6}$/.test(fan.code))throw Error("Código de fã inválido.");
 canvas.width=width;canvas.height=height;
 const c=canvas.getContext("2d");if(!c)throw Error("Não foi possível preparar o vídeo.");
 const {yellow,ink,paper,blue}=EDITION;
 c.fillStyle=ink;c.fillRect(0,0,width,height);
 c.fillStyle=yellow;c.fillRect(0,0,14,height);
 fit(c,marks.syndicate,48,18,525,258);
 c.fillStyle="#46434b";c.fillRect(602,65,2,158);
 fit(c,marks.tupratu,630,88,190,120);
 c.fillStyle=yellow;c.font="700 35px Arial";c.textAlign="center";c.fillText("×",842,160);c.textAlign="left";
 fit(c,marks.phantom,866,96,166,102);
 const portrait=document.createElement("canvas");renderHalftone(photo,portrait,p.w,p.h,{cell:5});
 c.fillStyle=blue;c.fillRect(p.x-8,p.y-8,p.w+16,p.h+16);c.drawImage(portrait,p.x,p.y);
 c.fillStyle=yellow;c.fillRect(0,1300,width,246);
 c.fillStyle=ink;c.font="900 100px Arial,sans-serif";c.fillText("ESSA É A MINHA",48,1402,984);c.fillText("PRÉVIA FAVORITA.",48,1510,984);
 c.fillStyle=paper;let size=108;c.font="900 "+size+"px Arial,sans-serif";
 while(c.measureText(fan.alias).width>984&&size>30){size-=2;c.font="900 "+size+"px Arial,sans-serif";}
 c.fillText(fan.alias,48,1670,984);
 c.fillStyle=yellow;c.font='700 30px "Space Mono",monospace';c.fillText("SDT FAN CODE: "+fan.code,48,1740,984);
 c.fillStyle="#1d1d20";c.fillRect(48,1786,984,100);
 c.strokeStyle=yellow;c.lineWidth=2;c.beginPath();c.moveTo(60,1836);c.lineTo(1020,1836);c.stroke();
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
