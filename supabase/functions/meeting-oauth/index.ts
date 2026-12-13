const ORIGIN='https://ai4betterair.github.io';
const REDIRECT=ORIGIN+'/vote/components/meetings/';
const baseHeaders={'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};

const enc=new TextEncoder(),dec=new TextDecoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],v=>parseInt(v,16));
const call=(url,opts={})=>fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(12000)});
const configs={
 google:{id:'683128847177-5qhqg0o5qjmct6c905r6qobkjjuv0dog.apps.googleusercontent.com',secret:'GOOGLE_CLIENT_SECRET',auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',profile:'https://openidconnect.googleapis.com/v1/userinfo'},
 zoom:{id:'Ut6QP4eQSkeIcLd2dnMAAA',secret:'ZOOM_CLIENT_SECRET',auth:'https://zoom.us/oauth/authorize',token:'https://zoom.us/oauth/token',profile:'https://api.zoom.us/v2/users/me'}
};
const validToken=v=>typeof v==='string'&&v.length>0&&v.length<24000&&!/[\x00-\x20\x7f]/.test(v);
const fail=(code,status=502)=>Object.assign(Error(code),{status});
async function keys(service){
 const material=await crypto.subtle.importKey('raw',enc.encode(service),'HKDF',false,['deriveKey']);
 const derive=(info,algorithm,usages)=>crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('surma-meeting-connections-v1'),info:enc.encode(info)},material,algorithm,false,usages);
 return {cipher:await derive('token-encryption',{name:'AES-GCM',length:256},['encrypt','decrypt']),sign:await derive('oauth-state',{name:'HMAC',hash:'SHA-256',length:256},['sign','verify'])};
}
async function seal(value,key,binding){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(binding)},key,enc.encode(JSON.stringify(value)));
 return 'v1.'+hex(iv)+'.'+hex(data);
}
async function open(value,key,binding){
 const [version,iv,data]=String(value).split('.');
 if(version!=='v1'||!iv||!data)throw fail('stored_connection_unreadable');
 try{return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv),additionalData:enc.encode(binding)},key,unhex(data))));}
 catch{throw fail('stored_connection_unreadable');}
}
async function issueState(provider,binding,key,redirect){
 const prefix=provider+'.'+Math.floor(Date.now()/1000)+'.'+hex(crypto.getRandomValues(new Uint8Array(24)));
 return prefix+'.'+hex(await crypto.subtle.sign('HMAC',key,enc.encode(prefix+':'+binding+':'+redirect)));
}
async function verifyState(state,provider,binding,key,redirect){
 if(typeof state!=='string'||!/^(google|zoom)\.\d{10}\.[a-f0-9]{48}\.[a-f0-9]{64}$/.test(state))return false;
 const [p,stamp,nonce,sig]=state.split('.'),age=Date.now()-Number(stamp)*1000;
 return p===provider&&age>=-5000&&age<=600000&&await crypto.subtle.verify('HMAC',key,unhex(sig),enc.encode(p+'.'+stamp+'.'+nonce+':'+binding+':'+redirect));
}
async function providerToken(provider,config,secret,params){
 const h={'Content-Type':'application/x-www-form-urlencoded'};
 if(provider==='zoom')h.Authorization='Basic '+btoa(config.id+':'+secret);
 else Object.assign(params,{client_id:config.id,client_secret:secret});
 const r=await call(config.token,{method:'POST',headers:h,body:new URLSearchParams(params)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok){if(data.error==='invalid_grant'||(provider==='zoom'&&/^(invalid refresh token|refresh token is expired|refresh token expired)$/i.test(String(data.reason||''))))throw fail('reauthorisation_required',409);throw fail('provider_token_rejected');}
 if(!validToken(data.access_token)||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<=0)throw fail('invalid_provider_token');
 return data;
}
function tokenValue(data,profile,oldRefresh){
 const refresh=validToken(data.refresh_token)?data.refresh_token:oldRefresh;
 if(!validToken(refresh))throw fail('offline_permission_missing',409);
 return {access:data.access_token,refresh,profile,expires:Date.now()+Number(data.expires_in)*1000};
}
async function getProfile(provider,config,access){
 const r=await call(config.profile,{headers:{Authorization:'Bearer '+access}});
 if(!r.ok)throw fail('provider_profile_rejected');
 const p=await r.json();
 if(provider==='google'&&(!p.sub||!p.email||p.email_verified!==true))throw fail('provider_profile_rejected');
 if(provider==='zoom'&&typeof p.id!=='string')throw fail('provider_profile_rejected');
 return {id:provider==='google'?p.sub:p.id,email:typeof p.email==='string'?p.email:'',name:provider==='google'?(p.name||'Google account'):[p.first_name,p.last_name].filter(x=>typeof x==='string').join(' ')||'Zoom account'};
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin');
 const allowed=origin===ORIGIN||origin==='https://kypyn.fyi';
 const headers={...baseHeaders,...(allowed?{'Access-Control-Allow-Origin':origin}:{})};
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(!allowed)return reply(403,{error:'origin_not_allowed'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
 const auth=req.headers.get('authorization')||'',project=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!project||!anon||!service)return reply(503,{error:'backend_not_configured'});
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(auth))return reply(401,{error:'sign_in_required'});
 let release=null;
 try{
  const ur=await call(project+'/auth/v1/user',{headers:{Authorization:auth,apikey:anon}});
  if(!ur.ok)return reply(401,{error:'sign_in_required'});
  const user=await ur.json();
  let claims;
  try{const p=auth.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');claims=JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'=')));}catch{return reply(401,{error:'sign_in_required'});}
  if(!user.id||!user.email_confirmed_at||claims.sub!==user.id||claims.role!=='authenticated'||user.is_anonymous||!/^[-a-f0-9]{36}$/i.test(claims.session_id||''))return reply(401,{error:'sign_in_required'});
  const sessionCheck=await call(project+'/rest/v1/rpc/kypyn_provider_session',{method:'POST',headers:{Authorization:auth,apikey:anon,'Content-Type':'application/json'},body:'{}'});
  if(!sessionCheck.ok||await sessionCheck.json()!==true)return reply(401,{error:'sign_in_required'});
  const raw=await req.text();if(raw.length>12000)return reply(413,{error:'request_too_large'});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{error:'invalid_request'});}
  const provider=input?.provider,action=input?.action;
  if(!['google','zoom'].includes(provider)||!['start','exchange','status','disconnect','zoom_room','calendar_list'].includes(action))return reply(400,{error:'invalid_request'});
  if(action==='zoom_room'&&provider!=='zoom')return reply(400,{error:'invalid_request'});
  const config=configs[provider],secret=Deno.env.get(config.secret),binding=user.id+':'+claims.session_id,recordBinding=user.id+':'+provider;
  const redirect=origin===ORIGIN?REDIRECT:'https://kypyn.fyi/components/meetings/';
  if(origin!==ORIGIN&&['start','exchange'].includes(action)&&Deno.env.get(provider.toUpperCase()+'_KYPYN_REDIRECT_ENABLED')!=='true')return reply(409,{error:'custom_redirect_not_configured'});
  const k=await keys(service);
  const dbHeaders={Authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json',Prefer:'return=representation'};
  const base=project+'/rest/v1/',table=base+'surma_meeting_connections?user_id=eq.'+encodeURIComponent(user.id)+'&provider=eq.'+provider;
  const db=async(url,opts={})=>{const r=await call(url,{...opts,headers:dbHeaders});if(!r.ok)throw fail('connection_storage_unavailable');return r.json();};
  if(action==='start'){
   if(!secret)return reply(503,{error:provider+'_secret_missing'});
   const state=await issueState(provider,binding,k.sign,redirect);
   const u=new URL(config.auth);u.search=new URLSearchParams({client_id:config.id,redirect_uri:redirect,response_type:'code',state,...(provider==='google'?{scope:'openid email profile https://www.googleapis.com/auth/calendar.events.readonly',access_type:'offline',prompt:'consent select_account'}:{})}).toString();
   return reply(200,{state,authorize_url:u.href});
  }
  if(action==='exchange'){
   if(!secret)return reply(503,{error:provider+'_secret_missing'});
   if(!validToken(input.code)||input.code.length>4096||!await verifyState(input.state,provider,binding,k.sign,redirect))return reply(400,{error:'invalid_oauth_state'});
  }
  if(action==='status'){
   const rows=await db(table+'&select=payload,expires_at,lock_until');
   if(!rows.length||!rows[0].payload)return reply(200,{linked:false,configured:!!secret});
   if(!secret)return reply(503,{error:provider+'_secret_missing'});
   if(Date.parse(rows[0].expires_at)>Date.now()+120000){
    const value=await open(rows[0].payload,k.cipher,recordBinding);
    return reply(200,{linked:true,profile:value.profile,expires_at:value.expires});
   }
  }
  const lock=crypto.randomUUID();
  const rows=await db(base+'rpc/surma_claim_meeting_connection',{method:'POST',body:JSON.stringify({p_user:user.id,p_provider:provider,p_lock:lock})});
  if(!rows.length)return reply(409,{error:'connection_busy'});
  const row=rows[0],locked=table+'&lock_id=eq.'+lock;
  const update=async patch=>{const r=await db(locked,{method:'PATCH',body:JSON.stringify(patch)});if(r.length!==1)throw fail('connection_lock_lost');};
  release=()=>update({lock_id:null,lock_until:null});
  const save=async value=>{await update({payload:value?await seal(value,k.cipher,recordBinding):null,expires_at:value?new Date(value.expires).toISOString():null,updated_at:new Date().toISOString()});};
  if(action==='exchange'){
   const t=await providerToken(provider,config,secret,{grant_type:'authorization_code',code:input.code,redirect_uri:redirect});
   const profile=await getProfile(provider,config,t.access_token);
   // Never reuse a refresh token from a different provider identity.
   let oldRefresh;
   if(!t.refresh_token&&row.payload){const old=await open(row.payload,k.cipher,recordBinding);if(old.profile.id===profile.id)oldRefresh=old.refresh;}
   const value=tokenValue(t,profile,oldRefresh);
   await save(value);
   return reply(200,{linked:true,profile:value.profile,expires_at:value.expires});
  }
  if(!row.payload)return action==='calendar_list'?reply(409,{error:'calendar_connect_required'}):action==='zoom_room'?reply(409,{error:'zoom_connect_required'}):reply(200,{linked:false,revoked:true,configured:!!secret});
  let value;
  try{value=await open(row.payload,k.cipher,recordBinding);}catch(e){if(action==='disconnect'){await save(null);return reply(200,{linked:false,revoked:false});}throw e;}
  if(action==='disconnect'){
   let revoked=false;
   try{
    if(provider==='google'){
     const r=await call('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:value.refresh})});revoked=r.ok;
    }else if(secret){
     if(value.expires<=Date.now()+30000){const t=await providerToken(provider,config,secret,{grant_type:'refresh_token',refresh_token:value.refresh});value=tokenValue(t,value.profile,value.refresh);await save(value);}
     const r=await call('https://zoom.us/oauth/revoke',{method:'POST',headers:{Authorization:'Basic '+btoa(config.id+':'+secret),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:value.access})});revoked=r.ok;
    }
   }catch{}
   await save(null);
   return reply(200,{linked:false,revoked});
  }
  if(!secret)return reply(503,{error:provider+'_secret_missing'});
  if(value.expires<=Date.now()+120000){
   let t;
   try{t=await providerToken(provider,config,secret,{grant_type:'refresh_token',refresh_token:value.refresh});}
   catch(e){if(e.message==='reauthorisation_required'){await save(null);return reply(200,{linked:false,reconnect:true,configured:true});}throw e;}
   value=tokenValue(t,value.profile,value.refresh);
   await save(value);
  }
  if(action==='calendar_list'){
   const from=Date.parse(input.from),to=Date.parse(input.to);
   if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from||to-from>187*86400000)return reply(400,{error:'invalid_calendar_range'});
   const cursor=typeof input.cursor==='string'?input.cursor:'';
   if(cursor.length>4096)return reply(400,{error:'invalid_cursor'});
   const google=provider==='google';
   const u=new URL(google?'https://www.googleapis.com/calendar/v3/calendars/primary/events':'https://api.zoom.us/v2/users/me/meetings');
   u.search=new URLSearchParams(google?{timeMin:new Date(from).toISOString(),timeMax:new Date(to).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'250',showDeleted:'false',...(cursor?{pageToken:cursor}:{})}:{type:'upcoming',page_size:'100',...(cursor?{next_page_token:cursor}:{})}).toString();
   const rr=await call(u.href,{headers:{Authorization:'Bearer '+value.access}});
   if(!rr.ok)return reply(rr.status===401||rr.status===403?403:502,{error:rr.status===401||rr.status===403?'calendar_permission_required':'calendar_provider_unavailable',upstream_status:rr.status});
   const data=await rr.json(),items=[];
   const clean=(v,n=160)=>typeof v==='string'?v.slice(0,n):'';
   const safe=(v)=>{try{const url=new URL(v);const h=url.hostname;return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(google?h==='meet.google.com':/(^|\.)zoom\.(us|com)$/.test(h))?url.href:'';}catch{return '';}};
   for(const m of (google?data.items:data.meetings)||[]){
    if(m.status==='cancelled')continue;
    const link=safe(google?(m.hangoutLink||m.conferenceData?.entryPoints?.find(e=>e.entryPointType==='video')?.uri):m.join_url);
    if(google&&!link)continue;
    const start=Date.parse(google?m.start?.dateTime:m.start_time);
    const duration=google?Math.round((Date.parse(m.end?.dateTime)-start)/60000):Number(m.duration);
    if(!Number.isFinite(start)||start<from||start>=to)continue;
    const id=clean(String(google?m.id:m.id||''),300);
    if(!id)continue;
    items.push({id:provider+'-'+id+'-'+start,title:clean(google?m.summary:m.topic)||'Scheduled meeting',start:new Date(start).toISOString(),duration:Number.isFinite(duration)&&duration>0?Math.min(1440,duration):60,link,recurring:google?!!m.recurringEventId:[3,8].includes(Number(m.type))});
   }
   return reply(200,{items,next:clean(google?data.nextPageToken:data.next_page_token,4096)});
  }
  if(action==='zoom_room'){
   const hosting=input.mode==='host';
   if(!hosting&&input.mode!=='join')return reply(400,{error:'invalid_request'});
   let number=hosting?'':String(input.meeting_number||'');
   if(!hosting&&!/^\d{9,11}$/.test(number))return reply(400,{error:'invalid_meeting_number'});
   const sdkID=Deno.env.get('ZOOM_MEETING_SDK_CLIENT_ID')||config.id;
   const sdkSecret=Deno.env.get('ZOOM_MEETING_SDK_CLIENT_SECRET')||secret;
   const zoomHeaders={Authorization:'Bearer '+value.access,'Content-Type':'application/json'};
   const zr=await call('https://api.zoom.us/v2/users/me/zak',{headers:zoomHeaders});
   if(!zr.ok)return reply(403,{error:'zoom_zak_permission_required',upstream_status:zr.status});
   const z=await zr.json();if(!validToken(z.token))return reply(502,{error:'zoom_zak_unavailable'});
   let passcode='',joinUrl='';
   if(hosting){
    const topic=typeof input.topic==='string'?input.topic.trim().slice(0,120):'SURMA meeting';
    const mr=await call('https://api.zoom.us/v2/users/me/meetings',{method:'POST',headers:zoomHeaders,body:JSON.stringify({topic:topic||'SURMA meeting',type:1,settings:{join_before_host:false,waiting_room:true}})});
    if(!mr.ok)return reply(403,{error:'zoom_create_permission_required',upstream_status:mr.status});
    const m=await mr.json();number=String(m.id||'');passcode=typeof m.password==='string'?m.password:'';joinUrl=typeof m.join_url==='string'?m.join_url:'';
    if(!/^\d{9,11}$/.test(number))return reply(502,{error:'zoom_meeting_invalid'});
   }
   const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   const encodeJSON=x=>b64(enc.encode(JSON.stringify(x)));
   const iat=Math.floor(Date.now()/1000)-30,exp=iat+1800;
   const unsigned=encodeJSON({alg:'HS256',typ:'JWT'})+'.'+encodeJSON({appKey:sdkID,sdkKey:sdkID,mn:number,role:hosting?1:0,iat,exp,tokenExp:exp});
   const signingKey=await crypto.subtle.importKey('raw',enc.encode(sdkSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const signature=unsigned+'.'+b64(await crypto.subtle.sign('HMAC',signingKey,enc.encode(unsigned)));
   return reply(200,{meetingNumber:number,sdkKey:sdkID,signature,zak:z.token,userName:value.profile.name||'SURMA user',userEmail:value.profile.email||'',passcode,joinUrl});
  }
  return reply(200,{linked:true,profile:value.profile,expires_at:value.expires});
 }catch(e){return reply(e.status||502,{error:e.status?e.message:'upstream_request_failed'});}
 finally{if(release)try{await release();}catch{}}
});