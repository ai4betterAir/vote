import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='admin',listeners=[],editors=[],assigned=null,versions=[];
 const doc={id:'22222222-2222-4222-8222-222222222222',kind:'document',title:'Shared document',description:'Original',revision:1,status:'active'};
 const task={id:'33333333-3333-4333-8333-333333333333',kind:'task',title:'Shared task',description:'Task text',revision:1,status:'planned'};
 const user=()=>id?{id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 window.switchRecordUser=v=>{id=v;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 window.forceRecordConflict=()=>doc.revision++;
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(n,a)=>{
 const ok=data=>({data,error:null}),deny=()=>({data:null,error:{message:'denied'}});if(n!=='kypyn_record_collaborate'||!['admin','member'].includes(id))return deny();
 const r=a.p_record===doc.id?doc:task,admin=id==='admin',canEdit=r.kind==='document'&&(admin||editors.includes(id));
 if(a.p_action==='detail')return ok({record:{...r},admin,can_edit:canEdit,assigned_to_me:assigned===id,assigned:admin?assigned:null,editors:admin?editors:[],members:admin?[{user_id:'admin',role:'workspace_admin'},{user_id:'member',role:'member'}]:[],versions:canEdit?versions:[]});
 if(a.p_action==='grant_editor'&&admin){editors.push(a.p_member);return ok({ok:true});}
 if(a.p_action==='edit_document'&&canEdit){if(a.p_revision!==r.revision)return ok({ok:false});versions.unshift({revision:r.revision,title:r.title,description:r.description,saved_at:'2026-12-13T00:00:00Z'});r.revision++;r.title=a.p_title;r.description=a.p_body;return ok({ok:true});}
 if(a.p_action==='revoke_editor'&&admin){editors=editors.filter(x=>x!==a.p_member);return ok({ok:true});}
 if(a.p_action==='assign'&&admin){assigned=a.p_member;return ok({ok:true});}
 if(a.p_action==='task_status'&&(admin||assigned===id)){r.status=a.p_status;r.revision++;return ok({ok:true});}
 return deny();}};
}
`}));
try{
 const page=await context.newPage(),url='http://127.0.0.1:8080/record-collaboration.html?workspace=11111111-1111-4111-8111-111111111111&record=';
 await page.goto(url+'22222222-2222-4222-8222-222222222222');
 await page.locator('#adminControls').waitFor({state:'visible'});
 await page.locator('#memberPick').selectOption('member');page.once('dialog',d=>d.accept());await page.locator('#grant').click();await page.locator('#editorList').getByText('member',{exact:false}).waitFor();
 await page.evaluate(()=>switchRecordUser('member'));await page.locator('#adminControls').waitFor({state:'hidden'});await page.locator('#docForm').waitFor({state:'visible'});
 await page.locator('#docBody').fill('Edited text');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Save new revision'}).click();await page.locator('#recordSummary').getByText('Edited text',{exact:true}).waitFor();await page.locator('#versionList').getByText('Revision 1',{exact:false}).waitFor();
 await page.evaluate(()=>forceRecordConflict());await page.locator('#docBody').fill('Unsaved conflict');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Save new revision'}).click();await page.locator('#recordStatus').getByText('Conflict:',{exact:false}).waitFor();assert.equal(await page.locator('#docBody').inputValue(),'Unsaved conflict');
 await page.evaluate(()=>switchRecordUser('admin'));await page.locator('#editorList').getByRole('button',{name:'Revoke editing'}).waitFor();page.once('dialog',d=>d.accept());await page.locator('#editorList').getByRole('button',{name:'Revoke editing'}).click();await page.locator('#editorList li').waitFor({state:'detached'});
 await page.evaluate(()=>switchRecordUser('member'));await page.locator('#docForm').waitFor({state:'hidden'});await page.locator('#recordSummary').getByText('Edited text',{exact:true}).waitFor();assert.equal(await page.locator('#versionList').getByText('Revision 1',{exact:false}).count(),0);
 await page.goto(url+'33333333-3333-4333-8333-333333333333');await page.locator('#adminControls').waitFor({state:'visible'});await page.locator('#memberPick').selectOption('member');page.once('dialog',d=>d.accept());await page.locator('#grant').click();await page.locator('#assignment').getByText('Assigned to: member',{exact:true}).waitFor();
 await page.evaluate(()=>switchRecordUser('member'));await page.locator('#assignment').getByText('Assigned to you.',{exact:true}).waitFor();await page.locator('#taskState').selectOption('completed');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Update task status'}).click();await page.locator('#recordRevision').getByText('completed',{exact:false}).waitFor();
 await page.evaluate(()=>switchRecordUser('outsider'));await page.locator('#detail').waitFor({state:'hidden'});assert.equal(await page.locator('#recordSummary').textContent(),'');
 console.log('PASS delegated editing, versions, conflict preservation, revocation and assigned task status');
}finally{await context.close();await browser.close();}
