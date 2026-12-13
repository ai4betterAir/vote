import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
import {occursOn} from './kypyn-meeting-dates.mjs';
const $=id=>document.getElementById(id),node=(tag,t='')=>{const n=document.createElement(tag);n.textContent=t;return n;};
const categories=['tasks','meetings','messages','invitations','deadlines','reminders'];
let db,owner=null,epoch=0,busy=false,editing=null,model=null;
const active=(id,g)=>owner===id&&epoch===g,say=t=>$('notifyStatus').textContent=t;
const dayKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function reset(){editing=null;$('reminderForm').reset();$('reminderDate').value=dayKey(new Date());$('reminderTime').value='09:00';$('reminderSave').textContent='Create reminder';}
function clear(){epoch++;owner=null;busy=false;model=null;reset();$('notifyContent').hidden=true;$('notifyList').replaceChildren();$('reminderList').replaceChildren();for(const k of categories)$('pref-'+k).checked=false;say('Sign in with a verified account.');}
function controls(){for(const e of $('notifyContent').querySelectorAll('button,input,select'))e.disabled=busy;}
async function check(id,g){const a=await db.auth.getUser();if(!active(id,g)||a.error||!isVerifiedMember(a.data?.user)||a.data.user.id!==id)throw Error('Account changed');}
async function rpc(action,args,id,g){await check(id,g);const r=await db.rpc('kypyn_notification_manage',{p_owner:id,p_action:action,...args});if(!active(id,g)||r.error)throw Error('Request not confirmed');return r.data;}
function btn(t,fn){const b=node('button',t);b.type='button';b.onclick=fn;return b;}
function row(list,title,detail,href,actions=[]){const li=node('li'),copy=node('div');copy.append(node('strong',title),node('small',detail));li.append(copy);if(href){const a=node('a','Open');a.href=href;li.append(a);}li.append(...actions);$(list).append(li);}
function renderSettings(m){if(!m?.settings||!categories.every(k=>typeof m.settings[k]==='boolean')||!Array.isArray(m.reminders))throw Error('Invalid settings');model=m;for(const k of categories)$('pref-'+k).checked=m.settings[k];$('reminderList').replaceChildren();
for(const r of m.reminders)row('reminderList',r.title,r.start_date+' · '+r.clock_time.slice(0,5)+' · '+r.repeat+(r.until_date?' until '+r.until_date:''),null,[btn('Edit',()=>{editing=r;$('reminderTitle').value=r.title;$('reminderDate').value=r.start_date;$('reminderTime').value=r.clock_time.slice(0,5);$('reminderRepeat').value=r.repeat;$('reminderUntil').value=r.until_date||'';$('reminderSave').textContent='Save changes';$('reminderTitle').focus();}),btn('Delete',()=>{if(!confirm('Delete this personal reminder?'))return;mutate('delete',{p_id:r.id,p_revision:r.revision});})]);
if(!m.reminders.length)$('reminderList').append(node('li','No personal reminders.'));}
async function load(id,g){const m=await rpc('read',{},id,g);if(!active(id,g))return;renderSettings(m);$('notifyList').replaceChildren();const today=dayKey(new Date()),end=new Date();end.setDate(end.getDate()+7);const through=dayKey(end),p=m.settings;
const queries=[
p.tasks?db.rpc('kypyn_native_read',{p_owner:id}):null,
p.meetings?db.from('surma_private_items').select('id,user_id,title,kind,details').eq('user_id',id).eq('kind','meeting').order('id').limit(1000):null,
p.messages?db.rpc('kypyn_direct_chat',{p_action:'unread'}):null,
p.invitations?db.rpc('kypyn_collaboration',{p_action:'inbox'}):null,
p.deadlines?db.from('kypyn_team_records').select('id,kind,title,due_date,status').gte('due_date',today).lte('due_date',through).order('due_date').limit(100):null];
const results=await Promise.allSettled(queries);if(!active(id,g))return;await check(id,g);if(!active(id,g))return;
let failed=0;const data=i=>{const x=results[i];if(x.status==='rejected'||x.value?.error){failed++;return null;}return x.value?.data??null;};
const native=data(0),meet=data(1),messages=data(2),invites=data(3),deadlines=data(4);
if(p.tasks&&Array.isArray(native?.payload?.items)){for(const x of native.payload.items.filter(x=>x.task===true&&!x.done&&typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date<=through).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,100))row('notifyList',x.title||x.text||'Untitled task',(x.date<today?'Overdue task':'Task due')+' · '+x.date+' '+(x.time||''),'components/my-to-do/cloud.html');}
if(p.meetings&&Array.isArray(meet)&&meet.every(x=>x.user_id===id)){for(let i=0;i<=7;i++){const d=new Date();d.setDate(d.getDate()+i);const day=dayKey(d);for(const x of meet.filter(x=>occursOn(x.details,day)).slice(0,100))row('notifyList',x.title,'Meeting · '+day+' '+(x.details.time||''),'calendar.html');}}
if(p.messages&&Number.isSafeInteger(messages?.unread)&&messages.unread>0)row('notifyList',messages.unread+' unread private messages','Read acknowledgements are optional','direct-chat.html');
if(p.invitations&&Array.isArray(invites))for(const x of invites)row('notifyList',x.workspace_name,'Pending workspace invitation','collaboration.html');
if(p.deadlines&&Array.isArray(deadlines))for(const x of deadlines.filter(x=>!['completed','archived'].includes(x.status)&&['project','event','task'].includes(x.kind)))row('notifyList',x.title,'Shared '+x.kind+' · '+x.due_date,'team-cloud.html?view='+x.kind);
if(p.reminders)for(let i=0;i<=7;i++){const d=new Date();d.setDate(d.getDate()+i);const day=dayKey(d);for(const x of m.reminders.filter(x=>occursOn({date:x.start_date,repeat:x.repeat,until:x.until_date},day)))row('notifyList',x.title,'Personal reminder · '+day+' '+x.clock_time.slice(0,5),null);}
if(!$('notifyList').children.length)$('notifyList').append(node('li','No matching alerts in enabled categories.'));$('notifyContent').hidden=false;say(failed?'Some sources could not be checked; displayed alerts may be incomplete.':'Alerts checked · today and next seven days, plus overdue private tasks.');}
async function work(fn){if(!owner||busy)return;const id=owner,g=epoch;busy=true;controls();try{await fn(id,g);}catch{if(active(id,g)){clear();say('Access or operation could not be confirmed. Check access before retrying.');}}finally{if(active(id,g)){busy=false;controls();}}}
function mutate(action,args){work(async(id,g)=>{const x=await rpc(action,args,id,g);if(x?.ok!==true){say('Reminder changed elsewhere. Refresh before retrying.');return;}reset();await load(id,g);if(active(id,g))say('Change saved.');});}
$('prefsForm').onsubmit=e=>{e.preventDefault();const settings=Object.fromEntries(categories.map(k=>[k,$('pref-'+k).checked]));mutate('preferences',{p_settings:settings});};
$('reminderForm').onsubmit=e=>{e.preventDefault();const args={p_title:$('reminderTitle').value.trim(),p_date:$('reminderDate').value,p_time:$('reminderTime').value,p_repeat:$('reminderRepeat').value,p_until:$('reminderUntil').value||null};if(!args.p_title||!args.p_date||!args.p_time||args.p_until&&args.p_until<args.p_date){say('Enter valid reminder details and end date.');return;}if(editing)Object.assign(args,{p_id:editing.id,p_revision:editing.revision});mutate(editing?'update':'create',args);};
$('reminderCancel').onclick=reset;$('notifyRefresh').onclick=()=>work(load);
async function verify(){clear();const g=epoch;try{const a=await db.auth.getUser();if(g!==epoch||a.error||!isVerifiedMember(a.data?.user))return;owner=a.data.user.id;await work(load);}catch{if(g===epoch)clear();}}
$('notifyRetry').onclick=()=>void verify();
if(new URLSearchParams(location.search).has('demo'))location.replace('demo.html#home');else try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session)clear();else if(event==='SIGNED_IN'&&session.user?.id!==owner){clear();setTimeout(verify,0);}});window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)verify();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner&&!busy&&!editing&&!$('reminderTitle').value)work(load);});await verify();}}catch{clear();}
