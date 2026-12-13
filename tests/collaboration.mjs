import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='admin',listeners=[],invites=[],members=[{user_id:'admin',role:'workspace_admin'}],history=[];
 const user=()=>id?{id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 const role=()=>members.find(m=>m.user_id===id)?.role;
 window.switchCollabUser=v=>{id=v;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(n,a)=>{
 const action=a.p_action,ok=data=>({data,error:null}),deny=()=>({data:null,error:{message:'denied'}});
 if(action==='inbox')return ok(invites.filter(x=>x.recipient_email===user()?.email&&x.state==='pending').map(x=>({...x,workspace_name:'Synthetic workspace'})));
 if(action==='accept'||action==='decline'){const x=invites.find(x=>x.id===a.p_invite&&x.recipient_email===user()?.email&&x.state==='pending');if(!x)return deny();x.state=action==='accept'?'accepted':'declined';if(action==='accept')members.push({user_id:id,role:'member'});return ok({ok:true});}
 if(role()!=='workspace_admin'||a.p_workspace!=='w')return deny();
 if(action==='overview')return ok({members,invites,history});
 if(action==='invite'){invites.push({id:'inv-'+invites.length,recipient_email:a.p_email,state:'pending',expires_at:'2027-01-01T00:00:00Z'});history.push({action:'membership:invite',occurred_at:'2026-12-13T00:00:00Z'});return ok({ok:true});}
 if(action==='remove_member'){members=members.filter(x=>x.user_id!==a.p_member||x.role!=='member');return ok({ok:true});}
 if(action==='revoke_invite'){const x=invites.find(x=>x.id===a.p_invite);if(x)x.state='revoked';return ok({ok:!!x});}
 return deny();},from(table){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(resolve,reject){const data=table==='kypyn_workspaces'&&role()?[{id:'w',name:'Synthetic workspace'}]:table==='kypyn_workspace_memberships'&&role()?[{workspace_id:'w',role:role()}]:[];return Promise.resolve({data,error:null}).then(resolve,reject)}};return q;}};
}
`}));
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8080/collaboration.html');
 await page.locator('#inviteForm').waitFor({state:'visible'});
 await page.locator('#inviteEmail').fill('member@example.invalid');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Create invitation'}).click();await page.locator('#sentInvites').getByText('member@example.invalid',{exact:true}).waitFor();
 await page.locator('#historyList').getByText('membership · invite',{exact:true}).waitFor();
 await page.evaluate(()=>switchCollabUser('outsider'));await page.locator('#inviteInbox').getByText('No pending invitations.').waitFor();await page.locator('#adminPanel').waitFor({state:'hidden'});
 await page.evaluate(()=>switchCollabUser('member'));await page.locator('#inviteInbox').getByText('Synthetic workspace',{exact:true}).waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Accept',exact:true}).click();await page.locator('#inviteInbox').getByText('No pending invitations.').waitFor();
 await page.evaluate(()=>switchCollabUser('admin'));const member=page.locator('#memberList li').filter({has:page.getByText('member',{exact:true})});await member.waitFor();page.once('dialog',d=>d.accept());await member.getByRole('button',{name:'Remove access'}).click();await member.waitFor({state:'detached'});
 await page.evaluate(()=>switchCollabUser(null));await page.locator('#collabContent').waitFor({state:'hidden'});assert.equal(await page.locator('#sentInvites li').count(),0);
 console.log('PASS invitation creation, recipient isolation, acceptance, member revocation, history and sign-out');
}finally{await context.close();await browser.close();}
