import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:320,height:700}});
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
let id='a',listeners=[];
const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null,ok=data=>({data,error:null});
window.switchUsageUser=v=>{id=v;listeners.forEach(fn=>fn(v?'SIGNED_IN':'SIGNED_OUT',v?{user:user()}:null));};
return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(n,a)=>n==='kypyn_usage_preview'&&a.p_owner===id?ok({plan:id==='a'?'plus':'free',mode:'advisory_preview',enforcement_enabled:false,checkout_enabled:false,private_files:{count:id==='a'?2:0,known_bytes:id==='a'?1048576:0,unknown_size_count:id==='a'?1:0,proposed_limit_bytes:262144000},workspace_memberships:{count:0,proposed_limit:3},reminders:{count:id==='a'?26:0,proposed_limit:25}}):{data:null,error:{message:'denied'}}};
}
`}));
try{const page=await context.newPage();await page.goto('http://127.0.0.1:8080/usage.html');await page.locator('#usageContent').waitFor();
await page.locator('#usageRows').getByText('1 files have unknown size; total incomplete').waitFor();
assert.equal(await page.locator('#usageRows').getByText('Above proposed allowance',{exact:true}).count(),1);
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+3));
await page.evaluate(()=>switchUsageUser('b'));await page.locator('#usagePlan').getByText('Free membership',{exact:false}).waitFor();assert.equal(await page.locator('#usageRows').getByText('Above proposed allowance',{exact:true}).count(),0);
await page.evaluate(()=>switchUsageUser(null));await page.locator('#usageContent').waitFor({state:'hidden'});assert.equal(await page.locator('#usageRows tr').count(),0);
console.log('PASS advisory usage, incomplete storage metadata, account switching, sign-out and narrow viewport');
}finally{await context.close();await browser.close();}
