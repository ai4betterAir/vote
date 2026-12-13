import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const label=document.getElementById('privateUnread');
if(label&&!new URLSearchParams(location.search).has('demo')){
 let db,epoch=0;
 function clear(){epoch++;label.hidden=true;label.textContent='';}
 async function refresh(){clear();const g=epoch;try{const a=await db.auth.getUser();if(g!==epoch||a.error||!isVerifiedMember(a.data?.user))return;const id=a.data.user.id;const r=await db.rpc('kypyn_direct_chat',{p_action:'unread'});if(g!==epoch||r.error||!Number.isSafeInteger(r.data?.unread))return;const again=await db.auth.getUser();if(g!==epoch||again.error||!isVerifiedMember(again.data?.user)||again.data.user.id!==id)return;if(r.data.unread>0){label.textContent='('+r.data.unread+' unread)';label.hidden=false;}}catch{if(g===epoch)clear();}}
 try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session){clear();}else if(event==='SIGNED_IN'){clear();setTimeout(refresh,0);}});window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();else clear();});await refresh();setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)refresh();},30000);}}catch{clear();}
}
