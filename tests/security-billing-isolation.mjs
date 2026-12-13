import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const mock=`
export function createClient(){
 let id='admin',verified=true,blocked=false,hold=false,release=null,finished=false,listeners=[];
 const user=()=>id?{id,email_confirmed_at:verified?'2026-12-13':null,is_anonymous:false}:null;
 const ok=data=>({data,error:null});
 window.testAccount=(next,confirmed=true,event)=>{id=next;verified=confirmed;for(const fn of listeners)fn(event||(next?'SIGNED_IN':'SIGNED_OUT'),next?{user:user()}:null);};
 window.testFailure=v=>blocked=v;
 window.testHold=()=>{hold=true;finished=false;};
 window.testPending=()=>Boolean(release);
 window.testRelease=()=>{const fn=release;release=null;fn?.();};
 window.testFinished=()=>finished;
 return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
   const original=id;
   if(!original||!verified||args.p_owner!==original||blocked)return {data:null,error:{message:'denied'}};
   const data=name==='kypyn_account_security'?{verified_session:true,master_admin:original==='admin',verified_factors:original==='admin'?1:0,mfa_session:original==='admin',mfa_enforced:false}:name==='kypyn_billing_test_read'?{mode:'sandbox_only',checkout_enabled:false,subscriptions:original==='admin'?[{plan:'plus',interval_name:'month',status:'active',period_end:'2027-01-13T00:00:00Z',cancel_at_period_end:true}]:[]}:null;
   if(hold){hold=false;await new Promise(ok=>release=ok);finished=true;}
   return ok(data);
 }};
}
`;
for(const [label,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch();
 try{
  for(const config of [{path:'account-security.html',content:'#securityContent',details:'#securityDetails',retry:'#securityRetry',initial:'Granted',other:'Not granted'},{path:'billing.html?result=returned',content:'#billingContent',details:'#billingList',retry:'#billingRetry',initial:'Cancellation scheduled',other:'No sandbox subscription records.'}]){
   const context=await browser.newContext({viewport:{width:320,height:700},serviceWorkers:'block'});
   try{
    await context.route('https://**/*',r=>r.abort());
    await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
    const page=await context.newPage();
    await page.goto(base+config.path);
    const panel=page.locator(config.content),details=page.locator(config.details);
    await panel.waitFor();await details.getByText(config.initial,{exact:false}).first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+3));
    await page.evaluate(()=>testHold());await page.locator(config.retry).click();
    await page.waitForFunction(()=>testPending());
    await page.evaluate(()=>testAccount('ordinary'));await details.getByText(config.other,{exact:false}).waitFor();
    await page.evaluate(()=>testRelease());await page.waitForFunction(()=>testFinished());
    await page.waitForTimeout(50);
    await details.getByText(config.other,{exact:false}).waitFor();
    assert.equal(await details.getByText(config.initial,{exact:config.path==='account-security.html'}).count(),0);
    await page.evaluate(()=>testFailure(true));await page.locator(config.retry).click();
    await page.getByText(config.path==='account-security.html'?'Security status could not be verified.':'Billing status could not be confirmed.',{exact:true}).waitFor();
    await panel.waitFor({state:'hidden'});assert.equal(await details.textContent(),'');
    await page.evaluate(()=>testFailure(false));await page.locator(config.retry).click();await panel.waitFor();
    await page.evaluate(()=>testAccount('unverified',false));await panel.waitFor({state:'hidden'});
    assert.equal(await details.textContent(),'');
    await page.evaluate(()=>testAccount('admin'));await panel.waitFor();
    await page.evaluate(()=>testAccount(null));await panel.waitFor({state:'hidden'});
    assert.equal(await details.textContent(),'');
    console.log('PASS '+label+' '+config.path+' verified account, delayed response isolation, denial, unverified user, sign-out and 320px layout');
   }finally{await context.close();}
  }
 }finally{await browser.close();}
}
