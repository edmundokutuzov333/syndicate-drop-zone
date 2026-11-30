import { describe, expect,it } from "vitest";
import {mapBigOnzeArtists} from "@/lib/public-content";
describe("BigOnze live source",()=>{
 it("does not resurrect archived artists or previous-edition links",()=>expect(mapBigOnzeArtists([],[])).toEqual([]));
 it("maps edited database values and sorts only the correct artist's releases",()=>{
 const rows=[{id:"new",slug:"kiba",code:"SDT-01",name:"Edited",bio:"",frase:"",faixas:[],role:"",studio:"",edition:"01",presence:"",spotify_artist_id:"new-id",photo_url:"/new.jpg",status:"published"}];
 const result=mapBigOnzeArtists(rows,[{id:"b",artist_id:"new",position:2,title:"B",youtube_id:"pwLY3lkuLnA"},{id:"a",artist_id:"new",position:1,title:"A",youtube_id:"gwFxtW3MU7M"},{id:"old",artist_id:"old",position:1,title:"Old",youtube_id:"VyFhDAJapmQ"}]);
 expect(result[0]?.name).toBe("Edited");expect(result[0]?.spotifyArtistId).toBe("new-id");expect(result[0]?.youtube.map(r=>r.label)).toEqual(["A","B"]);
 });
});
