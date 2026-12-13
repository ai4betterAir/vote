import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
let id='account-a',listeners=[],reminders=[],settings={tasks:true,meetings:true,messages:true,invitations:true,deadlines:true,reminders:true};
const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null,ok=data=>({data,error:null});
window.switchNotificationUser=v=>{id=v;listeners.forEach(fn=>fn(v?'SIGNED_IN':'SIGNED_OUT',v?{user:user()}:null));};
return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,a)=>{
if(name==='kypyn_notification_manage'){if(a.p_owner!==id)return {data:null,error:{message:'denied'}};
if(a.p_action==='read')return ok({settings:id==='account-a'?settings:{tasks:true,meetings:true,messages:true,invitations:true,deadlines:true,reminders:true},reminders:id==='account-a'?reminders:[]});
if(a.p_action==='preferences'){settings=a.p_settings;return ok({ok:true});}
if(a.p_action==='create'){reminders.push({id:'r1',title:a.p_title,start_date:a.p_date,clock_time:a.p_time,repeat:a.p_repeat,until_date:a.p_until,revision:1});return ok({ok:true});}
if(a.p_action==='delete'){reminders=[];return ok({ok:true});}}
if(name==='kypyn_native_read')return ok({payload:{items:id==='account-a'?[{task:true,title:'Synthetic overdue task',date:'2026-01-01',done:false}]:[]}});
if(name==='kypyn_direct_chat')return ok({unread:id==='account-a'?2:0});
if(name==='kypyn_collaboration')return ok(id==='account-a'?[{workspace_name:'Synthetic invitation'}]:[]);
return ok(null);},from(){const q={select(){return q},eq(){return q},gte(){return q},lte(){return q},order(){return q},limit(){return q},then(resolve,reject){return Promise.resolve(ok([])).then(resolve,reject)}};return q;}};
}
`}));
try{
const page=await context.newPage();await page.goto('http://127.0.0.1:8080/notifications.html');
await page.locator('#notifyList').getByText('Synthetic overdue task',{exact:true}).waitFor();
await page.locator('#notifyList').getByText('2 unread private messages',{exact:true}).waitFor();
await page.locator('#notifyList').getByText('Synthetic invitation',{exact:true}).waitFor();
await page.locator('#pref-tasks').uncheck();await page.getByRole('button',{name:'Save preferences'}).click();
await page.locator('#notifyStatus').getByText('Change saved.',{exact:true}).waitFor();
assert.equal(await page.locator('#notifyList').getByText('Synthetic overdue task',{exact:true}).count(),0);
await page.locator('#reminderTitle').fill('Synthetic recurring reminder');await page.locator('#reminderRepeat').selectOption('Daily');await page.getByRole('button',{name:'Create reminder'}).click();
await page.locator('#reminderList').getByText('Synthetic recurring reminder',{exact:true}).waitFor();
await page.locator('#notifyList').getByText('Synthetic recurring reminder',{exact:true}).first().waitFor();
await page.evaluate(()=>switchNotificationUser('account-b'));await page.locator('#reminderList').getByText('No personal reminders.',{exact:true}).waitFor();
assert.equal(await page.locator('#notifyList').getByText('2 unread private messages',{exact:true}).count(),0);
await page.evaluate(()=>switchNotificationUser(null));await page.locator('#notifyContent').waitFor({state:'hidden'});assert.equal(await page.locator('#reminderList li').count(),0);
console.log('PASS notification aggregation, preferences, reminder creation and account isolation');
}finally{await context.close();await browser.close();}
