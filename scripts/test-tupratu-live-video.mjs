import { spawnSync } from "node:child_process";
import { mkdtemp,readFile,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";
const endpoint="https://syndicate-drop-zone-git-tupratu-kutuzov.vercel.app/api/fan-video";
if(!ffmpeg)throw Error("Native FFmpeg missing");
const dir=await mkdtemp(join(tmpdir(),"tupratu-live-"));
function run(args){const r=spawnSync(ffmpeg,args,{encoding:"utf8",timeout:45000});if(r.status!==0)throw Error(r.stderr||"FFmpeg failure");return r.stderr;}
try{
 let ready=false;
 for(let i=0;i<24;i++){
  const r=await fetch(endpoint,{signal:AbortSignal.timeout(10000)}).catch(()=>null);
  if(r?.status===405&&r.headers.get("x-fan-video-revision")==="sdt-v2"){ready=true;break;}
  await new Promise(resolve=>setTimeout(resolve,10000));
 }
 if(!ready)throw Error("Expected preview API revision is not deployed");
 const jpg=join(dir,"test.jpg");
 run(["-v","error","-y","-f","lavfi","-i","color=c=0x909090:s=1080x1920:d=1","-frames:v","1","-threads","1",jpg]);
 const imageData="data:image/jpeg;base64,"+(await readFile(jpg)).toString("base64");
 for(const trackId of ["T1","T2","T3"]){
  const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Accept":"video/mp4","X-Request-Id":"ci-"+crypto.randomUUID()},body:JSON.stringify({trackId,imageData}),signal:AbortSignal.timeout(70000)});
  if(!r.ok)throw Error(trackId+": "+r.status+" "+(await r.text()).slice(0,800));
  if(!r.headers.get("content-type")?.includes("video/mp4"))throw Error("Expected MP4");
  const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>4300000||bytes.toString("ascii",4,8)!=="ftyp")throw Error("Invalid MP4 size or header");
  const file=join(dir,trackId+".mp4");await writeFile(file,bytes);
  const info=run(["-hide_banner","-i",file,"-vn","-af","volumedetect","-f","null","-"]);
  if(!/Duration: 00:00:30\./.test(info)||!/Audio: aac/.test(info)||/max_volume: -inf/.test(info))throw Error("Duration or sound invalid");
  console.log(trackId+": real preview MP4, 30s, AAC, "+bytes.length+" bytes");
 }
}finally{await rm(dir,{recursive:true,force:true});}
