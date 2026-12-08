// Staged server-side exchange for the Meet&Greet Zoom public OAuth client.
// Deploy with verify_jwt=true. No provider secrets, refresh tokens or database writes.
const ORIGIN='https://ai4betterair.github.io';
const REDIRECT=ORIGIN+'/vote/components/meetings/';
const CLIENT_ID='Ut6QP4eQSkeIcLd2dnMAAA';
const headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
const call=(url,opts)=>fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(12000)});
const form=(path,params)=>call('https://zoom.us/oauth/'+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});
Deno.serve(async req=>{
 if(req.headers.get('origin')!==ORIGIN)return reply(403,{error:'origin_not_allowed'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
 const auth=req.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(auth))return reply(401,{error:'sign_in_required'});
 const project=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY');
 if(!project||!key)return reply(503,{error:'backend_not_configured'});
 try{
  const r=await call(project+'/auth/v1/user',{headers:{Authorization:auth,apikey:key}});
  if(!r.ok)return reply(401,{error:'sign_in_required'});
  const user=await r.json();
  if(!user.id)return reply(401,{error:'sign_in_required'});
  const raw=await req.text();
  if(raw.length>16000)return reply(413,{error:'request_too_large'});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{error:'invalid_request'});}
  if(!input||input.owner!==user.id)return reply(403,{error:'account_mismatch'});
  if(input.action==='exchange'){
   if(typeof input.code!=='string'||input.code.length<1||input.code.length>4096||/[\x00-\x20\x7f]/.test(input.code)||typeof input.verifier!=='string'||!/^[A-Za-z0-9._~-]{43,128}$/.test(input.verifier))return reply(400,{error:'invalid_oauth_input'});
   const response=await form('token',{grant_type:'authorization_code',client_id:CLIENT_ID,redirect_uri:REDIRECT,code:input.code,code_verifier:input.verifier});
   if(!response.ok){
    // Only disclose a fixed, allow-listed OAuth error category; never upstream raw text.
    let category='unknown_oauth_error';
    try{
     const failure=await response.json();
     const allowed=['invalid_client','invalid_grant','invalid_request','unauthorized_client','unsupported_grant_type','invalid_scope','access_denied'];
     if(allowed.includes(failure.error))category=failure.error;
    }catch{}
    return reply(502,{error:'zoom_token_rejected',upstream_status:response.status,oauth_category:category});
   }
   const token=await response.json(),access=token.access_token,seconds=Number(token.expires_in);
   if(typeof access!=='string'||!access||!Number.isFinite(seconds)||seconds<=0||String(token.token_type).toLowerCase()!=='bearer')return reply(502,{error:'invalid_zoom_token'});
   const profile=await call('https://api.zoom.us/v2/users/me',{headers:{Authorization:'Bearer '+access}});
   if(!profile.ok)return reply(502,{error:'zoom_profile_rejected',upstream_status:profile.status});
   const p=await profile.json();
   if(typeof p.id!=='string'||!p.id)return reply(502,{error:'invalid_zoom_profile'});
   // Session-only access token for explicit revocation; never return refresh token.
   return reply(200,{access_token:access,expires_in:Math.min(seconds,3600),profile:{id:p.id,email:typeof p.email==='string'?p.email:'',name:[p.first_name,p.last_name].filter(v=>typeof v==='string').join(' ')||'Zoom account'}});
  }
  if(input.action==='revoke'){
   if(typeof input.token!=='string'||!input.token||input.token.length>8192||/[\x00-\x20\x7f]/.test(input.token))return reply(400,{error:'invalid_token'});
   const r=await form('revoke',{token:input.token,client_id:CLIENT_ID});
   return r.ok?reply(200,{revoked:true}):reply(502,{error:'zoom_revoke_rejected',upstream_status:r.status});
  }
  return reply(400,{error:'unsupported_action'});
 }catch{return reply(502,{error:'upstream_request_failed'});}
});
