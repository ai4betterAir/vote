import {accountClient as db} from '../../assets/surma-account-nav.js?v=google-link-1';
const CLIENT_ID='683128847177-5qhqg0o5qjmct6c905r6qobkjjuv0dog.apps.googleusercontent.com';
const SCOPES='openid email profile';
const el=id=>document.getElementById(id);
const connect=el('googleConnect'),disconnect=el('googleDisconnect'),label=el('googleLinkLabel'),email=el('googleLinkEmail'),status=el('googleLinkStatus'),message=el('googleLinkMessage');
let owner=null,token=null,profile=null,expires=0,expiryTimer=null,busy=false,sdkReady=false,authGeneration=0,attempt=0,activeRequest=null;
function note(text='',error=false){message.textContent=text;message.hidden=!text;message.dataset.error=String(error);}
function draw(){
 const linked=!!(token&&profile&&owner&&Date.now()<expires);
 status.dataset.linked=String(linked);
 label.textContent=linked?'Linked for this session':!owner?'Sign in to Usmate':busy?'Connecting…':'Not linked';
 email.textContent=linked?profile.email:'';email.hidden=!linked;
 connect.hidden=linked;disconnect.hidden=!linked;
 connect.disabled=!owner||!sdkReady||busy;
 disconnect.disabled=busy;
}
function clearConnection(){attempt++;busy=false;token=null;profile=null;expires=0;clearTimeout(expiryTimer);expiryTimer=null;activeRequest?.abort();activeRequest=null;draw();}
function loadSDK(){
 if(sdkReady||!owner||document.getElementById('googleIdentitySDK'))return;
 const s=document.createElement('script');s.id='googleIdentitySDK';s.src='https://accounts.google.com/gsi/client';s.async=true;
 s.onload=()=>{sdkReady=!!window.google?.accounts?.oauth2?.initTokenClient;draw();if(!sdkReady)note('Google authorisation did not initialise. Refresh this page.',true);};
 s.onerror=()=>{s.remove();note('Unable to load Google authorisation. Check your network or browser restrictions, then refresh.',true);};
 document.head.append(s);
}
async function verifyOwner(){
 const generation=++authGeneration;
 if(!db){owner=null;clearConnection();note('Sign in to Usmate before connecting Google.');return;}
 try{
  const {data,error}=await db.auth.getUser();
  if(generation!==authGeneration)return;
  const next=error?null:data.user?.id||null;
  if(next!==owner){owner=next;clearConnection();note(next?'Connect your own Google account. No calendar access is requested yet.':'Sign in to Usmate before connecting Google.');}
  if(owner)loadSDK();draw();
 }catch{if(generation===authGeneration){owner=null;clearConnection();note('Unable to verify the Usmate account. Sign in again and refresh.',true);}}
}
function fail(text,current){if(current!==attempt)return;clearConnection();note(text,true);}
function authError(code){
 if(code==='access_denied')return 'Google permission was declined. You can try again.';
 if(code==='popup_closed')return 'Google sign-in window was closed. Try again.';
 if(code==='popup_failed_to_open')return 'Allow popups for this website and try again.';
 return 'Google authorisation failed. Check your OAuth client, authorised origin and test-user access in Google Cloud.';
}
connect.addEventListener('click',()=>{
 if(!owner||!sdkReady||busy)return;
 const requestOwner=owner,current=++attempt;busy=true;draw();note('Choose your Google account in the authorisation window.');
 try{
  const client=window.google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPES,include_granted_scopes:false,
   callback:async response=>{
    if(current!==attempt||owner!==requestOwner)return;
    if(response.error||!response.access_token){fail(authError(response.error),current);return;}
    const seconds=Number(response.expires_in);
    if(!Number.isFinite(seconds)||seconds<=0){fail('Google returned an invalid session lifetime. Try again.',current);return;}
    const controller=new AbortController();activeRequest=controller;
    try{
     const r=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+response.access_token},cache:'no-store',credentials:'omit',signal:controller.signal});
     if(!r.ok)throw Error('userinfo');
     const user=await r.json();
     if(current!==attempt||owner!==requestOwner)return;
     if(!user.sub||!user.email||user.email_verified!==true)throw Error('unverified');
     token=response.access_token;profile={sub:user.sub,email:user.email};expires=Date.now()+seconds*1000;busy=false;activeRequest=null;
     expiryTimer=setTimeout(()=>{clearConnection();note('Google session expired. Connect again to continue.');},Math.max(0,seconds*1000-5000));
     draw();note('Google account authorised for this page session. Calendar access is not enabled.');
    }catch{fail('Could not verify the Google account. Try connecting again.',current);}
   },
   error_callback:e=>fail(authError(e.type),current)
  });
  client.requestAccessToken({prompt:'select_account consent'});
 }catch{fail('Unable to start Google authorisation. Refresh and try again.',current);}
});
disconnect.addEventListener('click',()=>{
 const previous=token;clearConnection();note('Google session disconnected.');
 if(previous&&window.google?.accounts?.oauth2?.revoke){
  const current=attempt;
  try{window.google.accounts.oauth2.revoke(previous,r=>{if(current===attempt&&r?.error)note('Local session cleared. Remove Google access from your Google Account settings if needed.',true);});}
  catch{note('Local session cleared. Remove Google access from your Google Account settings if needed.',true);}
 }
});
if(db){
 db.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||!session||session.user?.id!==owner){authGeneration++;owner=null;clearConnection();note('Sign in to Usmate before connecting Google.');}
  if(session&&event!=='TOKEN_REFRESHED')setTimeout(verifyOwner,0);
 });
}
window.addEventListener('pagehide',clearConnection);
window.addEventListener('pageshow',e=>{if(e.persisted)verifyOwner();});
verifyOwner();
