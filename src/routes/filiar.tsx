import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Check, Download, Loader2, Pause, Play, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EDITION } from "@/lib/edition";
const SEAL_URL="/brand/sindicato-selo.png";
import phantomLogo from "@/assets/brand/phantom-clean.png";
import { downloadVideoBlob, drawFanCard } from "@/lib/fan-card";
import { FAN_DESIGN, FAN_TRACKS } from "@/lib/fan-video-design";
import { fanPublic, getStoredFanCode, registerFan } from "@/lib/fan-membership";
import { readOwnFanPhoto, writeOwnFanPhoto } from "@/lib/fan-photo-store";
import { createFanVideo } from "@/lib/fan-video";

export const Route=createFileRoute("/filiar")({
 head:()=>({meta:[{title:"A tua prévia | TuPraTu × PHANTOM"},{name:"description",content:"Escolhe a tua foto, o teu nome e a tua prévia favorita."}]}),
 component:Filiacao,
});
function loadImage(src:string):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("Não foi possível abrir a imagem."));img.src=src;});
}
export function Filiacao(){
 const [alias,setAlias]=useState("");
 const [ready,setReady]=useState(false);
 const [photo,setPhoto]=useState<HTMLImageElement|null>(null);
 const [trackId,setTrackId]=useState<(typeof FAN_TRACKS)[number]["id"]>(FAN_TRACKS[0].id);
 const [playing,setPlaying]=useState(false);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [error,setError]=useState("");
 const [cardUrl,setCardUrl]=useState("");
 const [videoUrl,setVideoUrl]=useState("");
 const audio=useRef<HTMLAudioElement>(null);
 const photoUrl=useRef("");
 const photoBlob=useRef<Blob|null>(null);
 const movieUrl=useRef("");
 const resultBlob=useRef<Blob|null>(null);
 const selection=useRef(0);
 const running=useRef(false);
 const mounted=useRef(true);
 const track=FAN_TRACKS.find(t=>t.id===trackId)??FAN_TRACKS[0];
 const stopAudio=()=>{audio.current?.pause();setPlaying(false);};
 const clearResult=()=>{if(movieUrl.current)URL.revokeObjectURL(movieUrl.current);movieUrl.current="";resultBlob.current=null;setVideoUrl("");setCardUrl("");setProgress(0);};
 useEffect(()=>{
  mounted.current=true;
  setReady(true);
  const savedCode=getStoredFanCode();
  const version=selection.current;
  if(savedCode)void (async()=>{try{
   const fan=await fanPublic(savedCode);if(!fan||!mounted.current||selection.current!==version)return;
   setAlias(previous=>previous||fan.alias);
   const blob=await readOwnFanPhoto(savedCode);if(!blob||!mounted.current||selection.current!==version)return;
   const url=URL.createObjectURL(blob);
   try{const img=await loadImage(url);if(!mounted.current||selection.current!==version){URL.revokeObjectURL(url);return;}photoUrl.current=url;photoBlob.current=blob;setPhoto(img);}catch{URL.revokeObjectURL(url);}
  }catch{/* optional device-local recovery */}})();
  return ()=>{mounted.current=false;selection.current++;if(photoUrl.current)URL.revokeObjectURL(photoUrl.current);if(movieUrl.current)URL.revokeObjectURL(movieUrl.current);};
 },[]);
 useEffect(()=>{audio.current?.pause();if(audio.current)audio.current.currentTime=0;setPlaying(false);},[trackId]);
 async function selectPhoto(file?:File){
  if(!file||running.current)return;
  const version=++selection.current;setError("");
  if(!file.type.startsWith("image/")||file.size>12*1024*1024){setError("Escolhe uma imagem até 12 MB.");return;}
  const url=URL.createObjectURL(file);
  try{const img=await loadImage(url);if(version!==selection.current||!mounted.current){URL.revokeObjectURL(url);return;}
   if(photoUrl.current)URL.revokeObjectURL(photoUrl.current);photoUrl.current=url;photoBlob.current=file;setPhoto(img);clearResult();
  }catch{URL.revokeObjectURL(url);if(mounted.current&&version===selection.current)setError("Não foi possível abrir a foto.");}
 }
 async function listen(){
  const player=audio.current;if(!player)return;
  if(!player.paused){player.pause();return;}
  if(player.currentTime>=FAN_DESIGN.duration)player.currentTime=0;
  try{await player.play();}catch{setError("Não foi possível tocar a prévia.");}
 }
 async function generate(){
  if(running.current)return;
  const aka=alias.trim();if(aka.length<2||aka.length>20){setError("Nome: 2 a 20 caracteres.");return;}if(!photo){setError("Adiciona uma foto.");return;}
  running.current=true;setBusy(true);setError("");clearResult();stopAudio();
  try{
   const [syndicate,tupratu,phantom]=await Promise.all([loadImage(SEAL_URL),loadImage(EDITION.logo),loadImage(phantomLogo)]);
   const fan=await registerFan({alias:aka});
   if(photoBlob.current)void writeOwnFanPhoto(fan.code,photoBlob.current).catch(()=>undefined);
   const canvas=document.createElement("canvas");drawFanCard(canvas,fan,photo,{syndicate,tupratu,phantom});
   if(!mounted.current)return;
   setCardUrl(canvas.toDataURL("image/jpeg",0.9));
   const blob=await createFanVideo(canvas,trackId,p=>{if(mounted.current)setProgress(p);});
   if(!mounted.current)return;
   resultBlob.current=blob;movieUrl.current=URL.createObjectURL(blob);setVideoUrl(movieUrl.current);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Não foi possível gerar o vídeo.");}
  finally{running.current=false;if(mounted.current)setBusy(false);}
 }
 return <main className="tpt-fan-page">
  <div className="tpt-fan-heading"><img src={SEAL_URL} alt="Sindicato do Trap"/><div><span>TUPRATU × PHANTOM</span><h1>A tua prévia.</h1></div></div>
  <div className="tpt-fan-workspace">
   <form className="tpt-fan-form" data-ready={ready?"true":"false"} onSubmit={e=>{e.preventDefault();void generate();}}>
    <label htmlFor="fan-alias">Nome</label>
    <input id="fan-alias" autoComplete="nickname" value={alias} minLength={2} maxLength={20} required disabled={!ready||busy} onChange={e=>{setAlias(e.target.value);clearResult();}} placeholder="O teu nome"/>
    <label htmlFor="fan-photo" className="tpt-fan-upload">{photo?<><img src={photo.src} alt="Foto escolhida"/><Check size={18}/> Trocar foto</>:<><Upload size={20}/> Adicionar foto</>}</label>
    <input id="fan-photo" className="sr-only" type="file" accept="image/*" disabled={!ready||busy} onChange={e=>void selectPhoto(e.target.files?.[0])}/>
    <fieldset disabled={!ready||busy} className="tpt-fan-tracks"><legend>Escolhe a prévia</legend>{FAN_TRACKS.map(t=><button type="button" key={t.id} aria-pressed={trackId===t.id} onClick={()=>{setTrackId(t.id);clearResult();}}><span>{t.title}</span>{trackId===t.id&&<Check size={18}/>}</button>)}</fieldset>
    <audio ref={audio} src={"/audio/"+encodeURIComponent(track.file)} preload="metadata" onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=FAN_DESIGN.duration){e.currentTarget.pause();e.currentTarget.currentTime=0;}}}/>
    <button type="button" className="tpt-listen" disabled={!ready||busy} onClick={()=>void listen()}>{playing?<Pause size={17}/>:<Play size={17}/>} Ouvir · 30s</button>
    <p className="tpt-fan-privacy">A imagem é enviada apenas para gerar o vídeo.</p>
    <button type="submit" className="tpt-generate" disabled={!ready||busy||!photo||alias.trim().length<2}>{busy?<><Loader2 size={19} className="animate-spin"/> A gerar vídeo… {progress}%</>:videoUrl?"Gerar outro vídeo":"Gerar vídeo · 30s"}</button>
    {error&&<p className="tpt-fan-error" role="alert">{error}</p>}
   </form>
   <section className="tpt-fan-result" aria-label="O teu vídeo">
    {videoUrl?<video src={videoUrl} controls playsInline preload="metadata" onPlay={stopAudio} aria-label="Vídeo da tua prévia"/>:cardUrl?<div className="tpt-fan-frame"><img src={cardUrl} alt="Essa é a minha prévia favorita"/><div className="tpt-portrait-pulse" aria-hidden="true"/></div>:<div className="tpt-fan-empty"><span>ESSA É A MINHA</span><strong>PRÉVIA<br/>FAVORITA.</strong></div>}
    {videoUrl&&<button type="button" className="tpt-generate" onClick={()=>{if(resultBlob.current)downloadVideoBlob(resultBlob.current,"tupratu-previa.mp4");}}><Download size={20}/> Baixar vídeo</button>}
    {videoUrl&&<button type="button" className="tpt-listen" onClick={()=>{clearResult();}}><ArrowLeft size={16}/> Voltar a editar</button>}
   </section>
  </div>
 </main>;
}
