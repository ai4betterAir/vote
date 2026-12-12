import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='member';let listeners=[];
 const makeUser=()=>id?{id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false,user_metadata:{role:'master_admin',full_name:'Synthetic account'}}:null;
 window.switchRole=idValue=>{id=idValue;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:makeUser()}:null))};
 const all=[{workspace_id:'one',user_id:'member',role:'member'},{workspace_id:'one',user_id:'admin',role:'workspace_admin'},{workspace_id:'two',user_id:'other',role:'member'}];
 return {auth:{getUser:async()=>({data:{user:makeUser()},error:null}),getSession:async()=>({data:{session:id?{user:makeUser()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from(table){
 let filters={},opts={},columns;
 const run=()=>{if(id==='failure')return {error:{message:'unavailable'},data:null};let rows=table==='kypyn_platform_admins'?(id==='master'?[{user_id:id}]:[]):table==='kypyn_workspaces'?(id==='master'?[{id:'one',name:'Workspace One'},{id:'two',name:'Workspace Two'}]:[{id:'one',name:'Workspace One'}]):all.filter(m=>id==='master'||id==='admin'&&m.workspace_id==='one'||m.user_id===id);
 rows=rows.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));return {error:null,data:opts.head?null:rows,count:opts.count?rows.length:null}};
 const q={select(c,o={}){columns=c;opts=o;return q},eq(k,v){filters[k]=v;return q},order(){return q},limit(){return q},maybeSingle(){const x=run();return Promise.resolve({...x,data:x.data?.[0]||null})},then(resolve,reject){return Promise.resolve(run()).then(resolve,reject)}};return q;
 }};
}
`}));
try{
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8080/dashboard.html');
 const status=page.locator('#workspaceRoleStatus'),panel=page.locator('#workspaceRolePanel'),buttons=panel.getByRole('button',{name:'View membership count'});
 await page.waitForFunction(()=>document.querySelector('#workspaceRoleStatus')?.textContent.startsWith('Member ·'));
 assert.equal(await buttons.count(),0);assert.equal(await panel.getByText('Workspace Two',{exact:true}).count(),0);
 await page.evaluate(()=>switchRole('admin'));
 await page.waitForFunction(()=>document.querySelector('#workspaceRoleStatus')?.textContent.startsWith('Workspace Admin'));
 assert.equal(await buttons.count(),1);await buttons.click();await panel.getByText('2 workspace memberships',{exact:true}).waitFor();
 await page.evaluate(()=>switchRole('master'));
 await page.waitForFunction(()=>document.querySelector('#workspaceRoleStatus')?.textContent.startsWith('Master Admin'));
 assert.equal(await buttons.count(),2);
 await page.evaluate(()=>switchRole('failure'));await panel.getByText('Workspace permissions could not be verified.',{exact:false}).waitFor();assert.equal(await buttons.count(),0);
 await page.evaluate(()=>switchRole(null));await panel.waitFor({state:'hidden'});assert.equal(await buttons.count(),0);
 console.log('PASS server-backed role display, user metadata ignored, scoped controls, account switch, failure and sign-out');
}finally{await context.close();await browser.close();}
