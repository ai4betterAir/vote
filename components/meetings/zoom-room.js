import {accountClient as db} from '../../assets/surma-account-nav.js?v=google-link-1';
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL("../../demo.html#meet",location.href).href);}else{

const key="sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX",endpoint='https://icdbowlocgwbksstritz.supabase.co/functions/v1/meeting-oauth';
const $=id=>document.getElementById(id);let client=null,active=false,joining=false,invite='';
const mode=$('mode'),params=new URLSearchParams(location.hash.slice(1));
if(params.get('mode')==='join'){mode.value='join';$('number').value=params.get('number')||'';$('passcode').value=params.get('pwd')||'';}
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
function fields(){$('hostFields').hidden=mode.value!=='host';$('joinFields').hidden=mode.value!=='join';}
mode.onchange=fields;fields();
function status(s,error=false){$('status').textContent=s;$('status').dataset.error=String(error);}
function load(url){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.onload=resolve;script.onerror=()=>reject(Error('sdk_load_failed'));document.head.append(script);});}
let sdkPromise;
function sdk(){return sdkPromise??=(async()=>{const v='6.2.0',base='https://source.zoom.us/';for(const n of ['react','react-dom','redux','redux-thunk','react-redux','lodash'])await load(base+v+'/lib/vendor/'+n+'.min.js');await load(base+'/zoom-meeting-embedded-'+v+'.min.js');if(!window.ZoomMtgEmbedded?.createClient)throw Error('sdk_load_failed');return window.ZoomMtgEmbedded;})();}
function parseMeeting(raw){const s=raw.trim();if(/^\d[\d\s-]+$/.test(s))return {number:s.replace(/[\s-]/g,''),pwd:''};try{const u=new URL(s);if(u.protocol!=='https:'||!/(^|\.)zoom\.(us|com)$/.test(u.hostname))throw Error();const m=u.pathname.match(/\/(?:j|wc|s)\/(\d{9,11})(?:\/|$)/);if(m)return {number:m[1],pwd:u.searchParams.get('pwd')||''};}catch{}throw Error('invalid_meeting_number');}
async function request(body){if(!db)throw Error('sign_in_required');const {data,error}=await db.auth.getSession();if(error||!data.session)throw Error('sign_in_required');const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({provider:'zoom',action:'zoom_room',...body}),cache:'no-store',credentials:'omit'});const out=await r.json().catch(()=>({}));if(!r.ok||!out.signature)throw Error(out.error||'backend_http_'+r.status);return out;}
const errors={zoom_connect_required:'Connect your Zoom account in Meet&Greet first.',zoom_zak_permission_required:'Zoom denied access to your ZAK token. Enable the user token (ZAK) scope and reconnect Zoom to grant the new permission.',zoom_create_permission_required:'Zoom denied meeting creation. Enable the meeting creation scope and reconnect Zoom.',sign_in_required:'Sign in to SURMA first.',invalid_meeting_number:'Enter a valid Zoom meeting ID or invitation URL.',sdk_load_failed:'The Zoom SDK could not load. Check your browser or network restrictions.',reauthorisation_required:'Reconnect Zoom from Meet&Greet.'};
$('form').onsubmit=async e=>{e.preventDefault();if(joining||active)return;joining=true;$('start').disabled=true;let created=false;try{
const hosting=mode.value==='host';const parsed=hosting?{number:'',pwd:''}:parseMeeting($('number').value);if(!hosting&&!/^\d{9,11}$/.test(parsed.number))throw Error('invalid_meeting_number');
status('Loading Zoom Meeting SDK…');const Zoom=await sdk();client=Zoom.createClient();
$('setup').hidden=true;$('meeting').hidden=false;$('liveStatus').textContent='Initialising meeting room…';
await client.init({zoomAppRoot:$('room'),language:'en-US',patchJsMedia:true,leaveOnPageUnload:true});
$('liveStatus').textContent=hosting?'Creating your Zoom meeting…':'Joining Zoom…';
const result=await request({mode:mode.value,topic:$('topic').value,meeting_number:parsed.number});created=hosting;
invite=result.joinUrl||'';if(invite){$('invite').hidden=false;$('invite').textContent='Invitation: '+invite;$('copyInvite').hidden=false;}
client.on('connection-change',payload=>{if(payload.state==='Closed'&&active){active=false;$('liveStatus').textContent='Meeting ended. Return to the calendar.';}});
await client.join({sdkKey:result.sdkKey,signature:result.signature,meetingNumber:result.meetingNumber,password:hosting?result.passcode:($('passcode').value||parsed.pwd),userName:result.userName,userEmail:result.userEmail,zak:result.zak});
active=true;$('passcode').value='';$('liveStatus').textContent='Connected to Zoom.';
}catch(err){const code=err?.message||err?.reason||'';const safe=typeof code==='string'&&/^[a-zA-Z0-9 _.-]{1,100}$/.test(code)?code:'SDK error';$('meeting').hidden=true;$('setup').hidden=false;status((errors[code]||'Zoom could not start or join the meeting ('+safe+'). Check SDK permissions and meeting details.')+(created?' A Zoom meeting was already created. Check your Zoom account before trying again.':''),true);try{window.ZoomMtgEmbedded?.destroyClient?.();}catch{}client=null;}finally{joining=false;$('start').disabled=false;}};
$('copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText(invite);$('liveStatus').textContent='Invitation copied.';}catch{$('liveStatus').textContent='Select and copy the displayed invitation.';}};
$('leave').onclick=async()=>{if(joining)return;if(active&&!confirm('Leave this Zoom meeting?'))return;try{if(active)await client.leaveMeeting();}catch{}location.assign('./');};
if(db)db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){try{if(active)client.leaveMeeting();}catch{}location.assign('./');}});

}
