import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
export let accountClient=null;
if(!new URLSearchParams(location.search).has('demo')){
 const db=createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX');
 accountClient=db;
 const signin=document.querySelector('[data-account-signin]'),signup=document.querySelector('[data-account-signup]');
 function draw(session){if(!signin||!signup)return;signin.textContent=session?'My account':'Sign in';signin.title=session?'Manage your SURMA account':'Sign in to SURMA';signup.hidden=!!session;}
 db.auth.onAuthStateChange((_event,session)=>draw(session));
 try{const {data}=await db.auth.getSession();draw(data.session);}catch{}
}
