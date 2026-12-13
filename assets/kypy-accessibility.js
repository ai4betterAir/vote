(()=>{
"use strict";
const u=new URL(location.href);
if(u.searchParams.has('v')){u.searchParams.delete('v');history.replaceState(history.state,'',u.pathname+u.search+u.hash);}
let ids=0;
function uniqueId(el,prefix){if(el.id)return el.id;let id;do{id=prefix+'-'+(++ids)}while(document.getElementById(id));el.id=id;return id;}
function within(root,selector){const matches=[...root.querySelectorAll(selector)];if(root.nodeType===1&&root.matches(selector))matches.unshift(root);return matches;}
function enhance(root){
 if(!root.querySelectorAll)return;
 for(const el of within(root,'a[href]')){
  const raw=el.getAttribute('href');if(!raw||raw.startsWith('#'))continue;
  try{const p=new URL(raw,location.href);if(p.origin===location.origin&&p.searchParams.has('v')&&(/\.html$|\/$/.test(p.pathname))){p.searchParams.delete('v');el.href=p.href;}}catch{}
 }
 for(const el of within(root,'button,input,select,textarea,[role="button"]')){
  if(el.hidden||el.type==='hidden'||el.hasAttribute('aria-label')||el.hasAttribute('aria-labelledby')||el.labels?.length)continue;
  const title=el.getAttribute('title');if(title){el.setAttribute('aria-label',title);continue;}
  if(el.matches('input,textarea')&&el.placeholder&&!['checkbox','radio','file'].includes(el.type))el.setAttribute('aria-label',el.placeholder);
 }
 for(const dialog of within(root,'dialog')){
  if(dialog.hasAttribute('aria-label')||dialog.hasAttribute('aria-labelledby'))continue;
  const heading=dialog.querySelector('h1,h2,h3,[role="heading"]');
  if(heading)dialog.setAttribute('aria-labelledby',uniqueId(heading,'kypyn-dialog-title'));
 }
}
function skipLink(){
 if(window.self!==window.top||document.querySelector('.kypyn-skip-link,.skip,a[href="#main"],a[href="#main-content"]'))return;
 const main=document.querySelector('main,[role="main"]')||document.querySelector('.doc-main-area,.wb-content,.pin-layout,.connect-content,.layout');
 if(!main)return;
 const a=document.createElement('a');a.className='kypyn-skip-link';a.href='#'+uniqueId(main,'kypyn-main-content');a.textContent='Skip to main content';
 if(!main.hasAttribute('tabindex'))main.tabIndex=-1;
 a.addEventListener('click',e=>{e.preventDefault();main.focus({preventScroll:true});main.scrollIntoView({block:'start'});});
 document.body.prepend(a);
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;
 const active=document.activeElement;
 const menu=active?.closest('details[open]');
 if(menu){const summary=menu.querySelector(':scope > summary');menu.open=false;summary?.focus();}
});
function init(){enhance(document);skipLink();let queued=false;const roots=new Set();new MutationObserver(records=>{for(const record of records){for(const n of record.addedNodes){if(n.nodeType===1)roots.add(n);}if(record.target.nodeType===1){const d=record.target.closest('dialog');if(d&&!d.hasAttribute('aria-label')&&!d.hasAttribute('aria-labelledby'))roots.add(d);}}if(queued||!roots.size)return;queued=true;queueMicrotask(()=>{queued=false;const added=[...roots].filter(n=>n.isConnected);roots.clear();for(const n of added){if(!added.some(p=>p!==n&&p.contains(n)))enhance(n);}});}).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();