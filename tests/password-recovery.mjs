import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const browser=await chromium.launch();
const context=await browser.newContext();
const page=await context.newPage();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const fragment=new URLSearchParams(location.hash.slice(1));
 const params=new URLSearchParams(location.search);
 const user={id:'synthetic-user',email:'test@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z',is_anonymous:false,user_metadata:{full_name:'Test User'}};
 const valid=fragment.get('access_token')==='synthetic-recovery'&&fragment.get('type')==='recovery';
 let session=valid||params.has('ordinary')?{user,access_token:valid?'synthetic-recovery':'ordinary-token'}:null;
 let listener;window.authCalls=[];
 window.changeAccount=()=>{session={user:{...user,id:'different-user'},access_token:'different-token'}};
 return {auth:{
 getSession:async()=>({data:{session},error:null}),
 getUser:async token=>({data:{user:session&&(!token||token===session.access_token)?session.user:null},error:null}),
 onAuthStateChange:fn=>{listener=fn;if(valid)queueMicrotask(()=>listener('PASSWORD_RECOVERY',session));return {data:{subscription:{unsubscribe(){}}}}},
 resetPasswordForEmail:async(email,options)=>{window.authCalls.push({method:'reset',email,options});return {data:{},error:null}},
 updateUser:async payload=>{window.authCalls.push({method:'update'});return {data:{user},error:null}},
 signOut:async options=>{window.authCalls.push({method:'signOut',scope:options.scope});if(options.scope==='global'&&params.has('failGlobal'))return {error:{message:'Synthetic network failure'}};session=null;listener?.('SIGNED_OUT',null);return {error:null}}
 }};
}
`}));
const heading=name=>page.getByRole('heading',{name,exact:true});
const update=()=>page.getByRole('button',{name:'Update password',exact:true});
const ready=()=>page.waitForFunction(()=>!document.querySelector('#authForm button[type=submit]').disabled);
async function openRecovery(extra=''){await page.goto(base+'privacy.html');await page.goto(base+'kypy-signin.html'+extra+'#type=recovery&access_token=synthetic-recovery');await heading('Set a new password').waitFor();await ready();}
async function fillPasswords(a='Synthetic-password-2026',b=a){await page.locator('#newPassword').fill(a);await page.locator('#confirmNew').fill(b)}
try{
 await page.goto(base+'kypy-signin.html?forgot=1');await heading('Reset your password').waitFor();await ready();
 await page.locator('#email').fill('test@example.invalid');await page.getByRole('button',{name:'Send reset link'}).click();
 await page.getByText('If your account is eligible, a password reset email will arrive shortly.',{exact:false}).waitFor();
 assert.deepEqual(await page.evaluate(()=>authCalls[0]),{method:'reset',email:'test@example.invalid',options:{redirectTo:base+'kypy-signin.html'}});
 await page.goto(base+'kypy-signin.html?mode=recovery&ordinary=1');await heading('Reset your password').waitFor();
 assert.equal(await update().count(),0);
 await page.goto(base+'privacy.html');await page.goto(base+'kypy-signin.html#type=recovery&error_code=otp_expired');await heading('Reset your password').waitFor();await page.waitForURL(u=>!u.hash.includes('error_code'));
 await openRecovery();await page.waitForURL(u=>!u.hash.includes('access_token'));
 await fillPasswords('Synthetic-password-2026','Different-password-2026');await update().click();await page.getByText('Passwords do not match.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>authCalls.length),0);
 await fillPasswords();await page.evaluate(()=>changeAccount());await update().click();await heading('Reset your password').waitFor();assert.equal(await page.evaluate(()=>authCalls.length),0);
 await openRecovery();await fillPasswords();await update().click();await page.getByText('Password updated successfully. Sign in again on your devices.',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>authCalls),[{method:'update'},{method:'signOut',scope:'global'}]);
 await openRecovery('?failGlobal=1');await fillPasswords();await update().click();await page.getByText('Password updated and this browser signed out. Other sessions may remain active;', {exact:false}).waitFor();
 assert.deepEqual(await page.evaluate(()=>authCalls),[{method:'update'},{method:'signOut',scope:'global'},{method:'signOut',scope:'local'}]);
 console.log('PASS mocked reset request, invalid/expired recovery, mismatch, changed account, successful update, global sign-out and fallback');
}finally{await context.close();await browser.close();}
