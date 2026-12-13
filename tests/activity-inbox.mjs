import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
let id='account-a',listeners=[],enabled=false,items=[{id:'a1',kind:'document_edit',title:'Synthetic document',workspace_id:'w1',record_id:'r1',created_at:'2026-12-13T00:00:00Z',read_at:null}];
const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null,ok=data=>({data,error:null});
window.switchActivityUser=v=>{id=v;listeners.forEach(fn=>fn(v?'SIGNED_IN':'SIGNED_OUT',v?{user:user()}:null));};
return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,a)=>{
if(name!=='kypyn_activity_inbox_manage'||a.p_owner!==id)return {data:null,error:{message:'denied'}};
if(a.p_action==='read')return ok(id==='account-a'?{enabled,items}:{enabled:false,items:[]});
if(a.p_action==='configure'){enabled=a.p_enabled;return ok({ok:true});}
const x=items.find(v=>v.id===a.p_id);if(!x||id!=='account-a')return ok({ok:false});
if(a.p_action==='read_item')x.read_at=new Date().toISOString();
if(a.p_action==='unread_item')x.read_at=null;
if(a.p_action==='dismiss')items=items.filter(v=>v.id!==a.p_id);
return ok({ok:true});}};
}
`}));
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8080/activity-inbox.html');
 const list=page.locator('#activityList'),status=page.locator('#activityStatus');
 await list.getByText('Synthetic document',{exact:true}).waitFor();assert.equal(await page.locator('#activityEnabled').isChecked(),false);
 await page.locator('#activityEnabled').check();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Save activity preference'}).click();await status.getByText('New activity alerts enabled',{exact:false}).waitFor();
 await list.getByRole('button',{name:'Mark read',exact:true}).click();await list.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
 await list.getByRole('button',{name:'Mark unread',exact:true}).click();await status.getByText('1 unread activity alerts',{exact:false}).waitFor();
 await page.evaluate(()=>switchActivityUser('account-b'));await list.getByText('No current activity alerts.',{exact:true}).waitFor();assert.equal(await page.locator('#activityEnabled').isChecked(),false);
 await page.evaluate(()=>switchActivityUser('account-a'));await list.getByText('Synthetic document',{exact:true}).waitFor();page.once('dialog',d=>d.accept());await list.getByRole('button',{name:'Dismiss',exact:true}).click();await list.getByText('No current activity alerts.',{exact:true}).waitFor();
 await page.evaluate(()=>switchActivityUser(null));await page.locator('#activityContent').waitFor({state:'hidden'});assert.equal(await list.locator('li').count(),0);
 console.log('PASS activity opt-in, read/unread, dismiss and account isolation');
}finally{await context.close();await browser.close();}
