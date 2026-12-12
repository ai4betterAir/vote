const kypynDataStore=new URLSearchParams(location.search).has('demo')?sessionStorage:localStorage;
(() => {
'use strict';
const $=id=>document.getElementById(id),demo=new URLSearchParams(location.search).has('demo'),key=demo?'kypy.connect.meetings.demo.v1':'surma.meetings.v1';
const providers={Teams:{label:'Microsoft Teams',url:'https://teams.microsoft.com/'},Meet:{label:'Google Meet',url:'https://meet.google.com/'},Zoom:{label:'Zoom',url:'https://zoom.us/'},Other:{label:'Other / in person',url:''}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const parse=s=>new Date(s+'T12:00:00');
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const dayNumber=s=>Date.parse(s+'T00:00:00Z')/86400000;
const today=()=>dateKey(new Date());
const pretty=d=>d.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
let records=[];try{const r=JSON.parse(kypynDataStore.getItem(key)||'[]');if(Array.isArray(r))records=r.filter(m=>m&&providers[m.provider]&&/^\d{4}-\d{2}-\d{2}$/.test(m.date));}catch{}
function seedDemo(){return [
['Project check-in',0,'09:30',30,'Meet','Alex Morgan','Alex Morgan, Sam Lee, Priya Shah','Review the launch checklist and assign next steps.'],
['Design review',0,'14:00',45,'Teams','Sam Lee','Alex Morgan, Sam Lee','Compare the two homepage layouts.'],
['Volunteer planning',1,'11:00',45,'Zoom','Priya Shah','Alex Morgan, Priya Shah, Jordan Kim','Confirm the venue and catering.'],
['Launch readiness review',4,'15:00',60,'Meet','Alex Morgan','Alex Morgan, Sam Lee, Priya Shah, Jordan Kim','Review accessibility, mobile testing and the welcome guide.'],
['Project kickoff',-3,'10:00',30,'Meet','Alex Morgan','Alex Morgan, Sam Lee, Priya Shah, Jordan Kim','Agree on project milestones and responsibilities.']
].map(([title,n,time,duration,provider,host,attendees,notes],i)=>({id:'demo-meet-'+i,title,date:dateKey(addDays(new Date(),n)),time,duration,provider,repeat:'None',until:'',host,attendees,notes,link:'',custom:false,sample:true}));}
if(demo&&!kypynDataStore.getItem(key)){records=seedDemo();try{kypynDataStore.setItem(key,JSON.stringify(records))}catch{}}const preferredPlatform=()=>['Zoom','Teams'].includes(document.documentElement.dataset.meetingPlatform)?document.documentElement.dataset.meetingPlatform:'Meet';
let imported=[];
const allRecords=()=>[...records,...imported];
window.addEventListener('surma-calendar-import',e=>{if(demo)return;imported=Array.isArray(e.detail)?e.detail.filter(m=>m&&m.source&&providers[m.provider]&&/^\d{4}-\d{2}-\d{2}$/.test(m.date)):[];render();});
let focus=parse(today()),view='Month',seriesOnly=false;
const dialog=$('meetingDialog'),body=$('dialogBody');
function notify(t){$('message').textContent=t;}
function error(t){$('dialogError').textContent=t;}
function open(title,html){$('dialogTitle').textContent=title;body.innerHTML=html;error('');if(!dialog.open)dialog.showModal();}
function persist(next){try{kypynDataStore.setItem(key,JSON.stringify(next));records=next;render();return true;}catch{error('Unable to save. Browser storage is full or unavailable.');notify('Unable to save meeting.');return false;}}
function safeLink(value,provider){
 if(!value.trim())return '';
 let u;try{u=new URL(value.trim());}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 const h=u.hostname.toLowerCase(),sub=(d)=>h===d||h.endsWith('.'+d);
 if(provider==='Teams'&&!(h==='teams.microsoft.com'||h==='teams.live.com'||h==='teams.cloud.microsoft'))return null;
 if(provider==='Meet'&&h!=='meet.google.com')return null;
 if(provider==='Zoom'&&!(sub('zoom.us')||sub('zoom.com')))return null;
 return u.href;
}
function invitationLink(value,provider){
 const raw=String(value||'').trim();
 if(!raw)return '';
 if(provider==='Meet'){
  const code=raw.toLowerCase().replace(/[\s-]/g,'');
  if(/^[a-z]{10}$/.test(code))return 'https://meet.google.com/'+code.slice(0,3)+'-'+code.slice(3,7)+'-'+code.slice(7);
 }
 if(provider==='Zoom'){
  const id=raw.replace(/[\s-]/g,'');
  if(/^\d{9,11}$/.test(id))return 'https://zoom.us/j/'+id;
 }
 return safeLink(raw,provider);
}
function meetingLink(m){return invitationLink(m.link||m.meetingCode||'',m.provider);}
function repeatLabel(m){return m.repeat==='None'?'One-off':m.repeat+' · '+(m.repeat==='Weekly'||m.repeat==='Fortnightly'?parse(m.date).toLocaleDateString('en-AU',{weekday:'long'})+' · ':'')+(m.until?'until '+m.until:'no end date');}
function joinLink(link,provider){if(demo){notify('Demo only — no real meeting will be opened.');return;}const u=safeLink(link||'',provider);if(!u){notify('No valid meeting link. Edit the meeting to add one.');return;}if(provider==='Zoom'){const parsed=new URL(u);const m=parsed.pathname.match(/\/(?:j|wc|s)\/(\d{9,11})(?:\/|$)/);if(!m){notify('Enter a Zoom meeting ID or standard invitation link to join inside Kypy.');return;}location.assign('../meetings/zoom-room.html#'+new URLSearchParams({mode:'join',number:m[1],pwd:parsed.searchParams.get('pwd')||''}));return;}window.open(u,'_blank','noopener,noreferrer');}
function occurs(m,d){const s=dateKey(d),delta=dayNumber(s)-dayNumber(m.date);if(delta<0||(m.until&&s>m.until))return false;switch(m.repeat){case'Daily':return true;case'Weekly':return delta%7===0;case'Fortnightly':return delta%14===0;case'Monthly':return d.getDate()===parse(m.date).getDate();default:return delta===0;}}
function matching(){const q=$('meetingSearch').value.trim().toLowerCase(),p=$('providerFilter').value;return allRecords().filter(m=>(!p||m.provider===p)&&(!seriesOnly||m.repeat!=='None')&&[m.title,m.attendees,m.notes,m.provider,m.host].join(' ').toLowerCase().includes(q));}
function forDay(d,list=matching()){return list.filter(m=>occurs(m,d)).sort((a,b)=>a.time.localeCompare(b.time)).map(m=>({m,date:dateKey(d)}));}
function range(start,n,list=matching()){return Array.from({length:n},(_,i)=>forDay(addDays(start,i),list)).flat();}
function timeLabel(m){return m.time+(m.duration?' · '+m.duration+' min':'');}
function item({m,date},showDate=true){return '<article class="meeting-item" data-kind="'+esc(m.provider)+'"><div class="info"><button type="button" class="item-title" data-detail="'+esc(m.id)+'" data-date="'+date+'"><strong>'+esc(m.title)+'</strong></button><small>'+esc(providers[m.provider].label)+' · '+(showDate?esc(pretty(parse(date)))+' · ':'')+esc(timeLabel(m))+(m.source?' · '+esc(m.source)+' calendar':m.custom?' · Saved invitation':'')+(m.repeat!=='None'?' · ↻ '+esc(m.repeat):'')+'</small></div>'+(demo?'<button class="join" data-join="'+esc(m.id)+'" data-date="'+date+'">Join demo</button>':meetingLink(m)?'<button class="join" data-join="'+esc(m.id)+'" data-date="'+date+'">Join ↗</button>':'<button class="join" data-detail="'+esc(m.id)+'" data-date="'+date+'">Details</button>')+'</article>';}
function items(list,showDate=true){return list.length?list.map(x=>item(x,showDate)).join(''):'<p class="empty-state">No meetings scheduled for this view. Select Schedule meeting to add one, or change the date or platform filter.</p>';}
function cell(d,month){const s=dateKey(d),list=forDay(d);return '<div class="cal-day '+(d.getMonth()!==month?'outside ':'')+(s===today()?'is-today':'')+'"><button class="day-num" data-new-date="'+s+'" title="Schedule on '+s+'">'+d.getDate()+'</button>'+list.slice(0,view==='Week'?12:3).map(({m})=>'<button class="cal-event" data-kind="'+esc(m.provider)+'" data-detail="'+esc(m.id)+'" data-date="'+s+'">'+esc(m.time+' '+m.title)+'</button>').join('')+(list.length>(view==='Week'?12:3)?'<button class="cal-more" data-show-day="'+s+'">+'+(list.length-(view==='Week'?12:3))+' more</button>':'')+'</div>';}
function render(){const monthStart=new Date(focus.getFullYear(),focus.getMonth(),1,12),days=new Date(focus.getFullYear(),focus.getMonth()+1,0).getDate(),now=parse(today());
 $('calendarTitle').textContent=view==='Day'?pretty(focus):view==='Week'?pretty(addDays(focus,-focus.getDay()))+' – '+addDays(focus,6-focus.getDay()).getDate():focus.toLocaleDateString('en-AU',{month:'long',year:'numeric'});
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
 if(view==='Month'||view==='Week'){
  const start=view==='Month'?addDays(monthStart,-monthStart.getDay()):addDays(focus,-focus.getDay()),n=view==='Month'?Math.ceil((monthStart.getDay()+days)/7)*7:7;
  $('calendar').innerHTML='<div class="cal-grid '+(view==='Week'?'week-grid':'')+'">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<div class="cal-weekday">'+d+'</div>').join('')+Array.from({length:n},(_,i)=>cell(addDays(start,i),focus.getMonth())).join('')+'</div>';
 }else{const start=view==='Day'?focus:monthStart,n=view==='Day'?1:days;const sections=[];for(let i=0;i<n;i++){const d=addDays(start,i),list=forDay(d);if(list.length||view==='Day')sections.push('<div class="agenda-day"><h3>'+esc(pretty(d))+'</h3>'+items(list,false)+'<button class="surma-button" data-new-date="'+dateKey(d)+'">＋ Add meeting</button></div>');}$('calendar').innerHTML=sections.join('')||'<div class="empty-state">No meetings in this period. Use Schedule meeting to add one.</div>';}
 const soon=range(now,30,allRecords()).filter(({m,date})=>new Date(date+'T'+m.time).getTime()+m.duration*60000>=Date.now());
 $('todayLabel').textContent=pretty(now);$('todayMeetings').innerHTML=items(forDay(now,allRecords()),false);
 $('upcomingMeetings').innerHTML=items(soon.filter(({m})=>matching().includes(m)).slice(0,7));const recent=$('recentMeetings');if(recent){const past=range(addDays(now,-30),31,matching()).filter(({m,date})=>new Date(date+'T'+m.time).getTime()+m.duration*60000<Date.now()).reverse();recent.innerHTML=items(past.slice(0,7));}
 const recurring=records.filter(m=>m.repeat!=='None'&&(!m.until||m.until>=today()));$('recurringMeetings').innerHTML=recurring.length?recurring.map(m=>'<article class="meeting-item" data-kind="'+esc(m.provider)+'"><div class="info"><button class="item-title" data-detail="'+esc(m.id)+'" data-date="'+esc(m.date)+'"><strong>'+esc(m.title)+'</strong></button><small>'+esc(repeatLabel(m)+' · '+m.time)+'</small></div>'+(meetingLink(m)?'<button class="join" data-join="'+esc(m.id)+'">Join ↗</button>':'')+'</article>').join(''):'<p class="empty-state">No recurring meetings yet. Set a repeat frequency when scheduling your next meeting.</p>';
 $('monthCount').textContent=range(monthStart,days,allRecords()).length;$('repeatCount').textContent=recurring.length;$('upcomingCount').textContent=soon.length;$('linkCount').textContent=allRecords().filter(m=>!!meetingLink(m)).length;
 $('timezone').textContent='Time zone: '+Intl.DateTimeFormat().resolvedOptions().timeZone;
}
function field(label,name,value='',type='text',attrs=''){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';}
function options(values,selected){return values.map(([v,l])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(l)+'</option>').join('');}
function select(label,name,values,selected){return '<label>'+esc(label)+'<select name="'+name+'">'+options(values,selected)+'</select></label>';}
function schedule(existing,date=today(),custom=false,platform=preferredPlatform()){
 const m=existing||{title:'',provider:platform,date,time:'10:00',duration:60,repeat:'None',until:'',link:'',attendees:'',notes:'',host:'',meetingCode:'',passcode:'',custom};
 const isCustom=custom||!!m.custom;
 open(existing?'Edit meeting / series':isCustom?'Add custom meeting':'Schedule meeting',
 '<div class="invite-intro"><strong>'+(isCustom?'Save a meeting someone else created':'Add a meeting to your calendar')+'</strong><p>'+(isCustom?'Use the invitation you received. No host account or provider connection is required.':'Create the actual meeting in your provider, or add an existing invitation here.')+' Times use your device time zone ('+esc(Intl.DateTimeFormat().resolvedOptions().timeZone)+').</p></div>'+
 '<form class="meeting-form" id="scheduleForm">'+field('Meeting title','title',m.title,'text','required maxlength="160" placeholder="e.g. Weekly class meeting"')+
 '<div class="fields">'+select('Platform','provider',Object.entries(providers).map(([v,p])=>[v,p.label]),m.provider)+field('Organiser / host (optional)','host',m.host||'','text','maxlength="160"')+
 field('First meeting date','date',m.date,'date','required')+field('Start time','time',m.time,'time','required')+field('Duration (minutes)','duration',m.duration,'number','min="1" max="1440" step="1" required')+
 select('Repeat schedule','repeat',['None','Daily','Weekly','Fortnightly','Monthly'].map(v=>[v,v==='None'?'One-off (no repeat)':v==='Fortnightly'?'Every two weeks':v]),m.repeat)+field('Repeat until (optional)','until',m.until,'date')+
 '<div id="repeatPreview" class="repeat-preview" aria-live="polite"></div></div>'+
 '<fieldset class="invite-fields"><legend>Joining details</legend>'+field('Meeting invitation link','link',m.link||'','url','placeholder="https://meet.google.com/… or https://zoom.us/j/…" maxlength="4000"')+
 '<div class="fields">'+field('Meeting ID / code (optional)','meetingCode',m.meetingCode||'','text','maxlength="100" autocomplete="off" placeholder="Zoom ID or Meet code"')+
 field('Meeting passcode (optional)','passcode',m.passcode||'','password','maxlength="160" autocomplete="off" placeholder="Passcode supplied by host"')+'</div><p id="joinHint" class="surma-note"></p><p class="surma-note">Joining details, including any saved passcode, are stored in this browser, not encrypted or synced to your account. Do not save confidential invitations on a shared device. Passcodes are not sent to the provider automatically.</p></fieldset>'+
 field('Attendees / email addresses (optional)','attendees',m.attendees||'','text','maxlength="500" placeholder="Separate names or email addresses with commas"')+'<label>Agenda / notes<textarea name="notes" maxlength="8000">'+esc(m.notes)+'</textarea></label><button class="surma-button surma-primary" type="submit">'+(existing?'Save changes':'Save to calendar')+'</button></form>');
 const form=$('scheduleForm'),f=form.elements;
 function hints(){
  const provider=f.provider.value;
  $('joinHint').textContent=provider==='Zoom'?'Use the full Zoom invitation link (recommended), or enter the 9–11 digit meeting ID. Keep any passcode separately for joining.':provider==='Meet'?'Use the Google Meet link or its meeting code, such as abc-defg-hij. Google Meet normally uses account/admission checks rather than a separate passcode.':'Use the complete HTTPS invitation link for this platform. A separate passcode can be saved for reference.';
  f.until.disabled=f.repeat.value==='None';
  const date=f.date.value;
  $('repeatPreview').textContent=f.repeat.value==='None'?'One meeting only.':date?'Repeats '+(f.repeat.value==='Weekly'?'every '+parse(date).toLocaleDateString('en-AU',{weekday:'long'}):f.repeat.value==='Fortnightly'?'every second '+parse(date).toLocaleDateString('en-AU',{weekday:'long'}):f.repeat.value==='Daily'?'every day':'on day '+parse(date).getDate()+' each month (when that day exists)')+(f.until.value?' until '+f.until.value:' until you edit or delete the series')+'.':'Choose the first meeting date.';
 }
 ['provider','date','repeat','until'].forEach(k=>f[k].addEventListener('change',hints));hints();
 form.onsubmit=e=>{
  e.preventDefault();const v=Object.fromEntries(new FormData(form));
  if(!v.title.trim()){error('Enter a meeting title.');return;}
  if(v.repeat!=='None'&&v.until&&v.until<v.date){error('Repeat end date cannot precede the first meeting.');return;}
  const link=invitationLink(v.link||v.meetingCode,v.provider);
  if(link===null){error('Enter a valid meeting invitation link or supported Google Meet code / Zoom meeting ID for the selected platform.');return;}
  if(isCustom&&!link&&v.provider!=='Other'){error('Add the invitation link or meeting ID / code supplied by the host.');return;}
  const next={...m,id:existing?.id||crypto.randomUUID(),title:v.title.trim(),provider:v.provider,date:v.date,time:v.time,duration:Number(v.duration),repeat:v.repeat,until:v.repeat==='None'?'':v.until||'',link,meetingCode:v.meetingCode.trim(),passcode:v.passcode,host:v.host.trim(),attendees:v.attendees.trim(),notes:v.notes.trim(),custom:isCustom};
  focus=parse(next.date);seriesOnly=false;$('providerFilter').value='';$('meetingSearch').value='';view='Month';
  if(persist(existing?records.map(x=>x.id===m.id?next:x):[...records,next])){dialog.close();notify((isCustom?'Custom meeting':'Meeting')+' saved to your calendar. '+(next.repeat==='None'?'One-off meeting.':repeatLabel(next)+'.'));}
 };
}
function passcodePanel(m){
 if(!m.passcode)return '';
 return '<div class="passcode-panel"><label for="savedPasscode">Meeting passcode</label><div class="passcode-row"><input id="savedPasscode" type="password" readonly autocomplete="off" value="'+esc(m.passcode)+'"><button type="button" class="surma-button" data-action="toggle-passcode">Show</button><button type="button" class="surma-button" data-copy-pass="'+esc(m.id)+'">Copy passcode</button></div><p class="surma-note">If prompted by the meeting provider, paste or enter this passcode.</p></div>';
}
function detail(m,date){
 const participants=$('meetingParticipants');participants.replaceChildren();const heading=document.createElement('strong');heading.textContent=m.title;participants.append(heading);for(const name of String(m.attendees||'').split(/[,;\n]+/).map(v=>v.trim()).filter(Boolean)){const row=document.createElement('p');row.className='meeting-participant';row.textContent=name;participants.append(row)}if(!m.attendees){const row=document.createElement('p');row.textContent='No attendee list saved.';participants.append(row)}
 const link=meetingLink(m);
 if(m.source){open(m.title,'<div class="meeting-detail"><span class="invitation-label">'+esc(m.source)+' calendar · Read only</span><p><b>When:</b> '+esc(pretty(parse(date))+' · '+timeLabel(m))+'</p><p>Manage changes in your connected provider calendar.</p></div><div class="dialog-buttons">'+(link?'<button type="button" class="surma-button surma-primary" data-launch="'+esc(m.id)+'">Join meeting</button><button type="button" class="surma-button" data-copy="'+esc(m.id)+'">Copy link</button>':'')+'<button type="button" class="surma-button" data-single-export="'+esc(m.id)+'">Export calendar file</button></div>');return;}
 open(m.title,'<div class="meeting-detail">'+(m.custom?'<span class="invitation-label">Saved invitation</span>':'')+'<p><b>Platform:</b> '+esc(providers[m.provider].label)+'</p><p><b>When:</b> '+esc(pretty(parse(date))+' · '+timeLabel(m))+'</p><p><b>Repeat:</b> '+esc(repeatLabel(m))+'</p>'+(m.host?'<p><b>Organiser:</b> '+esc(m.host)+'</p>':'')+(m.meetingCode?'<p><b>Meeting ID / code:</b> '+esc(m.meetingCode)+'</p>':'')+'<p><b>Attendees:</b> '+esc(m.attendees||'Not specified')+'</p><p><b>Agenda / notes:</b>\n'+esc(m.notes||'No notes')+'</p>'+(link?'<p><b>Join link:</b> saved · use Join or Copy link below.</p>':'<p>No joining link added.</p>')+passcodePanel(m)+'<p class="surma-note">Changes apply to the entire recurring series. Zoom opens inside Kypy; other providers open externally.</p></div><div class="dialog-buttons">'+(demo?'<button type="button" class="surma-button surma-primary" data-join="'+esc(m.id)+'" data-date="'+esc(date)+'">Join demo meeting</button>':link?'<button type="button" class="surma-button surma-primary" data-launch="'+esc(m.id)+'">Join meeting ↗</button><button type="button" class="surma-button" data-copy="'+esc(m.id)+'">Copy link</button>':'')+'<button type="button" class="surma-button" data-edit="'+esc(m.id)+'">Edit meeting</button><button type="button" class="surma-button" data-delete="'+esc(m.id)+'">Delete series / meeting</button><button type="button" class="surma-button" data-single-export="'+esc(m.id)+'">Export calendar file</button></div>');
}
function joinSaved(m,date){
 if(demo){const names=String(m.attendees||'Alex Morgan').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);open('Demo meeting · '+m.title,'<div class="meeting-detail"><p class="surma-note">Simulated meeting only. No provider account, camera, microphone or invitation is used.</p><p><b>Platform:</b> '+esc(providers[m.provider].label)+'</p><p><b>When:</b> '+esc(pretty(parse(date||m.date))+' · '+timeLabel(m))+'</p><p><b>Agenda:</b> '+esc(m.notes||'No agenda')+'</p><h3>Sample participants</h3>'+names.map(n=>'<p>'+esc(n)+' · Muted (simulated)</p>').join('')+'</div><div class="dialog-buttons"><button type="button" class="surma-button surma-primary" data-action="close">Leave demo meeting</button></div>');return;}
 if(m.passcode){detail(m,date||m.date);return;}
 joinLink(meetingLink(m),m.provider);
}
function providerPanel(){const settings=$('platformAccountSettings');if(settings){settings.open=true;settings.scrollIntoView({behavior:'smooth',block:'nearest'});settings.querySelector('summary')?.focus();}}
function joinDialog(){open('Join meeting by link / code','<p class="surma-note">Paste the meeting invitation link, a Google Meet code or a Zoom meeting ID. Microsoft Teams requires the full joining link. Zoom opens inside Kypy; other providers open externally.</p><form id="joinForm" class="meeting-form">'+select('Platform','provider',[['Teams','Microsoft Teams'],['Meet','Google Meet'],['Zoom','Zoom'],['Other','Other HTTPS link']],preferredPlatform())+field('Meeting link or code','code','','text','required maxlength="4000"')+'<button type="submit" class="surma-button surma-primary">Join meeting ↗</button></form>');$('joinForm').onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));let link=v.code.trim();if(v.provider==='Meet'&&/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(link))link='https://meet.google.com/'+link.toLowerCase();if(v.provider==='Zoom'&&/^\d{9,11}$/.test(link.replace(/[\s-]/g,'')))link='https://zoom.us/j/'+link.replace(/[\s-]/g,'');const safe=safeLink(link,v.provider);if(!safe){error('Enter a valid meeting link or supported code.');return;}joinLink(safe,v.provider);dialog.close();};}
function meetNow(){if(demo){notify('Demo only — no real meeting will be started.');return;}const p=preferredPlatform();if(p==='Teams'){window.open('https://teams.microsoft.com/','_blank','noopener,noreferrer');return;}if(p==='Zoom'){location.assign('../meetings/zoom-room.html');return;}location.assign('https://meet.google.com/new');}
const icalEsc=v=>String(v??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
const localStamp=d=>dateKey(d).replace(/-/g,'')+'T'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0')+'00';
function calendarFile(list){if(list.some(m=>m.link)&&!confirm('Export calendar with meeting invitation links? Anyone with the exported file may see those links. Separate saved passcodes are not included.'))return;const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kypy//Meetings//EN','CALSCALE:GREGORIAN'];for(const m of list){const start=new Date(m.date+'T'+m.time),end=new Date(start.getTime()+m.duration*60000);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))continue;lines.push('BEGIN:VEVENT','UID:'+m.id+'@surma.local','DTSTAMP:'+stamp(new Date()),'DTSTART:'+localStamp(start),'DTEND:'+localStamp(end),'SUMMARY:'+icalEsc(m.title),'DESCRIPTION:'+icalEsc(providers[m.provider].label+'\n'+m.notes+'\nAttendees: '+m.attendees+(m.link?'\n'+m.link:'')));if(m.link)lines.push('URL:'+m.link);if(m.repeat!=='None'){let rule=m.repeat==='Daily'?'FREQ=DAILY':m.repeat==='Monthly'?'FREQ=MONTHLY':'FREQ=WEEKLY'+(m.repeat==='Fortnightly'?';INTERVAL=2':'');if(m.until)rule+=';UNTIL='+m.until.replace(/-/g,'')+'T235959';lines.push('RRULE:'+rule);}lines.push('END:VEVENT');}lines.push('END:VCALENDAR');const blob=new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Meet-and-Greet.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);notify('Calendar file exported. Import it into your calendar; no invitation has been sent.');}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset,m=allRecords().find(x=>x.id===(d.detail||d.join||d.launch||d.edit||d.delete||d.copy||d.copyPass||d.singleExport));if(d.provider){providerPanel(d.provider);return;}if(d.view){view=d.view;render();return;}if(d.newDate){schedule(null,d.newDate,true);return;}if(d.showDay){focus=parse(d.showDay);view='Day';render();return;}if(m){if(d.detail)detail(m,d.date||m.date);else if(d.join)joinSaved(m,d.date);else if(d.launch)joinLink(meetingLink(m),m.provider);else if(d.edit&&!m.source)schedule(m);else if(d.delete&&!m.source){if(confirm('Delete this meeting and all occurrences in its series from Kypyn? This does not cancel meetings on external providers.')&&persist(records.filter(x=>x.id!==m.id))){dialog.close();notify('Meeting removed from the Kypyn schedule.');}}else if(d.copy||d.copyPass){const value=d.copyPass?m.passcode:meetingLink(m);if(!value){error('No joining details saved.');return;}try{await navigator.clipboard.writeText(value);error(d.copyPass?'Passcode copied.':'Link copied.');}catch{if(d.copyPass){const input=$('savedPasscode');if(input){input.type='text';input.select();}error('Select and copy the displayed passcode manually.');}else window.prompt('Copy meeting link:',value);}}else if(d.singleExport)calendarFile([m]);return;}
 switch(d.action){case'schedule':schedule();break;case'custom':schedule(null,dateKey(focus),true);break;case'toggle-passcode':{const input=$('savedPasscode');if(input){input.type=input.type==='password'?'text':'password';b.textContent=input.type==='password'?'Show':'Hide';}break;}case'join':joinDialog();break;case'now':meetNow();break;case'connections':providerPanel();break;case'close':dialog.close();break;case'export':calendarFile(allRecords());break;case'recurring':seriesOnly=!seriesOnly;view='Agenda';notify(seriesOnly?'Showing recurring series in this month.':'Showing all meetings.');render();break;case'dashboard':case'calendar':seriesOnly=false;view='Month';render();break;case'agenda':seriesOnly=false;view='Agenda';render();break;case'today':focus=parse(today());render();break;case'prev':case'next':{const n=d.action==='prev'?-1:1;focus=view==='Day'?addDays(focus,n):view==='Week'?addDays(focus,7*n):new Date(focus.getFullYear(),focus.getMonth()+n,1,12);render();break;}}
});
$('teamsSchedule').onclick=()=>schedule(null,today(),false,'Teams');$('meetingSearch').oninput=render;$('providerFilter').onchange=render;
document.addEventListener('click',e=>document.querySelectorAll('.surma-links details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;}));
window.addEventListener('storage',e=>{if(e.key===key){try{const x=JSON.parse(e.newValue||'[]');if(Array.isArray(x)){records=x;render();}}catch{}}});render();
if(demo){const reset=$('resetDemoMeetings');if(reset){reset.hidden=false;reset.onclick=()=>{if(confirm('Reset sample meetings? Your demo meeting changes will be discarded.')){if(persist(seedDemo()))notify('Sample meetings restored.');}};}}const fromEvent=new URLSearchParams(location.search).get('eventmate');if(fromEvent==='schedule')schedule();else if(fromEvent==='quick')joinDialog();else if(fromEvent==='now')meetNow();
})();