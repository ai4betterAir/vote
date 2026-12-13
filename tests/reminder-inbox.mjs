import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
let id='account-a',listeners=[],enabled=false,zone='UTC',items=[{id:'r1',title:'Synthetic due reminder',due_at:'2026-12-13T00:00:00Z',read_at:null,snoozed_until:null}];
const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null,ok=data=>({data,error:null});
window.switchInboxUser=v=>{id=v;listeners.forEach(fn=>fn(v?'SIGNED_IN':'SIGNED_OUT',v?{user:user()}:null));};
return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,a)=>{
if(name!=='kypyn_reminder_inbox_manage'||a.p_owner!==id)return {data:null,error:{message:'denied'}};
if(a.p_action==='read')return ok(id==='account-a'?{enabled,timezone:zone,items}:{enabled:false,timezone:'UTC',items:[]});
if(a.p_action==='configure'){enabled=a.p_enabled;zone=a.p_timezone;return ok({ok:true});}
const x=items.find(v=>v.id===a.p_id);if(!x)return ok({ok:false});
if(a.p_action==='snooze'){x.snoozed_until=new Date(Date.now()+a.p_minutes*60000).toISOString();x.read_at=null;}
if(a.p_action==='read_item'){x.read_at=new Date().toISOString();x.snoozed_until=null;}
if(a.p_action==='unread_item'){x.read_at=null;x.snoozed_until=null;}
if(a.p_action==='dismiss')items=items.filter(v=>v.id!==a.p_id);
return ok({ok:true});}};
}
`}));
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8080/reminder-inbox.html');
 const list=page.locator('#inboxList'),status=page.locator('#inboxStatus');
 await list.getByText('Synthetic due reminder',{exact:true}).waitFor();assert.equal(await page.locator('#scheduledEnabled').isChecked(),false);
 await page.locator('#scheduledEnabled').check();await page.locator('#zone').fill('Australia/Sydney');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Save delivery settings'}).click();await status.getByText('Scheduled generation enabled',{exact:false}).waitFor();
 await page.locator('#snoozeMinutes').selectOption('30');await list.getByRole('button',{name:'Snooze',exact:true}).click();await list.getByText('Snoozed until',{exact:false}).waitFor();
 await list.getByRole('button',{name:'Mark read',exact:true}).click();await list.getByRole('button',{name:'Mark unread',exact:true}).waitFor();
 await list.getByRole('button',{name:'Mark unread',exact:true}).click();await status.getByText('1 unread due reminders',{exact:false}).waitFor();
 await page.evaluate(()=>switchInboxUser('account-b'));await list.getByText('No saved reminder notifications.',{exact:true}).waitFor();assert.equal(await page.locator('#scheduledEnabled').isChecked(),false);
 await page.evaluate(()=>switchInboxUser('account-a'));await list.getByText('Synthetic due reminder',{exact:true}).waitFor();page.once('dialog',d=>d.accept());await list.getByRole('button',{name:'Dismiss',exact:true}).click();await list.getByText('No saved reminder notifications.',{exact:true}).waitFor();
 await page.evaluate(()=>switchInboxUser(null));await page.locator('#inboxContent').waitFor({state:'hidden'});assert.equal(await list.locator('li').count(),0);
 console.log('PASS scheduled inbox opt-in, time zone, snooze, read/unread, dismiss and account switch');
}finally{await context.close();await browser.close();}
