import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 let id='admin',listeners=[],restricted=false,viewers=[],files=[];
 const w='11111111-1111-4111-8111-111111111111',r='22222222-2222-4222-8222-222222222222';
 const user=()=>id?{id,email:id+'@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 const admin=()=>id==='admin',canRead=()=>admin()||(id==='member'&&(!restricted||viewers.includes(id)));
 const ok=data=>({data,error:null}),deny=()=>({data:null,error:{message:'denied'}});
 window.switchAccessUser=v=>{id=v;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 return {auth:{getUser:async()=>ok({user:user()}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,a)=>{
 if(a.p_workspace!==w||a.p_record!==r)return deny();
 if(name==='kypyn_record_collaborate')return canRead()?ok({record:{id:r,kind:'document',title:'Synthetic record'},admin:admin(),members:admin()?[{user_id:'member',role:'member'}]:[]}):deny();
 if(name!=='kypyn_document_visibility'||!admin())return deny();
 switch(a.p_action){case 'detail':return ok({restricted,viewers});case 'restrict':restricted=true;break;case 'open':restricted=false;break;case 'grant_viewer':viewers.push(a.p_member);break;case 'revoke_viewer':viewers=viewers.filter(x=>x!==a.p_member);break;default:return deny();}return ok({ok:true});
 },storage:{from:()=>({list:async()=>canRead()?ok(files.map(f=>({id:f.name,name:f.name}))):deny(),upload:async(key,f)=>{if(!admin())return deny();files.push({name:key.split('/').at(-1),body:await f.text()});return ok({path:key});},download:async(key)=>{const f=files.find(x=>key.endsWith('/'+x.name));return canRead()&&f?ok(new Blob([f.body])):deny();},remove:async(keys)=>{if(!admin())return deny();const found=files.filter(x=>keys.some(k=>k.endsWith('/'+x.name)));files=files.filter(x=>!found.includes(x));return ok(found);}})}};
}
`}));
try{
const page=await context.newPage();await page.goto('http://127.0.0.1:8080/record-access.html?workspace=11111111-1111-4111-8111-111111111111&record=22222222-2222-4222-8222-222222222222');
await page.locator('#visibilityPanel').waitFor({state:'visible'});
await page.locator('#attachmentInput').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic attachment')});
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Upload attachment'}).click();await page.locator('#attachmentList').getByText('sample.txt',{exact:true}).waitFor();
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Restrict document',exact:true}).click();await page.getByRole('button',{name:'Open to workspace members'}).waitFor();
await page.evaluate(()=>switchAccessUser('member'));await page.locator('#accessStatus').getByText('Access or operation could not be confirmed.',{exact:false}).waitFor();assert.equal(await page.locator('#attachmentList li').count(),0);
await page.evaluate(()=>switchAccessUser('admin'));await page.locator('#visibilityPanel').waitFor({state:'visible'});
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Grant viewing'}).click();await page.getByRole('button',{name:'Revoke viewing'}).waitFor();
await page.evaluate(()=>switchAccessUser('member'));await page.locator('#attachmentList').getByText('sample.txt',{exact:true}).waitFor();assert.equal(await page.locator('#uploadForm').isHidden(),true);assert.equal(await page.getByRole('button',{name:'Delete',exact:true}).count(),0);
const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download',exact:true}).click();assert.equal((await download).suggestedFilename(),'sample.txt');
await page.evaluate(()=>switchAccessUser('admin'));await page.getByRole('button',{name:'Revoke viewing'}).waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Revoke viewing'}).click();await page.locator('#viewerList').getByText('No explicit viewers.').waitFor();
page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();await page.locator('#attachmentList').getByText('No attachments.').waitFor();
await page.evaluate(()=>switchAccessUser(null));await page.locator('#accessContent').waitFor({state:'hidden'});assert.equal(await page.locator('#attachmentList li').count(),0);
console.log('PASS restricted record UI, viewer grants and revocation, attachment upload/download/delete and sign-out');
}finally{await context.close();await browser.close();}
