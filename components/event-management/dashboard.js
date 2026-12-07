(() => {
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(n/100);
const cents=n=>Math.round(Number(n||0)*100);
const uid=()=>crypto.randomUUID();
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const icons={Badminton:'🏸',Football:'⚽',BBQ:'🍖',Other:'📅'};
const fields={Badminton:[['courts','Courts',2],['venue','Court fee (AUD)',0],['tube','Shuttle tube price (AUD)',0],['quantity','Shuttles per tube',12],['used','Individual shuttles used',0]],Football:[['venue','Pitch hire (AUD)',0],['equipment','Equipment cost (AUD)',0],['team','Players per team',11]],BBQ:[['venue','Venue fee (AUD)',0],['food','Food and drinks (AUD)',0],['equipment','Other expenses (AUD)',0]],Other:[['venue','Venue fee (AUD)',0],['equipment','Other expenses (AUD)',0]]};
const key='eventmate-dashboard-v1';
let events=[], selected=null,filter='Dashboard',category='',query='';
try{
 const stored=localStorage.getItem(key);
 if(stored){const s=JSON.parse(stored);events=s.events;selected=s.selected;}
 else {events=JSON.parse(localStorage.getItem('eventmate-groups')||'[]').map(g=>({id:g.id,name:g.name,type:g.sport==='Badminton'?'Badminton':/football|soccer/i.test(g.sport||'')?'Football':/bbq/i.test(g.name)?'BBQ':'Other',repeat:g.frequency||'One-off',venue:g.venue||'',date:'',time:'',capacity:Number(g.capacity)||12,fee:0,open:true,settings:{courts:Number(g.sportSetup?.usualCourts)||2,venue:Number(g.sportSetup?.courtBookingCost||g.sportSetup?.venueCost)||0,tube:Number(g.sportSetup?.shuttleTubeCost)||0,quantity:Number(g.sportSetup?.shuttlesPerTube)||12},members:[],payments:[],sessions:[],rsvp:{}}));selected=events[0]?.id||null;}
}catch{}
const current=()=>events.find(e=>e.id===selected);
const message=t=>{$('message').textContent=t;const d=$('dialog');if(d?.open){let p=$('dialogMessage');if(!p){p=document.createElement('p');p.id='dialogMessage';p.setAttribute('role','status');p.style.color='#a11831';$('dialogBody').prepend(p);}p.textContent=t;}};
function save(){try{localStorage.setItem(key,JSON.stringify({events,selected}));return true;}catch{message('Browser storage unavailable. Changes could not be saved.');return false;}}
function next(e){if(!e.date||e.repeat.startsWith('One-off'))return e.date;const d=new Date(e.date+'T12:00:00'),now=new Date();now.setHours(0,0,0,0);let i=0;while(d<now&&i++<1000){if(e.repeat==='Monthly'){let day=Number(e.date.slice(8));d.setDate(1);d.setMonth(d.getMonth()+1);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));}else d.setDate(d.getDate()+(e.repeat==='Fortnightly'?14:7));}return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function fmt(date){return date?new Date(date+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Not scheduled';}
function balance(e,id){return e.payments.filter(p=>p.member===id&&p.status==='Approved').reduce((a,p)=>a+p.amount,0)-e.sessions.reduce((a,s)=>a+(s.charges[id]||0),0);}
function table(headers,rows){return '<div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
function eventList(list){return list.length?list.map(e=>'<button class="event-item '+(e.id===selected?'active':'')+'" data-select="'+esc(e.id)+'"><i>'+icons[e.type]+'</i><span><b>'+esc(e.name)+'</b><small>'+esc(e.repeat)+' · '+esc(fmt(next(e)))+'</small></span></button>').join(''):'<div class="empty">No events yet</div>';}
function render(){
 const e=current();
 document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===filter));
 document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('active',b.dataset.type===(category||e?.type)));
 $('events').innerHTML=eventList(events.filter(x=>(!category||x.type===category)&&(!query||(x.name+' '+x.venue).toLowerCase().includes(query))&&(filter!=='Open Events'||x.open)&&(filter!=='Recurring Events'||!x.repeat.startsWith('One-off'))));
 $('recurring').innerHTML=eventList(events.filter(x=>!x.repeat.startsWith('One-off')));
 $('upcoming').innerHTML=eventList(events.filter(x=>next(x)&&next(x)>=today()).sort((a,b)=>next(a).localeCompare(next(b))));
 $('empty').hidden=!!e;$('details').hidden=!e;$('approvals').innerHTML='<div class="empty">No pending payments</div>';$('approvalCount').textContent='0';if(!e)return;
 $('eventName').textContent=icons[e.type]+' '+e.name;$('recurrence').textContent=e.repeat;$('eventMeta').textContent=(e.venue||'Venue not set')+' · '+(e.open?'Open event':'Joining closed')+' · '+e.members.length+' members';
 $('joinCode').textContent=e.id;const link=new URL(location.pathname,location.origin);link.searchParams.set('join',e.id);$('inviteLink').value=link.href;
 $('nextSession').textContent=fmt(next(e))+(e.time?' · '+e.time:'');$('players').textContent=Object.values(e.rsvp[next(e)]||{}).filter(v=>v==='Yes').length+' / '+e.capacity;$('nextFee').textContent=money(e.fee);
 const approved=e.payments.filter(p=>p.status==='Approved').reduce((a,p)=>a+p.amount,0),pending=e.payments.filter(p=>p.status==='Pending').reduce((a,p)=>a+p.amount,0),spent=e.sessions.reduce((a,s)=>a+s.total,0);
 $('approved').textContent=money(approved);$('spent').textContent=money(spent);$('remaining').textContent=money(approved-spent);$('pending').textContent=money(pending);
 const month=today().slice(0,7),ss=e.sessions.filter(s=>s.date.startsWith(month));
 const sr=[['Scheduled sessions',ss.filter(s=>!s.extra).length],['Extra sessions',ss.filter(s=>s.extra).length],['Actual attendance',ss.reduce((a,s)=>a+s.attendees.length,0)],['Venue / court fees',money(ss.reduce((a,s)=>a+cents(s.costs.venue),0))]];
 if(e.type==='Badminton')sr.push(['Individual shuttles used',ss.reduce((a,s)=>a+Number(s.costs.used||0),0)],['Shuttle tube price',money(cents(e.settings.tube))],['Cost per shuttle',money(Math.round(cents(e.settings.tube)/Math.max(1,Number(e.settings.quantity)||12)))]);
 sr.push(['Total session cost',money(ss.reduce((a,s)=>a+s.total,0))]);$('sessionTable').innerHTML=table(['Item','Month to date'],sr);
 $('members').innerHTML=e.members.length?table(['Member','Balance (AUD)','Status'],e.members.map(m=>{const b=balance(e,m.id),cl=b<0?'red':b<e.fee?'orange':'green';return [esc(m.name),'<span class="'+cl+'">'+(b>=0?'+':'')+money(b)+'</span>','<span class="'+cl+'">'+(b<0?'Amount owed':b<e.fee?'Top up needed':'Ready for next event')+'</span>'];})):'<div class="empty">Add members to see balances.</div>';
 const ps=e.payments.filter(p=>p.status==='Pending');$('approvalCount').textContent=ps.length;
 $('approvals').innerHTML=ps.length?ps.map(p=>'<article class="payment"><b>'+esc(e.members.find(m=>m.id===p.member)?.name||'Member')+'</b><p>'+money(p.amount)+' · '+esc(p.date)+'</p><p>'+esc(p.reference||'No reference')+'</p><div class="row"><button class="btn small" data-proof="'+esc(p.id)+'">View receipt</button><button class="btn success small" data-approve="'+esc(p.id)+'">Verify &amp; approve</button><button class="btn danger small" data-reject="'+esc(p.id)+'">Reject</button></div></article>').join(''):'<div class="empty">No pending payments</div>';
}
const dialog=$('dialog'),body=$('dialogBody'),receipts=new Map();
function open(title,html){$('dialogTitle').textContent=title;body.innerHTML=html;if(!dialog.open)dialog.showModal();}
function input(label,name,value='',type='text',extra=''){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';}
function choice(label,name,options,selected){return '<label>'+esc(label)+'<select name="'+name+'">'+options.map(v=>'<option'+(v===selected?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';}
function submit(label){return '<button class="btn primary" type="submit">'+label+'</button>';}
function form(html,handler){body.innerHTML='<form id="activeForm">'+html+'</form>';$('activeForm').onsubmit=ev=>{ev.preventDefault();handler(new FormData(ev.target),ev.target);};}
function finish(t){if(save()){dialog.close();message(t);render();}}
function costFields(type,settings={}){return fields[type].map(([name,label,def])=>input(label,name,settings[name]??def,'number','min="'+(name==='quantity'?1:0)+'" step="'+(['courts','quantity','used','team'].includes(name)?'1':'.01')+'" required')).join('');}
function create(existing){
 const e=existing||{type:category||'Badminton',settings:{},repeat:'Weekly',open:true,capacity:12,date:today(),time:'19:30',fee:0};
 open(existing?'Edit event':'Create event','');
 form(input('Event name','name',e.name||'','text','required maxlength="100"')+'<div class="fields">'+choice('Activity','type',Object.keys(icons),e.type)+choice('Repeat','repeat',['One-off','Weekly','Fortnightly','Monthly'],e.repeat)+input('First session','date',e.date||today(),'date','required')+input('Time','time',e.time||'','time')+input('Venue','venueName',e.venue||'')+input('Capacity','capacity',e.capacity,'number','min="1" required')+input('Estimated next session fee (AUD)','fee',e.fee/100,'number','min="0" step=".01" required')+choice('Joining','open',['Open','Closed'],e.open?'Open':'Closed')+'</div><h3>Activity settings</h3><div id="typeFields" class="fields">'+costFields(e.type,e.settings)+'</div>'+submit(existing?'Save changes':'Create event'),f=>{
 const v=Object.fromEntries(f),settings={};fields[v.type].forEach(([name])=>settings[name]=Number(v[name]));if(!v.name.trim())return;
 const attrs={name:v.name.trim(),type:v.type,repeat:v.repeat,date:v.date,time:v.time,venue:v.venueName,capacity:Number(v.capacity),fee:cents(v.fee),open:v.open==='Open',settings};
 if(existing)Object.assign(existing,attrs);else{selected=v.type.slice(0,3).toUpperCase()+'-'+uid().slice(0,8).toUpperCase();events.push({...attrs,id:selected,members:[],payments:[],sessions:[],rsvp:{}});}
 category='';filter='Dashboard';finish('Event saved on this device.');
 });
 $('activeForm').querySelector('[name=type]').onchange=ev=>{$('typeFields').innerHTML=costFields(ev.target.value);};
}
function join(code=''){
 open('Join with code','');
 form('<p class="muted">Local prototype: only events saved in this browser can be joined.</p>'+input('Invitation code','code',code,'text','required')+input('Member name','name','','text','required maxlength="80"')+submit('Join event'),f=>{
 const e=events.find(x=>x.id===f.get('code').trim().toUpperCase());if(!e||!e.open){message('Event not found on this device or joining is closed.');dialog.close();return;}
 const name=f.get('name').trim();if(!name)return;if(!e.members.some(m=>m.name.toLowerCase()===name.toLowerCase()))e.members.push({id:uid(),name});selected=e.id;finish('Member joined this local event.');
 });
}
function memberOptions(e){return e.members.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');}
function members(){const e=current();if(!e)return;open('Event members','');form((e.members.length?table(['Name','Balance'],e.members.map(m=>[esc(m.name),money(balance(e,m.id))])):'<p>No members yet.</p>')+input('Add member','name','','text','required maxlength="80"')+submit('Add member'),f=>{const name=f.get('name').trim();if(!name||e.members.some(m=>m.name.toLowerCase()===name.toLowerCase()))return;e.members.push({id:uid(),name});finish('Member added.');});}
function rsvp(){const e=current();if(!e?.members.length||!next(e)){message('Add members and schedule a session first.');return;}const date=next(e);open('RSVP · '+fmt(date),'');form('<label>Member<select name="member">'+memberOptions(e)+'</select></label>'+choice('Response','response',['Yes','Maybe','No'],'Yes')+submit('Save RSVP'),f=>{if(!e.rsvp[date])e.rsvp[date]={};e.rsvp[date][f.get('member')]=f.get('response');finish('RSVP saved.');});}
function session(){const e=current();if(!e?.members.length){message('Add members first.');return;}open('Record actual attendance and costs','');form('<p class="muted">Charges are based on actual attendees, not RSVPs.</p><div class="fields">'+input('Session date','date',next(e)||today(),'date','required')+choice('Session type','kind',['Scheduled','Extra'],'Scheduled')+costFields(e.type,e.settings)+'</div><h3>Actual attendees</h3><div class="checklist">'+e.members.map(m=>'<label><input type="checkbox" name="attendee" value="'+esc(m.id)+'">'+esc(m.name)+'</label>').join('')+'</div>'+submit('Confirm costs and charge attendees'),f=>{const v=Object.fromEntries(f),attendees=f.getAll('attendee');if(!attendees.length){message('Choose at least one attendee.');return;}if(e.sessions.some(s=>s.date===v.date&&s.extra===(v.kind==='Extra'))){message('This session is already recorded.');return;}const costs={};fields[e.type].forEach(([n])=>costs[n]=Number(v[n]));let total=cents(costs.venue)+cents(costs.food)+cents(costs.equipment);if(e.type==='Badminton')total+=Math.round(cents(costs.tube)*costs.used/Math.max(1,costs.quantity));const base=Math.floor(total/attendees.length),rem=total%attendees.length,charges={};attendees.forEach((id,i)=>charges[id]=base+(i<rem?1:0));if(!confirm('Record '+money(total)+' in costs for '+attendees.length+' attendees?'))return;e.sessions.push({date:v.date,extra:v.kind==='Extra',costs,total,attendees,charges});finish('Session recorded.');});}
function payment(){const e=current();if(!e?.members.length){message('Add members first.');return;}open('Submit test payment','');form('<p class="muted">Use test receipts only. Receipt previews are temporary and disappear on reload. This is not secure receipt storage.</p><label>Member<select name="member">'+memberOptions(e)+'</select></label>'+input('Amount (AUD)','amount','','number','min=".01" step=".01" required')+input('Payment date','date',today(),'date','required')+input('Payment reference','reference','','text','maxlength="100"')+'<label>Test receipt image<input name="receipt" type="file" accept="image/png,image/jpeg,image/webp" required></label>'+submit('Submit for approval'),f=>{const file=f.get('receipt');if(!file||file.size>2097152||!['image/png','image/jpeg','image/webp'].includes(file.type)){message('Use a PNG, JPEG or WebP test receipt under 2 MB.');return;}const id=uid();receipts.set(id,URL.createObjectURL(file));e.payments.push({id,member:f.get('member'),amount:cents(f.get('amount')),date:f.get('date'),reference:f.get('reference'),receiptName:file.name,status:'Pending'});finish('Test payment submitted; excluded from balance until approval.');});}
function payments(){const e=current();if(e)open('Payment history',e.payments.length?table(['Member','Amount','Date','Status'],e.payments.map(p=>[esc(e.members.find(m=>m.id===p.member)?.name),money(p.amount),esc(p.date),esc(p.status)])):'<p>No payments yet.</p>');}
function history(){const e=current();if(e)open('Session history',e.sessions.length?table(['Date','Type','Attendees','Cost'],e.sessions.map(s=>[esc(s.date),s.extra?'Extra':'Scheduled',s.attendees.length,money(s.total)])):'<p>No sessions yet.</p>');}
function report(){const e=current();if(!e)return;const csv=[['Member','Balance AUD'],...e.members.map(m=>[m.name,(balance(e,m.id)/100).toFixed(2)])].map(r=>r.map(v=>'"'+String(v).replace(/^[=+@]/,x=>"'"+x).replace(/"/g,'""')+'"').join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='eventmate-balances.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function copy(value){try{await navigator.clipboard.writeText(value);message('Copied. Invitation currently works only in this browser.');}catch{open('Copy invitation','<input readonly value="'+esc(value)+'">');}}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;const d=b.dataset,e=current();
 if(d.select){selected=d.select;save();render();if(dialog.open)dialog.close();return;}
 if(d.type){category=category===d.type?'':d.type;filter='Dashboard';const found=events.find(x=>x.type===category);if(found)selected=found.id;save();render();return;}
 if(d.filter){filter=d.filter;category='';render();if(filter==='Members')members();if(filter==='Payments')payments();if(filter==='Admin Approvals')$('approvalPanel').scrollIntoView({block:'nearest'});if(filter==='Calendar')open('Upcoming events',eventList(events.filter(x=>next(x))));return;}
 if(d.proof&&e){const p=e.payments.find(x=>x.id===d.proof),url=receipts.get(d.proof);open('Test receipt',url?'<img style="max-width:100%" alt="Test receipt" src="'+esc(url)+'">':'<p>Receipt preview expired. File name: '+esc(p?.receiptName)+'</p>');return;}
 if((d.approve||d.reject)&&e){const p=e.payments.find(x=>x.id===(d.approve||d.reject));if(!p||p.status!=='Pending')return;if(d.approve&&!confirm('Confirm you have verified this test payment. This is not automatic bank verification.'))return;p.status=d.approve?'Approved':'Rejected';save();render();return;}
 switch(d.action){case'create':create();break;case'join':join();break;case'edit':if(e)create(e);break;case'copy':if(e)copy($('inviteLink').value);break;case'code':if(e)copy(e.id);break;case'rsvp':rsvp();break;case'members':members();break;case'session':session();break;case'payment':payment();break;case'payments':payments();break;case'history':history();break;case'report':report();break;case'close':dialog.close();break;}
});
$('search').addEventListener('input',ev=>{query=ev.target.value.trim().toLowerCase();render();});
render();const code=new URLSearchParams(location.search).get('join');if(code)join(code);
})();