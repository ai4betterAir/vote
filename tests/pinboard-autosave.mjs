import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/',key='seedlin.personal.v1';
const prefix='kypyn.pinboard.recovery.v3.device.draft.';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const mock=`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 let id=localStorage.getItem('recover.mock.account')||A,listeners=[];
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const read=o=>JSON.parse(localStorage.getItem('recover.mock.'+o)||JSON.stringify({revision:0,payload:{items:[],projects:[]}}));
 window.switchRecoveryUser=()=>{id=B;localStorage.setItem('recover.mock.account',B);listeners.forEach(f=>f('SIGNED_IN',{user:user()}));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:f=>{listeners.push(f);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_native_read')return {data:read(id),error:null};
 if(name==='kypyn_native_save'){if(sessionStorage.getItem('recover.mock.fail')==='yes')return {data:null,error:{message:'offline'}};const old=read(id);if(old.revision!==args.p_revision)return {data:null,error:null};const revision=old.revision+1;localStorage.setItem('recover.mock.'+id,JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};}
 return {data:false,error:null};}};
}
`;
const textInput=p=>p.locator('.paper').first().getByRole('textbox',{name:'Note text'});
const titleInput=p=>p.locator('.paper').first().getByRole('textbox',{name:'Note title'});
const rows=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),key);
const waitSaved=(p,text)=>p.waitForFunction(({key,text})=>JSON.parse(localStorage.getItem(key)||'[]').some(n=>n.text===text),{key,text});
const journalCount=p=>p.evaluate(prefix=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).length,prefix);
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(),ctx=await browser.newContext({viewport:{width:390,height:844}});
 await ctx.route('https://**/*',r=>r.abort());await ctx.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
  let p=await ctx.newPage();await p.goto(base+'components/personal/');
  await titleInput(p).fill('Autosaved');await textInput(p).fill('Automatic device save');
  assert.ok(await p.getByRole('checkbox',{name:'Automatic saving'}).isChecked());
  assert.equal(await journalCount(p),1);
  await waitSaved(p,'Automatic device save');assert.equal(await journalCount(p),0);
  await p.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
  await textInput(p).fill('Immediate checkpoint');assert.equal(await journalCount(p),1);
  p.once('dialog',d=>d.accept());await p.reload();assert.equal(await textInput(p).inputValue(),'Immediate checkpoint');
  assert.equal(await p.locator('.paper footer [role=status]').first().innerText(),'Recovered draft — review and save.');
  assert.equal((await rows(p))[0].text,'Automatic device save');
  await p.locator('#saveDrafts').click();assert.equal((await rows(p))[0].text,'Immediate checkpoint');
  await textInput(p).fill('Draft after tab closure');assert.equal(await journalCount(p),1);
  await p.close({runBeforeUnload:false});p=await ctx.newPage();await p.goto(base+'components/personal/');
  assert.equal(await textInput(p).inputValue(),'Immediate checkpoint');
  p.once('dialog',d=>d.accept());await p.getByRole('button',{name:'Recover drafts (1)'}).click();
  assert.equal(await textInput(p).inputValue(),'Draft after tab closure');
  await p.locator('#saveDrafts').click();
  assert.deepEqual((await rows(p)).map(n=>n.text).sort(),['Draft after tab closure','Immediate checkpoint'].sort());
  // Same-tab checkpoint with a newer saved record becomes a separate draft.
  const existing=p.locator('.paper').first();
  await existing.getByRole('textbox',{name:'Note text'}).fill('Stale recovered edit');
  const id=(await rows(p)).find(n=>n.title.includes('(recovered)')).id;
  await p.evaluate(({id,key})=>{const items=JSON.parse(localStorage.getItem(key));items.find(x=>x.id===id).text='Newer stored version';localStorage.setItem(key,JSON.stringify(items));},{id,key});
  p.once('dialog',d=>d.accept());await p.reload();assert.ok((await p.locator('.paper textarea').evaluateAll(ns=>ns.map(n=>n.value))).includes('Stale recovered edit'));
  await p.locator('#saveDrafts').click();assert.ok((await rows(p)).some(n=>n.text==='Newer stored version'));assert.ok((await rows(p)).some(n=>n.text==='Stale recovered edit'));
  const baseline=await rows(p);
  const demo=await ctx.newPage();await demo.goto(base+'components/personal/?demo=1');await demo.locator('#newNote').click();await textInput(demo).fill('Session demo only');
  await demo.waitForFunction(()=>JSON.parse(sessionStorage.getItem('seedlin.masrur.personal.v1')).some(n=>n.text==='Session demo only'));
  assert.deepEqual(await rows(demo),baseline);
  console.log('PASS '+engine.name()+': autosave, same-tab reload, closed-tab recovery, safe stale recovery copy, demo isolation');
  const c=await ctx.newPage();await c.goto(base+'components/personal/cloud.html');
  await c.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
  await c.evaluate(()=>sessionStorage.setItem('recover.mock.fail','yes'));
  await titleInput(c).fill('Cloud pending');await textInput(c).fill('Pending private content');
  await c.locator('#nativeCloudStatus').getByText('Cloud save not confirmed',{exact:false}).waitFor();
  assert.ok(await c.evaluate(A=>sessionStorage.getItem('kypyn.pinboard.cloud-pending.v3.'+A),A));
  assert.equal(await c.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('kypyn.pinboard.cloud-pending.'))),false);
  c.once('dialog',d=>d.accept());await c.reload();await c.locator('#nativeCloudStatus').getByText('Recovered pending cloud copy',{exact:false}).waitFor();
  assert.equal(await textInput(c).inputValue(),'Pending private content');
  await c.evaluate(()=>sessionStorage.removeItem('recover.mock.fail'));await c.locator('#nativeCloudSave').click();
  await c.locator('#nativeCloudStatus').getByText('Saved to cloud',{exact:false}).waitFor();
  assert.equal(await c.evaluate(A=>sessionStorage.getItem('kypyn.pinboard.cloud-pending.v3.'+A),A),null);
  // Simulate a failed save, then an external revision; recovery must not overwrite cloud.
  await c.evaluate(()=>sessionStorage.setItem('recover.mock.fail','yes'));
  await textInput(c).fill('Unconfirmed cloud edit');await c.locator('#nativeCloudStatus').getByText('Cloud save not confirmed',{exact:false}).waitFor();
  await c.evaluate(A=>{const val=JSON.parse(localStorage.getItem('recover.mock.'+A));val.revision++;val.payload.items[0].text='Remote change';localStorage.setItem('recover.mock.'+A,JSON.stringify(val));},A);
  c.once('dialog',d=>d.accept());await c.reload();await c.locator('#nativeCloudStatus').getByText('Cloud conflict: recovered pending copy',{exact:false}).waitFor();
  assert.equal(await c.locator('#nativeCloudSave').isDisabled(),true);assert.equal(await textInput(c).inputValue(),'Unconfirmed cloud edit');
  assert.equal(await c.evaluate(A=>JSON.parse(localStorage.getItem('recover.mock.'+A)).payload.items[0].text,A),'Remote change');
  await c.evaluate(()=>switchRecoveryUser());await c.locator('#nativeCloudStatus').getByText('Private cloud mode · revision 0',{exact:false}).waitFor();
  assert.notEqual(await textInput(c).inputValue(),'Unconfirmed cloud edit');assert.deepEqual(await rows(c),baseline);
  console.log('PASS '+engine.name()+': cloud autosave, failed sync session recovery, retry, revision conflict, account isolation');
 }finally{await ctx.close();await browser.close();}
}
