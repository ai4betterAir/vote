import {chromium,devices} from 'playwright';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const axe=require.resolve('axe-core/axe.min.js');
const base='http://127.0.0.1:8080/';
const routes=['','demo.html#home','kypy-signin.html','kypy-signup.html','dashboard.html','cloud.html','calendar.html','components/personal/','components/workspace/','components/whiteboard/?demo=1','components/my-to-do/?demo=1','components/team-management/?demo=1','components/event-management/?demo=1','components/connect/?demo=1','components/chatmates/?demo=1','team-cloud.html','collaboration.html','record-collaboration.html','record-access.html','direct-chat.html','direct-attachments.html','notifications.html','reminder-inbox.html','activity-inbox.html','privacy.html','terms.html','install.html','offline.html','getting-started.html','help.html','feedback.html','faq.html','contact.html','account-security.html','membership.html','membership-admin.html','billing.html','usage.html'];
const profiles=[['desktop',{viewport:{width:1440,height:900},deviceScaleFactor:1}],['mobile',{...devices['Pixel 5']}]];
const output=[];
assert.equal(new Set(routes).size,routes.length,'Duplicate audit route');
const browser=await chromium.launch();
try{
 for(const [profile,options] of profiles){
  for(const route of routes){
   const context=await browser.newContext({...options,reducedMotion:'reduce'});
   await context.route('https://**/*',r=>r.abort());
   await context.addInitScript(()=>{window.__auditMetrics={lcp:null,cls:0};try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__auditMetrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.__auditMetrics.cls+=e.value}).observe({type:'layout-shift',buffered:true});}catch{}});
   const page=await context.newPage();
   const row={profile,route:route||'home'};
   try{
    await page.goto(base+route,{waitUntil:'load',timeout:15000});
    await page.waitForTimeout(600);
    row.actualPath=new URL(page.url()).pathname;
    row.metrics=await page.evaluate(()=>{const nav=performance.getEntriesByType('navigation')[0];const resources=performance.getEntriesByType('resource');return {lcp_ms:window.__auditMetrics.lcp===null?null:Math.round(window.__auditMetrics.lcp),layout_shift_sum:Number(window.__auditMetrics.cls.toFixed(4)),load_ms:Math.round(nav?.loadEventEnd||0),local_resource_bytes:resources.filter(r=>r.name.startsWith(location.origin+'/')).reduce((n,r)=>n+r.encodedBodySize,0),resource_requests:resources.length,hero:document.querySelector('.hero-art')?.currentSrc||null,hero_loaded:document.querySelector('.hero-art')?.naturalWidth>0,overflow_px:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)}});
    if(!route){assert.ok(row.metrics.hero_loaded,'Homepage hero did not decode');assert.ok(row.metrics.hero?.includes('Kypy_Homepage_Hero'),'Unexpected hero');}
    await page.addScriptTag({path:axe});
    const findings=await page.evaluate(async()=>{const a=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return {violations:a.violations.map(v=>({rule:v.id,impact:v.impact,count:v.nodes.length,targets:v.nodes.slice(0,8).map(n=>n.target)})),incomplete:a.incomplete.map(v=>({rule:v.id,count:v.nodes.length}))};});
    row.accessibility=findings;
   }catch(e){row.error=String(e).slice(0,500);}
   output.push(row);await context.close();
   console.log(JSON.stringify({profile,route:row.route,metrics:row.metrics,violations:row.accessibility?.violations.map(v=>({rule:v.rule,count:v.count,targets:v.targets})),error:row.error}));
  }
 }
}finally{await browser.close();}
await mkdir('audit-output',{recursive:true});
await writeFile('audit-output/browser-audit.json',JSON.stringify({method:'Local Chromium lab; blocked external HTTPS, anonymous/demo pages, fresh context per route. Layout shift sum is not session-window CLS; no INP or real-user Web Vitals measurement. Axe identifies only automated checks.',results:output},null,2));
const summary={expected_cases:routes.length*profiles.length,completed_cases:output.length,distinct_cases:new Set(output.map(x=>x.profile+'|'+x.route)).size,execution_errors:output.filter(x=>x.error).length,automated_violation_cases:output.filter(x=>x.accessibility?.violations?.length).length,horizontal_overflow_cases:output.filter(x=>x.metrics?.overflow_px>3).length};
console.log('AUDIT SUMMARY '+JSON.stringify(summary));
await writeFile('audit-output/audit-summary.json',JSON.stringify(summary,null,2));
// With the verified zero-finding baseline, report future regressions as CI failures.
// Evidence is still written before failing; this is not a full WCAG certification.
if(summary.execution_errors||summary.completed_cases!==summary.expected_cases||summary.distinct_cases!==summary.expected_cases||summary.automated_violation_cases||summary.horizontal_overflow_cases)process.exitCode=1;
