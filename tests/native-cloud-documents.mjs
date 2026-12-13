import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';let id=localStorage.getItem('synthetic.docs.account')||A,listeners=[];
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const read=()=>JSON.parse(localStorage.getItem('synthetic.docs.'+id)||'{"revision":0,"payload":null}');
 window.switchDocUser=()=>{id=B;localStorage.setItem('synthetic.docs.account',B);listeners.forEach(fn=>fn('SIGNED_IN',{user:user()}));};
 window.docConflict=()=>{const m=read();m.revision++;localStorage.setItem('synthetic.docs.'+id,JSON.stringify(m));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_documents_read')return {data:read(),error:null};
 if(name==='kypyn_documents_save'){const prev=read();if(prev.revision!==args.p_revision)return {data:null,error:null};const revision=prev.revision+1;localStorage.setItem('synthetic.docs.'+id,JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};}
 if(name==='kypyn_native_read')return {data:{revision:1,payload:{items:id===A?[{task:true,title:'Private cloud task',date:'2026-12-12',time:'09:00',done:false}]:[],projects:[]}},error:null};
 return {data:false,error:null};},from(table){let filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:null,error:null}),then(resolve,reject){let data=table==='surma_private_items'&&id===A&&filters.kind==='meeting'?[{id:'44444444-4444-4444-8444-444444444444',user_id:A,title:'Private cloud meeting',kind:'meeting',details:{date:'2026-12-05',time:'11:00',repeat:'Weekly',duration:45}}]:[];return Promise.resolve({data,error:null}).then(resolve,reject)}};return q;}};
}
`}));
try{
 const page=await context.newPage();
 await page.addInitScript(()=>{if(!localStorage.getItem('seedlin.workspace.v1'))localStorage.setItem('seedlin.workspace.v1',JSON.stringify({pages:[{id:'legacy',title:'Legacy local doc',content:'Do not import'}]}));});
 await page.goto('http://127.0.0.1:8080/components/workspace/cloud.html');
 const status=page.locator('#nativeCloudStatus');
 await status.getByText('Private cloud mode',{exact:false}).waitFor();
 await page.locator('#titleInput').fill('Native document');await page.locator('#contentInput').fill('Account A text');
 await status.getByText('Saved to cloud',{exact:false}).waitFor();
 await page.waitForFunction(()=>{const x=JSON.parse(localStorage.getItem('synthetic.docs.11111111-1111-4111-8111-111111111111')||'null');return x?.payload?.pages?.some(p=>p.title==='Native document'&&p.content==='Account A text');});
 await page.reload();await status.getByText('Private cloud mode',{exact:false}).waitFor();
 await page.waitForFunction(()=>document.getElementById('contentInput')?.value==='Account A text');
 assert.equal(await page.locator('#contentInput').inputValue(),'Account A text');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('seedlin.workspace.v1')).pages[0].title),'Legacy local doc');
 await page.evaluate(()=>docConflict());await page.locator('#contentInput').fill('Conflict copy');
 await status.getByText('Cloud conflict:',{exact:false}).waitFor();
 assert.equal(await page.locator('#nativeCloudExport').isEnabled(),true);
 await page.evaluate(()=>switchDocUser());await status.getByText('Private cloud mode · revision 0',{exact:false}).waitFor();
 assert.equal(await page.locator('#contentInput').inputValue(),'');
 await page.evaluate(()=>localStorage.removeItem('synthetic.docs.account'));
 for(const path of ['calendar.html','dashboard.html']){
  await page.goto('http://127.0.0.1:8080/'+path);
  await page.locator('#nativeAgenda').waitFor({state:'visible'});
  await page.locator('#nativeAgendaDate').fill('2026-12-12');
  await page.locator('#nativeAgendaList').getByText('Private cloud task',{exact:true}).waitFor();
  await page.locator('#nativeAgendaList').getByText('Private cloud meeting',{exact:true}).waitFor();
  await page.evaluate(()=>switchDocUser());await page.locator('#nativeAgendaDate').fill('2026-12-12');
  await page.locator('#nativeAgendaList').getByText('No matching cloud tasks or meetings.',{exact:true}).waitFor();
  assert.equal(await page.locator('#nativeAgendaList').getByText('Private cloud task',{exact:true}).count(),0);
  await page.evaluate(()=>localStorage.removeItem('synthetic.docs.account'));
 }
 console.log('PASS native documents reload, conflict, account switch, local preservation, cloud agenda and date filtering');
}finally{await context.close();await browser.close();}
