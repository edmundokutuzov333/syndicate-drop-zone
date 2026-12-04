import { test, expect } from "@playwright/test";
import { ARTIST_PROFILES } from "../../src/lib/artist-profiles";
const artists=ARTIST_PROFILES.map((a,i)=>({id:"fixture-"+i,slug:a.slug,code:a.code,name:a.name,photo_url:a.img,status:"published",position:i+1}));
test.describe("TuPraTu editorial responsive preview",()=>{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:768,height:1024}]){
  test("homepage and fan card at "+viewport.width,async({page},testInfo)=>{
   test.setTimeout(90000);await page.setViewportSize(viewport);
   await page.route("**/rest/v1/**",async route=>{
    const path=new URL(route.request().url()).pathname;
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(path.endsWith("/bigonze_artists")?artists:path.endsWith("/member_count")?0:[])});
   });
   await page.addInitScript(()=>sessionStorage.setItem("sdt-open","1"));
   await page.goto("/",{waitUntil:"domcontentloaded"});
   await expect(page.locator("html")).toHaveAttribute("data-edition","tupratu");
   await expect(page.locator(".tpt-hero")).toBeVisible();
   await expect(page.locator(".tpt-hero h1")).toContainText("do trap.");
   await expect(page.locator(".tpt-hero .tpt-lockup img").first()).toHaveJSProperty("complete",true);
   expect(await page.locator(".tpt-hero .tpt-lockup img").first().evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
   await page.screenshot({path:testInfo.outputPath("home.png"),animations:"disabled"});
   await page.goto("/filiar",{waitUntil:"domcontentloaded"});
   await expect(page.locator(".tpt-fan-heading")).toBeVisible();
   await expect(page.locator(".tpt-fan-heading")).toContainText("A tua prévia.");
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
   await page.screenshot({path:testInfo.outputPath("fan.png"),animations:"disabled"});
  });
 }
});
