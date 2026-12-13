import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
const origin='http://127.0.0.1:8080';
let hold=false,release,waiting=false;
await context.route('**/components/meetings/provider-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><button id="syncCalendars">Sync</button><p id="calendarSyncStatus"></p><button id="googleDisconnect">Disconnect Google</button><button id="zoomDisconnect">Disconnect Zoom</button><script>window.imports=[];window.addEventListener("surma-calendar-import",e=>window.imports=e.detail)</script><script type="module" src="calendar-sync.js"></script>'}));
await context.route('**/assets/surma-account-nav.js?v=google-link-1',r=>r.fulfill({contentType:'application/javascript',body:`
let user={id:'synthetic',email_confirmed_at:'2026-12-12',is_anonymous:false},listeners=[];
window.signOutProviderTest=()=>{user=null;listeners.forEach(fn=>fn('SIGNED_OUT',null));};
export const accountClient={auth:{getUser:async()=>({data:{user},error:null}),getSession:async()=>({data:{session:user?{user,access_token:'synthetic'}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}}};
`}));
await context.route('https://icdbowlocgwbksstritz.supabase.co/functions/v1/meeting-oauth',async route=>{
 const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers});return;}
 const {provider}=route.request().postDataJSON();
 if(hold&&provider==='google'){waiting=true;await new Promise(resolve=>release=resolve);}
 await route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({items:[{id:'same-id',title:provider+' meeting',start:'2026-12-13T00:00:00Z',duration:60}],next:''})});
});
try{
 const page=await context.newPage();await page.goto(origin+'/components/meetings/provider-test.html');
 await page.waitForFunction(()=>window.imports.length===2);
 const ids=await page.evaluate(()=>window.imports.map(x=>x.id));assert.equal(new Set(ids).size,2);
 hold=true;await page.locator('#syncCalendars').click();
 for(let i=0;i<100&&!waiting;i++)await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(waiting,true);await page.locator('#googleDisconnect').click();release();await page.locator('#calendarSyncStatus').getByText('connection changed',{exact:false}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.imports.map(x=>x.source)),['Zoom']);
 await page.evaluate(()=>window.signOutProviderTest());await page.waitForFunction(()=>window.imports.length===0);
 console.log('PASS provider ID separation, disconnect during sync and sign-out clearing');
}finally{if(release)release();await context.close();await browser.close();}
