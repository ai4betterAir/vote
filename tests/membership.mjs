import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
const target='22222222-2222-4222-8222-222222222222';
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
let id=localStorage.getItem('membership-test-user')||'admin',listeners=[];
const target='${target}',user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null,ok=data=>({data,error:null}),deny=()=>({data:null,error:{message:'denied'}});
window.switchMembershipUser=v=>{id=v;if(v)localStorage.setItem('membership-test-user',v);else localStorage.removeItem('membership-test-user');listeners.forEach(fn=>fn(v?'SIGNED_IN':'SIGNED_OUT',v?{user:user()}:null));};
return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(n,a)=>{if(n!=='kypyn_membership_manage'||!id||a.p_owner!==id)return deny();let g=JSON.parse(localStorage.getItem('membership-test-grant')||'{"plan":"free","revision":0,"expires_at":null}');
if(a.p_action==='read')return ok({plan:id===target?g.plan:'free',expires_at:id===target?g.expires_at:null,checkout_enabled:false});
if(id!=='admin')return deny();
if(a.p_action==='summary')return ok({plus_previews:g.plan==='plus'?1:0,team_previews:g.plan==='team'?1:0,checkout_enabled:false});
if(a.p_target!==target)return deny();
if(a.p_action==='inspect')return ok({...g,account_id:target,history:[]});
if(a.p_revision!==g.revision)return ok({ok:false});
if(a.p_action==='grant')g={plan:a.p_plan,revision:g.revision+1,expires_at:new Date(Date.now()+86400000*a.p_days).toISOString()};
else if(a.p_action==='revoke')g={plan:'free',revision:g.revision+1,expires_at:null};else return deny();
localStorage.setItem('membership-test-grant',JSON.stringify(g));return ok({ok:true});}};
}
`}));
try{const page=await context.newPage();const base='http://127.0.0.1:8080/';await page.goto(base+'membership-admin.html');
await page.locator('#membershipContent').waitFor();await page.locator('#target').fill(target);await page.getByRole('button',{name:'Inspect account'}).click();await page.locator('#targetActions').waitFor();
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Grant complimentary preview'}).click();await page.locator('#membershipStatus').getByText('Complimentary preview granted.').waitFor();
await page.evaluate(v=>switchMembershipUser(v),target);await page.locator('#membershipContent').waitFor({state:'hidden'});await page.goto(base+'membership.html');await page.locator('#membershipResult').getByText('Current membership: Plus',{exact:false}).waitFor();assert.equal(await page.getByText('Not available for purchase.').count(),2);
await page.evaluate(()=>switchMembershipUser('admin'));await page.goto(base+'membership-admin.html');await page.locator('#membershipContent').waitFor();await page.locator('#target').fill(target);await page.getByRole('button',{name:'Inspect account'}).click();await page.locator('#targetActions').waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Revoke preview'}).click();await page.locator('#membershipStatus').getByText('Preview revoked.').waitFor();
await page.evaluate(v=>switchMembershipUser(v),target);await page.goto(base+'membership.html');await page.locator('#membershipResult').getByText('Current membership: Free',{exact:false}).waitFor();await page.evaluate(()=>switchMembershipUser(null));await page.locator('#membershipContent').waitFor({state:'hidden'});console.log('PASS complimentary membership grant/revoke, member isolation and checkout disabled');
}finally{await context.close();await browser.close();}
