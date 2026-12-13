import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id),el=(tag,t='')=>{const n=document.createElement(tag);n.textContent=t;return n};
let db,owner=null,epoch=0,busy=false;
const say=t=>$('collabStatus').textContent=t,active=(id,g)=>owner===id&&epoch===g;
function clear(){epoch++;owner=null;busy=false;for(const id of ['inviteInbox','memberList','sentInvites','historyList','adminWorkspace'])$(id).replaceChildren();$('inviteForm').reset();$('collabContent').hidden=true;$('adminPanel').hidden=true;say('Sign in with a verified account.');}
function controls(){for(const x of $('collabContent').querySelectorAll('button,input,select'))x.disabled=busy;}
async function check(id,g){const a=await db.auth.getUser();if(!active(id,g)||a.error||!isVerifiedMember(a.data?.user)||a.data.user.id!==id)throw Error('Account changed');}
async function rpc(action,params,id,g){await check(id,g);const r=await db.rpc('kypyn_collaboration',{p_action:action,...params});if(!active(id,g)||r.error)throw Error('Request denied or unavailable');return r.data;}
function button(label,fn){const b=el('button',label);b.type='button';b.onclick=fn;return b;}
function date(t){return new Date(t).toLocaleString('en-AU');}
function row(list,title,detail,actions=[]){const li=el('li'),copy=el('div');copy.append(el('strong',title),el('small',detail));li.append(copy,...actions);$(list).append(li);}
function empty(id,message){if(!$(id).children.length)$(id).append(el('li',message));}
async function overview(id,g){for(const x of ['memberList','sentInvites','historyList'])$(x).replaceChildren();$('adminPanel').hidden=true;const w=$('adminWorkspace').value;if(!w)return;
const m=await rpc('overview',{p_workspace:w},id,g);if(!active(id,g))return;if(!Array.isArray(m?.members)||!Array.isArray(m.invites)||!Array.isArray(m.history))throw Error('Invalid overview');
$('adminPanel').hidden=false;
for(const x of m.members)row('memberList',x.user_id===id?'You':x.user_id,x.role==='workspace_admin'?'Workspace administrator':'Member',x.role==='member'?[button('Remove access',()=>mutate('remove_member',{p_workspace:w,p_member:x.user_id},'Remove this member’s access to the workspace?'))]:[]);
for(const x of m.invites)row('sentInvites',x.recipient_email,x.state+' · expires '+date(x.expires_at),x.state==='pending'?[button('Revoke invitation',()=>mutate('revoke_invite',{p_workspace:w,p_invite:x.id},'Revoke this invitation?'))]:[]);
for(const x of m.history)row('historyList',x.action.replaceAll(':',' · ').replaceAll('_',' '),date(x.occurred_at));
empty('memberList','No members.');empty('sentInvites','No invitations recorded.');empty('historyList','No history recorded.');
}
async function load(id,g){const selected=$('adminWorkspace').value;
const [inbox,m,w]=await Promise.all([rpc('inbox',{},id,g),db.from('kypyn_workspace_memberships').select('workspace_id,role').eq('user_id',id).limit(100),db.from('kypyn_workspaces').select('id,name').order('name').limit(100)]);if(!active(id,g))return;if(!Array.isArray(inbox)||m.error||w.error||!Array.isArray(m.data)||!Array.isArray(w.data))throw Error('Access unavailable');
$('inviteInbox').replaceChildren();for(const x of inbox)row('inviteInbox',x.workspace_name,'Expires '+date(x.expires_at),[button('Accept',()=>mutate('accept',{p_invite:x.id},'Join this workspace and share access to its records?')),button('Decline',()=>mutate('decline',{p_invite:x.id},'Decline this invitation?'))]);empty('inviteInbox','No pending invitations.');
$('adminWorkspace').replaceChildren();const admin=new Set(m.data.filter(x=>x.role==='workspace_admin').map(x=>x.workspace_id));for(const x of w.data.filter(x=>admin.has(x.id))){const o=el('option',x.name);o.value=x.id;$('adminWorkspace').append(o);}
if(admin.has(selected))$('adminWorkspace').value=selected;$('adminPicker').hidden=!$('adminWorkspace').options.length;
await overview(id,g);if(active(id,g))say('Membership and invitations checked.');
}
async function work(fn){if(!owner||busy)return;const id=owner,g=epoch;busy=true;controls();try{await fn(id,g);}catch{if(active(id,g)){clear();say('Access or operation could not be confirmed. Check access before retrying.');}}finally{if(active(id,g)){busy=false;controls();}}}
function mutate(action,params,message){if(busy||!owner||!confirm(message))return;work(async(id,g)=>{const r=await rpc(action,params,id,g);if(!active(id,g))return;await load(id,g);if(active(id,g))say(r?.ok===true?'Operation confirmed.':'No change made; invitation or membership may already be updated.');});}
$('inviteForm').onsubmit=e=>{e.preventDefault();const w=$('adminWorkspace').value,email=$('inviteEmail').value.trim();if(!w||!email)return;mutate('invite',{p_workspace:w,p_email:email},'Create an in-app membership invitation for '+email+'? No email will be sent automatically.');};
$('adminWorkspace').onchange=()=>work(overview);$('collabRefresh').onclick=()=>work(load);
async function verify(){clear();const g=epoch;try{const r=await db.auth.getUser();if(g!==epoch||r.error||!isVerifiedMember(r.data?.user))return;owner=r.data.user.id;$('collabContent').hidden=false;await work(load);}catch{if(g===epoch)clear();}}
$('collabRetry').onclick=()=>void verify();
if(new URLSearchParams(location.search).has('demo'))location.replace('demo.html#home');else try{db=await getAuthClient();if(db){db.auth.onAuthStateChange((event,session)=>{if(!session)clear();else if(event==='SIGNED_IN'&&session.user?.id!==owner){clear();setTimeout(verify,0);}});window.addEventListener('pageshow',e=>{if(e.persisted)verify();});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner&&!busy)work(load);});await verify();}}catch{clear();}
