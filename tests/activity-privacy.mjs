import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844}});
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='member',listeners=[];
 const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false,user_metadata:{full_name:'Synthetic account'}}:null;
 window.activityCalls=[];window.activitySignout=()=>{id=null;listeners.forEach(fn=>fn('SIGNED_OUT',null));};
 const pref=()=>localStorage.getItem('synthetic.analytics.optin')==='true';
 const q={select(){return q},eq(){return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:null,error:null}),then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject)}};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from:()=>q,
 rpc:async(name,args)=>{window.activityCalls.push({name,args});if(!id)return {error:{message:'denied'},data:null};if(name==='kypyn_activity_preference'){if(args.p_enabled!==null)localStorage.setItem('synthetic.analytics.optin',String(args.p_enabled));return {error:null,data:pref()};}if(name==='kypyn_record_activity')return {error:null,data:pref()};return {error:{message:'unsupported'},data:null};}};
}
`}));
try{
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8080/dashboard.html');
 const panel=page.locator('#activityPrivacyPanel');
 await panel.getByText('Optional activity analytics is off for your account.').waitFor();
 assert.equal(await page.evaluate(()=>activityCalls.filter(c=>c.name==='kypyn_record_activity').length),0);
 await panel.getByRole('button',{name:'Enable optional analytics'}).click();
 await panel.getByText('Optional activity analytics is enabled for your account.').waitFor();
 await page.waitForFunction(()=>activityCalls.some(c=>c.name==='kypyn_record_activity'));
 assert.deepEqual(await page.evaluate(()=>activityCalls.find(c=>c.name==='kypyn_record_activity').args),{p_component:'dashboard',p_viewport:'compact'});
 await page.reload();await panel.getByText('Optional activity analytics is enabled for your account.').waitFor();
 page.on('dialog',d=>d.accept());
 await panel.getByRole('button',{name:'Disable and delete activity'}).click();
 await panel.getByText('Optional activity analytics is off for your account.').waitFor();
 await page.reload();await panel.getByText('Optional activity analytics is off for your account.').waitFor();
 assert.equal(await page.evaluate(()=>activityCalls.filter(c=>c.name==='kypyn_record_activity').length),0);
 await page.evaluate(()=>activitySignout());await panel.waitFor({state:'hidden'});
 await page.goto('http://127.0.0.1:8080/dashboard.html?demo=1');await page.waitForURL('**/demo.html#home');
 assert.equal(await page.locator('#activityPrivacyPanel').count(),0);
 console.log('PASS optional activity default off, explicit opt-in, bounded payload, preference persistence, opt-out, sign-out and demo isolation');
}finally{await context.close();await browser.close();}
