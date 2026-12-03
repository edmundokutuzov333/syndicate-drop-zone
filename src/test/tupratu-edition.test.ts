import {describe,it,expect} from "vitest";
import {EDITION,rejectSharedWrite} from "@/lib/edition";
import {ARTISTS} from "@/lib/artists";
import {readFileSync} from "node:fs";
describe("TuPraTu branch",()=>{it("uses independent brand and retains 17 artists",()=>{expect(EDITION.id).toBe("tupratu");expect(ARTISTS).toHaveLength(17);expect(readFileSync("public/brand/tupratu.svg","utf8")).toContain("Tu Pra Tu Podcast");});it("rejects production writes",()=>expect(()=>rejectSharedWrite()).toThrow("BigOnze"));});
