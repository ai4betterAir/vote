import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:8080/';
const localKey='seedlin.personal.v1',demoKey='seedlin.masrur.personal.v1';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const mock=`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
 let id=localStorage.getItem('synthetic.image.account')||A,listeners=[],fail=false;
 const user=()=>({id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false});
 const read=o=>JSON.parse(localStorage.getItem('synthetic.image.notes.'+o)||JSON.stringify({revision:0,payload:{items:[],projects:[]}}));
 const savedFiles=()=>JSON.parse(localStorage.getItem('synthetic.image.files')||'{}');
 window.switchImageUser=()=>{id=B;localStorage.setItem('synthetic.image.account',id);listeners.forEach(fn=>fn('SIGNED_IN',{user:user()}));};
 window.failImageUpload=()=>{fail=true};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:{user:user()}},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,args)=>{
  if(args.p_owner!==id)return {data:null,error:{message:'denied'}};
  if(name==='kypyn_native_read')return {data:read(id),error:null};
  if(name==='kypyn_native_save'){const prev=read(id);if(prev.revision!==args.p_revision)return {data:null,error:null};const revision=prev.revision+1;localStorage.setItem('synthetic.image.notes.'+id,JSON.stringify({revision,payload:args.p_payload}));return {data:revision,error:null};}
  return {data:false,error:null};
 },storage:{from:bucket=>({
  upload:async(path,blob,options)=>{if(bucket!=='kypyn-private-files'||!path.startsWith(id+'/')||options.upsert!==false||blob.type!=='image/jpeg'||fail){fail=false;return {data:null,error:{message:'denied'}};}
   const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(const byte of bytes)s+=String.fromCharCode(byte);const files=savedFiles();files[path]=btoa(s);localStorage.setItem('synthetic.image.files',JSON.stringify(files));return {data:{path},error:null};},
  download:async(path)=>{const val=(bucket==='kypyn-private-files'&&path.startsWith(id+'/'))?savedFiles()[path]:null;return val?{data:new Blob([Uint8Array.from(atob(val),c=>c.charCodeAt(0))],{type:'image/jpeg'}),error:null}:{data:null,error:{message:'denied'}};}
 })}};
}
`;
const file=async page=>({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=48;c.height=32;const x=c.getContext('2d');x.fillStyle='#0f766e';x.fillRect(0,0,48,32);return c.toDataURL('image/png').split(',')[1];}),'base64')});
const waitStatus=(page,part)=>page.waitForFunction(part=>[...document.querySelectorAll('.pin-image-status')].some(n=>n.textContent.includes(part)),part);
const verifyPreview=async paper=>{await paper.locator('.pin-image-preview').scrollIntoViewIfNeeded();return paper.locator('.pin-image-preview').evaluate(img=>new Promise((resolve,reject)=>{if(img.complete)return img.naturalWidth>0?resolve(true):reject(Error('Broken image'));img.addEventListener('load',()=>resolve(img.naturalWidth>0),{once:true});img.addEventListener('error',()=>reject(Error('Image decode failed')),{once:true});}));};
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(),ctx=await browser.newContext({viewport:{width:390,height:844}});
 await ctx.route('https://**/*',r=>r.abort());
 await ctx.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{
  const p=await ctx.newPage();await p.goto(base+'components/personal/');await p.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
  const local=p.locator('.paper').first();await local.getByRole('textbox',{name:'Note title'}).fill('Image note');
  const png=await file(p);await local.locator('input[type=file]').setInputFiles(png);
  await waitStatus(p,'Image prepared');assert.ok(await verifyPreview(local));
  await local.getByRole('button',{name:'Save',exact:true}).click();await p.reload();
  const saved=p.locator('.paper').first();await saved.locator('.pin-image-preview').waitFor({state:'visible'});assert.ok(await verifyPreview(saved));
  const before=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),localKey);
  assert.equal(before[0].pinImage.kind,'local');assert.ok(before[0].pinImage.data.startsWith('data:image/jpeg;base64,'));
  assert.ok(before[0].pinImage.data.length<350000);
  assert.equal(await saved.locator('footer button').nth(1).isDisabled(),true);
  await saved.getByRole('button',{name:'Duplicate',exact:true}).click();
  const copy=p.locator('.paper').first();await copy.getByRole('button',{name:'Remove image'}).click();
  await copy.getByRole('button',{name:'Save',exact:true}).click();
  const rows=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),localKey);
  assert.ok(rows.find(n=>n.title==='Image note').pinImage);
  assert.equal(rows.find(n=>n.title==='Image note (copy)').pinImage,null);
  await copy.locator('input[type=file]').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('not an actual raster image')});
  await waitStatus(p,'Select a valid');assert.equal(await copy.locator('.pin-image-preview').isVisible(),false);
  const demo=await ctx.newPage();await demo.goto(base+'components/personal/?demo=1');await demo.getByRole('checkbox',{name:'Automatic saving'}).uncheck();await demo.locator('#newNote').click();
  const d=demo.locator('.paper').first();await d.locator('input[type=file]').setInputFiles(png);await waitStatus(demo,'Image prepared');
  await d.getByRole('button',{name:'Save',exact:true}).click();
  assert.ok(await demo.evaluate(key=>JSON.parse(sessionStorage.getItem(key)).some(n=>n.pinImage?.kind==='local'),demoKey));
  assert.deepEqual(await demo.evaluate(key=>JSON.parse(localStorage.getItem(key)),localKey),rows);
  assert.equal(await demo.evaluate(()=>localStorage.getItem('synthetic.image.files')),null);
  console.log('PASS '+engine.name()+': device image compression, persistence, duplicate/unlink, rejection, demo isolation');
  const c=await ctx.newPage();await c.goto(base+'components/personal/cloud.html');
  await c.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
  await c.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
  const cp=c.locator('.paper').first();await cp.getByRole('textbox',{name:'Note title'}).fill('Private photo');
  c.once('dialog',x=>x.accept());await cp.locator('input[type=file]').setInputFiles(png);await waitStatus(c,'Private copy uploaded');
  assert.ok(await verifyPreview(cp));
  await cp.getByRole('button',{name:'Save',exact:true}).click();
  await c.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision \d+$/).waitFor();
  const ref=await c.evaluate(A=>JSON.parse(localStorage.getItem('synthetic.image.notes.'+A)).payload.items[0].pinImage,A);
  assert.equal(ref.kind,'cloud');assert.deepEqual(Object.keys(ref).sort(),['kind','name']);
  assert.ok(await c.evaluate(({A,ref})=>JSON.parse(localStorage.getItem('synthetic.image.files'))[A+'/'+ref.name],{A,ref}));
  assert.deepEqual(await c.evaluate(key=>JSON.parse(localStorage.getItem(key)),localKey),rows);
  await c.reload();await c.locator('#nativeCloudStatus').getByText('Private cloud mode',{exact:false}).waitFor();
  const preview=c.locator('.paper').first();await preview.getByRole('button',{name:'Show image'}).click();
  await preview.locator('.pin-image-preview').waitFor({state:'visible'});assert.ok(await verifyPreview(preview));
  await c.evaluate(()=>failImageUpload());c.once('dialog',x=>x.accept());await preview.locator('input[type=file]').setInputFiles(png);await waitStatus(c,'Upload not confirmed');
  assert.equal(await preview.locator('.pin-image-preview').isVisible(),true);
  // Supply a reference to A's file name in B's synthetic snapshot; the owner prefix must be B's.
  await c.evaluate(({B,ref})=>localStorage.setItem('synthetic.image.notes.'+B,JSON.stringify({revision:1,payload:{items:[{id:'b-note',title:'B fixture',text:'',task:false,pinImage:ref}],projects:[]}})),{B,ref});
  await c.evaluate(()=>switchImageUser());await c.locator('#nativeCloudStatus').getByText('Private cloud mode · revision 1',{exact:false}).waitFor();
  assert.equal(await c.locator('.paper .note-title').first().inputValue(),'B fixture');
  const bp=c.locator('.paper').first();await bp.getByRole('button',{name:'Show image'}).click();
  await waitStatus(c,'Image unavailable');assert.equal(await bp.locator('.pin-image-preview').isVisible(),false);
  c.once('dialog',x=>x.accept());await bp.getByRole('button',{name:'Remove image'}).click();await bp.getByRole('button',{name:'Save',exact:true}).click();
  await c.locator('#nativeCloudStatus').getByText(/^Saved to cloud · revision \d+$/).waitFor();
  assert.ok(await c.evaluate(({A,ref})=>JSON.parse(localStorage.getItem('synthetic.image.files'))[A+'/'+ref.name],{A,ref}));
  console.log('PASS '+engine.name()+': mocked private image upload, opaque reference, reload, denied replacement, account switch, foreign reference denial and unlink');
 }finally{await ctx.close();await browser.close();}
}
