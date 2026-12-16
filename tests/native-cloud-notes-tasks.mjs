import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';let id=localStorage.getItem('synthetic.native.account')||A,listeners=[];
 const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 const read=owner=>JSON.parse(localStorage.getItem('synthetic.native.data.'+owner)||JSON.stringify({revision:0,payload:{items:[],projects:[]}}));
 window.switchNativeUser=()=>{id=B;localStorage.setItem('synthetic.native.account',B);listeners.forEach(fn=>fn('SIGNED_IN',{user:user()}));};
 window.nativeConflict=()=>{const old=read(id);old.revision++;localStorage.setItem('synthetic.native.data.'+id,JSON.stringify(old));};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
 if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
 if(name==='kypyn_native_read')return {data:read(id),error:null};
 if(name==='kypyn_native_save'){const prev=read(id);if(prev.revision!==args.p_revision)return {data:null,error:null};const revision=prev.revision+1;localStorage.setItem('synthetic.native.data.'+id,JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};}
 return {data:false,error:null};}};
}
`}));
try{
 const page=await context.newPage();
 await page.addInitScript(()=>{if(!localStorage.getItem('seedlin.personal.v1'))localStorage.setItem('seedlin.personal.v1',JSON.stringify([{id:'legacy',title:'Legacy only',text:'Do not import'}]));});
 await page.goto('http://127.0.0.1:8080/components/personal/cloud.html');
 await page.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
 await page.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
 const paper=page.locator('.paper').first();
 await paper.getByRole('textbox',{name:'Note title'}).fill('Native cloud note');
 await paper.getByRole('textbox',{name:'Note text'}).fill('Private A');
 await paper.getByRole('button',{name:'Save',exact:true}).click();
 await page.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision \d+$/).waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('seedlin.personal.v1'))[0].title),'Legacy only');
 await paper.getByRole('button',{name:'Turn into a task'}).click();
 await page.waitForURL('**/components/my-to-do/cloud.html');
 await page.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
 await page.locator('#viewAll').click();
 await page.getByText('Native cloud note',{exact:true}).first().waitFor();
 await page.goto('http://127.0.0.1:8080/components/personal/cloud.html');await page.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
 await page.evaluate(()=>nativeConflict());
 const newNote=page.locator('.paper').first();await newNote.getByRole('textbox',{name:'Note title'}).fill('Conflict draft');await newNote.getByRole('textbox',{name:'Note text'}).fill('Preserved');
 await newNote.getByRole('button',{name:'Save',exact:true}).click();
 await page.locator('#nativeCloudStatus').getByText('Cloud conflict:',{exact:false}).waitFor();
 assert.equal(await page.locator('#nativeCloudExport').isEnabled(),true);
 await page.evaluate(()=>switchNativeUser());
 await page.locator('#nativeCloudStatus').getByText('Private cloud mode · revision 0',{exact:false}).waitFor();
 assert.notEqual(await page.locator('.paper .note-title').first().inputValue(),'Conflict draft');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('seedlin.personal.v1'))[0].title),'Legacy only');
 console.log('PASS native notes/tasks shared snapshot, conversion, cloud save, conflict, account switch and local preservation');
}finally{await context.close();await browser.close();}
