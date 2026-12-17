import {chromium,webkit,devices} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const profiles=[
 {name:'Small Android 320',engine:chromium,options:{viewport:{width:320,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2}},
 {name:'iPhone SE',engine:webkit,options:{...devices['iPhone SE']}},
 {name:'iPhone 13',engine:webkit,options:{...devices['iPhone 13']}},
 {name:'Samsung Galaxy S9+',engine:chromium,options:{...(devices['Galaxy S9+'] || {viewport:{width:360,height:740},isMobile:true,hasTouch:true,deviceScaleFactor:3})}},
 {name:'Android 412',engine:chromium,options:{viewport:{width:412,height:915},isMobile:true,hasTouch:true,deviceScaleFactor:2}}
];
const routes=['','kypy-signin.html','kypy-signup.html','demo.html#home','components/personal/','components/workspace/','components/whiteboard/?demo=1','components/my-to-do/?demo=1','components/archive/?demo=1','components/team-management/?demo=1','components/event-management/?demo=1','components/voting/?demo=1','components/meetings/','components/connect/?demo=1','components/chatmates/?demo=1','components/lockmate/','calendar.html','profile.html','settings.html','cloud.html','dashboard.html'];
const issues=[];
async function check(name,fn){try{await fn();console.log('PASS '+name)}catch(e){issues.push(name+': '+e.message);console.error('FAIL '+name+': '+e.message)}}
for(const p of profiles){
 const browser=await p.engine.launch({headless:true});
 const context=await browser.newContext(p.options);const page=await context.newPage();page.setDefaultTimeout(6000);
 // All accounts, tasks and documents are synthetic and confined to this browser context.
 await context.route('https://**/*',r=>r.abort());
 for(const path of routes){
  await check(p.name+' / '+(path||'home'),async()=>{
   await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.readyState!=='loading');
   const auth=path.startsWith('kypy-sign');
   if(!auth){await page.locator('.kypy-bottom-nav').waitFor({state:'visible'});assert.equal(await page.locator('.kypy-bottom-nav > *').count(),5)}
   const dims=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dims.scroll<=dims.w+3,'horizontal page overflow: '+JSON.stringify(dims));
  });
 }
 await check(p.name+' workspace launcher',async()=>{await page.goto(base);await page.locator('.kypy-bottom-nav [data-tab=workspace]').click();await page.locator('.mobile-workspace-sheet[open]').waitFor();const links=page.locator('.mobile-sheet-grid a');assert.deepEqual(await links.allTextContents(),['My Dashboard','Cloud Workspace','Pinboard','WeavlyBoard','My To-Do','Docs & Files','TeamMates','EventMate','Polls & Decisions','Connect','LockMate']);const hrefs=await links.evaluateAll(nodes=>nodes.map(a=>new URL(a.href).pathname));assert.deepEqual(hrefs,['/dashboard.html','/cloud.html','/components/personal/','/components/whiteboard/','/components/my-to-do/','/components/workspace/','/components/team-management/','/components/event-management/','/components/voting/','/components/connect/','/components/lockmate/']);await page.getByRole('button',{name:'Close workspaces'}).click();assert.equal(await page.locator('.mobile-workspace-sheet[open]').count(),0)});
 await check(p.name+' document focus',async()=>{await page.goto(base+'components/workspace/');await page.locator('.mobile-focus-button').click();await page.locator('.workspace.mobile-editor-focused').waitFor();await page.locator('#contentInput').fill('Synthetic mobile editor check');await page.locator('.mobile-focus-button').click();assert.equal(await page.locator('.mobile-editor-focused').count(),0)});
 await check(p.name+' board focus',async()=>{await page.goto(base+'components/whiteboard/?demo=1');await page.locator('.mobile-focus-button').click();await page.locator('.wb-content.mobile-editor-focused').waitFor();await page.locator('#pen').click();await page.locator('.mobile-board-quick').getByRole('button',{name:'Save'}).click();await page.locator('.mobile-focus-button').click();assert.equal(await page.locator('.mobile-editor-focused').count(),0)});
 for(const [path,next] of [['components/my-to-do/?demo=1','doing'],['components/team-management/?demo=1','review']]){
  await check(p.name+' touch move '+path,async()=>{await page.goto(base+path);const card=page.locator('.lane.todo .mobile-task-move select').first();await card.waitFor({state:'visible'});const label=await card.getAttribute('aria-label');await card.selectOption(next);const moved=page.locator('.lane.'+next+' .mobile-task-move select');assert.ok(await moved.count()>0);const found=await moved.evaluateAll((nodes,data)=>nodes.some(n=>n.getAttribute('aria-label')===data.label&&n.value===data.next),{label,next});assert.ok(found,'moved task not in new lane');await page.reload();await page.locator('.lane.'+next+' .mobile-task-move select').first().waitFor();assert.ok(await page.locator('.lane.'+next+' .mobile-task-move select').evaluateAll((nodes,data)=>nodes.some(n=>n.getAttribute('aria-label')===data.label&&n.value===data.next),{label,next}),'status not persisted')});
 }
 await check(p.name+' demo navigation isolation',async()=>{await page.goto(base+'components/chatmates/?demo=1');const a=page.locator('.kypy-bottom-nav [data-tab=profile]');assert.ok((await a.getAttribute('href')).endsWith('demo.html#profile'));await page.locator('.chat-row').first().click();assert.equal(await page.locator('#chatDashboard').getAttribute('data-mobile-panel'),'thread')});
 await check(p.name+' Connect tabs and demo isolation',async()=>{await page.goto(base+'components/connect/?demo=1');await page.locator('.connect-tabs [data-connect-tab=chat]').click();await page.locator('#chatPane').waitFor();await page.frameLocator('#connectChatFrame').locator('.chat-row').first().waitFor();assert.ok(await page.locator('#meetSide').isHidden());assert.ok(await page.locator('#chatSide').isVisible());await page.locator('.connect-tabs [data-connect-tab=meet]').click();assert.ok(await page.locator('#meetPane').isVisible());assert.ok(await page.locator('#chatPane').isHidden());assert.ok(await page.locator('#googlePlatformTab').isDisabled());});
 await context.close();await browser.close();
}
const desktop=await chromium.launch();const dp=await desktop.newPage({viewport:{width:1440,height:900}});await check('Desktop mobile controls hidden',async()=>{await dp.goto(base+'components/whiteboard/?demo=1');await dp.locator('.mobile-focus-button').waitFor({state:'attached'});assert.ok(!(await dp.locator('.mobile-focus-button').isVisible()));assert.ok(!(await dp.locator('.kypy-bottom-nav').isVisible()))});await desktop.close();
if(issues.length){console.error('\nIssues detected:\n'+issues.join('\n'));process.exitCode=1}else console.log('All emulated phone checks passed. Real hardware keyboard, touch and Safari testing still required.');
