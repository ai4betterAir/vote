import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id),root=new URL('../',import.meta.url);
const main=document.querySelector('main'),status=$('nativeCloudStatus'),button=$('nativeCloudSave'),reload=$('nativeCloudRefresh'),exportButton=$('nativeCloudExport');
const keys={items:'seedlin.personal.v1',projects:'kypy.todo.projects.v1'};
let db,owner=null,generation=0,revision=0,values=new Map(),dirty=false,busy=false,conflict=false,timer,started=false,dead=false,retries=0;
const notesMode=document.documentElement.dataset.nativeCloud==='notes';
const pendingKey=id=>'kypyn.pinboard.cloud-pending.v3.'+id;
const say=t=>{status.textContent=t;button.disabled=!owner||busy||!dirty||conflict;reload.disabled=!owner||busy;exportButton.disabled=!owner||!dirty;};
function clear(message,again=false){window.dispatchEvent(new Event('kypyn-pinboard-lock'));delete window.kypynPinboardCloudImages;delete window.kypynPinboardRecoveryOwner;generation++;owner=null;values.clear();dirty=false;busy=false;conflict=false;dead=true;clearTimeout(timer);main.hidden=true;main.inert=true;main.replaceChildren();for(const d of document.querySelectorAll('dialog')){if(d.open)d.close();d.replaceChildren();}const notices=$('notifications');if(notices)notices.replaceChildren();say(message);if(again)location.reload();}
function active(id,g){return !dead&&owner===id&&generation===g;}
async function check(id,g){const r=await db.auth.getUser();if(!active(id,g)||r.error||!isVerifiedMember(r.data?.user)||r.data.user.id!==id)throw Error('Account verification failed');}
function snapshot(){return {items:JSON.parse(values.get(keys.items)||'[]'),projects:JSON.parse(values.get(keys.projects)||'[]')};}
function persistPending(){
 if(!notesMode||!owner)return true;
 try{if(dirty)sessionStorage.setItem(pendingKey(owner),JSON.stringify({revision,payload:snapshot()}));else sessionStorage.removeItem(pendingKey(owner));return true;}catch{return false;}
}
function queue(){
 dirty=true;retries=0;clearTimeout(timer);const kept=persistPending();
 say(conflict?'Cloud version changed. Export your pending copy before reloading.':
  !navigator.onLine?'Offline — cloud sync pending. '+(kept&&notesMode?'Recovery copy in this tab.':'Keep this tab open.'):
  'Changes queued — not yet saved to cloud.'+(!kept?' Recovery storage unavailable.':''));
 if(!conflict&&navigator.onLine)timer=setTimeout(()=>void flush(),650);
}
function restorePending(remote){
 if(!notesMode)return false;
 let pending;
 try{pending=JSON.parse(sessionStorage.getItem(pendingKey(owner))||'null');}catch{return false;}
 if(!pending||!Number.isSafeInteger(pending.revision)||pending.revision<0||
   !Array.isArray(pending.payload?.items)||!Array.isArray(pending.payload?.projects)||
   new TextEncoder().encode(JSON.stringify(pending.payload)).length>1000000)return false;
 if(JSON.stringify(pending.payload)===JSON.stringify(remote.payload)){try{sessionStorage.removeItem(pendingKey(owner));}catch{}return false;}
 values.set(keys.items,JSON.stringify(pending.payload.items));values.set(keys.projects,JSON.stringify(pending.payload.projects));
 revision=pending.revision;dirty=true;conflict=remote.revision!==pending.revision;
 return true;
}
const store={getItem(k){if(dead)throw Error('Cloud locked');return values.get(k)??null;},setItem(k,v){if(!owner||dead)throw Error('Cloud locked');const value=String(v);if(values.get(k)===value)return;if(k!==keys.items&&k!==keys.projects){values.set(k,value);return;}const parsed=JSON.parse(value);if(!Array.isArray(parsed))throw Error('Invalid cloud data');const next=snapshot();next[k===keys.items?'items':'projects']=parsed;if(new TextEncoder().encode(JSON.stringify(next)).length>1000000)throw Error('Cloud data limit reached');values.set(k,value);queue();},removeItem(k){this.setItem(k,'[]');}};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
async function flush(){clearTimeout(timer);if(!owner||dead||conflict)return false;if(busy)return false;if(!dirty)return true;if(!navigator.onLine){say('Offline — changes remain pending. Reconnect to sync.');return false;}const id=owner,g=generation,payload=snapshot(),serialized=JSON.stringify(payload);busy=true;say('Saving changes to cloud…');try{await check(id,g);const r=await db.rpc('kypyn_native_save',{p_owner:id,p_revision:revision,p_payload:payload});if(!active(id,g))return false;if(r.error)throw Error('Save not confirmed');if(r.data===null){conflict=true;say('Cloud conflict: another device saved changes. Your pending copy is still available for export.');return false;}if(!Number.isSafeInteger(r.data)||r.data!==revision+1)throw Error('Invalid revision response');revision=r.data;dirty=JSON.stringify(snapshot())!==serialized;retries=0;const kept=persistPending();say(dirty?'More changes queued.'+(!kept?' Recovery storage unavailable.':''):'Saved to cloud · revision '+revision);return !dirty;}catch{if(active(id,g)){const kept=persistPending();say('Cloud save not confirmed. '+(kept&&notesMode?'Recovery copy in this tab.':'Keep this tab open.')+' Export or retry.');if(notesMode&&navigator.onLine&&retries<3){const delay=2000*2**retries++;timer=setTimeout(()=>void flush(),delay);}}return false;}finally{if(active(id,g)){busy=false;if(!conflict&&dirty&&JSON.stringify(snapshot())!==serialized){clearTimeout(timer);timer=setTimeout(()=>void flush(),650);}button.disabled=!dirty||conflict;reload.disabled=false;exportButton.disabled=!dirty;}}}
window.kypynNativeFlush=flush;
button.onclick=()=>void flush();
reload.onclick=()=>{if(busy)return;if(dirty&&!confirm('Discard pending changes and load the latest cloud version? Export your pending copy first if needed.'))return;dirty=false;persistPending();location.reload();};
exportButton.onclick=()=>{if(!owner||!dirty)return;if(!confirm('Download pending private notes and tasks as JSON to this device? Keep the file secure.'))return;const u=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='kypyn-pending-notes-tasks.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
function script(path){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(path,location.href).href;s.onload=resolve;s.onerror=reject;document.body.append(s);});}
async function start(){
 try{
 if(new URLSearchParams(location.search).has('demo')){location.replace(new URL('demo.html#home',root));return;}
 db=await getAuthClient();if(!db)throw Error('No client');
 db.auth.onAuthStateChange((event,session)=>{if(!started)return;if(!session||session.user?.id!==owner){clear('Account changed. Reloading private workspace.',true);}});
 const r=await db.auth.getUser();if(r.error||!isVerifiedMember(r.data?.user)){say('Sign in with a verified Kypyn account, then reload this page.');return;}
 owner=r.data.user.id;const g=++generation;started=true;
 const result=await db.rpc('kypyn_native_read',{p_owner:owner});if(!active(r.data.user.id,g))return;if(result.error)throw Error('Read failed');const m=result.data;
 if(!Number.isSafeInteger(m?.revision)||m.revision<0||!Array.isArray(m.payload?.items)||!Array.isArray(m.payload?.projects))throw Error('Invalid cloud data');
 revision=m.revision;values.set(keys.items,JSON.stringify(m.payload.items));values.set(keys.projects,JSON.stringify(m.payload.projects));
 const restored=restorePending(m);
 window.kypynNativeStorage=store;
 const id=owner;await check(id,g);
 if(notesMode){
  window.kypynPinboardRecoveryOwner=id;
  const bucket='kypyn-private-files',max=256*1024;
  const valid=name=>typeof name==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}--pinboard-image\.jpg$/.test(name);
  window.kypynPinboardCloudImages=Object.freeze({
   async upload(blob){
    if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<12||blob.size>max)throw Error('Invalid compressed image.');
    await check(id,g);const name=crypto.randomUUID()+'--pinboard-image.jpg';
    const r=await db.storage.from(bucket).upload(id+'/'+name,blob,{upsert:false,contentType:'image/jpeg',cacheControl:'0'});
    await check(id,g);if(r.error||r.data?.path!==id+'/'+name)throw Error('Upload not confirmed. Check Private Files before retrying.');return name;
   },
   async download(name){
    if(!valid(name))throw Error('Invalid private image reference.');await check(id,g);
    const r=await db.storage.from(bucket).download(id+'/'+name);await check(id,g);
    if(r.error||!(r.data instanceof Blob)||r.data.size<12||r.data.size>max)throw Error('Private image unavailable.');return r.data;
   }
  });
 }
 for(const path of notesMode?['store.js?v=20261216-pinboard3','images.js?v=20261216-pinboard3','recovery.js?v=20261216-pinboard3','notes.js?v=20261216-pinboard3','personal.js?v=20261216-pinboard3']:['tasks.js?v=native1']){if(!active(id,g))return;await script(path);}
 if(!active(id,g))return;main.hidden=false;main.inert=false;
 if(restored){
   say(conflict?'Cloud conflict: recovered pending copy differs from the current cloud revision. Export before reloading.':'Recovered pending cloud copy. Sync now or wait for reconnection.');
   if(!conflict&&navigator.onLine)timer=setTimeout(()=>void flush(),1000);
 }else say('Private cloud mode · revision '+revision+' · local records are not imported.');
 window.addEventListener('online',()=>{if(active(id,g)&&dirty&&!conflict){retries=0;void flush();}});
 window.addEventListener('offline',()=>{if(active(id,g)&&dirty&&!busy&&!conflict){clearTimeout(timer);say('Offline — cloud sync pending.');}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner){const id=owner,g=generation;check(id,g).catch(()=>{if(active(id,g))clear('Account verification failed. Reload after signing in.');});}});
 window.addEventListener('pagehide',e=>{if(e.persisted)clear('Private workspace locked.');});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 }catch{clear('Private cloud workspace unavailable. Reload to retry; local records were not changed.');}
}
await start();
