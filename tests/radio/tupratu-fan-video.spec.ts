import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type {IncomingMessage,ServerResponse} from "node:http";
import ffmpegPath from "ffmpeg-static";
import handler from "../../api/fan-video";

test("create and download an actual 30-second animated MP4 with the selected audio",async({page},info)=>{
 test.setTimeout(150000);
 await page.addInitScript(()=>sessionStorage.setItem("sdt-open","1"));
 await page.route("**/rest/v1/**",route=>route.fulfill({status:200,contentType:"application/json",body:"[]"}));
 let actual:Buffer|undefined;
 await page.route("**/api/fan-video",async route=>{
  const payload=route.request().postDataJSON();
  if(payload.action==="fan-code"){await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({code:"3576732"})});return;}
  expect(payload.trackId).toBe("T1");
  const headers:Record<string,string>={};let status=200;
  const response={writableEnded:false,get statusCode(){return status;},set statusCode(v:number){status=v;},setHeader(k:string,v:unknown){headers[k.toLowerCase()]=String(v);},end(body:unknown){this.writableEnded=true;actual=Buffer.isBuffer(body)?body:Buffer.from(String(body));}} as unknown as ServerResponse<IncomingMessage>;
  await handler({method:"POST",headers:{"x-real-ip":"203.0.113.98"},socket:{remoteAddress:"203.0.113.98"},body:payload} as unknown as IncomingMessage,response);
  expect(status,status===200?"":actual?.toString("utf8")).toBe(200);
  await route.fulfill({status,headers,body:actual});
 });
 await page.goto("/filiar",{waitUntil:"domcontentloaded"});
 await expect(page.locator(".tpt-fan-form")).toHaveAttribute("data-ready","true");
 await page.getByLabel("Nome",{exact:true}).fill("FAN TEST");
 // A real existing artist asset is decoded by the browser, exercising the actual halftone renderer.
 await page.locator("#fan-photo").setInputFiles({name:"portrait.jpg",mimeType:"image/jpeg",buffer:readFileSync("public/artists/bigonze/kiba.jpg")});
 await expect(page.locator(".tpt-fan-upload")).toContainText("Trocar foto",{timeout:15000});
 await page.getByRole("button",{name:"A NOVA WAVE"}).click();
 await page.getByRole("button",{name:"Gerar vídeo · 30s"}).click();
 await expect(page.getByRole("button",{name:"Baixar vídeo"})).toBeVisible({timeout:100000});
 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"Baixar vídeo"}).click();
 const download=await downloadPromise;
 const output=info.outputPath("tupratu-previa.mp4");await download.saveAs(output);
 expect(readFileSync(output)).toEqual(actual);
 if(!ffmpegPath)throw Error("FFmpeg unavailable");
 const probe=spawnSync(ffmpegPath,["-hide_banner","-i",output,"-f","null","-"],{encoding:"utf8",timeout:30000});
 expect(probe.status).toBe(0);
 expect(probe.stderr).toMatch(/Duration: 00:00:30\./);
 expect(probe.stderr).toMatch(/Audio: aac/);
 const loud=spawnSync(ffmpegPath,["-hide_banner","-i",output,"-vn","-af","volumedetect","-f","null","-"],{encoding:"utf8",timeout:20000});
 expect(loud.status).toBe(0);expect(loud.stderr).not.toMatch(/max_volume: -inf/);
 const crop=(time:string,region:string)=>{const r=spawnSync(ffmpegPath!,["-v","error","-ss",time,"-i",output,"-frames:v","1","-vf",region+",scale=1:1,format=gray","-f","rawvideo","-"],{timeout:15000});expect(r.status).toBe(0);return r.stdout[0]!;};
 expect(crop("0.1","crop=984:984:48:294")-crop("2","crop=984:984:48:294")).toBeGreaterThan(20);
 expect(Math.abs(crop("0.1","crop=900:100:90:0")-crop("2","crop=900:100:90:0"))).toBeLessThan(10);
 await page.screenshot({path:info.outputPath("fan-result.png"),animations:"disabled"});
});
