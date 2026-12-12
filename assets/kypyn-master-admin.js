import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id);
const gate=$('gate'),panel=$('adminContent'),status=$('operationStatus');
const PAGE=50;
let db,userId=null,generation=0,workPage=0,memberPage=0,selected=null,workspaces=[],busy=false,hasMoreWork=false,hasMoreMembers=false;
function fail(message){generation++;userId=null;selected=null;workspaces=[];busy=false;panel.hidden=true;gate.hidden=false;$('gateStatus').textContent=message;$('adminIdentity').textContent='';$('workspaceSelect').replaceChildren();$('members').replaceChildren();$('memberSummary').textContent='';$('pageLabel').textContent='';status.textContent='';for(const form of panel.querySelectorAll('form'))form.reset();}
function active(g,id){return g===generation&&id===userId&&!!id;}
function controls(){for(const el of panel.querySelectorAll('button,input,select'))el.disabled=busy;
 for(const id of ['renameForm','assignForm'])for(const el of $(id).querySelectorAll('button,input,select'))el.disabled=busy||!selected;
 $('previous').disabled=busy||workPage===0;$('nextPage').disabled=busy||!hasMoreWork;
 $('previousMembers').disabled=busy||!selected||memberPage===0;$('nextMembers').disabled=busy||!selected||!hasMoreMembers;}
function ok(response){if(response.error)throw Error('Request rejected');return response.data;}
async function checkMaster(expected){
 const u=ok(await db.auth.getUser())?.user;
 if(!isVerifiedMember(u)||(expected&&u.id!==expected))throw Error('Account unavailable');
 const role=ok(await db.from('kypyn_platform_admins').select('user_id').eq('user_id',u.id).maybeSingle());
 if(role?.user_id!==u.id)throw Error('Access denied');
 return u;
}
async function loadMembers(g,id){
 const w=selected;$('members').replaceChildren();$('memberSummary').textContent='';
 hasMoreMembers=false;if(!w){controls();return;}
 const rows=ok(await db.from('kypyn_workspace_memberships').select('user_id,role').eq('workspace_id',w).order('user_id').range(memberPage*PAGE,memberPage*PAGE+PAGE));
 if(!active(g,id)||selected!==w)return;
 hasMoreMembers=rows.length>PAGE;
 $('memberSummary').textContent=rows.length?'Page '+(memberPage+1)+' · Up to '+PAGE+' memberships':'No memberships on this page.';
 for(const row of rows.slice(0,PAGE)){
  const li=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('small');
  label.textContent=row.role==='workspace_admin'?'Workspace Admin':'Member';detail.textContent=row.user_id;li.append(label,detail);
  const change=document.createElement('button');change.type='button';change.textContent=row.role==='workspace_admin'?'Change to Member':'Make Workspace Admin';
  change.onclick=()=>{const role=row.role==='workspace_admin'?'member':'workspace_admin';if(confirm('Change this membership to '+(role==='member'?'Member':'Workspace Admin')+'?'))operate('Membership updated.',()=>db.from('kypyn_workspace_memberships').update({role}).eq('workspace_id',w).eq('user_id',row.user_id).select('user_id').single());};
  const remove=document.createElement('button');remove.type='button';remove.className='admin-danger';remove.textContent='Remove membership';
  remove.onclick=()=>{if(confirm('Remove this user from the selected workspace? Their account and other workspaces will remain.'))operate('Membership removed.',()=>db.from('kypyn_workspace_memberships').delete().eq('workspace_id',w).eq('user_id',row.user_id).select('user_id').single());};
  li.append(change,remove);$('members').append(li);
 }
 controls();
}
async function loadWorkspaces(g,id){
 const rows=ok(await db.from('kypyn_workspaces').select('id,name').order('name').order('id').range(workPage*PAGE,workPage*PAGE+PAGE));
 if(!active(g,id))return;
 hasMoreWork=rows.length>PAGE;workspaces=rows.slice(0,PAGE);const select=$('workspaceSelect');select.replaceChildren();
 for(const row of workspaces){const opt=document.createElement('option');opt.value=row.id;opt.textContent=row.name;select.append(opt);}
 const prior=selected;selected=workspaces.some(w=>w.id===selected)?selected:workspaces[0]?.id||null;
 if(prior!==selected)memberPage=0;
 if(selected)select.value=selected;
 $('renameName').value=workspaces.find(w=>w.id===selected)?.name||'';
 $('pageLabel').textContent=workspaces.length?'Workspace page '+(workPage+1):'No workspaces on this page.';
 await loadMembers(g,id);
}
async function verify(){
 fail('Checking your account and permissions…');
 const g=generation;
 try{if(!db)db=await getAuthClient();if(!db)throw Error('Access denied');
 const u=await checkMaster();if(g!==generation)return;
 userId=u.id;workPage=0;memberPage=0;busy=true;$('adminIdentity').textContent='Verified Master Admin · '+(u.email||'Kypyn account');
 await loadWorkspaces(g,u.id);if(!active(g,u.id))return;
 busy=false;controls();gate.hidden=true;panel.hidden=false;
 }catch{if(g===generation)fail('Master Admin access is required. Sign in with an authorised account or retry verification.');}
}
async function operate(message,action){
 if(busy||!userId)return;const g=generation,id=userId;busy=true;controls();status.textContent='Checking permission…';
 let written=false;
 try{
 await checkMaster(id);if(!active(g,id))return;
 ok(await action());written=true;if(!active(g,id))return;
 await loadWorkspaces(g,id);if(active(g,id))status.textContent=message;
 }catch{
 if(active(g,id)){
 try{await checkMaster(id);if(active(g,id))status.textContent=written?'Change saved, but refresh failed. Use Refresh access.':'Change not confirmed. Check the user UUID, duplicate membership, permissions and connection.';}
 catch{if(active(g,id))fail('Administrative access could not be verified.');}
 }
 }finally{if(active(g,id)){busy=false;controls();}}
}
async function browse(action){
 if(busy||!userId)return;const g=generation,id=userId;busy=true;controls();
 try{await checkMaster(id);if(!active(g,id))return;await action(g,id);}
 catch{if(active(g,id))fail('Administrative access or workspace lookup could not be verified.');}
 finally{if(active(g,id)){busy=false;controls();}}
}
$('createForm').onsubmit=e=>{e.preventDefault();const name=$('newName').value.trim();if(!name)return;operate('Workspace created.',()=>db.from('kypyn_workspaces').insert({name}).select('id').single());};
$('renameForm').onsubmit=e=>{e.preventDefault();const w=selected,name=$('renameName').value.trim();if(w&&name)operate('Workspace renamed.',()=>db.from('kypyn_workspaces').update({name}).eq('id',w).select('id').single());};
$('assignForm').onsubmit=e=>{e.preventDefault();const w=selected,user_id=$('memberId').value.trim(),role=$('memberRole').value;if(w&&user_id&&['member','workspace_admin'].includes(role))operate('Membership added.',()=>db.from('kypyn_workspace_memberships').insert({workspace_id:w,user_id,role}).select('user_id').single());};
$('workspaceSelect').onchange=()=>{selected=$('workspaceSelect').value;memberPage=0;$('renameName').value=workspaces.find(w=>w.id===selected)?.name||'';browse(loadMembers);};
$('previous').onclick=()=>{if(workPage>0)browse(async(g,id)=>{workPage--;await loadWorkspaces(g,id)});};
$('nextPage').onclick=()=>{if(hasMoreWork)browse(async(g,id)=>{workPage++;await loadWorkspaces(g,id)});};
$('previousMembers').onclick=()=>{if(memberPage>0)browse(async(g,id)=>{memberPage--;await loadMembers(g,id)});};
$('nextMembers').onclick=()=>{if(hasMoreMembers)browse(async(g,id)=>{memberPage++;await loadMembers(g,id)});};
$('retry').onclick=verify;$('refresh').onclick=verify;
try{
 if(new URLSearchParams(location.search).has('demo')){fail('Administrative tools are unavailable in demo mode.');}
 else{
 db=await getAuthClient();
 db.auth.onAuthStateChange((event,session)=>{
 if(!session){fail('Sign in with an authorised Master Admin account.');}
 else if(['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)){fail('Rechecking administrative access…');setTimeout(verify,0);}
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)verify()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!busy)verify()});
 await verify();
 }
}catch{fail('Account verification unavailable. Please retry.');}
