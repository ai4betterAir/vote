import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
export let accountClient=null;
if(!new URLSearchParams(location.search).has('demo')&&!location.pathname.endsWith('/demo.html')){
 const signin=document.querySelector('[data-account-signin]'),signup=document.querySelector('[data-account-signup]');
 let revision=0;
 function draw(user){if(!signin||!signup)return;(signin.querySelector('span')||signin).textContent=user?'My Account':'Sign In';signin.title=user?'Manage your Kypyn account':'Sign in to Kypyn';signup.hidden=!!user;if(!user)(signup.querySelector('span')||signup).textContent='Sign Up';}
 draw(null);
 try{
 const db=await getAuthClient();accountClient=db;
 async function verify(redirect=false){const seq=++revision;try{const {data,error}=await db.auth.getUser();if(seq!==revision)return;const u=!error&&isVerifiedMember(data?.user)?data.user:null;draw(u);if(u&&redirect&&document.body.hasAttribute('data-usmate-home')&&!location.hash)location.replace(new URL('dashboard.html',location.href).href);}catch{if(seq===revision)draw(null);}}
 db.auth.onAuthStateChange((event,session)=>{if(!session||event==='SIGNED_OUT'){++revision;draw(null);return;}if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED'||event==='USER_UPDATED'){++revision;draw(null);setTimeout(()=>verify(false),0);}});
 await verify(true);
 window.addEventListener('pageshow',e=>{if(e.persisted){draw(null);verify(false);}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify(false);});
 }catch{draw(null);}
}
