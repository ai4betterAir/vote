import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id),root=new URL('../',import.meta.url);
const main=document.querySelector('main'),status=$('nativeCloudStatus'),button=$('nativeCloudSave'),reload=$('nativeCloudRefresh'),exportButton=$('nativeCloudExport');
const documentKey='surma.whiteboard.personal.boards.v2';
const pendingKey=id=>'kypyn.whiteboard.cloud-pending.v1.'+id;
let db,owner=null,generation=0,revision=0,values=new Map(),dirty=false,busy=false,conflict=false,timer,started=false,dead=false,retries=0,brokenPending=null;
const say=t=>{if(status.textContent!==t)status.textContent=t;button.disabled=!owner||busy||!dirty||conflict;reload.disabled=!owner||busy;exportButton.disabled=!owner||(!dirty&&brokenPending===null);};
function clear(message,again=false){window.dispatchEvent(new Event('kypyn-whiteboard-lock'));generation++;owner=null;values.clear();dirty=false;busy=false;conflict=false;brokenPending=null;dead=true;clearTimeout(timer);main.hidden=true;main.inert=true;main.replaceChildren();$('toast')?.replaceChildren();for(const d of document.querySelectorAll('dialog')){if(d.open)d.close();d.replaceChildren();}const notices=$('notifications');if(notices)notices.replaceChildren();say(message);if(again)location.reload();}
function active(id,g){return !dead&&owner===id&&generation===g;}
async function check(id,g){const r=await db.auth.getUser();if(!active(id,g)||r.error||!isVerifiedMember(r.data?.user)||r.data.user.id!==id)throw Error('Account verification failed');}
function snapshot(){return JSON.parse(values.get(documentKey)||'null');}
function persistPending(){
 if(!owner||brokenPending!==null)return false;
 try{if(dirty)sessionStorage.setItem(pendingKey(owner),JSON.stringify({revision,payload:snapshot()}));else sessionStorage.removeItem(pendingKey(owner));return true;}catch{return false;}
}
function restorePending(remote){
 let raw;
 try{raw=sessionStorage.getItem(pendingKey(owner));}catch{return false;}
 if(raw===null)return false;
 let p;
 try{p=JSON.parse(raw);}catch{brokenPending=raw;conflict=true;return false;}
 if(!p||!Number.isSafeInteger(p.revision)||p.revision<0||!Array.isArray(p.payload?.boards)||!p.payload.boards.length||raw.length>6000000){
  brokenPending=raw;conflict=true;return false;
 }
 if(JSON.stringify(p.payload)===JSON.stringify(remote.payload)){try{sessionStorage.removeItem(pendingKey(owner));}catch{}return false;}
 values.set(documentKey,JSON.stringify(p.payload));revision=p.revision;dirty=true;conflict=remote.revision!==p.revision;return true;
}
function queue(){
 dirty=true;retries=0;clearTimeout(timer);const kept=persistPending();
 say(brokenPending!==null?'Unrecognised recovery data remains protected. Export it before clearing or reloading.':
 conflict?'Cloud version changed. Export your pending copy before reloading.':
 !navigator.onLine?'Offline — cloud sync pending. '+(kept?'Recovery copy in this tab.':'Keep this tab open; recovery storage unavailable.'):
 'Changes queued — not yet saved to cloud.'+(!kept?' Recovery storage unavailable.':''));
 if(!conflict&&navigator.onLine)timer=setTimeout(()=>void flush(),650);
}
const store={getItem(k){if(dead)throw Error('Cloud locked');return values.get(k)??null;},setItem(k,v){if(!owner||dead)throw Error('Cloud locked');const value=String(v);if(values.get(k)===value)return;if(k==='surma.whiteboard.personal')return;if(k!==documentKey)throw Error('Unexpected storage key');const parsed=JSON.parse(value);if(!parsed||!Array.isArray(parsed.boards))throw Error('Invalid board data');values.set(k,value);queue();},removeItem(){throw Error('Unsupported');}};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
async function flush(){clearTimeout(timer);if(!owner||dead||conflict)return false;if(busy)return false;if(!dirty)return true;if(!navigator.onLine){say('Offline — cloud sync pending. Reconnect to retry.');return false;}const id=owner,g=generation,payload=snapshot(),serialized=JSON.stringify(payload);if(new TextEncoder().encode(serialized).length>2000000){say('Board workspace exceeds the cloud limit. Export a copy and reduce its size before syncing.');return false;}busy=true;say('Saving changes to cloud…');try{await check(id,g);const r=await db.rpc('kypyn_boards_save',{p_owner:id,p_revision:revision,p_payload:payload});if(!active(id,g))return false;if(r.error)throw Error('Save not confirmed');if(r.data===null){conflict=true;say('Cloud conflict: another device saved changes. Your pending copy is still available for export.');return false;}if(!Number.isSafeInteger(r.data)||r.data!==revision+1)throw Error('Invalid revision response');revision=r.data;dirty=JSON.stringify(snapshot())!==serialized;retries=0;const kept=persistPending();say(dirty?'More changes queued.'+(!kept?' Recovery storage unavailable.':''):'Saved to cloud · revision '+revision);return !dirty;}catch{if(active(id,g)){const kept=persistPending();say('Cloud save not confirmed. '+(kept?'Recovery copy in this tab.':'Keep this tab open; recovery storage unavailable.')+' Export it or retry.');if(navigator.onLine&&retries<3){const delay=2000*2**retries++;timer=setTimeout(()=>void flush(),delay);}}return false;}finally{if(active(id,g)){busy=false;if(!conflict&&dirty&&JSON.stringify(snapshot())!==serialized){clearTimeout(timer);timer=setTimeout(()=>void flush(),650);}button.disabled=!dirty||conflict;reload.disabled=false;exportButton.disabled=!dirty&&brokenPending===null;}}}
window.kypynNativeFlush=flush;
button.onclick=()=>void flush();
reload.onclick=()=>{if(busy)return;if((dirty||brokenPending!==null)&&!confirm('Discard pending changes and load the latest cloud version? Export your pending copy first if needed.'))return;dirty=false;brokenPending=null;persistPending();location.reload();};
exportButton.onclick=()=>{if(!owner||(!dirty&&brokenPending===null))return;if(!confirm('Download pending private boards or recovery data to this device? Keep the file secure.'))return;const raw=brokenPending!==null?brokenPending:JSON.stringify(snapshot(),null,2);const u=URL.createObjectURL(new Blob([raw],{type:brokenPending!==null?'text/plain':'application/json'}));const a=document.createElement('a');a.href=u;a.download=brokenPending!==null?'kypyn-boards-original-recovery.txt':'kypyn-pending-boards.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
function script(path){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(path,location.href).href;s.onload=resolve;s.onerror=reject;document.body.append(s);});}
async function start(){
 try{
 if(new URLSearchParams(location.search).has('demo')){location.replace(new URL('demo.html#home',root));return;}
 db=await getAuthClient();if(!db)throw Error('No client');
 db.auth.onAuthStateChange((event,session)=>{if(!started)return;if(!session||session.user?.id!==owner){clear('Account changed. Reloading private workspace.',true);}});
 const r=await db.auth.getUser();if(r.error||!isVerifiedMember(r.data?.user)){say('Sign in with a verified Kypyn account, then reload this page.');return;}
 owner=r.data.user.id;const g=++generation;started=true;
 const result=await db.rpc('kypyn_boards_read',{p_owner:owner});if(!active(r.data.user.id,g))return;if(result.error)throw Error('Read failed');const m=result.data;
 if(!Number.isSafeInteger(m?.revision)||m.revision<0||(m.revision>0&&(!Array.isArray(m.payload?.boards)||!m.payload.boards.length)))throw Error('Invalid cloud data');
 revision=m.revision;if(m.revision>0)values.set(documentKey,JSON.stringify(m.payload));
 window.kypynNativeStorage=store;
 const id=owner;await check(id,g);
 const restored=restorePending(m);
 for(const path of ['board.js?v=20261216-wb31']){if(!active(id,g))return;await script(path);}
 if(!active(id,g))return;if(!window.kypynNativeBoardReady){if(restored){brokenPending=sessionStorage.getItem(pendingKey(id))||JSON.stringify({revision,payload:snapshot()});conflict=true;say('Recovered board data could not be opened safely. Export recovery data, then reload the cloud version.');return;}throw Error('Board failed to initialize');}main.hidden=false;main.inert=false;
 if(brokenPending!==null)say('Unrecognised session recovery data. Export it before reloading; cloud sync is blocked.');
 else if(restored){say(conflict?'Cloud conflict: recovered pending copy differs from the current cloud revision. Export before reloading.':'Recovered pending cloud copy. Sync now or wait for reconnection.');if(!conflict&&navigator.onLine)timer=setTimeout(()=>void flush(),1000);}
 else say('Private cloud mode · revision '+revision+' · local records are not imported.');
 window.addEventListener('online',()=>{if(active(id,g)&&dirty&&!conflict){retries=0;void flush();}});
 window.addEventListener('offline',()=>{if(active(id,g)&&dirty&&!busy&&!conflict){clearTimeout(timer);say('Offline — cloud sync pending.');}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner){const id=owner,g=generation;check(id,g).catch(()=>{if(active(id,g))clear('Account verification failed. Reload after signing in.');});}});
 window.addEventListener('pagehide',e=>{if(e.persisted)clear('Private workspace locked.');});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 }catch{clear('Private cloud workspace unavailable. Reload to retry; local records were not changed.');}
}
await start();
