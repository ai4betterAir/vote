import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:8080/';
const key='seedlin.personal.v1';
const seed={id:'fixture-note',title:'Original',text:'Original text',task:false,pinned:false,tag:'Work',color:'green',createdAt:Date.now()};
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route('https://**/*',r=>r.abort());
  const a=await context.newPage();
  const b=await context.newPage();
  try{
    await a.goto(base+'privacy.html');
    await a.evaluate(({key,seed})=>localStorage.setItem(key,JSON.stringify([seed])),{key,seed});
    await a.goto(base+'components/personal/');
    await b.goto(base+'components/personal/');
    await a.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
    await b.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
    const original=a.locator('.paper').first();
    const other=b.locator('.paper').first();
    await original.getByRole('textbox',{name:'Note text'}).fill('My unsaved draft');
    assert.equal(await a.locator('#saveDrafts').innerText(),'Save drafts (1)');
    assert.equal(await a.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
    // The second tab saves; the first tab must retain its unsaved text.
    await other.getByRole('textbox',{name:'Note text'}).fill('Newer remote text');
    await other.getByRole('button',{name:'Save',exact:true}).click();
    await a.waitForFunction(()=>[...document.querySelectorAll('.paper footer [role=status]')].some(n=>n.textContent.includes('Changed elsewhere.')));
    assert.equal(await original.getByRole('textbox',{name:'Note text'}).inputValue(),'My unsaved draft');
    await original.getByRole('button',{name:'Save',exact:true}).click();
    assert.equal(await a.evaluate(key=>JSON.parse(localStorage.getItem(key))[0].text,key),'Newer remote text');
    // A stale delete is denied as well.
    await original.getByRole('button',{name:'Delete this note'}).click();
    assert.equal(await a.evaluate(key=>JSON.parse(localStorage.getItem(key)).length,key),1);
    assert.equal(await a.evaluate(key=>!!JSON.parse(localStorage.getItem(key))[0].pinboardDeletedAt,key),false);
    // Duplicate the draft, preserving content, tag and colour without mutating the original.
    await original.getByRole('button',{name:'Duplicate',exact:true}).click();
    const copy=a.locator('.paper').first();
    assert.equal(await copy.getByRole('textbox',{name:'Note title'}).inputValue(),'Original (copy)');
    assert.equal(await copy.getByRole('textbox',{name:'Note text'}).inputValue(),'My unsaved draft');
    await a.locator('#saveDrafts').click();
    const rows=await a.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    assert.equal(rows.length,2);
    assert.equal(rows.find(n=>n.id==='fixture-note').text,'Newer remote text');
    const savedCopy=rows.find(n=>n.id!=='fixture-note');
    assert.equal(savedCopy.text,'My unsaved draft');
    assert.equal(savedCopy.tag,'Work');
    assert.equal(savedCopy.color,'green');
    assert.equal(savedCopy.pinned,false);
    assert.equal(await a.locator('#saveDrafts').innerText(),'Save drafts (1)');
    // Emulate a change between rendering a clean note and converting it, without a storage event.
    await b.reload();
    const cleanNote=b.locator('.paper').first();
    const cleanTitle=await cleanNote.getByRole('textbox',{name:'Note title'}).inputValue();
    await b.evaluate(({key,cleanTitle})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(n=>n.title===cleanTitle).text='A later edit';localStorage.setItem(key,JSON.stringify(rows));},{key,cleanTitle});
    await cleanNote.getByRole('button',{name:'Turn into a task'}).click();
    assert.ok(b.url().includes('/personal/'));
    assert.equal(await b.evaluate(({key,cleanTitle})=>JSON.parse(localStorage.getItem(key)).find(n=>n.title===cleanTitle).task,{key,cleanTitle}),false);
    // Verify real storage is not touched by demo drafts and that save-all works.
    const demo=await context.newPage();
    const before=await b.evaluate(key=>localStorage.getItem(key),key);
    await demo.goto(base+'components/personal/?demo=1');
    await demo.getByRole('checkbox',{name:'Automatic saving'}).uncheck();
    assert.equal(await demo.getByRole('link',{name:'Open private cloud Pinboard',exact:false}).isVisible(),false);
    await demo.locator('#newNote').click();
    await demo.locator('.paper').first().getByRole('textbox',{name:'Note text'}).fill('Demo draft only');
    await demo.locator('#saveDrafts').click();
    assert.equal(await demo.locator('#saveDrafts').isVisible(),false);
    assert.equal(await demo.evaluate(key=>localStorage.getItem(key),key),before);
    await demo.reload();
    assert.ok((await demo.locator('.paper textarea').evaluateAll(nodes=>nodes.map(n=>n.value))).includes('Demo draft only'));
    assert.equal(await demo.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
    console.log('PASS '+engine.name()+': Pinboard draft protection, stale edits/deletes/conversion, duplication, batch save, demo isolation and persistence');
  }finally{await context.close();await browser.close();}
}
