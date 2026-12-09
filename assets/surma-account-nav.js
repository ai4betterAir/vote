import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
export let accountClient=null;
if(!new URLSearchParams(location.search).has('demo')){
 const db=createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX');
 accountClient=db;
 const signin=document.querySelector('[data-account-signin]'),signup=document.querySelector('[data-account-signup]');
 function draw(session){if(!signin||!signup)return;(signin.querySelector('span')||signin).textContent=session?'My Account':'Sign In';signin.title=session?'Manage your InfyMates account':'Sign in to InfyMates';signup.hidden=!!session;if(!session)(signup.querySelector('span')||signup).textContent='Sign Up';}
 db.auth.onAuthStateChange((_event,session)=>draw(session));
 try{const {data}=await db.auth.getSession();draw(data.session);if(data.session&&document.body.hasAttribute('data-usmate-home')&&!location.hash){const verified=await db.auth.getUser();if(!verified.error&&verified.data.user)location.replace(new URL('dashboard.html',location.href).href);}}catch{}
}
