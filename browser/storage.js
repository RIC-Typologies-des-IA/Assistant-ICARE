export const STORAGE_SCHEMA=Object.freeze({
 name:"icare-browser",
 version:1,
 stores:Object.freeze({
  projects:Object.freeze({keyPath:"id",indexes:Object.freeze({})}),
  turns:Object.freeze({keyPath:"id",indexes:Object.freeze({projectId:"projectId"})}),
  settings:Object.freeze({keyPath:"id",indexes:Object.freeze({})})
 })
});
const NAME=STORAGE_SCHEMA.name,VERSION=STORAGE_SCHEMA.version;
export function openDatabase(){return new Promise((resolve,reject)=>{const r=indexedDB.open(NAME,VERSION);r.onupgradeneeded=()=>{const d=r.result;for(const [name,spec] of Object.entries(STORAGE_SCHEMA.stores)){if(!d.objectStoreNames.contains(name)){const store=d.createObjectStore(name,{keyPath:spec.keyPath});for(const [indexName,keyPath] of Object.entries(spec.indexes))store.createIndex(indexName,keyPath);}}};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function run(db,store,mode,fn){return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode),r=fn(tx.objectStore(store));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.onabort=()=>reject(tx.error);});}
export const get=(db,s,k)=>run(db,s,"readonly",o=>o.get(k));
export const getAll=(db,s)=>run(db,s,"readonly",o=>o.getAll());
export const put=(db,s,v)=>run(db,s,"readwrite",o=>o.put(v));

export function deleteProjectData(db,projectId){return new Promise((resolve,reject)=>{const tx=db.transaction(["projects","turns","settings"],"readwrite");tx.objectStore("projects").delete(projectId);const turns=tx.objectStore("turns"),index=turns.index("projectId"),request=index.openKeyCursor(IDBKeyRange.only(projectId));request.onsuccess=()=>{const cursor=request.result;if(cursor){turns.delete(cursor.primaryKey);cursor.continue();}};tx.objectStore("settings").delete("workspace:"+projectId);tx.objectStore("settings").delete("experiments:"+projectId);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error("Suppression interrompue."));tx.onerror=()=>reject(tx.error||new Error("Échec de suppression."));});}
