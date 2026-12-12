import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:8080/';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext();
const page=await context.newPage();
const network=[];
await context.route('https://**/*',route=>{network.push(route.request().url());return route.abort();});
await context.addInitScript(()=>{
  const demo=new URLSearchParams(location.search).has('demo')||location.pathname.endsWith('/demo.html');
  if(!demo)return;
  window.demoLiveStorageAccess=[];
  for(const method of ['getItem','setItem','removeItem','clear']){
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(...args){
      if(this===window.localStorage)window.demoLiveStorageAccess.push({method,key:String(args[0]??'')});
      return original.apply(this,args);
    };
  }
});
const sentinel='KYPYN_LIVE_SENTINEL_DO_NOT_READ';
const liveKeys=['seedlin.personal.v1','seedlin.workspace.v1','surma.whiteboard.personal','surma.masrur.team.dashboard.v1','eventmate-dashboard-v1','surma.meetings.v1','infymates.chatmates.v1','kypy.todo.projects.v1','kypy.archive.folders.v1'];
const records=Object.fromEntries(liveKeys.map(k=>[k,sentinel]));
const routes=[
  ['demo.html#home','#view'],
  ['components/personal/?demo=1','#board'],
  ['components/whiteboard/?demo=1','#board'],
  ['components/my-to-do/?demo=1','.lane'],
  ['components/workspace/?demo=1','#contentInput'],
  ['components/archive/?demo=1','#files'],
  ['components/team-management/?demo=1','.lane'],
  ['components/event-management/?demo=1','#eventCalendar'],
  ['components/voting/?demo=1','#pollList'],
  ['components/connect/?demo=1','#calendar'],
  ['components/chatmates/?demo=1','#chatDashboard']
];
try{
  await page.goto(base+'privacy.html');
  await page.evaluate(entries=>{for(const [k,v] of Object.entries(entries))localStorage.setItem(k,v)},records);
  const initial=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  for(const [route,selector] of routes){
    network.length=0;
    await page.goto(base+route);
    await page.locator(selector).first().waitFor({state:'attached'});
    await page.waitForFunction(()=>document.readyState==='complete');
    assert.ok(!(await page.locator('body').innerText()).includes(sentinel),route+' rendered live data');
    const access=await page.evaluate(()=>window.demoLiveStorageAccess.slice());
    assert.deepEqual(access,[],route+' accessed live localStorage');
    const external=network.filter(u=>/supabase\.co|accounts\.google\.com|graph\.microsoft\.com|zoom\.us|api\.github\.com|esm\.sh/i.test(u));
    assert.deepEqual(external,[],route+' attempted a private backend or external provider');
    console.log('PASS demo route isolation: '+route);
  }
  // An actual demo document edit must save in this tab, not in live localStorage.
  await page.goto(base+'components/workspace/?demo=1');
  await page.locator('#contentInput').fill('Synthetic demo-only edit');
  await page.waitForFunction(()=>JSON.stringify(sessionStorage).includes('Synthetic demo-only edit'));
  await page.reload();
  await page.locator('#contentInput').waitFor();
  assert.equal(await page.locator('#contentInput').inputValue(),'Synthetic demo-only edit');
  const other=await context.newPage();
  await other.goto(base+'components/workspace/?demo=1');
  await other.locator('#contentInput').waitFor();
  assert.notEqual(await other.locator('#contentInput').inputValue(),'Synthetic demo-only edit','independent tab inherited edit');
  await other.close();
  console.log('PASS demo edit persists on reload and stays in its originating tab');
  // Direct demo-marked live-only URLs must return to the sample workspace.
  for(const path of ['dashboard.html','calendar.html','profile.html','settings.html','reports.html','cloud.html','kypy-signin.html','kypy-signup.html','components/voting/mates.html','components/meetings/zoom-room.html','components/team-management/repository.html']){
    await page.goto(base+path+'?demo=1');
    await page.waitForURL(u=>u.pathname.endsWith('/demo.html')||u.searchParams.has('demo')&&/\/components\/(voting|connect|team-management)\/$/.test(u.pathname));
    console.log('PASS live-only route redirected: '+path);
  }
  await page.goto(base+'privacy.html');
  const after=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  assert.deepEqual(after,initial,'Demo changed live localStorage');
  console.log('PASS live localStorage is unchanged');
}finally{await context.close();await browser.close();}
