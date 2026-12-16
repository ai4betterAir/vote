import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',D='44444444-4444-4444-8444-444444444444';
const mock=`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',D='44444444-4444-4444-8444-444444444444';
 const emails={[A]:'owner@example.invalid',[B]:'viewer@example.invalid',[C]:'editor@example.invalid',[D]:'other@example.invalid'};
 let uid=sessionStorage.getItem('mock.team.user')||A,listeners=[];
 const user=()=>({id:uid,email:emails[uid],email_confirmed_at:'2026-12-12',is_anonymous:false});
 const data=()=>JSON.parse(localStorage.getItem('mock.team.data')||JSON.stringify({boards:[],invites:[]}));
 const persist=x=>localStorage.setItem('mock.team.data',JSON.stringify(x));
 const ok=data=>({data,error:null}), denied=()=>({data:null,error:{code:'42501'}});
 const role=(b)=>b?(b.owner===uid?'owner':b.members[uid]||null):null;
 const boardView=b=>({id:b.id,title:b.title,notes:b.notes,revision:b.revision,updated_at:b.updated_at});
 window.switchTeamAccount=next=>{uid=next;sessionStorage.setItem('mock.team.user',uid);listeners.forEach(f=>f('SIGNED_IN',{user:user()}));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:f=>{listeners.push(f);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,p)=>{
 if(name==='kypyn_native_read')return p.p_owner===uid?ok({revision:1,payload:{items:[
 {id:'private-a',title:'Private selected',text:'Review this text',tag:'Project',color:'teal',task:false,pinImage:{kind:'cloud',name:'private-file.jpg'}},
 {id:'private-trash',title:'Trashed secret',text:'Never share',task:false,pinboardDeletedAt:1},
 {id:'private-archive',title:'Archived secret',text:'Never share',task:false,archived:true},
 {id:'private-task',title:'Private task',text:'Never share',task:true}
 ],projects:[]}}):denied();
 if(name!=='kypyn_pinboard_collab')return denied();
 if(sessionStorage.getItem('mock.team.unavailable')==='yes')return {data:null,error:{code:'PGRST202'}};
 const s=data(),act=p.p_action;
 if(act==='list')return ok(s.boards.filter(b=>role(b)).map(b=>({id:b.id,title:b.title,role:role(b),revision:b.revision,updated_at:b.updated_at})));
 if(act==='inbox')return ok(s.invites.filter(i=>i.email===emails[uid]&&i.state==='pending').map(i=>({...i,title:s.boards.find(b=>b.id===i.board_id).title})));
 if(act==='create'){const b={id:crypto.randomUUID(),owner:uid,title:p.p_title,notes:p.p_notes,revision:1,updated_at:new Date().toISOString(),members:{},versions:[],activity:[]};s.boards.push(b);persist(s);return ok({ok:true,id:b.id,revision:1});}
 if(act==='accept'||act==='decline'){const i=s.invites.find(x=>x.id===p.p_invite&&x.email===emails[uid]&&x.state==='pending');if(!i)return denied();const b=s.boards.find(x=>x.id===i.board_id);i.state=act==='accept'?'accepted':'declined';if(act==='accept')b.members[uid]=i.role;persist(s);return ok({ok:true,id:b.id});}
 const b=s.boards.find(b=>b.id===p.p_board),r=role(b);if(!r)return denied();
 if(act==='detail'||act==='snapshot')return ok({board:boardView(b),role:r,members:r==='owner'?Object.entries(b.members).map(([user_id,role])=>({user_id,role,email:emails[user_id]})):[],invites:r==='owner'?s.invites.filter(i=>i.board_id===b.id):[],versions:r!=='viewer'?b.versions.map(v=>({revision:v.revision,saved_at:v.saved_at,actor_id:v.actor_id})):[],activity:r!=='viewer'?b.activity:[]});
 if(act==='version'){if(r==='viewer')return denied();const v=b.versions.find(x=>x.revision===p.p_revision);return v?ok(v):denied();}
 if(act==='save'){if(r==='viewer')return denied();if(b.revision!==p.p_revision)return ok({ok:false,conflict:true,revision:b.revision});b.versions.unshift({revision:b.revision,title:b.title,notes:b.notes,saved_at:b.updated_at,actor_id:uid});b.title=p.p_title;b.notes=p.p_notes;b.revision++;b.updated_at=new Date().toISOString();b.activity.unshift({id:b.revision,action:'saved',actor_id:uid,occurred_at:b.updated_at});persist(s);return ok({ok:true,revision:b.revision});}
 if(r!=='owner')return denied();
 if(act==='invite'){s.invites.push({id:crypto.randomUUID(),board_id:b.id,email:p.p_email,role:p.p_role,state:'pending',expires_at:'2027-01-01T00:00:00Z'});}
 else if(act==='set_role'){if(!b.members[p.p_member])return ok({ok:false});b.members[p.p_member]=p.p_role;}
 else if(act==='remove_member')delete b.members[p.p_member];
 else if(act==='revoke_invite'){const i=s.invites.find(x=>x.id===p.p_invite&&x.board_id===b.id);if(i)i.state='revoked';}
 else return denied();persist(s);return ok({ok:true});
 }};
}
`;
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 const context=await browser.newContext({viewport:engine===webkit?{width:390,height:844}:{width:1280,height:900}});
 await context.route('https://**/*',r=>r.abort());
 await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
  const open=async id=>{const p=await context.newPage();await p.addInitScript(id=>{if(!sessionStorage.getItem('mock.team.user'))sessionStorage.setItem('mock.team.user',id);},id);await p.goto(base+'components/personal/team.html');await p.locator('#teamApp').waitFor({state:'visible'});return p;};
  const a=await open(A);
  await a.getByRole('link',{name:'Skip to main content'}).focus();await a.keyboard.press('Enter');assert.equal(await a.evaluate(()=>document.activeElement?.id),'mainContent');
  await a.locator('#newBoard').focus();await a.keyboard.press('Enter');assert.equal(await a.evaluate(()=>document.activeElement?.id),'newTitle');await a.locator('#cancelCreate').focus();await a.keyboard.press('Enter');assert.equal(await a.evaluate(()=>document.activeElement?.id),'newBoard');
  await a.evaluate(()=>localStorage.setItem('seedlin.personal.v1',JSON.stringify([{id:'device-private',title:'Unselected device note',text:'Do not upload'}])));
  await a.locator('#newBoard').click();await a.locator('#newTitle').fill('Shared planning');
  await a.locator('#reviewCloud').click();await a.locator('#sourceList input[type=checkbox]').waitFor();
  assert.equal(await a.locator('#sourceList input[type=checkbox]').count(),1);assert.ok((await a.locator('#sourceList').innerText()).includes('Private selected'));
  await a.locator('#sourceList input[type=checkbox]').check();a.once('dialog',d=>d.accept());await a.locator('#createBoard').click();
  await a.locator('#boardRole').getByText('Owner',{exact:true}).waitFor();
  const shared=await a.evaluate(()=>JSON.parse(localStorage.getItem('mock.team.data')).boards[0]);
  assert.equal(shared.notes.length,1);assert.deepEqual(Object.keys(shared.notes[0]).sort(),['color','id','tag','text','title']);assert.equal(shared.notes[0].title,'Private selected');
  assert.notEqual(shared.notes[0].id,'private-a');assert.equal(await a.evaluate(()=>JSON.parse(localStorage.getItem('seedlin.personal.v1'))[0].title),'Unselected device note');
  const invite=async(email,role)=>{await a.locator('#inviteEmail').fill(email);await a.locator('#inviteRole').selectOption(role);a.once('dialog',d=>d.accept());await a.getByRole('button',{name:'Invite',exact:true}).click();await a.locator('#pendingInvites').getByText(email,{exact:false}).waitFor();};
  await invite('viewer@example.invalid','viewer');await invite('editor@example.invalid','editor');
  // Verify that background permission refresh does not replace an active member control.
  const b=await open(B);await b.getByRole('button',{name:'Accept',exact:true}).click();await b.locator('#boardRole').getByText('Can view',{exact:true}).waitFor();
  assert.equal(await b.getByRole('textbox',{name:'Shared note text'}).getAttribute('readonly'),'');assert.equal(await b.locator('#saveBoard').isVisible(),false);assert.equal(await b.locator('#ownerPanel').isVisible(),false);
  const c=await open(C);await c.getByRole('button',{name:'Accept',exact:true}).click();await c.locator('#boardRole').getByText('Can edit',{exact:true}).waitFor();
  await c.getByRole('textbox',{name:'Shared note text'}).fill('Edited by teammate');await c.locator('#saveBoard').click();await c.locator('#boardState').getByText(/^Saved revision 2/).waitFor();
  await a.locator('#refreshBoard').click();await a.waitForFunction(()=>document.querySelector('[aria-label="Shared note text"]')?.value==='Edited by teammate');
  const permission=a.getByRole('combobox',{name:'Permission for viewer@example.invalid'});
  await permission.focus();
  // A visibility-change refresh uses the same access routine as the background poll.
  await a.evaluate(()=>{document.activeElement.dataset.focusProbe='retained';document.dispatchEvent(new Event('visibilitychange'));});
  await a.waitForFunction(()=>!document.getElementById('refreshBoard').disabled);
  assert.equal(await a.evaluate(()=>document.activeElement?.dataset.focusProbe),'retained');
  const priorViewport=a.viewportSize();await a.setViewportSize({width:320,height:720});
  assert.ok(await a.locator('#mainContent').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'team main reflows at 320 CSS px');
  await a.setViewportSize(priorViewport);
  console.log('PASS '+engine.name()+': team skip navigation, create/cancel focus, polling focus and narrow layout');
  await a.getByRole('textbox',{name:'Shared note text'}).fill('Owner unsaved');await c.getByRole('textbox',{name:'Shared note text'}).fill('Newer teammate edit');await c.locator('#saveBoard').click();await c.locator('#boardState').getByText(/^Saved revision 3/).waitFor();
  // Remote text must not overwrite the owner's dirty working copy.
  await a.evaluate(()=>{const b=document.getElementById('saveBoard');if(!b.disabled)b.click();});await a.locator('#boardState').getByText('A newer revision exists',{exact:false}).waitFor();
  assert.equal(await a.getByRole('textbox',{name:'Shared note text'}).inputValue(),'Owner unsaved');assert.equal(await a.locator('#exportDraft').isVisible(),true);
  a.once('dialog',d=>d.accept());await a.locator('#refreshBoard').click();await a.waitForFunction(()=>document.querySelector('[aria-label="Shared note text"]')?.value==='Newer teammate edit');
  assert.ok(await a.locator('#versions').getByText(/Revision 1/).isVisible());
  a.once('dialog',d=>d.accept());await a.locator('#members .row').filter({hasText:'editor@example.invalid'}).getByRole('combobox').selectOption('viewer');
  await a.locator('#teamStatus').getByText('Permission updated.',{exact:true}).waitFor();
  await c.locator('#refreshBoard').click();await c.locator('#boardRole').getByText('Can view',{exact:true}).waitFor();assert.equal(await c.locator('#saveBoard').isVisible(),false);
  console.log('PASS '+engine.name()+': selected text-only copy, invitation acceptance, read-only viewer, editor save, stale revision draft, edit history');
  await a.locator('#refreshBoard').click();await a.locator('#members').getByText('viewer@example.invalid',{exact:true}).waitFor();
  a.once('dialog',d=>d.accept());await a.locator('#members .row').filter({hasText:'viewer@example.invalid'}).getByRole('button',{name:'Remove access'}).click();
  await a.locator('#teamStatus').getByText('Member removed.',{exact:true}).waitFor();
  await b.locator('#refreshBoard').click();await b.locator('#teamStatus').getByText('Access unavailable or removed',{exact:false}).waitFor();
  assert.equal(await b.locator('#boardPane').isVisible(),false);assert.equal(await b.locator('#sharedNotes').innerText(),'');
  await c.evaluate(D=>switchTeamAccount(D),D);await c.locator('#teamStatus').getByText('Account changed',{exact:false}).waitFor();assert.equal(await c.locator('#teamApp').isVisible(),false);
  const d=await open(D);assert.equal(await d.locator('#boardList button').count(),0);assert.equal(await d.locator('#inviteInbox button').count(),0);
  const unavailable=await context.newPage();await unavailable.addInitScript(()=>sessionStorage.setItem('mock.team.unavailable','yes'));await unavailable.goto(base+'components/personal/team.html');await unavailable.locator('#teamStatus').getByText('service is not enabled',{exact:false}).waitFor();assert.equal(await unavailable.locator('#teamApp').isVisible(),false);
  console.log('PASS '+engine.name()+': access revocation, account switch lock and unavailable backend gating');
  // Seed a board at the supported 100-note limit in the mock only; exercise the normal editor/save UI.
  await a.evaluate(A=>{const s=JSON.parse(localStorage.getItem('mock.team.data'));s.boards.push({id:crypto.randomUUID(),owner:A,title:'Scale board',notes:Array.from({length:100},(_,i)=>({id:crypto.randomUUID(),title:'Shared '+i,text:'Test note '+i,color:'green',tag:'Work'})),revision:1,updated_at:new Date().toISOString(),members:{},versions:[],activity:[]});localStorage.setItem('mock.team.data',JSON.stringify(s));},A);
  await a.locator('#refreshBoards').click();await a.getByRole('button',{name:'Scale board · Owner'}).click();
  await a.locator('#boardRole').getByText('Owner',{exact:true}).waitFor();
  assert.equal(await a.locator('#sharedNotes .note').count(),100);assert.equal(await a.locator('#addSharedNote').isDisabled(),true);
  await a.locator('#sharedNotes .note').last().getByRole('textbox',{name:'Shared note text'}).fill('Final note updated');
  await a.locator('#saveBoard').click();await a.locator('#boardState').getByText(/^Saved revision 2/).waitFor();
  const scale=await a.evaluate(()=>JSON.parse(localStorage.getItem('mock.team.data')).boards.find(b=>b.title==='Scale board'));
  assert.equal(scale.notes.length,100);assert.equal(scale.notes[99].text,'Final note updated');
  console.log('PASS '+engine.name()+': 100-note team board, add limit and revision-safe saving');
 }finally{await context.close();await browser.close();}
}
