import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
if(!new URLSearchParams(location.search).has('demo')&&document.getElementById('nativeAgenda')){
 const $=id=>document.getElementById(id),panel=$('nativeAgenda'),list=$('nativeAgendaList'),status=$('nativeAgendaStatus'),date=$('nativeAgendaDate'),refresh=$('nativeAgendaRefresh');
 let db,owner=null,generation=0;
 function clear(){generation++;owner=null;panel.hidden=true;list.replaceChildren();status.textContent='';refresh.disabled=true;}
 const active=(id,g)=>owner===id&&generation===g;
 const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 date.value=dateKey(new Date());
 async function load(){const id=owner,g=++generation;if(!id)return;list.replaceChildren();status.textContent='Checking your private cloud schedule…';refresh.disabled=true;
 try{const auth=await db.auth.getUser();if(!active(id,g))return;if(auth.error||!isVerifiedMember(auth.data?.user)||auth.data.user.id!==id){clear();return;}const chosen=date.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(chosen))throw Error('Invalid date');
 const [native,meet]=await Promise.all([db.rpc('kypyn_native_read',{p_owner:id}),db.from('surma_private_items').select('user_id,title,kind,details').eq('user_id',id).eq('kind','meeting').eq('details->>date',chosen).limit(100)]);
 if(!active(id,g))return;if(native.error||meet.error||!Array.isArray(native.data?.payload?.items)||!Array.isArray(meet.data)||meet.data.some(x=>x.user_id!==id))throw Error('Cloud data unavailable');
 const tasks=native.data.payload.items.filter(x=>x.task===true&&x.date===chosen&&!x.done).map(x=>({label:'Task',title:String(x.title||x.text||'Untitled task'),time:String(x.time||'')}));
 const meetings=meet.data.filter(x=>x.kind==='meeting'&&x.details?.date===chosen).map(x=>({label:'Meeting',title:String(x.title||'Untitled meeting'),time:String(x.details.time||'')}));
 for(const row of [...tasks,...meetings].sort((a,b)=>a.time.localeCompare(b.time)||a.title.localeCompare(b.title))){const li=document.createElement('li'),copy=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small');name.textContent=row.title;detail.textContent=row.label+' · '+(row.time||'Time not set');copy.append(name,detail);li.append(copy);list.append(li);}
 if(!list.children.length){const li=document.createElement('li');li.textContent='No matching cloud tasks or meetings.';list.append(li);}
 status.textContent=tasks.length+' incomplete native cloud tasks · '+meetings.length+' cloud meeting records (up to 100). Recurrence is not expanded. Local entries are excluded.';
 }catch{if(active(id,g)){list.replaceChildren();status.textContent='Cloud schedule could not be loaded. Refresh to retry.';}}finally{if(active(id,g))refresh.disabled=false;}}
 async function verify(){clear();const g=generation;try{const r=await db.auth.getUser();if(g!==generation||r.error||!isVerifiedMember(r.data?.user))return;owner=r.data.user.id;panel.hidden=false;await load();}catch{if(g===generation)clear();}}
 refresh.onclick=load;date.onchange=load;
 try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session){clear();}else if(event==='SIGNED_IN'&&session.user?.id!==owner){clear();setTimeout(verify,0);}});window.addEventListener('pageshow',e=>{if(e.persisted)verify();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner)verify();});await verify();}}catch{clear();}
}
