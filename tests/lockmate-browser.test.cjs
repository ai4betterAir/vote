'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.LOCKMATE_TEST_URL || 'http://127.0.0.1:8192';
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const viewport of [{width:1440,height:1000},{width:390,height:844},{width:320,height:780}]) {
      const page = await browser.newPage({viewport,acceptDownloads:true});
      const errors = [];
      page.on('pageerror',error => errors.push(error.message));
      // No external network or authentication is necessary for this local policy editor.
      await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await page.goto(base+'/components/lockmate/',{waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'LockMate',exact:true}).waitFor();
      const layout = await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,oversized:[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,cls:String(e.className),right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(e=>e.right>innerWidth+1&&e.width>1).slice(0,15)}));
      assert.ok(layout.scroll<=layout.width+1,'Horizontal overflow at '+viewport.width+': '+JSON.stringify(layout));
      await page.getByLabel('Application name').fill('Demo app');
      await page.getByLabel('Executable path on the Windows device').fill('C:\\Program Files\\Test\\Demo.exe');
      await page.getByRole('button',{name:'Add application'}).click();
      await page.getByText('1 app',{exact:true}).waitFor();
      const pending = page.waitForEvent('download');
      await page.getByRole('button',{name:'Export policy (.json)'}).click();
      assert.equal((await pending).suggestedFilename(),'LockMate-windows.json');
      await page.getByRole('button',{name:'Remove Demo app'}).click();
      await page.getByText('0 apps',{exact:true}).waitFor();
      await page.locator('#import').setInputFiles({name:'policy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'kypyn.lockmate.windows.v1',apps:[{name:'Imported',path:'C:\\test.exe'}]}))});
      await page.getByText('Imported',{exact:true}).waitFor();
      if(viewport.width<760){
        await page.locator('.kypy-bottom-nav [data-tab="workspace"]').click();
        await page.locator('#kypyn-mobile-workspaces').getByRole('link',{name:'LockMate',exact:true}).waitFor();
        await page.locator('#kypyn-mobile-workspaces').getByRole('button',{name:'Close workspaces'}).click();
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+viewport.width+'px, add/remove/export/import and no overflow');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exit(1)});
