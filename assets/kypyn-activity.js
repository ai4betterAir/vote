import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
// Account-level opt-in; never store a tracking ID or send page content, URLs or query strings.
const root=new URL('../',import.meta.url);
const relative=location.pathname.startsWith(root.pathname)?location.pathname.slice(root.pathname.length):'';
const route=relative.replace(/index\.html$/,'').replace(/\/$/,'');
const categories={'':'home','dashboard.html':'dashboard','calendar.html':'calendar','cloud.html':'cloud','components/personal':'pinboard','components/whiteboard':'whiteboard','components/my-to-do':'tasks','components/workspace':'documents','components/archive':'files','components/team-management':'teams','components/event-management':'events','components/connect':'connect','components/chatmates':'connect','components/meetings':'connect'};
const component=Object.hasOwn(categories,route)?categories[route]:null;
const params=new URLSearchParams(location.search);
const demo=params.has('demo')||location.pathname.endsWith('/demo.html')||document.body.dataset.demo==='true';
if(component&&!demo&&!window.__kypynActivityStarted){
 window.__kypynActivityStarted=true;
 let db,revision=0,uid=null,recorded='';
 let panel,info,enable,disable;
 function reset(){revision++;uid=null;recorded='';if(panel)panel.hidden=true;}
 function setButtons(value){if(!panel)return;info.textContent=value?'Optional activity analytics is enabled for your account.':'Optional activity analytics is off for your account.';enable.hidden=value;disable.hidden=!value;enable.disabled=false;disable.disabled=false;panel.hidden=false;}
 function category(){return innerWidth<=600?'compact':innerWidth<=1024?'medium':'wide';}
 async function record(user,rev){if(rev!==revision||uid!==user||document.visibilityState!=='visible')return;const viewport=category();const key=[user,new Date().toLocaleDateString('en-CA',{timeZone:'Australia/Sydney'}),component,viewport].join('|');if(recorded===key)return;try{const r=await db.rpc('kypyn_record_activity',{p_component:component,p_viewport:viewport});if(rev===revision&&!r.error&&r.data===true)recorded=key;}catch{/* Analytics must never block the app. */}}
 async function verify(){const rev=++revision;uid=null;if(panel)panel.hidden=true;try{const {data,error}=await db.auth.getUser();if(rev!==revision||error||!isVerifiedMember(data?.user))return;const user=data.user.id;const pref=await db.rpc('kypyn_activity_preference',{p_enabled:null});if(rev!==revision||pref.error||typeof pref.data!=='boolean')return;uid=user;setButtons(pref.data);if(pref.data)void record(user,rev);}catch{/* Default off when permission cannot be verified. */}}
 async function change(value){if(!uid)return;const user=uid,rev=++revision;enable.disabled=true;disable.disabled=true;info.textContent='Updating your privacy preference…';try{const u=await db.auth.getUser();if(rev!==revision||u.error||u.data?.user?.id!==user){reset();return;}const r=await db.rpc('kypyn_activity_preference',{p_enabled:value});if(rev!==revision)return;if(r.error||r.data!==value)throw Error('Not saved');recorded='';setButtons(value);if(value)void record(user,rev);}catch{if(rev===revision){info.textContent='Preference not confirmed. Refresh the page and try again.';enable.disabled=false;disable.disabled=false;}}}
 if(component==='dashboard'){
 panel=document.createElement('section');panel.className='dash-panel';panel.hidden=true;panel.id='activityPrivacyPanel';
 const heading=document.createElement('h2');heading.textContent='Activity analytics preference';
 info=document.createElement('p');info.setAttribute('role','status');
 const detail=document.createElement('p');detail.textContent='Optional analytics records your participating account, Sydney date, broad component category and screen-size category. No page content or exact URLs are collected. Disable to stop collection and delete your recorded activity.';
 enable=document.createElement('button');enable.type='button';enable.textContent='Enable optional analytics';enable.onclick=()=>change(true);
 disable=document.createElement('button');disable.type='button';disable.textContent='Disable and delete activity';disable.onclick=()=>{if(confirm('Disable optional analytics and delete your recorded activity?'))change(false);};
 const link=document.createElement('a');link.href=new URL('privacy.html#section-3',root).href;link.textContent='Privacy policy';link.style.marginInlineStart='12px';
 panel.append(heading,detail,info,enable,disable,link);document.querySelector('.left .workspace')?.before(panel);
 }
 try{db=await getAuthClient();if(db){
 db.auth.onAuthStateChange((event,session)=>{if(!session){reset();return;}if(['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)){reset();setTimeout(verify,0);}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify();});
 window.addEventListener('pageshow',e=>{if(e.persisted)verify();});
 await verify();
 }}catch{/* Do not affect workspace functionality. */}
}
