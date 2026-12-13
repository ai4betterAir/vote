import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
let disconnected=false,failedRequests=0;
const root=process.cwd(),types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const server=createServer(async(req,res)=>{
 if(disconnected){failedRequests++;req.socket.destroy();return;}
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  const path=resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
  if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  const body=await readFile(path);
  res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store','Connection':'close'});
  res.end(body);
 }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:320,height:700},serviceWorkers:'allow',acceptDownloads:true});
try{
 await context.route('https://**/*',r=>r.abort());
 const page=await context.newPage();
 await page.goto(base+'install.html');
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:15000});
 const manifest=await page.evaluate(async()=>await (await fetch('manifest.webmanifest')).json());
 assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./index.html');
 assert.ok(manifest.icons.some(i=>i.sizes==='192x192'));assert.ok(manifest.icons.some(i=>i.sizes==='512x512'&&i.purpose==='any'));
 assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
 // A public cache must contain only the offline guide, never the pages visited.
 await page.goto(base+'getting-started.html');
 await page.locator('[data-step=demo]').check();
 await page.locator('[data-step=cloud]').check();
 await page.reload();
 assert.equal(await page.locator('[data-step=demo]').isChecked(),true);
 assert.equal(await page.locator('[data-step=cloud]').isChecked(),true);
 assert.equal(await page.locator('#onboardingProgress').evaluate(el=>el.value),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+3));
 await page.locator('#resetOnboarding').click();
 await page.reload();
 assert.equal(await page.locator('#onboardingProgress').evaluate(el=>el.value),0);
 await page.goto(base+'feedback.html');
 await page.locator('#feedbackTitle').fill('Synthetic feature suggestion');
 await page.locator('#feedbackDetails').fill('Fixture: <img src=x onerror=alert(1)>');
 await page.locator('#feedbackConfirm').check();
 await page.getByRole('button',{name:'Preview report'}).click();
 assert.equal(await page.locator('#feedbackPreview').isVisible(),true);
 assert.ok((await page.locator('#feedbackOutput').textContent()).includes('<img src=x onerror=alert(1)>'));
 assert.equal(await page.locator('#feedbackOutput img').count(),0);
 const downloadPromise=page.waitForEvent('download');
 await page.locator('#feedbackDownload').click();
 const download=await downloadPromise;assert.equal(download.suggestedFilename(),'kypyn-feedback.txt');
 await page.reload();
 assert.equal(await page.locator('#feedbackTitle').inputValue(),'');
 assert.equal(await page.locator('#feedbackPreview').isVisible(),false);
 await page.goto(base+'help.html');
 assert.ok(await page.getByRole('heading',{name:'Help centre',exact:true}).isVisible());
 const keys=await page.evaluate(async()=>{const names=await caches.keys();return (await Promise.all(names.filter(n=>n.startsWith('kypyn-public-')).map(async n=>(await (await caches.open(n)).keys()).map(k=>new URL(k.url).pathname)))).flat();});
 assert.deepEqual(keys,['/offline.html']);
 disconnected=true;
 assert.equal(await page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),true);
 await page.goto(base+'dashboard.html');
 await page.getByRole('heading',{name:'You are offline'}).waitFor();
 assert.equal(await page.locator('#dashStatus').count(),0);
 await page.goto(base+'kypy-signin.html?code=synthetic-not-a-real-token');
 await page.getByRole('heading',{name:'You are offline'}).waitFor();
 assert.ok(!(await page.locator('body').textContent()).includes('synthetic-not-a-real-token'));
 assert.ok(failedRequests>=2,'Network failure was not actually exercised');
 disconnected=false;
 await page.goto(base+'install.html');
 await page.getByRole('heading',{name:'Install Kypyn',exact:true}).waitFor();
 console.log('PASS PWA manifest, network-only account navigation, offline public fallback, onboarding persistence/reset, safe feedback preview/download');
}finally{await context.close();await browser.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));}
