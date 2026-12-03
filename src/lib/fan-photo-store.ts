// Keep the user's own card photo local; never attach it to a shared public code.
const STORE = "photos";
function openPhotos():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==="undefined") { reject(new Error("Local photo storage unavailable")); return; }
    const request=indexedDB.open("tupratu-fan-private",1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Local photo storage blocked"));
  });
}
export async function readOwnFanPhoto(code:string):Promise<Blob|null> {
  const db=await openPhotos();
  try { return await new Promise<Blob|null>((resolve,reject)=>{
    const request=db.transaction(STORE,"readonly").objectStore(STORE).get(code);
    request.onsuccess=()=>resolve(request.result instanceof Blob ? request.result : null);
    request.onerror=()=>reject(request.error);
  }); } finally { db.close(); }
}
export async function writeOwnFanPhoto(code:string,photo:Blob):Promise<void> {
  const db=await openPhotos();
  try { await new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction(STORE,"readwrite");
    transaction.oncomplete=()=>resolve();
    transaction.onerror=()=>reject(transaction.error);
    transaction.onabort=()=>reject(transaction.error);
    transaction.objectStore(STORE).put(photo,code);
  }); } finally { db.close(); }
}
export async function removeOwnFanPhoto(code:string):Promise<void> {
  const db=await openPhotos();
  try { await new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction(STORE,"readwrite");
    transaction.oncomplete=()=>resolve();
    transaction.onerror=()=>reject(transaction.error);
    transaction.onabort=()=>reject(transaction.error);
    transaction.objectStore(STORE).delete(code);
  }); } finally { db.close(); }
}
