import {accountClient as db} from '../../assets/surma-account-nav.js?v=google-link-1';
if(!new URLSearchParams(location.search).has('demo')){
const endpoint='https://icdbowlocgwbksstritz.supabase.co/functions/v1/meeting-oauth';
const apikey="sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX";
const providers=['google','zoom'], names={google:'Google',zoom:'Zoom'};
const url=new URL(location.href),state=url.searchParams.get('state')||'';
const callback=/^(google|zoom)\./.test(state)?{provider:state.split('.')[0],state,code:url.searchParams.get('code'),error:url.searchParams.get('error')}:null;
if(callback){for(const n of ['state','code','error','error_description','error_uri','scope','authuser','prompt'])url.searchParams.delete(n);history.replaceState(null,'',url.pathname+url.search+url.hash);}
const el=id=>document.getElementById(id);
let owner=null,verified=false,generation=0,verifyCount=0;
let selected='google';try{const saved=sessionStorage.getItem('surma.meetings.platform');if(providers.includes(saved))selected=saved;}catch{}
if(callback)selected=callback.provider;
function selectPlatform(p,focus=false){
 selected=p;document.documentElement.dataset.meetingPlatform=p==='google'?'Meet':'Zoom';
 try{sessionStorage.setItem('surma.meetings.platform',p);}catch{}
 for(const k of providers){const b=el(k+'PlatformTab');if(!b)continue;b.setAttribute('aria-selected',String(k===p));b.tabIndex=k===p?0:-1;}
 el('platformSharedActions')?.setAttribute('aria-labelledby',p+'PlatformTab');
 const hint=el('platformSelectionHint');if(hint)hint.textContent=names[p]+(p==='google'?' Meet':'')+' selected. '+(views[p]?.linked?'Ready to start or schedule.':'Click the platform to connect.');
 if(focus)el(p+'PlatformTab')?.focus();
}
const views=Object.fromEntries(providers.map(p=>[p,{busy:false,linked:false,profile:null,expires:0,timer:null,message:'',error:false}]));
function note(p,message='',error=false){Object.assign(views[p],{message,error});draw(p);}
function draw(p){
 const v=views[p],linked=!!(owner&&v.linked),label=el(p+'LinkLabel'),email=el(p+'LinkEmail'),status=el(p+'LinkStatus'),connect=el(p+'Connect'),disconnect=el(p+'Disconnect'),message=el(p+'LinkMessage');
 status.dataset.linked=String(linked);
 label.textContent=new URLSearchParams(location.search).has('demo')?'Demo only':!verified?'Checking account…':!owner?'Sign in to Kypyn':v.busy?'Checking connection…':linked?'Connected':v.error?'Connection unavailable':'Not linked';
 email.hidden=!linked;email.textContent=linked?v.profile?.email||v.profile?.name||'':'';
 connect.hidden=linked;connect.disabled=!verified||!owner||v.busy;
 disconnect.hidden=!linked;disconnect.disabled=v.busy;
 message.textContent=v.message;message.hidden=!v.message;message.dataset.error=String(v.error);
 const tab=el(p+'PlatformTab');if(tab)tab.disabled=!verified||v.busy||new URLSearchParams(location.search).has('demo');
 if(p===selected&&document.documentElement.dataset.meetingPlatform!=='Teams')selectPlatform(p);
 if(v.error&&p===selected&&el('platformSelectionHint'))el('platformSelectionHint').textContent=v.message;
}
function reset(){generation++;for(const p of providers){clearTimeout(views[p].timer);Object.assign(views[p],{busy:false,linked:false,profile:null,expires:0,timer:null,message:'',error:false});draw(p);}}
async function api(p,action,extra={},expected=owner){
 const {data,error}=await db.auth.getSession();
 if(error||!data.session||data.session.user.id!==expected||owner!==expected)throw Error('sign_in_required');
 const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey,'Content-Type':'application/json'},body:JSON.stringify({provider:p,action,...extra}),cache:'no-store',credentials:'omit',redirect:'error'});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'backend_http_'+response.status);
 return result;
}
function errorText(p,e){
 const code=e.message;
 if(code==='custom_redirect_not_configured')return 'New connections on kypyn.fyi require this provider’s registered callback URL and server activation. Existing connections can still be checked.';
 if(code===p+'_secret_missing')return names[p]+' server configuration is incomplete. Add '+p.toUpperCase()+'_CLIENT_SECRET in Supabase Edge Function secrets.';
 if(code==='connection_busy')return 'Another connection request is running. Retrying shortly.';
 if(code==='invalid_oauth_state')return 'Authorisation expired or belongs to a different Kypyn login. Connect again.';
 if(code==='reauthorisation_required'||code==='offline_permission_missing')return 'Offline permission was not granted or has expired. Connect again and approve access.';
 if(code==='sign_in_required'||code==='backend_http_401')return 'Sign in to Kypyn again.';
 if(code==='provider_token_rejected')return names[p]+' rejected the token request. Check the OAuth client credentials and exact redirect URL.';
 return 'Unable to verify the '+names[p]+' connection. Try again.';
}
function schedule(p,delay){clearTimeout(views[p].timer);if(owner)views[p].timer=setTimeout(()=>restore(p),Math.max(1000,delay));}
function apply(p,r){
 const v=views[p];v.linked=r.linked===true;v.profile=r.profile||null;v.expires=Number(r.expires_at)||0;
 if(v.linked){note(p,'Account linked. Your connection is restored automatically.');schedule(p,Math.min(300000,Math.max(5000,v.expires-Date.now()-120000)));}
 else if(r.reconnect)note(p,'Provider permission expired or was revoked. Connect again.',true);
 else if(r.configured===false)note(p,'Server configuration required: '+p.toUpperCase()+'_CLIENT_SECRET.',true);
 else note(p);
}
async function restore(p){
 if(!owner||views[p].busy)return;
 const g=generation,v=views[p];v.busy=true;draw(p);
 try{const r=await api(p,'status');if(g!==generation)return;apply(p,r);}
 catch(e){if(g!==generation)return;v.linked=false;note(p,errorText(p,e),true);schedule(p,e.message==='connection_busy'?3500:60000);}
 finally{if(g===generation){v.busy=false;draw(p);}}
}
async function finish(){
 const p=callback.provider,v=views[p],g=generation;
 if(callback.error||!callback.code){note(p,'Authorisation cancelled. Connect again if needed.',true);return;}
 v.busy=true;draw(p);note(p,'Saving your account connection…');
 try{const r=await api(p,'exchange',{code:callback.code,state:callback.state});if(g===generation)apply(p,r);}
 catch(e){if(g===generation)note(p,errorText(p,e),true);}
 finally{if(g===generation){v.busy=false;draw(p);}}
}
for(const p of providers){
 const tab=el(p+'PlatformTab');
 tab?.addEventListener('click',()=>{selectPlatform(p);if(document.documentElement.dataset.surface==='connect'){if(!owner){location.assign('../../kypy-signin.html');return;}window.dispatchEvent(new CustomEvent('kypy-platform-menu',{detail:p}));return;}if(!owner){location.assign('../../kypy-signin.html');return;}if(!views[p].linked&&!views[p].busy)el(p+'Connect').click();});
 tab?.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?'google':e.key==='End'?'zoom':p==='google'?'zoom':'google';if(!el(next+'PlatformTab')?.disabled)selectPlatform(next,true);});
 draw(p);
 el(p+'Connect').addEventListener('click',async()=>{
  if(!owner||views[p].busy)return;
  const g=generation,v=views[p];v.busy=true;draw(p);
  try{
   const r=await api(p,'start');if(g!==generation)return;
   const dest=new URL(r.authorize_url),origin=p==='google'?'https://accounts.google.com':'https://zoom.us',path=p==='google'?'/o/oauth2/v2/auth':'/oauth/authorize';
   if(dest.origin!==origin||dest.pathname!==path||dest.searchParams.get('state')!==r.state||dest.searchParams.get('redirect_uri')!==(location.origin==='https://kypyn.fyi'?'https://kypyn.fyi/components/meetings/':'https://ai4betterair.github.io/vote/components/meetings/'))throw Error('invalid_authorize_url');
   location.assign(dest.href);
  }catch(e){if(g===generation){v.busy=false;note(p,errorText(p,e),true);}}
 });
 el(p+'Disconnect').addEventListener('click',async()=>{
  const v=views[p],g=generation;if(!owner||v.busy)return;
  v.busy=true;draw(p);clearTimeout(v.timer);
  try{
   const r=await api(p,'disconnect');if(g!==generation)return;
   v.linked=false;v.profile=null;v.expires=0;
   note(p,r.revoked?'Account disconnected.':'Saved connection removed. If needed, also revoke access in your '+names[p]+' account settings.',!r.revoked);
  }catch(e){if(g===generation){note(p,errorText(p,e),true);schedule(p,5000);}}
  finally{if(g===generation){v.busy=false;draw(p);}}
 });
}
let callbackHandled=false;
async function verify(){
 const seq=++verifyCount;
 if(!db){verified=true;owner=null;reset();return;}
 try{
  const {data,error}=await db.auth.getUser();if(seq!==verifyCount)return;
  const next=error||!data.user?.email_confirmed_at||data.user?.is_anonymous?null:data.user.id;
  if(next!==owner){owner=next;reset();}
  verified=true;providers.forEach(draw);
  if(!owner)return;
  if(callback&&!callbackHandled){callbackHandled=true;await finish();await Promise.all(providers.filter(p=>p!==callback.provider).map(restore));}
  else await Promise.all(providers.map(restore));
 }catch{if(seq===verifyCount){owner=null;verified=true;reset();}}
}
if(db)db.auth.onAuthStateChange((event,session)=>{
 if(event==='SIGNED_OUT'||!session||(owner&&session.user?.id!==owner)){verifyCount++;owner=null;verified=true;reset();}
 if(session&&event!=='TOKEN_REFRESHED')setTimeout(verify,0);
});
window.addEventListener('pageshow',e=>{if(e.persisted)verify();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify();});
verify();

}
