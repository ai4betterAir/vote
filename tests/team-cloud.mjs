import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='admin',listeners=[],records=[],messages=[];
 const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 const role=()=>id==='admin'?'workspace_admin':id==='member'?'member':null;
 window.switchTeamUser=v=>{id=v;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(n,a)=>{if(n==='kypyn_message_manage'){const m=messages.find(x=>x.id===a.p_message&&x.workspace_id===a.p_workspace);if(!m||!role()||m.removed_at||m.revision!==a.p_revision)return {data:false,error:null};if(a.p_action==='edit'&&m.sender_id===id){m.body=a.p_body;m.edited_at=new Date().toISOString();}else if(a.p_action==='remove'&&(m.sender_id===id||role()==='workspace_admin')){m.body='[Message removed]';m.removed_at=new Date().toISOString();}else return {data:false,error:null};m.revision++;return {data:true,error:null};}if(role()!=='workspace_admin')return {data:false,error:null};const x=records.find(x=>x.id===a.p_id&&x.revision===a.p_revision);if(!x)return {data:false,error:null};Object.assign(x,{title:a.p_title,description:a.p_description,due_date:a.p_due,status:a.p_status,revision:x.revision+1});return {data:true,error:null};},from(table){let filters={},payload;
 const run=()=>{if(table==='kypyn_workspaces')return {data:role()?[{id:'w',name:'Synthetic workspace'}]:[],error:null};
 if(table==='kypyn_workspace_memberships')return {data:role()?[{workspace_id:'w',role:role()}]:[],error:null};
 if(!role())return {data:[],error:null};const rows=table==='kypyn_team_records'?records:messages;
 if(payload){if(table==='kypyn_team_records'&&role()!=='workspace_admin')return {data:null,error:{message:'denied'}};rows.push({...payload,id:'row-'+rows.length,revision:1,sender_id:id,created_at:new Date().toISOString()});}
 return {data:rows.filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v)),error:null};};
 const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},limit(){return q},insert(v){payload=v;return q},maybeSingle:async()=>({data:role()?{role:role()}:null,error:null}),then(resolve,reject){return Promise.resolve(run()).then(resolve,reject)}};return q;}};
}
`}));
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8080/team-cloud.html?view=event');
 const list=page.locator('#teamList');await page.locator('#recordForm').waitFor({state:'visible'});
 await page.locator('#recordTitle').fill('Shared event');page.once('dialog',d=>d.accept());await page.locator('#recordSave').click();await list.getByText('Shared event',{exact:true}).waitFor();
 await list.getByRole('button',{name:'Edit'}).click();await page.locator('#recordTitle').fill('Updated event');page.once('dialog',d=>d.accept());await page.locator('#recordSave').click();await list.getByText('Updated event',{exact:true}).waitFor();
 await page.evaluate(()=>switchTeamUser('member'));await list.getByText('Updated event',{exact:true}).waitFor();await page.locator('#recordForm').waitFor({state:'hidden'});
 await page.goto('http://127.0.0.1:8080/team-cloud.html?view=chat');await page.locator('#messageForm').waitFor({state:'visible'});await page.locator('#messageBody').fill('Synthetic shared message');await page.getByRole('button',{name:'Send message'}).click();await list.getByText('Synthetic shared message',{exact:true}).waitFor();
 await list.getByRole('button',{name:'Edit message'}).click();await page.locator('#messageBody').fill('Edited synthetic message');await page.getByRole('button',{name:'Save edit'}).click();await list.getByText('Edited synthetic message',{exact:true}).waitFor();await list.getByText('Edited',{exact:true}).waitFor();
 await page.evaluate(()=>switchTeamUser('member'));await list.getByText('Edited synthetic message',{exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector('#teamList button'));assert.equal(await list.getByRole('button',{name:'Remove message'}).count(),0);
 await page.evaluate(()=>switchTeamUser('admin'));await list.getByRole('button',{name:'Remove message'}).waitFor();page.once('dialog',d=>d.accept());await list.getByRole('button',{name:'Remove message'}).click();await list.getByText('[Message removed]',{exact:true}).waitFor();assert.equal(await list.getByText('Edited synthetic message',{exact:true}).count(),0);
 await page.evaluate(()=>switchTeamUser('outsider'));await page.locator('#teamStatus').getByText('No assigned workspaces',{exact:false}).waitFor();assert.equal(await list.locator('li').count(),0);assert.equal(await page.locator('#teamContent').isHidden(),true);
 console.log('PASS shared workspace event create/update, member read, chat send, outsider isolation');
}finally{await context.close();await browser.close();}
