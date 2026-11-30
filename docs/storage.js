import {validateVersion,needsReview} from './model.js';

let opening;
function openDB() {
  if (!opening) opening=new Promise((resolve,reject)=>{
    const req=indexedDB.open('classframe-school',1);
    req.onupgradeneeded=()=>{for(const name of ['versions','meta','drafts']) req.result.createObjectStore(name)};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  return opening;
}
async function transaction(stores,mode,run) {
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode);
    let value,error;
    tx.oncomplete=()=>resolve(value);
    tx.onabort=()=>reject(error||tx.error||Error('Storage write cancelled.'));
    try {run(name=>tx.objectStore(name),v=>{value=v},e=>{error=e;tx.abort()})}
    catch(e){error=e;tx.abort()}
  });
}
export const read=(name,key)=>transaction([name],'readonly',(s,done)=>{const r=s(name).get(key);r.onsuccess=()=>done(r.result)});
export const count=name=>transaction([name],'readonly',(s,done)=>{const r=s(name).count();r.onsuccess=()=>done(r.result)});
export const list=(name)=>transaction([name],'readonly',(s,done)=>{const r=s(name).getAll();r.onsuccess=()=>done(r.result)});
export function photoURL(value) {
  if (/^school-photo-[0-4]$/.test(value)) return './photos/'+value.slice(-1)+'.jpg';
  if (typeof value==='string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  return '';
}
export const fileData=file=>new Promise((resolve,reject)=>{
  const r=new FileReader();r.onerror=()=>reject(Error('Could not read the image.'));r.onload=()=>resolve(String(r.result));r.readAsDataURL(file);
});
export function putDraft(draft) {
  return transaction(['drafts'],'readwrite',(s,done,abort)=>{
    const req=s('drafts').get(draft.key);
    req.onsuccess=()=>{
      if((req.result?.sequence||0)!==draft.sequence){abort(Error('This draft changed in another tab. Reopen it.'));return}
      const next={...draft,sequence:draft.sequence+1};
      s('drafts').put(next,draft.key);done(next.sequence);
    };
  });
}
export const dropDraft=key=>transaction(['drafts'],'readwrite',s=>s('drafts').delete(key));
export async function commit(v, {base=null,draft=null,activate=true}={}) {
  validateVersion(v);
  if (!photoURL(v.teacherSource) || !v.days.every((_,i)=>photoURL(v.photos?.[i]))) throw Error('One or more source photos are missing or invalid.');
  const next={...v,modified:new Date().toISOString(),revision:(base||0)+1,
    verification:v.days.some(d=>d.cells.some(c=>needsReview(v,c)))?'review':'verified'};
  await transaction(['versions','meta','drafts'],'readwrite',(s,done,abort)=>{
    const req=s('versions').get(v.id);
    req.onsuccess=()=>{
      if ((req.result?.revision??null)!==base){abort(Error('This version changed or already exists. Reopen it before saving.'));return}
      const write=()=>{s('versions').put(next,next.id);if(activate)s('meta').put(next.id,'active');if(draft)s('drafts').delete(draft.key)};
      if(!draft){write();return}
      const d=s('drafts').get(draft.key);
      d.onsuccess=()=>{if(d.result?.sequence!==draft.sequence){abort(Error('This draft changed in another tab. Reopen it.'));return}write()};
    };
  });
  return next;
}
export async function switchVersion(id){
  await transaction(['versions','meta'],'readwrite',(s,done,abort)=>{
    const req=s('versions').get(id);
    req.onsuccess=()=>{if(!req.result){abort(Error('Version no longer exists.'));return}s('meta').put(id,'active')};
  });
}
export async function removeVersion(id) {
  await transaction(['versions','meta','drafts'],'readwrite',s=>{
    s('versions').delete(id);
    const drafts=s('drafts').getAll();
    drafts.onsuccess=()=>drafts.result.filter(d=>d.version.id===id).forEach(d=>s('drafts').delete(d.key));
    const req=s('meta').get('active');
    req.onsuccess=()=>{if(req.result===id){const keys=s('versions').getAllKeys();keys.onsuccess=()=>s('meta').put(keys.result[0]||null,'active')}};
  });
}
export async function exportVersion(v) {
  const version=structuredClone(v), cache=new Map();
  async function embed(value) {
    if (!cache.has(value)) {
      const path=photoURL(value);if(!path)throw Error('Source photo is missing.');
      if(path.startsWith('data:'))return value;
      const response=await fetch(path);if(!response.ok)throw Error('Source photo unavailable.');
      cache.set(value,await fileData(await response.blob()));
    }
    return cache.get(value);
  }
  version.teacherSource=await embed(v.teacherSource);
  for(const key of Object.keys(version.photos))version.photos[key]=await embed(version.photos[key]);
  return JSON.stringify({format:'classframe-backup',version});
}
