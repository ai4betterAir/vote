import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='a',listeners=[],records=[{id:'a-note',user_id:'a',kind:'note',title:'Account A private',body:'A content',details:{},revision:1},{id:'b-note',user_id:'b',kind:'note',title:'Account B private',body:'B content',details:{},revision:1}];
 const user=()=>id?{id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 window.switchCloudAccount=value=>{id=value;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 window.cloudConflict=()=>{records.find(x=>x.id==='a-note').revision++;};
 return {rpc:async(name,args)=>{const row=records.find(x=>x.id===args.p_id&&x.user_id===id&&x.revision===args.p_revision);if(!row)return {data:false,error:null};if(name==='kypyn_cloud_update'){Object.assign(row,{title:args.p_title,body:args.p_body,details:args.p_details,revision:row.revision+1});return {data:true,error:null};}if(name==='kypyn_cloud_delete'){records=records.filter(x=>x!==row);return {data:true,error:null};}return {data:null,error:{message:'unsupported'}};},auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from(table){
 let filters={},mode='select',payload;
 const run=()=>{if(table!=='surma_private_items')return {data:[],error:null};const matches=r=>r.user_id===id&&Object.entries(filters).every(([k,v])=>r[k]===v);
 if(mode==='insert'){if(payload.user_id!==id)return {data:null,error:{code:'42501'}};if(payload.source_key&&records.some(r=>r.user_id===id&&r.source_key===payload.source_key))return {data:null,error:{code:'23505'}};const row={...payload,id:'created-'+records.length,revision:1};records.push(row);return {data:[row],error:null};}
 if(mode==='update'){const rows=records.filter(matches);rows.forEach(r=>Object.assign(r,payload,{revision:r.revision+1}));return {data:rows,error:null};}
 if(mode==='delete'){const rows=records.filter(matches);records=records.filter(r=>!matches(r));return {data:rows,error:null};}
 return {data:records.filter(matches).map(r=>({...r})),error:null};};
 const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},range(){return q},insert(v){mode='insert';payload=v;return q},update(v){mode='update';payload=v;return q},delete(){mode='delete';return q},then(resolve,reject){return Promise.resolve(run()).then(resolve,reject)}};return q;
 }};
}
`}));
try{
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8080/cloud.html');
 const list=page.locator('#recordList');await list.getByText('Account A private',{exact:true}).waitFor();
 assert.equal(await list.getByText('Account B private',{exact:true}).count(),0);
 await list.getByRole('button',{name:'Edit',exact:true}).click();
 await page.locator('#body').fill('Unsaved conflict text');
 await page.evaluate(()=>cloudConflict());
 await page.getByRole('button',{name:'Save cloud record'}).click();
 await page.locator('#cloudStatus').getByText('Conflict:',{exact:false}).waitFor();
 assert.equal(await page.locator('#body').inputValue(),'Unsaved conflict text');
 await page.evaluate(()=>switchCloudAccount('b'));
 await list.getByText('Account B private',{exact:true}).waitFor();
 assert.equal(await list.getByText('Account A private',{exact:true}).count(),0);
 assert.equal(await page.locator('#body').inputValue(),'');
 await page.locator('#title').fill('Cloud B new');await page.locator('#body').fill('New text');
 await page.getByRole('button',{name:'Save cloud record'}).click();
 await list.getByText('Cloud B new',{exact:true}).waitFor();
 await page.evaluate(()=>localStorage.setItem('seedlin.personal.v1',JSON.stringify([{id:'local-1',title:'Local import',text:'review first'}])));
 await page.getByRole('button',{name:'Review local import'}).click();
 await page.locator('#importList').getByText('note — Local import',{exact:true}).waitFor();
 assert.equal(await page.locator('#importList input:checked').count(),0);
 assert.equal(await list.getByText('Local import',{exact:true}).count(),0);
 await page.locator('#importList details summary').click();await page.locator('#importList input').check();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Import selected records'}).click();
 await list.getByText('Local import',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>localStorage.getItem('seedlin.personal.v1').includes('review first')));
 await page.evaluate(()=>switchCloudAccount(null));await page.locator('#cloudContent').waitFor({state:'hidden'});
 assert.equal(await list.locator('li').count(),0);assert.equal(await page.locator('#body').inputValue(),'');
 await page.goto('http://127.0.0.1:8080/cloud.html?demo=1');await page.waitForURL('**/demo.html#home');
 console.log('PASS cloud owner switching, stale revision draft preservation, explicit local import, sign-out and demo isolation');
}finally{await context.close();await browser.close();}
