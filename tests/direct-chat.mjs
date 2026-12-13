import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch(),context=await browser.newContext();
const origin='http://127.0.0.1:8080';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333',W='44444444-4444-4444-8444-444444444444';
let id=localStorage.getItem('dm-test-user')||A,listeners=[];
const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false}:null;
const read=k=>JSON.parse(localStorage.getItem(k)||'[]'),save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const ok=data=>({data,error:null}),deny=()=>({data:null,error:{message:'denied'}});
window.switchDirectUser=v=>{id=v;if(id)localStorage.setItem('dm-test-user',id);else localStorage.removeItem('dm-test-user');listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null));};
const allowed=peer=>[A,B,C].includes(id)&&[A,B,C].includes(peer)&&peer!==id;
const fileAccess=(key,write)=>{const [w,m]=key.split('/'),x=read('dm-test-messages').find(x=>x.id===m);return w===W&&x&&[x.sender_id,x.recipient_id].includes(id)&&(!write||x.sender_id===id);};
return {auth:{getUser:async()=>ok({user:user()}),getSession:async()=>ok({session:id?{user:user()}:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from(table){const q={select(){return q},eq(){return q},order(){return q},limit(){return q},then(resolve,reject){return Promise.resolve(ok(id?(table==='kypyn_workspaces'?[{id:W,name:'Test workspace'}]:table==='kypyn_workspace_memberships'?[{workspace_id:W}]:[]):[])).then(resolve,reject)}};return q;},rpc:async(name,a)=>{if(name!=='kypyn_direct_chat'||!id)return deny();const rows=read('dm-test-messages');
if(a.p_action==='unread')return ok({unread:rows.filter(x=>x.recipient_id===id&&!x.read_at).length});
if(a.p_workspace!==W)return deny();
if(a.p_action==='peers')return ok([A,B,C].filter(x=>x!==id).map(x=>({user_id:x,display_name:'Synthetic member',unread:rows.filter(m=>m.sender_id===x&&m.recipient_id===id&&!m.read_at).length})));
if(!allowed(a.p_peer))return deny();
if(a.p_action==='read')return ok(rows.filter(x=>(x.sender_id===id&&x.recipient_id===a.p_peer)||(x.sender_id===a.p_peer&&x.recipient_id===id)));
if(a.p_action==='send'){const old=rows.find(x=>x.nonce===a.p_nonce&&x.sender_id===id);if(old)return ok({ok:true,id:old.id});const m={id:crypto.randomUUID(),sender_id:id,recipient_id:a.p_peer,body:a.p_body,nonce:a.p_nonce,created_at:new Date().toISOString(),read_at:null};rows.push(m);save('dm-test-messages',rows);return ok({ok:true,id:m.id});}
if(a.p_action==='mark_read'){let n=0;for(const m of rows)if(m.recipient_id===id&&m.sender_id===a.p_peer&&a.p_messages.includes(m.id)&&!m.read_at){m.read_at=new Date().toISOString();n++;}save('dm-test-messages',rows);return ok({ok:true,marked:n});}
return deny();},storage:{from:()=>({list:async(prefix)=>fileAccess(prefix,false)?ok(read('dm-test-files').filter(f=>f.key.startsWith(prefix+'/')).map(f=>({id:f.key,name:f.key.split('/').at(-1)}))):deny(),upload:async(key,f)=>{if(!fileAccess(key,true))return deny();const rows=read('dm-test-files');rows.push({key,body:await f.text()});save('dm-test-files',rows);return ok({path:key});},download:async key=>{const f=read('dm-test-files').find(x=>x.key===key);return f&&fileAccess(key,false)?ok(new Blob([f.body])):deny();},remove:async keys=>{if(keys.some(k=>!fileAccess(k,true)))return deny();const rows=read('dm-test-files'),removed=rows.filter(x=>keys.includes(x.key));save('dm-test-files',rows.filter(x=>!keys.includes(x.key)));return ok(removed);}})}};
}
`}));
try{
 const page=await context.newPage();await page.goto(origin+'/direct-chat.html');
 await page.locator('#dmPeer').locator('option[value="'+B+'"]').waitFor({state:'attached'});
 await page.locator('#dmPeer').selectOption(B);
 await page.locator('#dmConversation').waitFor({state:'visible'});
 await page.locator('#dmBody').fill('Synthetic private message');await page.getByRole('button',{name:'Send private message'}).click();
 await page.locator('#dmList').getByText('Synthetic private message',{exact:true}).waitFor();
 await page.locator('#dmList').getByText('Sent · not acknowledged',{exact:true}).waitFor();
 await page.getByRole('link',{name:'Attachments',exact:true}).click();
 await page.locator('#attachmentForm').waitFor({state:'visible'});
 await page.locator('#attachmentInput').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('Private test file')});page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Upload attachment'}).click();await page.locator('#attachmentList').getByText('sample.txt',{exact:true}).waitFor();
 await page.evaluate(v=>switchDirectUser(v),B);await page.goto(origin+'/direct-chat.html');
 await page.locator('#dmUnread').getByText('1 unread private messages',{exact:false}).waitFor();
 await page.locator('#dmPeer').selectOption(A);await page.locator('#dmList').getByText('Synthetic private message',{exact:true}).waitFor();
 await page.locator('#dmList').getByText('Unread',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Acknowledge displayed incoming messages'}).click();await page.locator('#dmUnread').getByText('0 unread private messages',{exact:false}).waitFor();
 await page.getByRole('link',{name:'Attachments',exact:true}).click();await page.locator('#attachmentList').getByText('sample.txt',{exact:true}).waitFor();assert.equal(await page.locator('#attachmentForm').isHidden(),true);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download',exact:true}).click();assert.equal((await download).suggestedFilename(),'sample.txt');
 await page.evaluate(v=>switchDirectUser(v),C);await page.locator('#attachmentContent').waitFor({state:'hidden'});assert.equal(await page.locator('#attachmentList li').count(),0);
 await page.goto(origin+'/direct-chat.html');await page.locator('#dmPeer').locator('option[value="'+A+'"]').waitFor({state:'attached'});await page.locator('#dmPeer').selectOption(A);await page.locator('#dmList').getByText('No private messages in this conversation.',{exact:true}).waitFor();
 await page.evaluate(v=>switchDirectUser(v),A);await page.locator('#dmPeer').locator('option[value="'+B+'"]').waitFor({state:'attached'});await page.locator('#dmPeer').selectOption(B);await page.locator('#dmList').getByText('Read acknowledged',{exact:true}).waitFor();
 await page.evaluate(()=>switchDirectUser(null));await page.locator('#dmContent').waitFor({state:'hidden'});assert.equal(await page.locator('#dmList li').count(),0);
 console.log('PASS private messaging, explicit receipts, attachments, third-member isolation and sign-out');
}finally{await context.close();await browser.close();}
