import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/',key='seedlin.personal.v1',cloudKey='scale.mock.private';
const A='11111111-1111-4111-8111-111111111111';
const mock=`
export function createClient(){
 const id='11111111-1111-4111-8111-111111111111',k='scale.mock.private';
 const user=()=>({id,email:'scale@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const snapshot=()=>JSON.parse(localStorage.getItem(k));
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_native_read')return {data:snapshot(),error:null};
 if(name==='kypyn_native_save'){
  const old=snapshot();if(old.revision!==args.p_revision)return {data:null,error:null};
  const revision=old.revision+1;localStorage.setItem(k,JSON.stringify({revision,payload:args.p_payload}));window.scaleCloudWrites=(window.scaleCloudWrites||0)+1;return {data:revision,error:null};
 }
 return {data:null,error:{message:'unexpected mock request'}};
 }};
}
`;
const row=(p,i)=>p.locator('.paper[data-note-id="scale-'+i+'"]');
const stored=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const count=p=>p.locator('#pin-visible-count').innerText();
const editRange=(p,first,last,prefix)=>p.evaluate(({first,last,prefix})=>{
 for(let i=first;i<last;i++){const e=document.querySelector('.paper[data-note-id="scale-'+i+'"] textarea');e.value=prefix+i;e.dispatchEvent(new Event('input',{bubbles:true}));}
},{first,last,prefix});
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 const ctx=await browser.newContext({viewport:engine===webkit?{width:390,height:844}:{width:1280,height:850}});
 await ctx.route('https://**/*',r=>r.abort());await ctx.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
 const p=await ctx.newPage();await p.goto(base+'privacy.html');
 await p.evaluate(({key,cloudKey})=>{
  const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;
  const g=canvas.getContext('2d');g.fillStyle='#237f75';g.fillRect(0,0,100,100);const photo=canvas.toDataURL('image/jpeg');
  const now=Date.now(),notes=Array.from({length:500},(_,i)=>({id:'scale-'+i,title:'Note '+i,text:'Café planning note '+i+(i%17===0?' needle-xy':'')+' '+('sample content '.repeat(20)),tag:'Group '+i%12,task:false,createdAt:now-i*1000,pinned:i%11===0,color:'blue',archived:i>=450&&i<475,...(i>=475?{pinboardDeletedAt:now}:{}),...(i%10===0?{pinImage:{kind:'local',data:photo}}:{})}));
  const task={id:'scale-task',task:true,text:'Do not modify task',date:'',done:false};
  localStorage.setItem(key,JSON.stringify([...notes,task]));
  localStorage.setItem(cloudKey,JSON.stringify({revision:1,payload:{items:[...notes.slice(0,250).map(({pinImage,...n})=>n),task],projects:[]}}));
  localStorage.setItem('kypyn.pinboard.recovery.v3.device.autosave','off');
 },{key,cloudKey});
 await p.addInitScript(key=>{
  const original=Storage.prototype.setItem;window.scaleWrites=0;window.scaleWatch=false;window.scaleReject=false;
  Storage.prototype.setItem=function(k,v){if(k===key&&window.scaleWatch){window.scaleWrites++;if(window.scaleReject)throw new DOMException('Simulated storage quota','QuotaExceededError');}return original.call(this,k,v);};
 },key);
 const start=performance.now();await p.goto(base+'components/personal/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('.paper').length===500,null,{timeout:25000});
 const loaded=performance.now()-start;assert.ok(loaded<25000,'500-note hydration should complete within the generous CI guardrail');
 assert.equal(await count(p),'450 notes');
 const searchTime=await p.evaluate(()=>{const e=document.querySelector('#findNotes'),t=performance.now();e.value='cafe needle-xy';e.dispatchEvent(new Event('input',{bubbles:true}));return performance.now()-t;});
 assert.equal(await count(p),'27 notes');assert.ok(searchTime<5000,'large-board search guardrail');
 await p.locator('#findNotes').fill('');assert.equal(await count(p),'450 notes');
 // Immediate checkpoint writes remain unthrottled. Simulate one stale record before bulk save.
 await editRange(p,0,20,'Bulk draft ');
 await p.evaluate(key=>{const items=JSON.parse(localStorage.getItem(key));items[0].text='External newer version';localStorage.setItem(key,JSON.stringify(items));window.scaleWatch=true;window.scaleWrites=0;},key);
 await p.locator('#saveDrafts').click();
 assert.equal(await p.evaluate(()=>window.scaleWrites),1,'compatible drafts use exactly one workspace write');
 assert.equal((await stored(p))[0].text,'External newer version');
 assert.equal((await stored(p)).filter(n=>n.text.startsWith('Bulk draft ')).length,19);
 assert.equal(await row(p,0).locator('textarea').inputValue(),'Bulk draft 0');
 assert.match(await p.locator('#status').innerText(),/19 saved; 1 draft/);
 // Quota failure must preserve all open drafts and all previously committed records.
 await editRange(p,20,25,'Quota draft ');
 const before=await stored(p);
 await p.evaluate(()=>{window.scaleWrites=0;window.scaleReject=true;});await p.locator('#saveDrafts').click();
 assert.deepEqual(await stored(p),before);assert.equal(await p.evaluate(()=>window.scaleWrites),1);
 assert.equal(await row(p,24).locator('textarea').inputValue(),'Quota draft 24');
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('kypyn.pinboard.recovery.v3.device.draft.')).length),6);
 await p.evaluate(()=>{window.scaleWrites=0;window.scaleReject=false;});await p.locator('#saveDrafts').click();
 assert.equal(await p.evaluate(()=>window.scaleWrites),1);assert.equal((await stored(p)).filter(n=>n.text.startsWith('Quota draft ')).length,5);
 assert.equal((await stored(p)).find(n=>n.id==='scale-task').text,'Do not modify task');
 // A stale draft is recovered as a separate unsaved copy on reload.
 p.once('dialog',d=>d.accept());await p.reload();
 assert.equal(await p.locator('.paper').count(),501);
 assert.equal(await row(p,0).locator('textarea').inputValue(),'External newer version');
 assert.ok((await p.locator('.paper textarea').evaluateAll(es=>es.map(e=>e.value))).includes('Bulk draft 0'));
 console.log('PASS '+engine.name()+': 500 notes, 50 image references, 25 archived, 25 Trash, 12 categories; hydration '+Math.round(loaded)+' ms, search '+Math.round(searchTime)+' ms; single-write bulk save, stale conflict, quota recovery');
 const device=await stored(p);
 // Private cloud is a separate mocked account-owned collection, not a copy of device mode.
 const cloud=await ctx.newPage();await cloud.goto(base+'components/personal/cloud.html');
 await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode/).waitFor();
 assert.equal(await cloud.locator('.paper').count(),250);
 await cloud.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
 await editRange(cloud,1,21,'Private bulk ');
 await cloud.locator('#saveDrafts').click();
 await cloud.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision 2$/).waitFor();
 assert.equal(await cloud.evaluate(()=>window.scaleCloudWrites),1);
 assert.equal(await cloud.evaluate(cloudKey=>JSON.parse(localStorage.getItem(cloudKey)).payload.items.filter(n=>n.text.startsWith('Private bulk ')).length,cloudKey),20);
 assert.deepEqual(await stored(cloud),device);
 assert.equal(await cloud.evaluate(A=>sessionStorage.getItem('kypyn.pinboard.cloud-pending.v3.'+A),A),null);
 console.log('PASS '+engine.name()+': 250 private cloud notes, 20 draft batch saved in one mocked revision, device collection unchanged');
 }finally{await ctx.close();await browser.close();}
}
