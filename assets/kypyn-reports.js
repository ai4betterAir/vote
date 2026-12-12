import {summarize} from './surma-dashboard-data.js';
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL("demo.html#reports",location.href).href);}else{
const {createClient}=await import('./vendor/supabase.mjs');


const db=createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX');
const $=id=>document.getElementById(id);
let owner=null,revision=0;
function status(t,busy=false){$('reportStatus').textContent=t;$('reportStatus').classList.toggle('kypyn-loading',busy)}
function hide(){ $('reportSummary').hidden=true;$('reportHide').hidden=true;$('reportRefresh').hidden=true;$('reportReveal').hidden=!owner;for(const id of ['totalTasks','completedTasks','openTasks','overdueTasks','meetingCount'])$(id).textContent='—';$('completion').value=0;$('completionLabel').textContent='';$('summaryUpdated').textContent='';}
function read(key){const v=localStorage.getItem(key);if(v===null)return [];const a=JSON.parse(v);if(!Array.isArray(a))throw Error('Invalid browser records');return a;}
function render(){if(!owner)return;try{const items=read('seedlin.personal.v1'),tasks=items.filter(t=>t?.task===true),done=tasks.filter(t=>t.done===true).length,s=summarize(items,read('surma.meetings.v1'));$('totalTasks').textContent=tasks.length;$('completedTasks').textContent=done;$('openTasks').textContent=s.open;$('overdueTasks').textContent=s.overdue;$('meetingCount').textContent=s.upcoming.length;const pct=tasks.length?Math.round(done/tasks.length*100):0;$('completion').value=pct;$('completionLabel').textContent=tasks.length?pct+'%':'No tasks recorded';$('summaryUpdated').textContent='Browser records reviewed '+new Date().toLocaleString('en-AU');$('reportSummary').hidden=false;$('reportReveal').hidden=true;$('reportHide').hidden=false;$('reportRefresh').hidden=false;status('Local browser summary only.');}catch{hide();status('Browser records could not be read. Check storage access and retry. Do not clear browser data.');}}
async function verify(){const rev=++revision;owner=null;hide();status('Checking your Kypyn account…',true);try{const {data,error}=await db.auth.getUser();if(rev!==revision)return;if(error||!data.user||data.user.is_anonymous){$('reportSignIn').hidden=false;status('Sign in to reveal a browser summary.');return;}owner=data.user.id;$('reportSignIn').hidden=true;$('reportReveal').hidden=false;status('Account verified. Choose whether to reveal browser records.');}catch{if(rev===revision){$('reportSignIn').hidden=false;status('Account verification unavailable. Check your connection and reload.');}}}
$('reportReveal').onclick=render;$('reportHide').onclick=hide;$('reportRefresh').onclick=render;
db.auth.onAuthStateChange((event,session)=>{if(!session){++revision;owner=null;hide();$('reportSignIn').hidden=false;status('Sign in to reveal a browser summary.');}else if(event==='SIGNED_IN'&&session.user.id!==owner)setTimeout(verify,0)});
verify();
}
