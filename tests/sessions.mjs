import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const browser=await chromium.launch();
const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
const key='synthetic.auth.session';
export function createClient(url,keyArg,options){
 window.clientCreations=(window.clientCreations||0)+1;window.authOptions=options?.auth;window.authCalls=[];
 const listeners=[];const read=()=>JSON.parse(localStorage.getItem(key)||'null');
 const notify=(event,session)=>listeners.forEach(fn=>fn(event,session));
 const user=id=>({id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z',is_anonymous:false,user_metadata:{full_name:'Synthetic '+id}});
 const session=id=>({user:user(id),access_token:'mock-'+id});
 window.setSyntheticAccount=id=>{const next=id?session(id):null;if(next)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key);notify(id?'SIGNED_IN':'SIGNED_OUT',next)};
 window.addEventListener('storage',e=>{if(e.key===key)notify(e.newValue?'SIGNED_IN':'SIGNED_OUT',read())});
 return {auth:{getSession:async()=>({data:{session:read()},error:null}),getUser:async()=>({data:{user:read()?.user||null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}},signOut:async({scope})=>{window.authCalls.push(scope);window.setSyntheticAccount(null);return {error:null}}}};
}
`}));
const a=await context.newPage(),b=await context.newPage();
try{
 await a.goto(base+'kypy-signin.html');await a.waitForFunction(()=>typeof window.setSyntheticAccount==='function');
 await a.evaluate(()=>setSyntheticAccount('alpha'));await a.reload();
 await a.locator('#accountPanel').waitFor();assert.equal(await a.locator('#accountEmail').innerText(),'alpha@example.invalid');
 assert.deepEqual(await a.evaluate(()=>authOptions),{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true});
 await b.goto(base+'profile.html');await b.locator('#hubContent').waitFor();assert.equal(await b.locator('#profileEmail').innerText(),'alpha@example.invalid');assert.equal(await b.evaluate(()=>clientCreations),1);
 await a.evaluate(()=>setSyntheticAccount('beta'));await b.getByText('beta@example.invalid',{exact:true}).waitFor();await a.getByText('beta@example.invalid',{exact:true}).waitFor();
 await a.getByRole('button',{name:'Sign out',exact:true}).click();await b.locator('#hubContent').waitFor({state:'hidden'});await a.locator('#authForm').waitFor();
 await a.waitForFunction(()=>typeof window.setSyntheticAccount==='function');await a.evaluate(()=>setSyntheticAccount('gamma'));await a.reload();await a.locator('#accountPanel').waitFor();
 await a.evaluate(()=>{window.confirm=()=>false});await a.getByRole('button',{name:'Sign out of all devices'}).click();assert.equal(await a.evaluate(()=>authCalls.length),0);
 await a.evaluate(()=>{window.confirm=()=>true;const old=window.setSyntheticAccount;window.setSyntheticAccount=id=>{sessionStorage.setItem('lastSignOutScope',authCalls.at(-1)||'');old(id)}});
 await a.getByRole('button',{name:'Sign out of all devices'}).click();await a.locator('#authForm').waitFor();assert.equal(await a.evaluate(()=>sessionStorage.getItem('lastSignOutScope')),'global');
 await b.locator('#hubContent').waitFor({state:'hidden'});
 console.log('PASS session persistence, shared client, account switch, cross-tab sign-out and global sign-out confirmation');
}finally{await context.close();await browser.close();}
