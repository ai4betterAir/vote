// Standard user-managed Zoom OAuth. The secret is read only from Supabase runtime.
// Deploy with verify_jwt=true. No refresh tokens or database writes.
const ORIGIN='https://ai4betterair.github.io';
const REDIRECT=ORIGIN+'/vote/components/meetings/';
const CLIENT_ID='Ut6QP4eQSkeIcLd2dnMAAA';
const headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
const call=(url,opts)=>fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(12000)});
const form=(path,params,secret)=>call('https://zoom.us/oauth/'+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Authorization:'Basic '+btoa(CLIENT_ID+':'+secret)},body:new URLSearchParams(params)});
const TTL=10*60*1000;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const stateKey=secret=>crypto.subtle.importKey('raw',encoder.encode('surma-zoom-state-v3:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const stateMessage=(owner,stamp,nonce)=>encoder.encode('zoom:'+CLIENT_ID+':'+REDIRECT+':'+owner+':'+stamp+':'+nonce);
async function issueState(owner,secret){
 const stamp=String(Math.floor(Date.now()/1000)),nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
 const signature=hex(await crypto.subtle.sign('HMAC',await stateKey(secret),stateMessage(owner,stamp,nonce)));
 return stamp+nonce+signature;
}
async function verifyState(state,owner,secret){
 if(typeof state!=='string'||!/^\d{10}[a-f0-9]{96}$/.test(state))return false;
 const stamp=state.slice(0,10),nonce=state.slice(10,42),sig=state.slice(42),age=Date.now()-Number(stamp)*1000;
 if(age< -5000||age>TTL)return false;
 return crypto.subtle.verify('HMAC',await stateKey(secret),Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),stateMessage(owner,stamp,nonce));
}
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
  // Decode only AFTER the same bearer JWT has been validated by Supabase Auth.
  let claims;
  try{
   const payload=auth.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
   claims=JSON.parse(atob(payload.padEnd(Math.ceil(payload.length/4)*4,'=')));
  }catch{return reply(401,{error:'sign_in_required'});}
  if(claims.sub!==user.id||claims.role!=='authenticated'||typeof claims.session_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.session_id))return reply(401,{error:'sign_in_required'});
  const binding=user.id+':'+claims.session_id;
  const raw=await req.text();
  if(raw.length>16000)return reply(413,{error:'request_too_large'});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{error:'invalid_request'});}
  if(!input||input.owner!==user.id)return reply(403,{error:'account_mismatch'});
  const secret=Deno.env.get('ZOOM_CLIENT_SECRET');
  if(!secret||!secret.trim())return reply(503,{error:'zoom_secret_missing'});
  if(input.action==='start'){
   const state=await issueState(binding,secret);
   const url=new URL('https://zoom.us/oauth/authorize');
   url.search=new URLSearchParams({response_type:'code',client_id:CLIENT_ID,redirect_uri:REDIRECT,state}).toString();
   return reply(200,{state,authorize_url:url.href});
  }
  if(input.action==='exchange'){
   if(typeof input.code!=='string'||input.code.length<1||input.code.length>4096||/[\x00-\x20\x7f]/.test(input.code))return reply(400,{error:'invalid_oauth_input'});
   if(!await verifyState(input.state,binding,secret))return reply(400,{error:'invalid_oauth_state'});
   const response=await form('token',{grant_type:'authorization_code',redirect_uri:REDIRECT,code:input.code},secret);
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
   const r=await form('revoke',{token:input.token},secret);
   return r.ok?reply(200,{revoked:true}):reply(502,{error:'zoom_revoke_rejected',upstream_status:r.status});
  }
  return reply(400,{error:'unsupported_action'});
 }catch{return reply(502,{error:'upstream_request_failed'});}
});
