export type FanPublic={code:string;fanNumber:number;alias:string;since:string};
const KEY="tupratu-fan-local";
let volatile:FanPublic|null=null;
function readLocal():FanPublic|null{try{const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw) as FanPublic:volatile;}catch{return volatile;}}
function writeLocal(card:FanPublic){volatile=card;try{localStorage.setItem(KEY,JSON.stringify(card));}catch{/* same-session access remains */}}
export async function registerFan(input:{alias:string;rulesVersion?:string;referredBy?:string|null}):Promise<FanPublic>{
 const alias=input.alias.trim();if(alias.length<2||alias.length>20)throw new Error("NOME_INVALIDO");
 const existing=readLocal();if(existing&&existing.alias===alias)return existing;
 const bytes=crypto.getRandomValues(new Uint8Array(6)),alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
 const card:FanPublic={code:Array.from(bytes,v=>alphabet[v%alphabet.length]).join(""),fanNumber:0,alias,since:new Date().toISOString()};
 writeLocal(card);return card;
}
export async function fanPublic(code:string):Promise<FanPublic|null>{const card=readLocal();return card?.code===code.trim().toUpperCase()?card:null;}
export function getStoredFanCode():string|null{return readLocal()?.code??null;}
export function storeFanCode(code:string):void{if(code===readLocal()?.code)return;}
