(()=>{'use strict';
const root=new URL('../',document.currentScript.src);
for(const menu of document.querySelectorAll('.navy-nav .surma-menu')){
 if(menu.querySelector('a[href$="personal/"]')&&!menu.querySelector('a[href$="dashboard.html"]')){const a=document.createElement('a');a.href=new URL('dashboard.html',root).href;a.textContent='My Dashboard';menu.prepend(a);}
}
for(const menu of document.querySelectorAll('.navy-nav .surma-menu')){
 const add=(file,label)=>{if(!menu.querySelector('a[href$="'+file+'"]')){const a=document.createElement('a');a.href=new URL(file,root).href;a.textContent=label;menu.prepend(a);}};
 if(menu.querySelector('a[href$="personal/"]'))add('calendar.html','My Calendar');
 if(menu.querySelector('a[href*="signin.html"],a#accountSettings,a[href$="#about"],a[href="#storage-info"]')&&!menu.querySelector('a[href$="personal/"]')){add('settings.html','Settings');add('profile.html','My Profile');}
}
// Replace legacy logo assets in shared navigation only; never touch user content or storage keys.
for(const a of document.querySelectorAll('.navy-nav>a:first-child,.navy-footer-brand')){const im=a.querySelector('img');if(im){im.src=new URL('assets/brand/kypy-wordmark.svg?v=5',root).href;im.alt='Kypyn';im.style.setProperty('width','160px','important');im.style.setProperty('height','auto','important');im.style.setProperty('max-height','65px','important');im.style.setProperty('object-fit','contain','important');im.style.setProperty('background','transparent','important');for(const n of a.childNodes)if(n.nodeType===3)n.textContent='';}}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const closeMenus=except=>document.querySelectorAll('.navy-nav details[open]').forEach(d=>{if(d!==except)d.open=false;});
document.addEventListener('click',e=>{const b=e.target.closest('[data-navy-trigger]');if(b){let target;try{target=document.querySelector(b.dataset.navyTrigger);}catch{}if(target&&target!==b){if(target.matches('input[type=file],button,a'))target.click();else{target.scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'});const field=target.querySelector('input:not([type=hidden]),textarea,select');if(field)field.focus({preventScroll:true});}}}
const menu=e.target.closest('.navy-nav details');if(!menu||e.target.closest('.surma-menu a, .surma-menu button'))closeMenus(null);else if(e.target.closest('summary'))closeMenus(menu);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.navy-nav details[open]');if(menu){closeMenus(null);menu.querySelector('summary')?.focus();}}});
})();