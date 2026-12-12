import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
import {dateKey} from './surma-dashboard-data.js';
import {calendarEntries,monthDays} from './surma-calendar-data.js';
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL((location.pathname.endsWith('/calendar.html')?'demo.html#calendar':'demo.html#profile'),location.href).href);}else{
const db=await getAuthClient();


const $=id=>document.getElementById(id),mode=document.body.dataset.hub;
let user=null,epoch=0,revealed=false,focus=new Date(),selected=dateKey(focus),busy=false;
const prefKey='surma.calendar.preferences.v1';
function preferences(){try{const p=JSON.parse(localStorage.getItem(prefKey)||'{}');return {monday:p.monday!==false,completed:p.completed===true};}catch{return {monday:true,completed:false};}}
function status(t,error=false){$('hubStatus').textContent=t;$('hubStatus').dataset.error=String(error);}
function node(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;}
function clear(){revealed=false;if(mode==='calendar'){$('calendarView').hidden=true;$('calendarGrid').replaceChildren();$('dayEntries').replaceChildren();$('reveal').hidden=false;$('hide').hidden=true;}if(mode==='profile'){$('profileName').value='';$('profileEmail').textContent='';$('profileAvatar').textContent='';$('emailStatus').textContent='';}}
function lock(t){user=null;clear();$('hubContent').hidden=true;const preview=mode==='calendar'&&t==='Sign in to access this page.';$('signInGate').hidden=preview;status(preview?'':t,!preview);}
async function verify(){const id=++epoch;try{const {data,error}=await db.auth.getUser();if(id!==epoch)return;if(error||!isVerifiedMember(data.user)){lock('Sign in to access this page.');return;}if(user?.id!==data.user.id)clear();user=data.user;$('signInGate').hidden=true;$('hubContent').hidden=false;if(mode==='profile'){const n=String(user.user_metadata?.full_name||'');$('profileName').value=n;$('profileEmail').textContent=user.email||'No email available';$('emailStatus').textContent=user.email_confirmed_at?'Email confirmed':'Email confirmation pending';$('profileAvatar').textContent=(n||user.email||'S').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();}if(mode==='settings'){$('monday').checked=preferences().monday;$('completed').checked=preferences().completed;$('zone').textContent=Intl.DateTimeFormat().resolvedOptions().timeZone;$('providers').textContent=(user.identities||[]).map(x=>x.provider).join(', ')||'Not available';}status('');}catch{if(id===epoch)lock('Account verification unavailable. Please retry.');}}
function read(key,fallback){const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}
function renderCalendar(){if(!user||!revealed)return;try{
 const tasks=read('seedlin.personal.v1',[]),meetings=read('surma.meetings.v1',[]),eventData=read('eventmate-dashboard-v1',{events:[]}),events=eventData.events;
 if(![tasks,meetings,events].every(Array.isArray))throw Error('Invalid browser data');
 const prefs=preferences(),filter=$('calendarFilter').value,entries=d=>calendarEntries(tasks,meetings,events,d,prefs.completed).filter(e=>filter==='All'||e.kind===filter);
 $('monthTitle').textContent=focus.toLocaleDateString('en-AU',{month:'long',year:'numeric'});const grid=$('calendarGrid');grid.replaceChildren();const days=prefs.monday?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];for(const d of days)grid.append(node('div',d,'hub-weekday'));
 for(const d of monthDays(focus,prefs.monday)){const key=dateKey(d),items=entries(d),b=node('button','','hub-day');b.type='button';b.classList.toggle('outside',d.getMonth()!==focus.getMonth());b.classList.toggle('today',key===dateKey(new Date()));b.setAttribute('aria-pressed',String(key===selected));b.setAttribute('aria-label',key+', '+items.length+' entries');b.append(node('span',d.getDate(),'hub-num'));for(const e of items.slice(0,3)){const line=node('span',(e.time?e.time+' ':'')+e.title,'hub-entry'+(e.done?' done':''));line.dataset.kind=e.kind;b.append(line);}if(items.length>3)b.append(node('small','+'+(items.length-3)+' more'));b.onclick=()=>{selected=key;focus=d;renderCalendar();};grid.append(b);}
 const d=new Date(selected+'T12:00:00');$('dayTitle').textContent=d.toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long'});const list=$('dayEntries');list.replaceChildren();const items=entries(d);if(!items.length)list.append(node('li','No matching entries.','dash-muted'));for(const e of items){const li=node('li',''),copy=node('div',''),link=node('a','Open →');copy.append(node('strong',e.title),node('small',e.kind+' · '+(e.time||'No set time')+(e.done?' · Completed':'')));link.href=e.url;li.append(copy,link);list.append(li);}status('Calendar reflects this browser only. Time zone: '+Intl.DateTimeFormat().resolvedOptions().timeZone);
 }catch{$('calendarGrid').replaceChildren();$('dayEntries').replaceChildren();status('Saved data could not be read. No data was changed.',true);}}
if(mode==='calendar'){
 $('reveal').onclick=()=>{if(!user)return;revealed=true;$('calendarView').hidden=false;$('reveal').hidden=true;$('hide').hidden=false;renderCalendar();};$('hide').onclick=()=>{clear();status('Local calendar hidden.');};
 for(const [id,delta] of [['previous',-1],['next',1]])$(id).onclick=()=>{focus=new Date(focus.getFullYear(),focus.getMonth()+delta,1,12);selected=dateKey(focus);renderCalendar();};
 $('today').onclick=()=>{focus=new Date();selected=dateKey(focus);renderCalendar();};$('calendarFilter').onchange=renderCalendar;window.addEventListener('storage',()=>renderCalendar());
}
if(mode==='profile')$('profileForm').onsubmit=async e=>{e.preventDefault();if(!user||busy)return;const name=$('profileName').value.trim();if(!name||name.length>120){status('Enter a valid display name.',true);return;}const owner=user.id;busy=true;$('saveProfile').disabled=true;try{const {data,error}=await db.auth.getUser();if(error||data.user?.id!==owner||user?.id!==owner)throw Error('Account changed. Sign in again.');const r=await db.auth.updateUser({data:{full_name:name}});if(r.error)throw r.error;if(user?.id===owner){user=r.data.user;await verify();status('Display name saved to your account.');}}catch(e){status(e.message||'Unable to save.',true);}finally{busy=false;$('saveProfile').disabled=false;}};
if(mode==='settings')$('prefsForm').onsubmit=e=>{e.preventDefault();if(!user)return;try{localStorage.setItem(prefKey,JSON.stringify({monday:$('monday').checked,completed:$('completed').checked}));status('Calendar preferences saved on this browser.');}catch{status('Browser storage unavailable.',true);}};
$('retry').onclick=verify;
db.auth.onAuthStateChange((event,session)=>{if(!session){++epoch;lock('Sign in to access this page.');}else if(event==='SIGNED_IN'||event==='USER_UPDATED'||event==='TOKEN_REFRESHED'){if(user?.id!==session.user?.id){++epoch;lock('Verifying account…');}if(!busy)setTimeout(verify,0);}});
window.addEventListener('focus',async()=>{await verify();if(mode==='calendar')renderCalendar();});
window.addEventListener('pageshow',e=>{if(e.persisted){++epoch;lock('Verifying account…');verify();}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify();});
verify();

}
