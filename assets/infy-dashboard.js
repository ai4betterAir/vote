import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
import {summarize,dateKey} from './surma-dashboard-data.js';
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL("demo.html#home",location.href).href);}else{
const db=await getAuthClient();

const $=id=>document.getElementById(id);
let verifiedUser=null,showLocal=false,revision=0;
const readArray=key=>{const raw=localStorage.getItem(key);if(raw===null)return [];const data=JSON.parse(raw);if(!Array.isArray(data))throw Error('Invalid local data');return data;};
function clearLocal(){ $('progress').hidden=true;showLocal=false;$('localSummary').hidden=true;$('revealLocal').hidden=false;$('hideLocal').hidden=true;$('taskList').replaceChildren();$('meetingList').replaceChildren();for(const id of ['openCount','overdueCount','dueCount','meetingCount'])$(id).textContent='—';}
function state(text){$('dashStatus').classList.toggle('kypyn-loading',/^Checking|^Verifying/.test(text));$('dashStatus').textContent=text;$('dashStatus').hidden=!text;}
function item(list,title,subtitle,url,label){const li=document.createElement('li'),copy=document.createElement('div'),b=document.createElement('strong'),s=document.createElement('small'),a=document.createElement('a');b.textContent=title;s.textContent=subtitle;copy.append(b,s);a.href=url;a.textContent=label;li.append(copy,a);list.append(li);}
function empty(list,text){const li=document.createElement('li');li.textContent=text;li.className='dash-muted';list.append(li);}
function render(){if(!verifiedUser||!showLocal)return;try{const all=readArray('seedlin.personal.v1');
const start=new Date();start.setDate(start.getDate()-(start.getDay()+6)%7);
const finish=new Date(start);finish.setDate(start.getDate()+6);
const week=all.filter(t=>t?.task===true&&t.date>=dateKey(start)&&t.date<=dateKey(finish));
const count=week.filter(t=>t.done).length,percent=week.length?Math.round(100*count/week.length):0;
$('ring').style.setProperty('--p',percent+'%');$('ring').textContent=percent+'%';
$('bar').value=percent;$('total').textContent=week.length?count+' of '+week.length+' tasks due this week completed':'No tasks due this week';
$('progress').hidden=false;
const s=summarize(all,readArray('surma.meetings.v1'));$('openCount').textContent=s.open;$('overdueCount').textContent=s.overdue;$('dueCount').textContent=s.due;$('meetingCount').textContent=s.upcoming.length;const tasks=$('taskList'),meetings=$('meetingList');tasks.replaceChildren();meetings.replaceChildren();for(const t of s.taskList)item(tasks,t.title,(t.date||'No due date')+(t.time?' · '+t.time:'')+' · '+t.priority,'components/my-to-do/','Open tasks');for(const m of s.upcoming.slice(0,12))item(meetings,m.title,m.date+' · '+m.time+' · '+m.provider+(m.repeat&&m.repeat!=='None'?' · '+m.repeat:''),'components/connect/?tab=meet','Calendar');if(!s.taskList.length)empty(tasks,'No incomplete tasks saved on this browser. Open My To-Do to create or review tasks.');if(!s.upcoming.length)empty(meetings,'No upcoming meetings in the next seven days. Open Connect to schedule a meeting.');$('summaryStatus').textContent='Updated '+new Date().toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'})+' · '+Intl.DateTimeFormat().resolvedOptions().timeZone;}
catch{$('progress').hidden=true;for(const id of ['openCount','overdueCount','dueCount','meetingCount'])$(id).textContent='—';$('taskList').replaceChildren();$('meetingList').replaceChildren();$('summaryStatus').textContent='Local records could not be read. Reload in the same browser and check storage access. Do not clear browser data; this read attempt has not changed your records.';}}
function locked(message){verifiedUser=null;clearLocal();$('accountBox').hidden=true;$('quickActions').hidden=true;$('localControls').hidden=true;$('signInPrompt').hidden=false;$('greeting').textContent='mate';state(message);}
async function verify(){const request=++revision;state('Verifying your Kypyn account…');try{const {data,error}=await db.auth.getUser();if(request!==revision)return;if(error||!isVerifiedMember(data.user)){locked('Sign in to view your account dashboard.');return;}const u=data.user;if(verifiedUser?.id!==u.id)clearLocal();verifiedUser=u;const name=String(u.user_metadata?.full_name||u.email||'Kypyn member').trim();$('greeting').textContent=u.user_metadata?.full_name?name.split(/\s+/)[0]:'mate';$('accountName').textContent=name;$('accountEmail').textContent=u.email||'Email not available';$('avatar').textContent=name.split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase().slice(0,2);$('accountBox').hidden=false;$('quickActions').hidden=false;$('signInPrompt').hidden=true;$('localControls').hidden=false;state('');}catch{if(request===revision)locked('Account verification failed. Check your internet connection, then sign in again or reload the dashboard.');}}
$('revealLocal').onclick=()=>{if(!verifiedUser)return;showLocal=true;$('localSummary').hidden=false;$('revealLocal').hidden=true;$('hideLocal').hidden=false;render();};
$('hideLocal').onclick=clearLocal;$('refreshSummary').onclick=render;$('retryAuth').onclick=verify;
$('signOut').onclick=async()=>{++revision;locked('Signing out…');try{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;location.replace('kypy-signin.html');}catch{state('Could not sign out. Retry using account settings.');}};
db.auth.onAuthStateChange((event,session)=>{if(!session){++revision;locked('Sign in to view your account dashboard.');}else if(event==='SIGNED_IN'||event==='USER_UPDATED'||event==='TOKEN_REFRESHED'){if(verifiedUser?.id!==session.user?.id){++revision;locked('Verifying your account…');}setTimeout(verify,0);}});
window.addEventListener('storage',e=>{if(e.key===null||['seedlin.personal.v1','surma.meetings.v1'].includes(e.key))render();});
window.addEventListener('focus',async()=>{await verify();render();});
window.addEventListener('pageshow',e=>{if(e.persisted){++revision;locked('Verifying your account…');verify();}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify();});
$('dashDate').textContent=new Date().toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
verify();

}
