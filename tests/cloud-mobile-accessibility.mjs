import {chromium,webkit,devices} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',W='33333333-3333-4333-8333-333333333333',R='44444444-4444-4444-8444-444444444444';
const mock=`
export function createClient(){
 const A='${A}',B='${B}',W='${W}',R='${R}',long='Synthetic_'+ 'long_title_'.repeat(25);
 const user={id:A,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-13',is_anonymous:false};
 const ok=data=>({data,error:null}),rec={id:R,workspace_id:W,kind:'document',title:long,description:long,status:'active',revision:1};
 const member={user_id:B,role:'member'},message={id:R,sender_id:A,recipient_id:B,body:long,created_at:'2026-12-13T00:00:00Z',read_at:null};
 return {auth:{getUser:async()=>ok({user}),getSession:async()=>ok({session:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:async(name,a)=>{
 if(name==='kypyn_record_collaborate')return ok({record:rec,admin:true,can_edit:true,assigned_to_me:false,assigned:null,editors:[B],members:[member],versions:[{revision:1,title:long,description:long,saved_at:'2026-12-13T00:00:00Z'}]});
 if(name==='kypyn_document_visibility')return ok({restricted:true,viewers:[B]});
 if(name==='kypyn_collaboration')return ok(a.p_action==='inbox'?[{id:R,workspace_name:long,expires_at:'2026-12-20T00:00:00Z'}]:{members:[member],invites:[{id:R,recipient_email:'synthetic@example.invalid',expires_at:'2026-12-20T00:00:00Z',state:'pending'}],history:[]});
 if(name==='kypyn_direct_chat')return ok(a.p_action==='read'?[message]:a.p_action==='peers'?[{user_id:B,display_name:long,unread:1}]:{unread:1});
 if(name==='kypyn_notification_manage')return ok({settings:{tasks:true,meetings:true,messages:true,invitations:true,deadlines:true,reminders:true},reminders:[{id:R,title:long,start_date:'2026-12-13',clock_time:'09:00',repeat:'Daily',until_date:null,revision:1}]});
 if(name==='kypyn_native_read')return ok({payload:{items:[],projects:[]}});
 if(name==='kypyn_reminder_inbox_manage')return ok({enabled:true,timezone:'Australia/Sydney',items:[{id:R,title:long,due_at:'2026-12-13T00:00:00Z',read_at:null,snoozed_until:null}]});
 if(name==='kypyn_activity_inbox_manage')return ok({enabled:true,items:[{id:R,kind:'document_edit',title:long,record_id:R,workspace_id:W,created_at:'2026-12-13T00:00:00Z',read_at:null}]});
 return ok(null);},from(table){const q={select(){return q},eq(){return q},gte(){return q},lte(){return q},order(){return q},limit(){return q},maybeSingle:async()=>ok({role:'workspace_admin'}),then(resolve,reject){const data=table==='kypyn_workspaces'?[{id:W,name:'Synthetic workspace'}]:table==='kypyn_workspace_memberships'?[{workspace_id:W,role:'workspace_admin'}]:table==='kypyn_team_records'?[rec]:[];return Promise.resolve(ok(data)).then(resolve,reject)}};return q;},storage:{from:()=>({list:async()=>ok([{id:R,name:R+'--'+'a'.repeat(100)+'.txt'}])})}};
}
`;
const query='?workspace='+W+'&record='+R,dmquery='?workspace='+W+'&peer='+B+'&message='+R;
const routes=[
 ['team-cloud.html?view=document','#teamContent','workspace'],
 ['collaboration.html','#collabContent','workspace'],
 ['record-collaboration.html'+query,'#detail','workspace'],
 ['record-access.html'+query,'#accessContent','workspace'],
 ['direct-chat.html','#dmContent','chat'],
 ['direct-attachments.html'+dmquery,'#attachmentContent','chat'],
 ['notifications.html','#notifyContent','workspace'],
 ['reminder-inbox.html','#inboxContent','workspace'],
 ['activity-inbox.html','#activityContent','workspace']
];
const profiles=[['Small Android 320',chromium,{viewport:{width:320,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2}],['iPhone SE',webkit,{...devices['iPhone SE']}],['Android 412',chromium,{viewport:{width:412,height:915},isMobile:true,hasTouch:true,deviceScaleFactor:2}]];
for(const [name,engine,options] of profiles){
 const browser=await engine.launch();const context=await browser.newContext(options);await context.route('https://**/*',r=>r.abort());await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));
 try{const page=await context.newPage();page.setDefaultTimeout(8000);
 for(const [path,content,tab] of routes){
  await page.goto(base+path,{waitUntil:'domcontentloaded'});
  await page.locator(content).waitFor({state:'visible'});
  if(path.startsWith('team-cloud'))await page.locator('#teamList li').first().waitFor({state:'visible'});
  if(path.startsWith('direct-chat')){await page.locator('#dmPeer').selectOption(B);await page.locator('#dmConversation').waitFor({state:'visible'});}
  const bar=page.locator('.kypy-bottom-nav');await bar.waitFor({state:'visible'});assert.equal(await bar.locator(':scope > *').count(),5);
  assert.equal(await bar.locator('[aria-current=page]').getAttribute('data-tab'),tab);
  const dims=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(n=>n.getClientRects().length&&(n.getBoundingClientRect().right>document.documentElement.clientWidth+3||n.scrollWidth>n.clientWidth+8&&n.clientWidth>0)).slice(0,8).map(n=>({tag:n.tagName,id:n.id,className:String(n.className),right:Math.round(n.getBoundingClientRect().right),clientWidth:n.clientWidth,scrollWidth:n.scrollWidth}))}));assert.ok(dims.scroll<=dims.w+3,name+' '+path+' overflow '+JSON.stringify(dims));
  const short=await page.locator('main button').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&n.getBoundingClientRect().height<43).map(n=>n.textContent));assert.deepEqual(short,[],name+' '+path+' small buttons');
  assert.equal(await page.locator('main h1').count(),1);
  const skip=page.locator('.kypyn-skip-link');await skip.focus();await skip.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
  console.log('PASS '+name+' '+path.split('?')[0]+' authenticated layout, touch controls, skip link');
 }
 await page.goto(base+'notifications.html');await page.locator('.kypy-bottom-nav [data-tab=workspace]').click();await page.locator('.mobile-workspace-sheet[open]').waitFor();assert.equal(await page.locator('.mobile-sheet-extra a').count(),3);await page.getByRole('button',{name:'Close workspaces'}).click();
 }finally{await context.close();await browser.close();}
}
const browser=await chromium.launch();try{const context=await browser.newContext({viewport:{width:1440,height:900}});await context.route('https://**/*',r=>r.abort());await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:mock}));const page=await context.newPage();await page.goto(base+'notifications.html');await page.locator('#notifyContent').waitFor();assert.equal(await page.locator('.kypy-bottom-nav').isVisible(),false);await page.evaluate(()=>{const b=document.createElement('button');b.id='dynamic-a11y-test';b.title='Synthetic control';document.getElementById('main').append(b);});await page.waitForFunction(()=>document.getElementById('dynamic-a11y-test')?.getAttribute('aria-label')==='Synthetic control');await context.close();console.log('PASS desktop layout and dynamic accessible naming');}finally{await browser.close();}
