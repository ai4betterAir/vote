import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';let id=localStorage.getItem('synthetic.board.account')||A,listeners=[];
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const key=kind=>'synthetic.migration.'+kind+'.'+id;
 const read=kind=>JSON.parse(localStorage.getItem(key(kind))||JSON.stringify({revision:0,payload:kind==='native'?{items:[],projects:[]}:null}));
 window.switchBoardAccount=()=>{id=B;localStorage.setItem('synthetic.board.account',B);listeners.forEach(fn=>fn('SIGNED_IN',{user:user()}));};
 window.boardConflict=()=>{const m=read('boards');m.revision++;localStorage.setItem(key('boards'),JSON.stringify(m));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 const match=name.match(/^kypyn_(boards|native|documents)_(read|save)$/);
 if(!match)return {data:null,error:{message:'unsupported'}};const [,kind,action]=match,m=read(kind);
 if(action==='read')return {data:m,error:null};
 if(m.revision!==args.p_revision)return {data:null,error:null};
 const revision=m.revision+1;localStorage.setItem(key(kind),JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};
 },from(table){let payload;const q={select(){return q},eq(){return q},order(){return q},range(){return q},limit(){return q},insert(v){payload=v;return q},then(resolve,reject){if(payload&&table==='surma_private_items'){const k=key('meetings'),rows=JSON.parse(localStorage.getItem(k)||'[]');if(rows.some(x=>x.source_key===payload.source_key))return Promise.resolve({data:null,error:{code:'23505'}}).then(resolve,reject);rows.push(payload);localStorage.setItem(k,JSON.stringify(rows));}return Promise.resolve({data:[],error:null}).then(resolve,reject)}};return q;},storage:{from:()=>({list:async()=>({data:[],error:null})})}};
}
`}));
try{
 const page=await context.newPage();
 await page.addInitScript(()=>{
 if(!localStorage.getItem('seedlin.personal.v1'))localStorage.setItem('seedlin.personal.v1',JSON.stringify([{id:'note-1',title:'Local note',text:'Review this note',task:false}]));
 if(!localStorage.getItem('seedlin.workspace.v1'))localStorage.setItem('seedlin.workspace.v1',JSON.stringify({pages:[{id:'doc-1',title:'Local document',content:'Review this document'}]}));
 if(!localStorage.getItem('surma.meetings.v1'))localStorage.setItem('surma.meetings.v1',JSON.stringify([{id:'meeting-1',title:'Local schedule',date:'2026-12-12',time:'11:00',provider:'Meet',notes:'Sensitive free text',passcode:'SyntheticSecret',link:'https://meet.google.com/abc-defg-hij'}]));
 });
 await page.goto('http://127.0.0.1:8080/components/whiteboard/cloud.html');const status=page.locator('#nativeCloudStatus');await status.getByText('Private cloud mode',{exact:false}).waitFor();
 await page.locator('#boardTitle').fill('Native drawing');await page.locator('#boardTitle').press('Tab');
 await status.getByText('Saved to cloud',{exact:false}).waitFor();
 await page.waitForFunction(()=>{const x=JSON.parse(localStorage.getItem('synthetic.migration.boards.11111111-1111-4111-8111-111111111111')||'null');return x?.payload?.boards?.some(b=>b.title==='Native drawing');});
 await page.reload();await status.getByText('Private cloud mode',{exact:false}).waitFor();
 await page.waitForFunction(()=>document.getElementById('boardTitle')?.value==='Native drawing');
 assert.equal(await page.locator('#boardTitle').inputValue(),'Native drawing');
 await page.evaluate(()=>boardConflict());await page.locator('#boardTitle').fill('Conflict board');await page.locator('#boardTitle').press('Tab');
 await status.getByText('Cloud conflict:',{exact:false}).waitFor();assert.equal(await page.locator('#nativeCloudExport').isEnabled(),true);
 await page.evaluate(()=>switchBoardAccount());await status.getByText('Private cloud mode · revision 0',{exact:false}).waitFor();assert.notEqual(await page.locator('#boardTitle').inputValue(),'Conflict board');
 await page.evaluate(()=>localStorage.removeItem('synthetic.board.account'));
 await page.goto('http://127.0.0.1:8080/cloud.html');
 const review=page.locator('#migrationReview'),list=page.locator('#migrationList'),mstatus=page.locator('#migrationStatus');await review.click();
 await mstatus.getByText('3 reviewable records',{exact:false}).waitFor();
 assert.equal(await list.locator('input:checked').count(),0);
 assert.equal(await list.locator('details').count(),3);
 assert.ok(!(await list.textContent()).includes('SyntheticSecret'));assert.ok(!(await list.textContent()).includes('Sensitive free text'));
 for(const d of await list.locator('details').all()){await d.locator('summary').click();await d.locator('input').check();}
 page.once('dialog',d=>d.accept());await page.locator('#migrationApply').click();await mstatus.getByText('Added 3 · duplicates 0 · failed/conflicted 0',{exact:false}).waitFor();
 await review.click();await mstatus.getByText('3 reviewable records',{exact:false}).waitFor();for(const d of await list.locator('details').all()){await d.locator('summary').click();await d.locator('input').check();}
 page.once('dialog',d=>d.accept());await page.locator('#migrationApply').click();await mstatus.getByText('Added 0 · duplicates 3 · failed/conflicted 0',{exact:false}).waitFor();
 const check=await page.evaluate(()=>({legacy:JSON.parse(localStorage.getItem('seedlin.personal.v1')),meetings:JSON.parse(localStorage.getItem('synthetic.migration.meetings.11111111-1111-4111-8111-111111111111'))}));
 assert.equal(check.legacy[0].title,'Local note');assert.equal(check.meetings.length,1);assert.equal(check.meetings[0].body,'');assert.equal('passcode' in check.meetings[0],false);
 console.log('PASS vector board saves, reload, conflict, account switch and reviewed append-only migration');
}finally{await context.close();await browser.close();}
