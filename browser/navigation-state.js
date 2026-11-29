const STORAGE_KEY="icare-navigation-state-v1";
export function readNavigationState(storage){
 try{const parsed=JSON.parse(storage?.getItem(STORAGE_KEY)||"{}");return{lastProjectId:typeof parsed.lastProjectId==="string"?parsed.lastProjectId:null,projects:parsed.projects&&typeof parsed.projects==="object"?parsed.projects:{}};}
 catch{return{lastProjectId:null,projects:{}};}
}
export function writeProjectNavigation(storage,state,projectId,position){
 if(!projectId||!storage)return state;
 const next={lastProjectId:projectId,projects:{...(state?.projects||{}),[projectId]:{...(state?.projects?.[projectId]||{}),...position}}};
 try{storage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{}
 return next;
}
export function projectNavigationPosition(state,projectId){return state?.projects?.[projectId]||null;}
