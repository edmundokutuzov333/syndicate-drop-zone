export type FanPublic={code:string;fanNumber:number;alias:string;since:string};
const KEY="tupratu-fan-local",DEVICE_KEY="tupratu-fan-device-v2";
let volatile:FanPublic|null=null,device:string|undefined;
function readLocal():FanPublic|null{try{const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw) as FanPublic:volatile;}catch{return volatile;}}
function writeLocal(card:FanPublic){volatile=card;try{localStorage.setItem(KEY,JSON.stringify(card));}catch{/* same-session access remains */}}
function deviceId():string{
 if(device)return device;
 try{const stored=localStorage.getItem(DEVICE_KEY);if(stored&&/^[0-9a-f-]{36}$/i.test(stored))return device=stored;}catch{/* session only */}
 device=crypto.randomUUID();try{localStorage.setItem(DEVICE_KEY,device);}catch{/* session only */}return device;
}
export async function registerFan(input:{alias:string;rulesVersion?:string;referredBy?:string|null}):Promise<FanPublic>{
 const alias=input.alias.trim();if(alias.length<2||alias.length>20)throw Error("Nome: 2 a 20 caracteres.");
 const existing=readLocal();
 if(existing&&/^[1-9]\d{6}$/.test(existing.code)){const card={...existing,alias};writeLocal(card);return card;}
 const response=await fetch("/api/fan-video",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"fan-code",deviceId:deviceId()}),signal:AbortSignal.timeout(12000)});
 const payload=await response.json().catch(()=>null);
 if(!response.ok||typeof payload?.code!=="string"||!/^[1-9]\d{6}$/.test(payload.code))throw Error(payload?.error||"Não foi possível atribuir o código de fã. Tenta novamente.");
 const card:FanPublic={code:payload.code,fanNumber:Number(payload.code),alias,since:existing?.since??new Date().toISOString()};
 writeLocal(card);return card;
}
export async function fanPublic(code:string):Promise<FanPublic|null>{const card=readLocal();return card?.code===code.trim().toUpperCase()?card:null;}
export function getStoredFanCode():string|null{return readLocal()?.code??null;}
export function storeFanCode(_code:string):void{}
