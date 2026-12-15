import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
import {cleanDetails} from './surma-cloud-data.js';
const $=id=>document.getElementById(id);
if(!new URLSearchParams(location.search).has('demo')&&$('reviewedMigration')){
const panel=$('reviewedMigration'),list=$('migrationList'),status=$('migrationStatus'),review=$('migrationReview'),apply=$('migrationApply');
let db,owner=null,g=0,busy=false,candidates=[];
const say=t=>status.textContent=t;
const active=(id,rev)=>owner===id&&g===rev;
function clear(){g++;owner=null;candidates=[];busy=false;panel.hidden=true;list.replaceChildren();say('');apply.disabled=true;}
async function check(id,rev){const r=await db.auth.getUser();if(!active(id,rev)||r.error||!isVerifiedMember(r.data?.user)||r.data.user.id!==id)throw Error('Account changed');}
const txt=(x,max)=>typeof x==='string'?x.slice(0,max):'';
const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x:'';
const time=x=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x||'')?x:'';
const timestamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():new Date().toISOString();
function read(key,fallback){const s=localStorage.getItem(key);return s===null?fallback:JSON.parse(s);}
function node(tag,t){const n=document.createElement(tag);n.textContent=t;return n;}
function collect(){
 let out=[],skipped=0;const seen=new Set();
 function add(kind,x,value){if(!x||typeof x.id!=='string'||!x.id||x.id.length>200||seen.has(kind+':'+x.id)||!value){skipped++;return;}seen.add(kind+':'+x.id);out.push({kind,id:x.id,value});}
 const personal=read('seedlin.personal.v1',[]),docs=read('seedlin.workspace.v1',{pages:[]}),meetings=read('surma.meetings.v1',[]);
 if(![personal,docs.pages,meetings].every(Array.isArray))throw Error('Invalid local format');
 for(const x of personal){if(!x||typeof x!=='object'||x.pinboardDeletedAt||typeof x.text!=='string'){skipped++;continue;}const task=x.task===true;const v={id:x.id,title:txt(x.title,2000)||txt(x.text,2000)||'Untitled',text:txt(x.text,200000),task,done:x.done===true,date:date(x.date),pinned:x.pinned===true,archived:x.archived===true,tag:txt(x.tag,40),color:txt(x.color,24),createdAt:Number.isFinite(x.createdAt)?x.createdAt:Date.now()};if(task)Object.assign(v,{details:txt(x.details,200000),time:time(x.time),priority:['High','Medium','Low'].includes(x.priority)?x.priority:'Medium',category:txt(x.category,80)||'Personal',stage:x.done?'done':x.stage==='doing'?'doing':'todo',alarmAt:null});add('personal',x,v);}
 for(const x of docs.pages){if(!x||typeof x.content!=='string'||x.content.length>200000){skipped++;continue;}add('document',x,{id:x.id,title:txt(x.title,2000),content:x.content,folder:txt(x.folder,100),pinned:x.pinned===true,createdAt:timestamp(x.createdAt),updatedAt:timestamp(x.updatedAt)});}
 for(const x of meetings){if(!x||!date(x.date)||typeof x.title!=='string'||!x.title.trim()){skipped++;continue;}add('meeting',x,{kind:'meeting',title:txt(x.title,200),body:'',details:cleanDetails('meeting',x),source_key:'meeting:'+x.id});}
 return {out,skipped};
}
async function work(fn){if(!owner||busy)return;const id=owner,rev=g;busy=true;review.disabled=true;apply.disabled=true;try{await check(id,rev);await fn(id,rev);}catch{if(active(id,rev))say('Operation not fully confirmed. Refresh cloud views before retrying. Local records are unchanged.');}finally{if(active(id,rev)){busy=false;review.disabled=false;apply.disabled=!candidates.length;}}}
review.onclick=()=>work(async(id,rev)=>{const r=collect();if(!active(id,rev))return;candidates=r.out;list.replaceChildren();for(const [i,x] of candidates.entries()){const d=node('details',''),s=node('summary',x.kind+' · '+(x.value.title||'Untitled')),label=node('label',' Select this record'),box=document.createElement('input');box.type='checkbox';box.value=String(i);label.prepend(box);const pre=node('pre',JSON.stringify(x.value,null,2));pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';d.append(s,label,pre);list.append(d);}say(candidates.length+' reviewable records; '+r.skipped+' skipped. Nothing uploaded. Meeting notes, invitation links, passcodes and attendees are excluded. Task alarms are disabled on import.');});
apply.onclick=()=>{if(busy||!owner)return;const selected=[...list.querySelectorAll('input:checked')].map(x=>candidates[Number(x.value)]).filter(Boolean);if(!selected.length){say('Select records first.');return;}if(!confirm('I own or have permission to upload these reviewed records. Append selected copies to my private cloud account without replacing existing records?'))return;
work(async(id,rev)=>{
 let added=0,duplicates=0,failed=0;
 for(const [kind,readRpc,saveRpc] of [['personal','kypyn_native_read','kypyn_native_save'],['document','kypyn_documents_read','kypyn_documents_save']]){
 const group=selected.filter(x=>x.kind===kind);if(!group.length)continue;
 await check(id,rev);const r=await db.rpc(readRpc,{p_owner:id});if(!active(id,rev))return;if(r.error||!Number.isSafeInteger(r.data?.revision)){failed+=group.length;continue;}
 let payload=r.data.payload;const key=kind==='personal'?'items':'pages';
 if(kind==='document'&&r.data.revision===0)payload={pages:[],activeId:'',folders:[],theme:'light'};
 if(!payload||!Array.isArray(payload[key])){failed+=group.length;continue;}
 const existing=new Set(payload[key].map(x=>x.id));let n=0;
 for(const x of group){if(existing.has(x.id)){duplicates++;continue;}payload[key].push(x.value);existing.add(x.id);n++;}
 if(!n)continue;
 if(kind==='document'){payload.activeId=payload.pages.some(x=>x.id===payload.activeId)?payload.activeId:payload.pages[0].id;payload.folders=[...new Set([...payload.folders,...group.map(x=>x.value.folder).filter(Boolean)])];}
 if(kind==='personal')payload.projects=[...new Set([...payload.projects,...group.filter(x=>x.value.task).map(x=>x.value.category)])];
 await check(id,rev);const saved=await db.rpc(saveRpc,{p_owner:id,p_revision:r.data.revision,p_payload:payload});if(!active(id,rev))return;if(saved.error||saved.data!==r.data.revision+1)failed+=n;else added+=n;
 }
 for(const x of selected.filter(x=>x.kind==='meeting')){await check(id,rev);const r=await db.from('surma_private_items').insert({...x.value,user_id:id});if(!active(id,rev))return;if(!r.error)added++;else if(r.error.code==='23505')duplicates++;else failed++;}
 candidates=[];list.replaceChildren();say('Added '+added+' · duplicates '+duplicates+' · failed/conflicted '+failed+'. Local originals remain unchanged. Reload native cloud pages to see copies.');
});};
async function verify(){clear();const rev=g;try{const r=await db.auth.getUser();if(rev!==g||r.error||!isVerifiedMember(r.data?.user))return;owner=r.data.user.id;panel.hidden=false;review.disabled=false;say('Review local records only when using a trusted device.');}catch{if(rev===g)clear();}}
try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session)clear();else if(event==='SIGNED_IN'&&session.user?.id!==owner){clear();setTimeout(verify,0);}});window.addEventListener('pageshow',e=>{if(e.persisted)verify();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner){const id=owner,rev=g;check(id,rev).catch(()=>{if(active(id,rev))clear();});}});await verify();}}catch{clear();}
}
