(()=>{'use strict';
const $=id=>document.getElementById(id),status=$('pwaStatus'),install=$('installApp'),update=$('applyUpdate'),check=$('checkUpdate');
const say=t=>{if(status)status.textContent=t;};
const scope=new URL('../',document.currentScript.src);
if(!window.isSecureContext||!('serviceWorker' in navigator)){say('App installation is unavailable in this browser. You can still use the website.');return;}
let prompt=null,reg=null,applying=false;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function render(){if(install)install.hidden=!prompt||standalone();if(update)update.hidden=!reg?.waiting;if(check)check.disabled=!reg;if(standalone())say('Kypyn is running as an installed web app.');else if(reg?.waiting)say('An update is ready. Save your work in all tabs before applying it.');else if(reg?.active)say('Public offline guide ready. Account features require internet access.');else say('Preparing the public offline guide…');}
window.addEventListener('beforeinstallprompt',e=>{if(!install)return;e.preventDefault();prompt=e;render();});
window.addEventListener('appinstalled',()=>{prompt=null;render();});
if(install)install.onclick=async()=>{const p=prompt;prompt=null;install.hidden=true;if(!p)return;try{await p.prompt();await p.userChoice;}catch{}render();};
if(check)check.onclick=async()=>{try{await reg?.update();render();if(!reg?.waiting)say('Update check requested. Close and reopen the app if needed.');}catch{say('Could not check for updates. Reconnect and try again.');}};
if(update)update.onclick=()=>{if(reg?.waiting&&confirm('Save your work in every Kypyn tab before continuing. Reload this installation page now?')){applying=true;reg.waiting.postMessage({type:'KYPYN_ACTIVATE_UPDATE'});}};
navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying)location.reload();else render();});
navigator.serviceWorker.register(new URL('sw.js',scope),{scope:scope.pathname,updateViaCache:'none'}).then(r=>{reg=r;render();r.addEventListener('updatefound',()=>{const worker=r.installing;worker?.addEventListener('statechange',render);});}).catch(()=>say('Offline guide could not be prepared. The regular website remains available online.'));
})();
