// Zoom public-client authorisation. Only the short-lived PKCE transaction
// is stored in sessionStorage; tokens and user profile stay in page memory.
const CLIENT_ID='Ut6QP4eQSkeIcLd2dnMAAA';
const REDIRECT='https://ai4betterair.github.io/vote/components/meetings/';
const TX_KEY='surma.zoom.pkce.v1';
const TTL=10*60*1000;
const currentURL=new URL(location.href);
const callback=currentURL.searchParams.has('code')||currentURL.searchParams.has('error')||currentURL.searchParams.has('state')
 ? {code:currentURL.searchParams.get('code'),state:currentURL.searchParams.get('state'),error:currentURL.searchParams.get('error')} : null;
if(callback){
 for(const name of ['code','state','error','error_description','error_uri'])currentURL.searchParams.delete(name);
 history.replaceState(null,'',currentURL.pathname+currentURL.search+currentURL.hash);
}
const el=id=>document.getElementById(id);
const connect=el('zoomConnect'),disconnect=el('zoomDisconnect'),label=el('zoomLinkLabel'),email=el('zoomLinkEmail'),status=el('zoomLinkStatus'),message=el('zoomLinkMessage');
let db=null,owner=null,token=null,profile=null,expiry=0,timer=null,busy=false,verified=false,generation=0,attempt=0,request=null;
const note=(text='',error=false)=>{message.textContent=text;message.hidden=!text;message.dataset.error=String(error);};
function draw(){
 const linked=!!(owner&&token&&profile&&Date.now()<expiry);
 status.dataset.linked=String(linked);
 label.textContent=linked?'Linked for this session':busy?'Connecting…':!verified?'Checking account…':!owner?'Sign in to SURMA':'Not linked';
 email.hidden=!linked;email.textContent=linked?profile.email||profile.name:'';
 connect.hidden=linked;disconnect.hidden=!linked;connect.disabled=!verified||!owner||busy;disconnect.disabled=busy;
}
function removeTx(){try{sessionStorage.removeItem(TX_KEY);}catch{}}
function consumeTx(){let raw;try{raw=sessionStorage.getItem(TX_KEY);sessionStorage.removeItem(TX_KEY);return raw?JSON.parse(raw):null;}catch{return null;}}
function clearSession(){attempt++;token=null;profile=null;expiry=0;busy=false;clearTimeout(timer);timer=null;request?.abort();request=null;draw();}
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
async function challenge(verifier){return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));}
async function verifyOwner(){
 const g=++generation;try{const {data,error}=await db.auth.getUser();if(g!==generation)return false;const next=error?null:data.user?.id||null;
 if(owner&&owner!==next){clearSession();removeTx();}owner=next;verified=true;draw();return !!owner;
 }catch{if(g===generation){owner=null;verified=true;clearSession();removeTx();note('Unable to verify your SURMA account. Sign in again.',true);}return false;}
}
function formPost(url,params,signal){return fetch(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});}
async function finish(cb,tx){
 if(!tx||!cb.state||cb.state!==tx.state||tx.owner!==owner||typeof tx.verifier!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(tx.verifier)||!Number.isFinite(tx.created)||Date.now()-tx.created>TTL||Date.now()<tx.created){note('Z1 — Zoom authorisation state could not be verified or expired. Start Connect Zoom again in the same tab.',true);return;}
 if(cb.error||!cb.code){note('Z1 — Zoom authorisation was declined or cancelled. Check the Zoom consent screen.',true);return;}
 const current=++attempt,requestOwner=owner;busy=true;draw();note('Verifying your Zoom account…');
 const controller=new AbortController();request=controller;let stage='token';
 try{
  const response=await formPost('https://zoom.us/oauth/token',{grant_type:'authorization_code',code:cb.code,client_id:CLIENT_ID,redirect_uri:REDIRECT,code_verifier:tx.verifier},controller.signal);
  if(!response.ok)throw Error('token:'+response.status);
  const result=await response.json(),access=result.access_token,seconds=Number(result.expires_in);
  if(typeof access!=='string'||!access||!Number.isFinite(seconds)||seconds<=0||String(result.token_type).toLowerCase()!=='bearer')throw Error('token');
  if(current!==attempt||owner!==requestOwner)return;
  stage='profile';note('Zoom authorised; checking account profile…');
  const userResponse=await fetch('https://api.zoom.us/v2/users/me',{headers:{Authorization:'Bearer '+access},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!userResponse.ok)throw Error('profile:'+userResponse.status);
  const user=await userResponse.json();if(!user.id)throw Error('profile');
  if(current!==attempt||owner!==requestOwner)return;
  token=access;profile={id:user.id,email:typeof user.email==='string'?user.email:'',name:[user.first_name,user.last_name].filter(v=>typeof v==='string').join(' ')||'Zoom account'};
  expiry=Date.now()+Math.min(seconds,3600)*1000;busy=false;request=null;
  timer=setTimeout(()=>{clearSession();note('Zoom session expired. Connect again.');},Math.max(0,expiry-Date.now()-5000));
  draw();note('Zoom account authorised for this page session. Meeting synchronisation is not enabled.');
 }catch(e){if(current!==attempt)return;clearSession();note(e.message.startsWith('token:')?'Z2 — Zoom token exchange rejected (HTTP '+e.message.split(':')[1]+'). Check the separate Public Client ID and redirect URL.':e.message.startsWith('profile:')?'Z3 — Zoom profile request rejected (HTTP '+e.message.split(':')[1]+'). Check the user:read:user scope.':e.message==='token'?'Z2 — Invalid token response. Check Public Client OAuth.':e.message==='profile'?'Z3 — Invalid profile response. Check profile permission.':('Z'+(stage==='token'?'2':'3')+' — Browser could not complete '+(stage==='token'?'the token exchange':'the profile request')+'. Network or CORS restrictions may require a secure backend.'),true);}
}
connect.addEventListener('click',async()=>{
 if(!owner||busy||!verified)return;
 if(location.origin!=='https://ai4betterair.github.io'){note('Connect Zoom from the official GitHub Pages address.',true);return;}
 const current=++attempt,requestOwner=owner;busy=true;draw();
 try{
  const verifier=random(),state=random(),hash=await challenge(verifier);
  if(current!==attempt||requestOwner!==owner)return;
  sessionStorage.setItem(TX_KEY,JSON.stringify({owner:requestOwner,state,verifier,created:Date.now()}));
  const url=new URL('https://zoom.us/oauth/authorize');url.search=new URLSearchParams({response_type:'code',client_id:CLIENT_ID,redirect_uri:REDIRECT,state,code_challenge:hash,code_challenge_method:'S256'}).toString();
  location.assign(url.href);
 }catch{if(current===attempt){removeTx();clearSession();note('Unable to start secure Zoom authorisation. Allow session storage and try again.',true);}}
});
disconnect.addEventListener('click',async()=>{
 const previous=token;clearSession();removeTx();note('Zoom session disconnected.');const current=attempt;
 if(previous)try{const r=await formPost('https://zoom.us/oauth/revoke',{token:previous,client_id:CLIENT_ID});if(!r.ok)throw Error('revoke');}catch{if(current===attempt)note('Local session cleared. To remove Zoom permission completely, revoke Meet&Greet in your Zoom Marketplace account.',true);}
});
window.addEventListener('pagehide',clearSession);
window.addEventListener('pageshow',e=>{if(e.persisted&&db)verifyOwner();});
async function init(){
 const tx=callback?consumeTx():null;
 try{({accountClient:db}=await import('../../assets/surma-account-nav.js?v=google-link-1'));}
 catch{verified=true;draw();note('SURMA authentication unavailable. Refresh and sign in.',true);return;}
 if(!db){verified=true;draw();note('Z0 — Sign in to SURMA outside demo mode.');return;}
 const ok=await verifyOwner();
 if(!callback&&!ok)note('Z0 — Sign in to SURMA before connecting Zoom.');
 db.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||!session||(owner&&session.user?.id!==owner)){generation++;owner=null;verified=true;clearSession();removeTx();}
  if(session&&event!=='TOKEN_REFRESHED')setTimeout(verifyOwner,0);
 });
 if(callback){if(ok)await finish(callback,tx);else note('Sign in to the same SURMA account, then connect Zoom again.',true);}
}
init();
