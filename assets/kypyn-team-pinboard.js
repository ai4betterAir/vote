import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id);
const app=$('teamApp'),status=$('teamStatus'),state=$('boardState');
const colors=['green','lime','crimson','blue','orange','purple','teal','yellow'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_NOTES=100,MAX_TEXT=4000,POLL=12000;
let db,owner=null,generation=0,busy=false,locked=false,boardId=null,role=null,revision=null,draft=null,dirty=false,conflict=false,online=true,sources=[];
let latestLists=[];
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const say=t=>{if(status.textContent!==t)status.textContent=t;};const boardSay=t=>{if(state.textContent!==t)state.textContent=t;};
const usable=e=>e?.isConnected&&!e.disabled&&!e.closest('[hidden],[inert]')&&e.getClientRects().length>0;
const focusHeading=()=>$('boardHeading').focus();
let managementSignature='';
function focusAfterRedraw(container,previous,key){
 if(!previous||usable(previous))return;
 const next=key&&[...container.querySelectorAll('[data-focus-key]')].find(e=>e.dataset.focusKey===key);
 if(usable(next))next.focus({preventScroll:true});else if(!$('boardPane').hidden)focusHeading();
}
const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
const empty=(parent,text)=>{parent.replaceChildren(node('p',text));};
const canEdit=()=>role==='owner'||role==='editor';
function fail(message,code='INVALID'){const e=Error(message);e.code=code;return e;}
const roleLabel=r=>({owner:'Owner',editor:'Can edit',viewer:'Can view'}[r]||'Unavailable');
const stamp=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleString():'Unknown time';};
const clone=x=>JSON.parse(JSON.stringify(x));
function updateControls(){
 $('saveBoard').disabled=busy||!online||!canEdit()||!dirty||conflict;
 $('addSharedNote').disabled=busy||!canEdit()||conflict||!draft||draft.notes.length>=MAX_NOTES;
 $('addSharedNote').hidden=!canEdit();$('saveBoard').hidden=!canEdit();
 $('exportDraft').hidden=!dirty||!canEdit();$('exportDraft').disabled=busy;
 $('refreshBoard').disabled=busy;
 for(const id of ['newBoard','refreshBoards','createBoard','reviewCloud','reviewDevice'])$(id).disabled=busy||!owner;
 $('inviteForm').querySelector('button').disabled=busy||role!=='owner';
}
function clearSource(){sources=[];$('sourceList').replaceChildren();$('newTitle').value='';}
function clearBoard(){
 boardId=null;role=null;revision=null;draft=null;dirty=false;conflict=false;managementSignature='';
 $('boardTitle').value='';$('boardHeading').textContent='Board';$('boardRole').textContent='';
 for(const id of ['sharedNotes','members','pendingInvites','versions','activity'])$(id).replaceChildren();
 $('inviteEmail').value='';$('ownerPanel').hidden=true;$('historyPanel').hidden=true;
 $('boardPane').hidden=true;boardSay('');$('welcomePane').hidden=false;updateControls();
}
function lock(message){
 const hadFocus=app.contains(document.activeElement);
 generation++;locked=true;owner=null;busy=false;clearBoard();clearSource();latestLists=[];
 $('boardList').replaceChildren();$('inviteInbox').replaceChildren();$('createPane').hidden=true;app.hidden=true;app.inert=true;say(message);$('teamSignIn').hidden=false;if(hadFocus)status.focus();
}
async function check(id=owner,g=generation){
 if(locked||!id||id!==owner||g!==generation)throw fail('Account changed','AUTH');
 if(!navigator.onLine)throw fail('Connection unavailable','OFFLINE');
 const r=await db.auth.getUser();
 if(r.error?.name==='AuthRetryableFetchError'||r.error?.status===0)throw fail('Connection unavailable','OFFLINE');
 if(locked||id!==owner||g!==generation||r.error||!isVerifiedMember(r.data?.user)||r.data.user.id!==id){lock('Account verification failed or changed. Reload after signing in.');throw fail('Account changed','AUTH');}
}
async function rpc(action,args={}){
 const id=owner,g=generation;await check(id,g);
 const r=await db.rpc('kypyn_pinboard_collab',{p_action:action,...args});await check(id,g);
 if(r.error)throw fail('Board request failed',r.error.code||'REMOTE');return r.data;
}
function report(error){
 if(locked||error.code==='AUTH')return;
 if(error.code==='PGRST202'||error.code==='42883'){clearBoard();app.hidden=true;app.inert=true;say('Team Pinboards service is not enabled yet. Your personal notes remain unchanged.');return;}
 if(error.code==='42501'){const wasBoard=$('boardPane').contains(document.activeElement);clearBoard();say('Access unavailable or removed. Refresh your board list to continue.');if(wasBoard)status.focus();return;}
 if(error.code==='OFFLINE'){online=false;boardSay('Connection unavailable. Changes are not saved; retry when connected.');return;}
 say(error.code==='22023'?'The operation was rejected. Check the board, note lengths or invitation details.':'Request not confirmed. Try refreshing before repeating an action.');
}
async function run(fn){
 if(busy||locked||!owner)return;
 busy=true;updateControls();
 try{await fn();}catch(e){report(e);}finally{busy=false;updateControls();}
}
function validNote(n){
 return n&&typeof n.id==='string'&&uuid.test(n.id)&&typeof n.title==='string'&&n.title.length<=120&&
 typeof n.text==='string'&&n.text.length<=MAX_TEXT&&!!(n.title.trim()||n.text.trim())&&colors.includes(n.color)&&typeof n.tag==='string'&&n.tag.length<=32;
}
function validDraft(d){
 return d&&typeof d.title==='string'&&d.title.trim().length>0&&d.title.length<=120&&
 Array.isArray(d.notes)&&d.notes.length<=MAX_NOTES&&d.notes.every(validNote)&&
 new Set(d.notes.map(n=>n.id)).size===d.notes.length&&new TextEncoder().encode(JSON.stringify(d.notes)).length<=140000;
}
function safeNote(n){return {id:n.id,title:n.title,text:n.text,color:n.color,tag:n.tag};}
function safeDetail(result,id){
 const b=result?.board;
 if(!b||b.id!==id||!uuid.test(b.id)||!Number.isSafeInteger(b.revision)||b.revision<1||!['owner','editor','viewer'].includes(result.role)||!validDraft({title:b.title,notes:b.notes}))
  throw fail('Invalid board response');
 return {board:{id:b.id,title:b.title,notes:b.notes.map(safeNote),revision:b.revision,updated_at:b.updated_at},role:result.role,members:Array.isArray(result.members)?result.members:[],invites:Array.isArray(result.invites)?result.invites:[],versions:Array.isArray(result.versions)?result.versions:[],activity:Array.isArray(result.activity)?result.activity:[]};
}
function confirmDiscard(){return !dirty||confirm('Discard your unsaved shared-board changes? Download a draft first if you need a copy.');}
function renderLists(boards,inbox){
 const priorBoard=document.activeElement?.dataset.boardId;
 latestLists=boards;
 $('boardList').replaceChildren();$('inviteInbox').replaceChildren();
 if(!boards.length)empty($('boardList'),'No shared boards yet.');
 for(const item of boards){
  if(!uuid.test(item.id)||typeof item.title!=='string')continue;
  const b=button(item.title+' · '+roleLabel(item.role),()=>run(async()=>{if(confirmDiscard())await openBoard(item.id);}));
  b.dataset.boardId=item.id;b.setAttribute('aria-current',String(boardId===item.id));$('boardList').append(b);
 }
 if(!inbox.length)empty($('inviteInbox'),'No pending invitations.');
 for(const inv of inbox){
  if(!uuid.test(inv.id))continue;
  const box=node('div');box.className='source';
  box.append(node('strong',String(inv.title)),node('p',roleLabel(inv.role)+' · expires '+stamp(inv.expires_at)));
  const actions=node('div');actions.className='actions';
  actions.append(button('Accept',()=>run(async()=>{if(!confirmDiscard())return;const r=await rpc('accept',{p_invite:inv.id});if(!r?.ok)throw fail('Invitation unavailable');await refreshLists();await openBoard(r.id);say('Invitation accepted.');})),button('Decline',()=>run(async()=>{if(!confirm('Decline this invitation?'))return;const r=await rpc('decline',{p_invite:inv.id});if(!r?.ok)throw fail('Invitation unavailable');await refreshLists();say('Invitation declined.');})));
  box.append(actions);$('inviteInbox').append(box);
 }
 if(priorBoard){const next=[...$('boardList').querySelectorAll('button')].find(b=>b.dataset.boardId===priorBoard);if(usable(next))next.focus({preventScroll:true});else $('refreshBoards').focus();}
}
async function refreshLists(){
 const [boards,inbox]=await Promise.all([rpc('list'),rpc('inbox')]);
 if(!Array.isArray(boards)||!Array.isArray(inbox))throw fail('Invalid list response');
 renderLists(boards,inbox);
}
function markDirty(){if(!canEdit())return;dirty=true;boardSay(conflict?'Newer revision exists. Download this draft or refresh before saving.':'Unsaved changes — save when ready.');updateControls();}
function drawNotes(){
 const container=$('sharedNotes'),prev=container.contains(document.activeElement)?document.activeElement:null,key=prev?.dataset.focusKey;
 container.replaceChildren();
 if(!draft.notes.length)empty($('sharedNotes'),canEdit()?'Add the first note to this board.':'No notes on this board.');
 for(const n of draft.notes){
  const card=node('article');card.className='note';card.dataset.color=n.color;card.dataset.noteId=n.id;
  const title=node('input');title.maxLength=120;title.value=n.title;title.readOnly=!canEdit();title.setAttribute('aria-label','Shared note title');
  const text=node('textarea');text.maxLength=MAX_TEXT;text.value=n.text;text.readOnly=!canEdit();text.setAttribute('aria-label','Shared note text');
  const category=node('input');category.maxLength=32;category.value=n.tag;category.placeholder='No category';category.readOnly=!canEdit();category.setAttribute('aria-label','Shared note category');
  const color=node('select');color.setAttribute('aria-label','Shared note colour');color.disabled=!canEdit();colors.forEach(c=>color.add(new Option(c[0].toUpperCase()+c.slice(1),c)));color.value=n.color;
  title.oninput=()=>{n.title=title.value;markDirty();};text.oninput=()=>{n.text=text.value;markDirty();};category.oninput=()=>{n.tag=category.value;markDirty();};
  color.onchange=()=>{n.color=color.value;card.dataset.color=n.color;markDirty();};
  card.setAttribute('aria-label','Shared sticky note: '+(n.title.trim()||'Untitled'));
 [title,text,category,color].forEach((e,i)=>e.dataset.focusKey=n.id+':'+i);
 title.addEventListener('input',()=>card.setAttribute('aria-label','Shared sticky note: '+(n.title.trim()||'Untitled')));
 card.append(title,text,category,color);
  if(canEdit()){const remove=button('Remove note',()=>{if(conflict||!confirm('Remove this note from the shared draft? Save to confirm.'))return;draft.notes=draft.notes.filter(x=>x.id!==n.id);drawNotes();markDirty();});remove.dataset.focusKey=n.id+':remove';card.append(remove);}
  container.append(card);
 }
 focusAfterRedraw(container,prev,key);
}
function actorLabel(id,memberMap){return id===owner?'You':memberMap.get(id)|| (id?'Member '+String(id).slice(0,8):'Former member');}
function row(parent,label,...actions){const x=node('div');x.className='row';x.append(node('span',label),...actions);parent.append(x);}
async function ownerAction(action,args,success){
 const r=await rpc(action,{p_board:boardId,...args});if(!r?.ok){say('No change confirmed. Refresh the board and check the invitation or member.');return;}
 await refreshAccess();say(success);
}
function drawManagement(detail){
 const signature=JSON.stringify([role,detail.members,detail.invites,detail.versions,detail.activity]);
 if(signature===managementSignature)return;
 managementSignature=signature;
 const prior=document.activeElement,own=$('ownerPanel'),hist=$('historyPanel'),container=own.contains(prior)?own:hist.contains(prior)?hist:null,key=prior?.dataset.focusKey;
 const memberMap=new Map(detail.members.map(m=>[m.user_id,m.email]));
 $('ownerPanel').hidden=role!=='owner';$('historyPanel').hidden=!canEdit();
 for(const id of ['members','pendingInvites','versions','activity'])$(id).replaceChildren();
 if(role==='owner'){
  if(!detail.members.length)empty($('members'),'No invited members yet.');
  for(const m of detail.members){
   if(!uuid.test(m.user_id)||!['viewer','editor'].includes(m.role))continue;
   const select=node('select');select.setAttribute('aria-label','Permission for '+String(m.email));select.add(new Option('Can view','viewer'));select.add(new Option('Can edit','editor'));select.value=m.role;
   select.onchange=()=>{const next=select.value;if(!confirm('Change permission for '+m.email+' to '+roleLabel(next)+'?')){select.value=m.role;return;}void run(()=>ownerAction('set_role',{p_member:m.user_id,p_role:next},'Permission updated.'));};
   select.dataset.focusKey=m.user_id+':permission';const remove=button('Remove access',()=>run(async()=>{if(confirm('Remove access for '+m.email+'?'))await ownerAction('remove_member',{p_member:m.user_id},'Member removed.');}));remove.dataset.focusKey=m.user_id+':remove';row($('members'),String(m.email),select,remove);
  }
  if(!detail.invites.length)empty($('pendingInvites'),'No invitations.');
  for(const i of detail.invites){
   const label=String(i.email)+' · '+roleLabel(i.role)+' · '+String(i.state)+' · '+stamp(i.expires_at);
   if(i.state==='pending')row($('pendingInvites'),label,button('Revoke invitation',()=>run(async()=>{if(confirm('Revoke this pending invitation?'))await ownerAction('revoke_invite',{p_invite:i.id},'Invitation revoked.');})));
   else row($('pendingInvites'),label);
  }
 }
 if(canEdit()){
  if(!detail.versions.length)empty($('versions'),'No earlier revisions.');
  for(const v of detail.versions){
   if(!Number.isSafeInteger(v.revision))continue;
   row($('versions'),'Revision '+v.revision+' · '+actorLabel(v.actor_id,memberMap)+' · '+stamp(v.saved_at),button('Load as draft',()=>run(async()=>{
    if(conflict){say('Refresh the current revision before loading a version.');return;}
    if(!confirm('Load revision '+v.revision+' as an unsaved draft? Current unsaved changes will be discarded.'))return;
    const old=await rpc('version',{p_board:boardId,p_revision:v.revision});
    if(!validDraft(old))throw fail('Invalid version response');draft={title:old.title,notes:old.notes.map(safeNote)};
    $('boardTitle').value=draft.title;drawNotes();markDirty();boardSay('Loaded revision '+v.revision+' as a draft. Save to publish it as a new revision.');
   })));
  }
  if(!detail.activity.length)empty($('activity'),'No recent activity.');
  for(const h of detail.activity)row($('activity'),String(h.action).replaceAll(':',' · ')+' — '+actorLabel(h.actor_id,memberMap)+' · '+stamp(h.occurred_at));
 }
 if(container)focusAfterRedraw(container,prior,key);
}
function applyDetail(detail,message){
 boardId=detail.board.id;role=detail.role;revision=detail.board.revision;
 draft={title:detail.board.title,notes:clone(detail.board.notes)};dirty=false;conflict=false;online=true;
 $('boardHeading').textContent=draft.title;$('boardTitle').value=draft.title;$('boardTitle').readOnly=!canEdit();$('boardRole').textContent=roleLabel(role);
 $('createPane').hidden=true;clearSource();$('welcomePane').hidden=true;$('boardPane').hidden=false;
 for(const b of $('boardList').querySelectorAll('button[data-board-id]'))b.setAttribute('aria-current',String(b.dataset.boardId===boardId));
 drawNotes();drawManagement(detail);boardSay(message||'Saved revision '+revision+' · '+stamp(detail.board.updated_at));updateControls();
}
async function openBoard(id){
 if(!uuid.test(id))throw fail('Invalid board');clearBoard();
 const detail=safeDetail(await rpc('detail',{p_board:id}),id);applyDetail(detail);focusHeading();
}
async function refreshAccess(){
 const id=boardId;if(!id)return;
 const detail=safeDetail(await rpc('detail',{p_board:id}),id);
 if(boardId!==id||locked)return;
 if(role!==detail.role&&detail.role==='viewer'){applyDetail(detail,'Editing permission removed. Unsaved changes were discarded.');return;}
 if(dirty&&detail.board.revision!==revision){conflict=true;boardSay('A newer revision exists. Download your draft or refresh before editing further.');updateControls();return;}
 if(!dirty&&(detail.board.revision!==revision||role!==detail.role)){applyDetail(detail,'Updated to revision '+detail.board.revision+'.');return;}
 role=detail.role;online=true;$('boardRole').textContent=roleLabel(role);drawManagement(detail);updateControls();
 if(!dirty&&!conflict)boardSay('Saved revision '+revision+' · '+stamp(detail.board.updated_at));
}
$('boardTitle').oninput=()=>{if(!draft||!canEdit())return;draft.title=$('boardTitle').value;markDirty();};
$('refreshBoards').onclick=()=>run(async()=>{await refreshLists();say('Boards and invitations refreshed.');});
$('newBoard').onclick=()=>{if(busy||!confirmDiscard())return;clearBoard();clearSource();$('welcomePane').hidden=true;$('createPane').hidden=false;$('newTitle').focus();};
$('cancelCreate').onclick=()=>{clearSource();$('createPane').hidden=true;$('welcomePane').hidden=false;$('newBoard').focus();};
function reviewRows(items,kind){
 sources=[];$('sourceList').replaceChildren();let skipped=0;
 for(const x of items){
  if(!x||x.task||x.archived||x.pinboardDeletedAt){skipped++;continue;}
  const n={id:crypto.randomUUID(),title:typeof x.title==='string'?x.title:'',text:typeof x.text==='string'?x.text:'',tag:typeof x.tag==='string'?x.tag:'',color:colors.includes(x.color)?x.color:'green'};
  if(!validNote(n)){skipped++;continue;}
  const check=node('input');check.type='checkbox';const label=node('label');label.append(check,node('span',n.title||'Untitled note'));
  const box=node('div');box.className='source';box.append(label,node('p',n.text),node('span',n.tag||'No category'));$('sourceList').append(box);sources.push({check,n});
  if(sources.length>=200)break;
 }
 if(!sources.length)empty($('sourceList'),'No eligible saved notes.');
 say(kind+': '+sources.length+' reviewable text notes; '+skipped+' skipped. No notes uploaded.');
}
$('reviewDevice').onclick=()=>run(async()=>{await check();const raw=JSON.parse(localStorage.getItem('seedlin.personal.v1')||'[]');if(!Array.isArray(raw))throw fail('Invalid device notes');reviewRows(raw,'Device notes');});
$('reviewCloud').onclick=()=>run(async()=>{const id=owner,g=generation;await check(id,g);const r=await db.rpc('kypyn_native_read',{p_owner:id});await check(id,g);if(r.error||!Array.isArray(r.data?.payload?.items))throw fail('Private notes unavailable');reviewRows(r.data.payload.items,'Private cloud notes');});
$('createBoard').onclick=()=>run(async()=>{
 const input={title:$('newTitle').value.trim(),notes:sources.filter(s=>s.check.checked).map(s=>s.n)};
 if(!validDraft(input)){say('Enter a board name and select no more than 100 valid text notes.');return;}
 if(input.notes.length&&!confirm('Create a separate shared-board copy of '+input.notes.length+' selected text note(s)? Your originals and images stay private.'))return;
 const r=await rpc('create',{p_title:input.title,p_notes:input.notes});
 if(!r?.ok||!uuid.test(r.id))throw fail('Create not confirmed');clearSource();await refreshLists();await openBoard(r.id);say('Board created. Invite people to grant access.');
});
$('addSharedNote').onclick=()=>{if(!canEdit()||!draft||conflict||draft.notes.length>=MAX_NOTES)return;draft.notes.push({id:crypto.randomUUID(),title:'New note',text:'',color:'green',tag:''});drawNotes();markDirty();$('sharedNotes').lastElementChild?.querySelector('input')?.focus();};
$('saveBoard').onclick=()=>run(async()=>{
 if(!draft||!canEdit()||!dirty||conflict)return;
 if(!validDraft(draft)){boardSay('Check note lengths, required titles/text and board size. Save not attempted.');return;}
 const id=boardId,submitted=clone(draft),r=await rpc('save',{p_board:id,p_revision:revision,p_title:submitted.title.trim(),p_notes:submitted.notes});
 if(r?.conflict){conflict=true;boardSay('A newer revision exists. Download your unsaved draft or refresh the board.');return;}
 if(!r?.ok||!Number.isSafeInteger(r.revision))throw fail('Save not confirmed');
 revision=r.revision;
 // Input can change while a request is in flight. Never discard those later edits.
 if(JSON.stringify(draft)!==JSON.stringify(submitted)){dirty=true;boardSay('Earlier changes saved. New edits still need saving.');return;}
 dirty=false;draft.title=submitted.title.trim();$('boardTitle').value=draft.title;$('boardHeading').textContent=draft.title;boardSay('Saved revision '+revision+'.');await refreshAccess();await refreshLists();say('Shared board saved.');
});
$('refreshBoard').onclick=()=>run(async()=>{if(!boardId||!confirmDiscard())return;const id=boardId;const detail=safeDetail(await rpc('detail',{p_board:id}),id);applyDetail(detail);say('Board refreshed.');});
$('exportDraft').onclick=()=>{if(!draft||!dirty||!canEdit()||!confirm('Download the unsaved shared-board text to this device? Keep the file secure.'))return;const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='kypyn-shared-board-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('inviteForm').onsubmit=event=>{event.preventDefault();void run(async()=>{
 if(role!=='owner'||!boardId||!$('inviteEmail').checkValidity())return;
 const email=$('inviteEmail').value.trim().toLowerCase(),permission=$('inviteRole').value;
 if(!confirm('Invite '+email+' with '+roleLabel(permission)+' permission?'))return;
 await ownerAction('invite',{p_email:email,p_role:permission},'Invitation created. The recipient can accept from their Team Pinboards inbox.');$('inviteEmail').value='';
});};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.addEventListener('offline',()=>{online=false;boardSay('Offline — changes are not saved.');updateControls();});
window.addEventListener('online',()=>{online=true;updateControls();if(boardId)void run(refreshAccess);});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&owner&&!locked)void run(async()=>{await check();if(boardId)await refreshAccess();});});
async function start(){
 if(new URLSearchParams(location.search).has('demo')){location.replace('../../demo.html#home');return;}
 try{
  db=await getAuthClient();if(!db){say('Account service is unavailable. Try again later.');$('teamSignIn').hidden=false;return;}
  const r=await db.auth.getUser();if(r.error||!isVerifiedMember(r.data?.user)){say('Sign in with a verified Kypyn account, then reopen Team Pinboards.');$('teamSignIn').hidden=false;return;}
  owner=r.data.user.id;generation++;
  db.auth.onAuthStateChange((event,session)=>{if(owner&&(!session||session.user?.id!==owner))lock('Account changed. Reload after signing in.');});
  await refreshLists();$('teamSignIn').hidden=true;app.hidden=false;app.inert=false;updateControls();say('Private collaboration · verified account.');
  setInterval(()=>{if(owner&&boardId&&!busy&&!locked&&document.visibilityState==='visible'&&navigator.onLine)void run(refreshAccess);},POLL);
 }catch(e){report(e);}
}
await start();
