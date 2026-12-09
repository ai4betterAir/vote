// Standard Zoom OAuth. Only the short-lived signed state transaction
// is stored in sessionStorage; tokens and user profile stay in page memory.
const REDIRECT='https://ai4betterair.github.io/vote/components/meetings/';
const TX_KEY='surma.zoom.oauth.v3';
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
 label.textContent=linked?'Linked for this session':busy?'Connecting…':!verified?'Checking account…':!owner?'Sign in to Usmate':'Not linked';
 email.hidden=!linked;email.textContent=linked?profile.email||profile.name:'';
 connect.hidden=linked;disconnect.hidden=!linked;connect.disabled=!verified||!owner||busy;disconnect.disabled=busy;
}
function removeTx(){try{sessionStorage.removeItem(TX_KEY);}catch{}}
function consumeTx(){let raw;try{raw=sessionStorage.getItem(TX_KEY);sessionStorage.removeItem(TX_KEY);return raw?JSON.parse(raw):null;}catch{return null;}}
function clearSession(){attempt++;token=null;profile=null;expiry=0;busy=false;clearTimeout(timer);timer=null;request?.abort();request=null;draw();}
async function verifyOwner(){
 const g=++generation;try{const {data,error}=await db.auth.getUser();if(g!==generation)return false;const next=error?null:data.user?.id||null;
 if(owner&&owner!==next){clearSession();removeTx();}owner=next;verified=true;draw();return !!owner;
 }catch{if(g===generation){owner=null;verified=true;clearSession();removeTx();note('Unable to verify your Usmate account. Sign in again.',true);}return false;}
}
async function exchangeBackend(body,signal){
 const {data,error}=await db.auth.getSession();
 if(error||!data.session?.access_token)throw Error('sign_in_required');
 const response=await fetch('https://icdbowlocgwbksstritz.supabase.co/functions/v1/zoom-oauth-exchange',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:'sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX','Content-Type':'application/json'},body:JSON.stringify(body),signal,cache:'no-store',credentials:'omit',redirect:'error'});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result){const code=result?.error;const upstream=Number(result?.upstream_status);const category=['invalid_client','invalid_grant','invalid_request','unauthorized_client','unsupported_grant_type','invalid_scope','access_denied'].includes(result?.oauth_category)?result.oauth_category:'';throw Error((typeof code==='string'&&/^[a-z_]{1,60}$/.test(code)?code:'backend_http_'+response.status)+(category?'|'+category:'')+(Number.isInteger(upstream)&&upstream>=400&&upstream<=599?':'+upstream:''));}
 return result;
}
async function finish(cb,tx){
 if(!cb.state){note('Z1a — Zoom returned no authorisation state. Start again from Connect Zoom, not Add App Now or a saved Zoom link.',true);return;}
 if(!/^\d{10}[a-f0-9]{96}$/.test(cb.state)){note('Z1b — Zoom returned an unexpected state format. Refresh Meet&Greet and start a new connection.',true);return;}
 if(tx&&(cb.state!==tx.state||tx.owner!==owner)){note('Z1c — This callback does not match the current tab or Usmate account. Start a new connection.',true);return;}
 // A missing local transaction is recoverable only if the backend validates the
 // unexpired signature against this exact authenticated Usmate login session.
 if(cb.error||!cb.code){note('Z1 — Zoom authorisation was declined or cancelled. Check the Zoom consent screen.',true);return;}
 const current=++attempt,requestOwner=owner;busy=true;draw();note('Verifying your Zoom account…');
 const controller=new AbortController();request=controller;
 try{
  const result=await exchangeBackend({action:'exchange',owner:requestOwner,code:cb.code,state:cb.state},controller.signal);
  const access=result.access_token,seconds=Number(result.expires_in),user=result.profile;
  if(typeof access!=='string'||!access||!Number.isFinite(seconds)||seconds<=0||typeof user?.id!=='string'||!user.id)throw Error('invalid_backend_response');
  if(current!==attempt||owner!==requestOwner)return;
  token=access;profile={id:user.id,email:typeof user.email==='string'?user.email:'',name:typeof user.name==='string'?user.name:'Zoom account'};
  expiry=Date.now()+Math.min(seconds,3600)*1000;busy=false;request=null;
  timer=setTimeout(()=>{clearSession();note('Zoom session expired. Connect again.');},Math.max(0,expiry-Date.now()-5000));
  draw();note('Zoom account authorised for this page session. Meeting synchronisation is not enabled.');
 }catch(e){
  if(current!==attempt)return;clearSession();
  const code=String(e.message||''),http=code.match(/:(\d{3})$/)?.[1],suffix=http?' (HTTP '+http+')':'';
  note(code.startsWith('zoom_token_rejected')?'Z2 — Zoom rejected the server-side token exchange'+suffix+'. '+(code.includes('|invalid_client')?'invalid_client: check the matching standard Zoom Client ID and Supabase secret.':code.includes('|invalid_grant')?'invalid_grant: restart Connect Zoom with a fresh code; verify the exact standard redirect URL.':code.includes('|unauthorized_client')?'unauthorized_client: verify the standard user-managed Zoom app settings.':code.includes('|invalid_request')?'invalid_request: verify the standard Zoom OAuth configuration.':'Check standard Zoom credentials and exact redirect URL.'):code.startsWith('zoom_profile_rejected')?'Z3 — Zoom rejected profile access'+suffix+'. Check the profile permission.':code==='sign_in_required'||code==='account_mismatch'||code==='backend_http_401'||code==='backend_http_403'?'Z0 — Usmate authentication could not be verified. Sign in again.':code==='upstream_request_failed'?'Z2 — The server could not complete a Zoom request.':code==='zoom_secret_missing'?'Z2 — ZOOM_CLIENT_SECRET is missing in Supabase Edge Function secrets.':code==='invalid_oauth_state'?'Z1d — Server rejected the signed state: expired, altered or different Usmate login session. Start again.':code==='backend_not_configured'?'Z2 — Backend configuration incomplete.':code.startsWith('backend_http_')?'Z2 — Backend request failed (HTTP '+code.split('_').pop()+').':'Z2 — Could not complete secure backend exchange. Try again.',true);
 }
}

connect.addEventListener('click',async()=>{
 if(!owner||busy||!verified)return;
 if(location.origin!=='https://ai4betterair.github.io'){note('Connect Zoom from the official GitHub Pages address.',true);return;}
 const current=++attempt,requestOwner=owner;busy=true;draw();
 try{
  note('Preparing secure Zoom authorisation…');
  const controller=new AbortController();request=controller;
  const result=await exchangeBackend({action:'start',owner:requestOwner},controller.signal);
  if(current!==attempt||requestOwner!==owner)return;
  const state=result.state,url=new URL(result.authorize_url);
  if(typeof state!=='string'||!/^\d{10}[a-f0-9]{96}$/.test(state)||url.origin!=='https://zoom.us'||url.pathname!=='/oauth/authorize'||url.searchParams.get('state')!==state||url.searchParams.get('redirect_uri')!==REDIRECT||url.searchParams.get('response_type')!=='code')throw Error('invalid_backend_response');
  try{sessionStorage.setItem(TX_KEY,JSON.stringify({owner:requestOwner,state}));}catch{/* Backend session-bound verification remains mandatory. */}
  location.assign(url.href);
 }catch(e){if(current===attempt){removeTx();clearSession();note(e.message==='zoom_secret_missing'?'Z2 — ZOOM_CLIENT_SECRET is missing in Supabase Edge Function secrets.':e.message==='sign_in_required'||e.message==='backend_http_401'||e.message==='account_mismatch'?'Z0 — Sign into Usmate again.':'Z1e — Unable to start secure Zoom authorisation. Check your connection.',true);}}
});
disconnect.addEventListener('click',async()=>{
 const previous=token;clearSession();removeTx();note('Zoom session disconnected.');const current=attempt;
 if(previous)try{const r=await exchangeBackend({action:'revoke',owner,token:previous});if(r.revoked!==true)throw Error('revoke');}catch{if(current===attempt)note('Local session cleared. To remove Zoom permission completely, revoke Meet&Greet in your Zoom Marketplace account.',true);}
});
window.addEventListener('pagehide',clearSession);
window.addEventListener('pageshow',e=>{if(e.persisted&&db)verifyOwner();});
async function init(){
 const tx=callback?consumeTx():null;
 try{({accountClient:db}=await import('../../assets/surma-account-nav.js?v=google-link-1'));}
 catch{verified=true;draw();note('Usmate authentication unavailable. Refresh and sign in.',true);return;}
 if(!db){verified=true;draw();note('Z0 — Sign in to Usmate outside demo mode.');return;}
 const ok=await verifyOwner();
 if(!callback&&!ok)note('Z0 — Sign in to Usmate before connecting Zoom.');
 db.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||!session||(owner&&session.user?.id!==owner)){generation++;owner=null;verified=true;clearSession();removeTx();}
  if(session&&event!=='TOKEN_REFRESHED')setTimeout(verifyOwner,0);
 });
 if(callback){if(ok)await finish(callback,tx);else note('Sign in to the same Usmate account, then connect Zoom again.',true);}
}
init();
