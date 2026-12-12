// One Supabase Auth client per document, regardless of legacy script URL versions.
let clientPromise;
export function getAuthClient(){
 if(new URLSearchParams(location.search).has('demo')||location.pathname.endsWith('/demo.html'))return Promise.resolve(null);
 if(!clientPromise)clientPromise=import('./vendor/supabase.mjs').then(({createClient})=>createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})).catch(error=>{clientPromise=null;throw error});
 return clientPromise;
}
export function isVerifiedMember(user){return Boolean(user?.id&&user.email_confirmed_at&&!user.is_anonymous);}
