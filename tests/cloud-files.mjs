import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';let id=A,listeners=[];
 let files=[{owner:A,name:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa--A-private.txt',body:'A secret'},{owner:B,name:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb--B-private.txt',body:'B secret'}];
 const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false}:null;
 window.switchFileUser=value=>{id=value==='a'?A:value==='b'?B:null;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
 const empty={select(){return empty},eq(){return empty},order(){return empty},range(){return empty},then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject)}};
 return {auth:{getUser:async()=>({data:{user:user()},error:null}),getSession:async()=>({data:{session:id?{user:user()}:null},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from:()=>empty,rpc:async()=>({data:false,error:null}),storage:{from:()=>({
 list:async(prefix)=>({data:files.filter(f=>id===prefix&&f.owner===id).map(f=>({id:f.name,name:f.name,metadata:{size:8}})),error:null}),
 upload:async(key,f)=>{const [owner,name]=key.split('/');if(owner!==id)return {data:null,error:{message:'denied'}};files.push({owner,name,body:await f.text()});return {data:{path:key},error:null};},
 download:async(key)=>{const f=files.find(f=>f.owner===id&&key===id+'/'+f.name);return f?{data:new Blob([f.body]),error:null}:{data:null,error:{message:'denied'}};},
 remove:async(keys)=>{const found=files.filter(f=>f.owner===id&&keys.includes(id+'/'+f.name));files=files.filter(f=>!found.includes(f));return {data:found,error:null};}
 })}};
}
`}));
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8080/cloud.html');const list=page.locator('#fileList');await list.getByText('A-private.txt',{exact:true}).waitFor();assert.equal(await list.getByText('B-private.txt',{exact:true}).count(),0);
 await page.locator('#privateFileInput').setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic file')});
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Upload private file'}).click();await list.getByText('test.txt',{exact:true}).waitFor();
 const row=list.locator('li').filter({hasText:'test.txt'});const event=page.waitForEvent('download');await row.getByRole('button',{name:'Download'}).click();const dl=await event;assert.equal(dl.suggestedFilename(),'test.txt');let body='';for await(const chunk of await dl.createReadStream())body+=chunk.toString();assert.equal(body,'synthetic file');
 page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'Delete'}).click();await row.waitFor({state:'detached'});
 await page.evaluate(()=>switchFileUser('b'));await list.getByText('B-private.txt',{exact:true}).waitFor();assert.equal(await list.getByText('A-private.txt',{exact:true}).count(),0);
 await page.evaluate(()=>switchFileUser(null));await page.locator('#privateFiles').waitFor({state:'hidden'});assert.equal(await list.locator('li').count(),0);
 console.log('PASS private file selection, upload, download, delete, account switching and sign-out');
}finally{await context.close();await browser.close();}
