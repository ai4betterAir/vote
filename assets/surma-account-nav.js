import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
export let accountClient=null;
if(!new URLSearchParams(location.search).has('demo')){
 const db=createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX');
 accountClient=db;
 const signin=document.querySelector('[data-account-signin]'),signup=document.querySelector('[data-account-signup]');
 function draw(session){if(!signin||!signup)return;signin.textContent=session?'My account':'Sign in';signin.title=session?'Manage your Usmate account':'Sign in to Usmate';signup.hidden=!!session;if(!session)signup.textContent=document.body.hasAttribute('data-usmate-home')?'Get started':'Sign up';}
 db.auth.onAuthStateChange((_event,session)=>draw(session));
 try{const {data}=await db.auth.getSession();draw(data.session);if(data.session&&document.body.hasAttribute('data-usmate-home')&&!location.hash){const verified=await db.auth.getUser();if(!verified.error&&verified.data.user)location.replace(new URL('dashboard.html',location.href).href);}}catch{}
}
