import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id),names={free:'Free',plus:'Plus',team:'Team'};
let db,epoch=0,owner=null;
function clear(){epoch++;owner=null;$('usageContent').hidden=true;$('usageRows').replaceChildren();$('usageStatus').textContent='Sign in with a verified account.';}
const mib=n=>new Intl.NumberFormat('en-AU',{maximumFractionDigits:2}).format(n/1048576)+' MiB';
function add(label,used,limit,note){const tr=document.createElement('tr');for(const value of [label,used,limit,note]){const td=document.createElement('td');td.textContent=value;tr.append(td);}$('usageRows').append(tr);}
const count=n=>Number.isSafeInteger(n)&&n>=0;
async function load(){clear();const g=epoch;try{const a=await db.auth.getUser();if(g!==epoch||a.error||!isVerifiedMember(a.data?.user))return;owner=a.data.user.id;const id=owner;const r=await db.rpc('kypyn_usage_preview',{p_owner:id});const again=await db.auth.getUser();if(g!==epoch||owner!==id||again.error||!isVerifiedMember(again.data?.user)||again.data.user.id!==id)return;const m=r.data,f=m?.private_files,w=m?.workspace_memberships,t=m?.reminders;
if(r.error||m?.mode!=='advisory_preview'||m.enforcement_enabled!==false||m.checkout_enabled!==false||!Object.hasOwn(names,m.plan)||![f?.count,f?.known_bytes,f?.unknown_size_count,f?.proposed_limit_bytes,w?.count,w?.proposed_limit,t?.count,t?.proposed_limit].every(count))throw Error('Invalid usage data');
$('usagePlan').textContent=names[m.plan]+' membership — proposed allowances only';
add('Private file storage',mib(f.known_bytes)+' ('+f.count+' files)',mib(f.proposed_limit_bytes),f.unknown_size_count?f.unknown_size_count+' files have unknown size; total incomplete':f.known_bytes>f.proposed_limit_bytes?'Above proposed allowance':'Within proposed allowance');
add('Workspace memberships',String(w.count),String(w.proposed_limit),w.count>w.proposed_limit?'Above proposed allowance':'Within proposed allowance');
add('Personal reminder definitions',String(t.count),String(t.proposed_limit),t.count>t.proposed_limit?'Above proposed allowance':'Within proposed allowance');
$('usageContent').hidden=false;$('usageStatus').textContent='Usage checked. No proposed limit is enforced.';}catch{if(g===epoch){clear();$('usageStatus').textContent='Usage could not be confirmed. Check access again.';}}}
$('usageRetry').onclick=()=>void load();
if(new URLSearchParams(location.search).has('demo'))location.replace('demo.html#home');else try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session)clear();else if(event==='SIGNED_IN'&&session.user?.id!==owner){clear();setTimeout(load,0);}});window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)load();});await load();}}catch{clear();}
