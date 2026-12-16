import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base='http://127.0.0.1:8083/',key='surma.whiteboard.personal.boards.v2',legacy='surma.whiteboard.personal';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',remote='wb.mock.';
const fixture={kind:'rect',points:[[120,120],[320,280]],ink:'#079b89',width:3};
const mock=`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 let id=localStorage.getItem('wb.mock.account')||A,listeners=[];
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const snapshot=o=>JSON.parse(localStorage.getItem('wb.mock.'+o)||JSON.stringify({revision:0,payload:null}));
 window.switchBoardUser=()=>{id=B;localStorage.setItem('wb.mock.account',B);listeners.forEach(f=>f('SIGNED_IN',{user:user()}));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:f=>{listeners.push(f);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_boards_read')return {data:snapshot(id),error:null};
 if(name==='kypyn_boards_save'){if(sessionStorage.getItem('wb.mock.fail')==='yes')return {data:null,error:{message:'offline'}};const old=snapshot(id);if(old.revision!==args.p_revision)return {data:null,error:null};const rev=old.revision+1;localStorage.setItem('wb.mock.'+id,JSON.stringify({revision:rev,payload:args.p_payload}));return {data:rev,error:null};}
 return {data:null,error:{message:'unexpected request'}};
 }};
}
`;
const saved=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const current=v=>v.boards.find(b=>b.id===v.activeId);
const save=async p=>{await p.locator('#save').click();};
async function gesture(p,tool,x,y,xx,yy){
 await p.locator('#'+tool).click();const c=p.locator('#board');await c.scrollIntoViewIfNeeded();
 const r=await c.boundingBox(),dims=await c.evaluate(e=>[e.width,e.height]);assert.ok(r);
 const at=(i,j)=>[r.x+i*r.width/dims[0],r.y+j*r.height/dims[1]];
 const a=at(x,y),b=at(xx,yy);
 await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...b,{steps:8});await p.mouse.up();
}
async function jsonDownload(p,selector){const d=p.waitForEvent('download');await p.locator(selector).click();const file=await d;return readFile(await file.path(),'utf8');}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(),ctx=await browser.newContext({viewport:{width:1360,height:1000},acceptDownloads:true});
 await ctx.route('https://**/*',r=>r.abort());await ctx.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
  const p=await ctx.newPage();await p.goto(base+'privacy.html');
  await p.evaluate(({legacy,fixture})=>localStorage.setItem(legacy,JSON.stringify([fixture])),{legacy,fixture});
  await p.goto(base+'components/whiteboard/');await p.locator('#boardTitle').waitFor();
  assert.equal(await p.locator('#save').isVisible(),true);assert.equal(await p.locator('#undo').isVisible(),true);assert.equal(await p.locator('#undo').isDisabled(),true);
  assert.deepEqual(current(await saved(p)).strokes,[fixture]);
  await gesture(p,'pen',450,100,580,130);await save(p);
  assert.equal(current(await saved(p)).strokes.length,2);
  await gesture(p,'select',180,180,250,210);await save(p);const moved=current(await saved(p)).strokes[0].points;
  assert.ok(moved[0][0]>fixture.points[0][0]+40);
  await p.locator('#undo').click();await save(p);assert.deepEqual(current(await saved(p)).strokes[0].points,fixture.points);assert.equal(current(await saved(p)).strokes.length,2);
  await p.locator('#redo').click();await save(p);assert.deepEqual(current(await saved(p)).strokes[0].points,moved);
  p.once('dialog',d=>d.accept());await p.locator('#clearBoard').click();await save(p);assert.equal(current(await saved(p)).strokes.length,0);
  await p.locator('#undo').click();await save(p);assert.equal(current(await saved(p)).strokes.length,2);assert.deepEqual(current(await saved(p)).strokes[0].points,moved);
  await p.locator('#undo').click();await save(p);assert.deepEqual(current(await saved(p)).strokes[0].points,fixture.points);
  await p.locator('#undo').click();await save(p);assert.equal(current(await saved(p)).strokes.length,1);
  await p.locator('#redo').click();await save(p);assert.equal(current(await saved(p)).strokes.length,2);
  p.once('dialog',d=>d.accept('Second board'));await p.locator('#newBoard').click();assert.equal((await saved(p)).boards.length,2);assert.equal(current(await saved(p)).title,'Second board');
  await gesture(p,'pen',120,100,220,130);await save(p);
  const copy=JSON.parse(await jsonDownload(p,'#exportBoardJSON'));assert.equal(copy.boards.length,2);assert.equal(current(copy).strokes.length,1);
  assert.equal(await p.evaluate(legacy=>localStorage.getItem(legacy),legacy),JSON.stringify([fixture]),'legacy source remains unchanged');
  await p.reload();assert.equal(await p.locator('#boardTitle').inputValue(),'Second board');
  assert.equal(current(await saved(p)).strokes.length,1);
  // A second browser tab changes the canonical collection; editing the old open copy must not overwrite it.
  const other=await ctx.newPage();await other.goto(base+'privacy.html');await other.evaluate(key=>{const v=JSON.parse(localStorage.getItem(key));v.boards.find(b=>b.id===v.activeId).title='Newer external board';localStorage.setItem(key,JSON.stringify(v));},key);
  await p.locator('#status').getByText('Board collection changed in another tab',{exact:false}).waitFor();
  await gesture(p,'pen',290,110,370,145);await save(p);
  assert.equal(current(await saved(p)).title,'Newer external board');assert.equal(current(await saved(p)).strokes.length,1);
  const draft=JSON.parse(await jsonDownload(p,'#exportBoardJSON'));assert.equal(current(draft).strokes.length,2);
  p.once('dialog',d=>d.accept());await p.locator('#reloadBoard').click();await p.waitForFunction(()=>document.querySelector('#boardTitle')?.value==='Newer external board');
  // Storage write rejection leaves completed drawing in the exportable working copy.
  await p.evaluate(key=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key&&window.blockBoardWrites)throw new DOMException('Storage quota','QuotaExceededError');return original.call(this,k,v);};window.blockBoardWrites=true;},key);
  await gesture(p,'pen',420,110,500,145);await save(p);
  assert.match(await p.locator('#status').innerText(),/could not be confirmed/);assert.equal(current(await saved(p)).strokes.length,1);assert.equal(current(JSON.parse(await jsonDownload(p,'#exportBoardJSON'))).strokes.length,2);
  await p.evaluate(()=>window.blockBoardWrites=false);await save(p);assert.equal(current(await saved(p)).strokes.length,2);
  // Corrupt canonical data must never be replaced by an empty or legacy board.
  const good=await saved(p),raw='{"boards":[{"id":"broken","title":"Broken","strokes":[{"points":"invalid"}]}]}';
  await other.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});const bad=await ctx.newPage();await bad.goto(base+'components/whiteboard/');
  assert.match(await bad.locator('#status').innerText(),/Nothing was overwritten/);assert.equal(await bad.locator('#save').isDisabled(),true);
  assert.equal(await jsonDownload(bad,'#exportBoardJSON'),raw);assert.equal(await bad.evaluate(key=>localStorage.getItem(key),key),raw);
  await other.evaluate(({key,good})=>localStorage.setItem(key,JSON.stringify(good)),{key,good});
  const demo=await ctx.newPage();await demo.goto(base+'components/whiteboard/?demo=1');assert.equal(await demo.locator('#boardTitle').inputValue(),'Website Launch');
  await gesture(demo,'pen',100,40,165,50);await save(demo);assert.equal(await demo.evaluate(()=>JSON.parse(sessionStorage.getItem('surma.whiteboard.masrur.boards.v2')).boards.length),3);assert.deepEqual(await saved(demo),good);
  console.log('PASS '+engine.name()+': legacy migration, drawing, movement undo/redo, undo clear, multiple boards, whole collection JSON, stale tab, quota failure, corrupt input and demo isolation');
  // Account-owned private board pilot: immediate session checkpoint, recovery, remote revision conflict.
  await other.evaluate(({A,remote,fixture})=>localStorage.setItem(remote+A,JSON.stringify({revision:1,payload:{boards:[{id:'cloud-board',title:'Private board',strokes:[fixture]}],activeId:'cloud-board'}})),{A,remote,fixture});
  const cloud=await ctx.newPage();await cloud.goto(base+'components/whiteboard/cloud.html');await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode/).waitFor();
  await cloud.evaluate(()=>sessionStorage.setItem('wb.mock.fail','yes'));
  await gesture(cloud,'pen',420,100,520,140);await save(cloud);
  await cloud.locator('#nativeCloudStatus').getByText('Cloud save not confirmed',{exact:false}).waitFor();
  const pending='kypyn.whiteboard.cloud-pending.v1.'+A;
  assert.ok(await cloud.evaluate(k=>sessionStorage.getItem(k),pending));assert.equal(await cloud.evaluate(k=>localStorage.getItem(k),pending),null);
  cloud.once('dialog',d=>d.accept());await cloud.reload();await cloud.locator('#nativeCloudStatus').getByText('Recovered pending cloud copy',{exact:false}).waitFor();
  assert.equal(current(JSON.parse(await jsonDownload(cloud,'#exportBoardJSON'))).strokes.length,2);
  await cloud.evaluate(async()=>{sessionStorage.removeItem('wb.mock.fail');await window.kypynNativeFlush();});
  await cloud.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision 2$/).waitFor();
  assert.equal(await cloud.evaluate(k=>sessionStorage.getItem(k),pending),null);
  await cloud.evaluate(()=>sessionStorage.setItem('wb.mock.fail','yes'));await gesture(cloud,'pen',610,100,700,140);await save(cloud);
  await cloud.locator('#nativeCloudStatus').getByText('Cloud save not confirmed',{exact:false}).waitFor();
  await cloud.evaluate(({A,remote})=>{const v=JSON.parse(localStorage.getItem(remote+A));v.revision++;v.payload.boards[0].title='Remote private update';localStorage.setItem(remote+A,JSON.stringify(v));},{A,remote});
  cloud.once('dialog',d=>d.accept());await cloud.reload();await cloud.locator('#nativeCloudStatus').getByText('Cloud conflict: recovered pending copy',{exact:false}).waitFor();
  assert.equal(await cloud.locator('#nativeCloudSave').isDisabled(),true);assert.equal(current(JSON.parse(await jsonDownload(cloud,'#exportBoardJSON'))).strokes.length,3);
  assert.equal(await cloud.evaluate(({A,remote})=>JSON.parse(localStorage.getItem(remote+A)).payload.boards[0].title,{A,remote}),'Remote private update');
  await cloud.evaluate(()=>switchBoardUser());await cloud.locator('#nativeCloudStatus').getByText(/^Private cloud mode · revision 0/).waitFor();
  assert.equal(await cloud.locator('#boardTitle').inputValue(),'My Whiteboard');assert.deepEqual(await saved(cloud),good);
  console.log('PASS '+engine.name()+': mocked private cloud session recovery, retry, stale revision, account and device isolation');
  // Existing folder/JSON backup adapter now exports the canonical collection and accepts legacy drawings.
  const backup=await ctx.newPage();await backup.goto(base+'components/whiteboard/');
  await backup.locator('.kypy-storage-trigger').waitFor({state:'attached'});await backup.evaluate(()=>document.querySelector('.kypy-storage-trigger').click());
  const exported=backup.waitForEvent('download');assert.equal(await backup.getByRole('button',{name:'Restore selected backup'}).isVisible(),false);await backup.getByRole('button',{name:'Export JSON backup'}).click();
  assert.deepEqual(JSON.parse(await readFile(await (await exported).path(),'utf8')),good);
  await backup.locator('.kypy-storage-dialog input[accept=".json,application/json"]').setInputFiles({name:'legacy-drawing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([fixture]))});
  await backup.getByRole('button',{name:'Download current board backup'}).waitFor();
  assert.equal(await backup.getByRole('button',{name:'Restore selected backup'}).isDisabled(),true);
  assert.deepEqual(await saved(backup),good);
  const oldBackup=backup.waitForEvent('download');await backup.getByRole('button',{name:'Download current board backup'}).click();
  const downloaded=await oldBackup;assert.deepEqual(JSON.parse(await readFile(await downloaded.path(),'utf8')),good);
  backup.once('dialog',d=>d.accept());await backup.getByRole('button',{name:'Restore selected backup'}).click();
  await backup.waitForFunction(()=>document.querySelector('#boardTitle')?.value==='My Whiteboard');
  assert.equal((await saved(backup)).boards.length,1);assert.deepEqual(current(await saved(backup)).strokes,[fixture]);
  assert.equal(await backup.evaluate(legacy=>localStorage.getItem(legacy),legacy),JSON.stringify([fixture]));
  console.log('PASS '+engine.name()+': whole-collection folder/JSON backup and explicit legacy restore');
  // 3.2: verify visible tools, style controls, constrained shapes, selection editing and persistence.
  const editor=backup;
  for(const id of ['pencil','marker','brush','highlighter','eraser','line','triangle','sticky','ink','width','opacity','fontSize','stickyInk','shapeFill','fillInk'])assert.equal(await editor.locator('#'+id).isVisible(),true,id+' visible');
  await editor.getByRole('button',{name:'Purple',exact:true}).click();
  await editor.locator('#width').fill('12');await editor.locator('#opacity').fill('70');
  await gesture(editor,'marker',400,100,500,130);await save(editor);
  let v=current(await saved(editor)).strokes;assert.equal(v.at(-1).kind,'marker');assert.equal(v.at(-1).ink,'#783dd8');assert.equal(v.at(-1).width,12);assert.equal(v.at(-1).opacity,.7);
  await editor.locator('#shapeFill').check();await editor.locator('#fillInk').fill('#e5f4d6');
  await editor.keyboard.down('Shift');await gesture(editor,'ellipse',600,100,750,180);await editor.keyboard.up('Shift');await save(editor);
  v=current(await saved(editor)).strokes;let shape=v.at(-1);assert.equal(shape.kind,'ellipse');assert.equal(shape.fill,'#e5f4d6');assert.ok(Math.abs(Math.abs(shape.points[1][0]-shape.points[0][0])-Math.abs(shape.points[1][1]-shape.points[0][1]))<1);
  await gesture(editor,'select',660,160,660,160);assert.match(await editor.locator('#selectionInfo').innerText(),/ellipse/);
  await editor.getByRole('button',{name:'Blue',exact:true}).click();await editor.locator('#shapeFill').uncheck();await editor.locator('#applyStyle').click();await save(editor);
  v=current(await saved(editor)).strokes;assert.equal(v.at(-1).ink,'#2563eb');assert.equal(v.at(-1).fill,null);
  await editor.locator('#undo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.at(-1).fill,'#e5f4d6');
  await editor.locator('#redo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.at(-1).fill,null);
  await gesture(editor,'select',660,160,660,160);await editor.locator('#duplicateObject').click();await save(editor);assert.equal(current(await saved(editor)).strokes.length,4);
  await editor.locator('#deleteObject').click();await save(editor);assert.equal(current(await saved(editor)).strokes.length,3);
  await editor.locator('#undo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.length,4);
  await editor.locator('#redo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.length,3);
  await gesture(editor,'sticky',60,360,60,360);await editor.locator('#wbTextValue').fill('Planning note');await editor.getByRole('button',{name:'Apply text',exact:true}).click();await save(editor);
  assert.equal(current(await saved(editor)).strokes.at(-1).text,'Planning note');
  await gesture(editor,'select',85,380,85,380);await editor.locator('#editText').click();await editor.locator('#wbTextValue').fill('Updated note');await editor.getByRole('button',{name:'Apply text',exact:true}).click();await save(editor);
  assert.equal(current(await saved(editor)).strokes.at(-1).text,'Updated note');
  await editor.locator('#undo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.at(-1).text,'Planning note');
  await editor.locator('#redo').click();await save(editor);assert.equal(current(await saved(editor)).strokes.at(-1).text,'Updated note');
  await gesture(editor,'text',400,300,400,300);await editor.locator('#wbTextValue').fill('Cancelled');await editor.locator('#wbTextCancel').click();await save(editor);assert.equal(current(await saved(editor)).strokes.length,4);
  // Eraser removes painted ink, not the board's dotted background; undo restores the ink.
  await editor.locator('#width').fill('30');await editor.locator('#opacity').fill('100');await editor.getByRole('button',{name:'Orange',exact:true}).click();
  await gesture(editor,'pen',420,250,550,250);await save(editor);
  const pixel=()=>editor.locator('#board').evaluate(c=>Array.from(c.getContext('2d').getImageData(480,250,1,1).data));
  const inkPixel=await pixel();await gesture(editor,'eraser',480,220,480,280);await save(editor);assert.notDeepEqual(await pixel(),inkPixel);
  await editor.locator('#undo').click();await save(editor);assert.deepEqual(await pixel(),inkPixel);
  const final=await saved(editor);await editor.reload();assert.deepEqual(await saved(editor),final);assert.equal(await editor.locator('#selectionInfo').innerText(),'No object selected');
  console.log('PASS '+engine.name()+': visible drawing tools, custom style, constrained shapes, duplicate/delete undo, editable sticky notes, eraser and reload');

 }finally{await ctx.close();await browser.close();}
}
