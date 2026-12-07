(()=>{'use strict';
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const closeMenus=except=>document.querySelectorAll('.navy-nav details[open]').forEach(d=>{if(d!==except)d.open=false;});
document.addEventListener('click',e=>{const b=e.target.closest('[data-navy-trigger]');if(b){let target;try{target=document.querySelector(b.dataset.navyTrigger);}catch{}if(target&&target!==b){if(target.matches('input[type=file],button,a'))target.click();else{target.scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'});const field=target.querySelector('input:not([type=hidden]),textarea,select');if(field)field.focus({preventScroll:true});}}}
const menu=e.target.closest('.navy-nav details');if(!menu||e.target.closest('.surma-menu a, .surma-menu button'))closeMenus(null);else if(e.target.closest('summary'))closeMenus(menu);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.navy-nav details[open]');if(menu){closeMenus(null);menu.querySelector('summary')?.focus();}}});
})();