import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/',key='seedlin.personal.v1';
const A='11111111-1111-4111-8111-111111111111';
const mock=`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 let id=localStorage.getItem('organise.mock.account')||A,listeners=[];
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const read=o=>JSON.parse(localStorage.getItem('organise.mock.'+o)||JSON.stringify({revision:0,payload:{items:[],projects:[]}}));
 window.switchOrganiseUser=()=>{id=B;localStorage.setItem('organise.mock.account',B);listeners.forEach(f=>f('SIGNED_IN',{user:user()}));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:f=>{listeners.push(f);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_native_read')return {data:read(id),error:null};
 if(name==='kypyn_native_save'){if(sessionStorage.getItem('organise.mock.fail')==='yes')return {data:null,error:{message:'offline'}};const old=read(id);if(old.revision!==args.p_revision)return {data:null,error:null};const revision=old.revision+1;localStorage.setItem('organise.mock.'+id,JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};}
 return {data:false,error:null};}};
}
`;

const list=p=>p.locator('.paper:visible');
const card=(p,id)=>p.locator('.paper[data-note-id="'+id+'"]');
const ids=p=>list(p).evaluateAll(nodes=>nodes.map(n=>n.dataset.noteId));
const rows=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),key);
const clickFilter=async(p,name)=>{const filter=p.locator('[data-filter="'+name+'"]');if(!await filter.isVisible()){const toggle=p.getByRole('button',{name:'Workspace filters & navigation'});await toggle.click();}await filter.click();};
const saveStatus=p=>p.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision \d+$/).waitFor();
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 const ctx=await browser.newContext(engine===webkit?{viewport:{width:390,height:844},hasTouch:true}:{viewport:{width:1100,height:850}});
 await ctx.route('https://**/*',r=>r.abort());await ctx.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
  const p=await ctx.newPage();await p.goto(base+'privacy.html');
  await p.evaluate(key=>{
   const now=Date.now();
   const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;
   const g=canvas.getContext('2d');g.fillStyle='#16765e';g.fillRect(0,0,16,16);
   localStorage.setItem(key,JSON.stringify([
    {id:'a',title:'Alpha',text:'Café launch preparation',tag:'Work',task:false,createdAt:now-3000,pinned:true,color:'green'},
    {id:'b',title:'Beta',text:'Design meeting next Tuesday',tag:'Project',task:false,createdAt:now-2000,color:'blue',pinImage:{kind:'local',data:canvas.toDataURL('image/jpeg')}},
    {id:'c',title:'Gamma',text:'Personal shopping list',tag:'',task:false,createdAt:now-1000,color:'orange'},
    {id:'archive',title:'Archived',text:'Old plan',task:false,archived:true,createdAt:now-4000},
    {id:'task',title:'Task',text:'Task not a note',task:true,createdAt:now-4000}
   ]));
  },key);
  await p.goto(base+'components/personal/');await p.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
  assert.deepEqual(await ids(p),['c','b','a']);
  p.once('dialog',d=>d.accept('Client Launch'));await card(p,'a').getByRole('combobox',{name:'Note tag'}).selectOption('__new_category__');
  assert.equal((await rows(p)).find(n=>n.id==='a').tag,'Client Launch');
  await clickFilter(p,'tag:Client Launch');assert.deepEqual(await ids(p),['a']);
  await p.locator('#findNotes').fill('cafe client');assert.deepEqual(await ids(p),['a']);
  await p.locator('#findNotes').fill('missing expression');assert.deepEqual(await ids(p),[]);
  await p.getByRole('button',{name:'Clear note search'}).click();
  assert.deepEqual(await ids(p),['a']);
  await clickFilter(p,'image');assert.deepEqual(await ids(p),['b']);
  await clickFilter(p,'untagged');assert.deepEqual(await ids(p),['c']);
  await clickFilter(p,'archived');assert.deepEqual(await ids(p),['archive']);
  await clickFilter(p,'all');await p.locator('#pinSort').selectOption('manual');
  const earlier=card(p,'a').getByRole('button',{name:'Move note earlier'});
  if(engine===webkit)await earlier.tap();else await earlier.click();
  assert.deepEqual(await ids(p),['c','a','b']);
  if(engine===chromium){
   const handle=card(p,'b').getByRole('button',{name:'Drag to rearrange note'});
   await handle.scrollIntoViewIfNeeded();await card(p,'c').scrollIntoViewIfNeeded();
   const source=await handle.boundingBox(),target=await card(p,'c').boundingBox();
   assert.ok(source&&target);await p.mouse.move(source.x+source.width/2,source.y+source.height/2);
   await p.mouse.down();await p.mouse.move(target.x+20,target.y+20,{steps:12});await p.mouse.up();
   assert.deepEqual(await ids(p),['b','c','a']);
  }
  const order=await ids(p);await p.reload();assert.deepEqual(await ids(p),order);
  assert.equal(await p.locator('#pinSort').inputValue(),'manual');
  // Manual reorder checks current records, not only the visible snapshot.
  await p.evaluate(key=>{const a=JSON.parse(localStorage.getItem(key));a.find(n=>n.id==='a').text='Updated elsewhere';localStorage.setItem(key,JSON.stringify(a));},key);
  const first=card(p,order[0]);await first.getByRole('button',{name:'Move note later'}).click();
  assert.ok((await p.locator('#status').innerText()).includes('changed elsewhere'));assert.deepEqual(await ids(p),order);
  await p.reload();assert.equal(await card(p,'a').getByRole('textbox',{name:'Note text'}).inputValue(),'Updated elsewhere');
  // Reversible delete: preserve image, category, saved values and rank.
  p.once('dialog',d=>d.accept());await card(p,'b').getByRole('button',{name:'Delete this note'}).click();
  assert.ok((await rows(p)).find(n=>n.id==='b').pinboardDeletedAt>0);
  assert.equal(await p.evaluate(async key=>{const {importCandidates}=await import('/assets/surma-cloud-data.js?v=20261216-pinboard4');return importCandidates(JSON.parse(localStorage.getItem(key)),[],[]).out.some(n=>n.title==='Beta');},key),false);
  assert.ok(!(await ids(p)).includes('b'));await clickFilter(p,'trash');assert.deepEqual(await ids(p),['b']);
  assert.equal(await card(p,'b').getByRole('textbox',{name:'Note title'}).getAttribute('readonly'),'');
  assert.equal(await card(p,'b').getByRole('button',{name:'Replace image'}).count(),0);
  await card(p,'b').getByRole('button',{name:'Restore note',exact:true}).click();
  assert.ok((await rows(p)).find(n=>n.id==='b').pinImage);
  assert.equal((await rows(p)).find(n=>n.id==='b').pinboardDeletedAt,null);
  await clickFilter(p,'all');assert.deepEqual(await ids(p),order);
  p.once('dialog',d=>d.dismiss());await card(p,'b').getByRole('button',{name:'Delete this note'}).click();assert.equal((await rows(p)).find(n=>n.id==='b').pinboardDeletedAt,null);
  p.once('dialog',d=>d.accept());await card(p,'b').getByRole('button',{name:'Delete this note'}).click();await clickFilter(p,'trash');
  p.once('dialog',d=>d.dismiss());await card(p,'b').getByRole('button',{name:'Delete note permanently'}).click();assert.ok((await rows(p)).some(n=>n.id==='b'));
  p.once('dialog',d=>d.accept());await card(p,'b').getByRole('button',{name:'Delete note permanently'}).click();assert.ok(!(await rows(p)).some(n=>n.id==='b'));
  assert.ok((await rows(p)).some(n=>n.id==='task'&&n.task));
  // Keyboard focus must survive hidden/disappearing save and note controls.
  await clickFilter(p,'all');
  await p.getByRole('button',{name:'New Note',exact:false}).first().click();
  const focusedCard=p.locator('.paper:focus-within');
  await focusedCard.getByRole('textbox',{name:'Note title'}).fill('Keyboard accessibility check');
  const testCard=p.getByRole('article',{name:'Sticky note: Keyboard accessibility check'});
  await testCard.getByRole('textbox',{name:'Note text'}).fill('Keyboard save');
  const save=testCard.getByRole('button',{name:'Save',exact:true});
  await save.focus();await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Note title');
  const del=testCard.getByRole('button',{name:'Delete this note'});
  await del.focus();p.once('dialog',d=>d.accept());await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'pin-view-title');
  await clickFilter(p,'trash');const permanent=testCard.getByRole('button',{name:'Delete note permanently'});
  await permanent.focus();p.once('dialog',d=>d.accept());await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'pin-view-title');
  await clickFilter(p,'all');
  const width=await p.evaluate(()=>innerWidth);await p.setViewportSize({width:320,height:720});
  assert.ok(await p.locator('#board').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'note area reflows at 320 CSS px');
  const touchTargets=await p.locator('.paper:visible .note-swatch').evaluateAll(els=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})));
  assert.ok(touchTargets.length>0&&touchTargets.every(e=>e.w>=44&&e.h>=44),'mobile colour target sizes');
  await p.setViewportSize({width,height:850});
  console.log('PASS '+engine.name()+': keyboard save/delete focus, 320px board reflow and 44px mobile colour controls');
  const device=await rows(p);
  const demo=await ctx.newPage();await demo.goto(base+'components/personal/?demo=1');const demoNote=list(demo).first();
  demo.once('dialog',d=>d.accept());await demoNote.getByRole('button',{name:'Delete this note'}).click();await clickFilter(demo,'trash');assert.equal(await list(demo).count(),1);
  assert.deepEqual(await rows(demo),device);
  console.log('PASS '+engine.name()+': category creation/search/filter, manual order, stale reorder, reversible delete, permanent-delete confirmation, task and demo isolation');
  // Mocked account-owned cloud organisation: same note schema and revision control.
  const cloud=await ctx.newPage();await cloud.goto(base+'privacy.html');
  await cloud.evaluate(A=>localStorage.setItem('organise.mock.'+A,JSON.stringify({revision:1,payload:{items:[
    {id:'cloud-a',title:'Cloud Alpha',text:'Private first',task:false,createdAt:1},
    {id:'cloud-b',title:'Cloud Beta',text:'Private second',task:false,createdAt:2}
  ],projects:[]}})),A);
  await cloud.goto(base+'components/personal/cloud.html');await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode/).waitFor();
  cloud.once('dialog',d=>d.accept('Confidential category'));await card(cloud,'cloud-a').getByRole('combobox',{name:'Note tag'}).selectOption('__new_category__');await saveStatus(cloud);
  await cloud.locator('#pinSort').selectOption('manual');await card(cloud,'cloud-a').getByRole('button',{name:'Move note earlier'}).click();await saveStatus(cloud);
  assert.deepEqual(await ids(cloud),['cloud-a','cloud-b']);
  cloud.once('dialog',d=>d.accept());await card(cloud,'cloud-a').getByRole('button',{name:'Delete this note'}).click();await saveStatus(cloud);
  await cloud.reload();await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode/).waitFor();await clickFilter(cloud,'trash');
  assert.deepEqual(await ids(cloud),['cloud-a']);await card(cloud,'cloud-a').getByRole('button',{name:'Restore note',exact:true}).click();await saveStatus(cloud);await clickFilter(cloud,'all');
  assert.equal(await card(cloud,'cloud-a').getByRole('combobox',{name:'Note tag'}).inputValue(),'Confidential category');
  assert.deepEqual(await rows(cloud),device);
  await cloud.evaluate(()=>switchOrganiseUser());await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode · revision 0/).waitFor();
  assert.equal(await card(cloud,'cloud-a').count(),0);assert.equal(await cloud.locator('[data-filter="tag:Confidential category"]').count(),0);
  console.log('PASS '+engine.name()+': mocked private category/order/trash restore and account isolation');
 }finally{await ctx.close();await browser.close();}
}
