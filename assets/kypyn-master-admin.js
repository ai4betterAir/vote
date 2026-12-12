import {getAuthClient,isVerifiedMember} from './kypyn-auth-client.js';
const $=id=>document.getElementById(id);
const gate=$('gate'),panel=$('adminContent'),status=$('operationStatus');
const PAGE=50;
let db,userId=null,generation=0,workPage=0,memberPage=0,selected=null,workspaces=[],busy=false,hasMoreWork=false,hasMoreMembers=false;
function fail(message){generation++;userId=null;selected=null;workspaces=[];busy=false;panel.hidden=true;gate.hidden=false;$('gateStatus').textContent=message;$('adminIdentity').textContent='';$('workspaceSelect').replaceChildren();$('members').replaceChildren();$('memberSummary').textContent='';$('pageLabel').textContent='';status.textContent='';clearDirectory();for(const form of panel.querySelectorAll('form'))form.reset();}
function active(g,id){return g===generation&&id===userId&&!!id;}
function controls(){for(const el of panel.querySelectorAll('button,input,select'))el.disabled=busy;syncExport();
 for(const id of ['renameForm','assignForm'])for(const el of $(id).querySelectorAll('button,input,select'))el.disabled=busy||!selected;
 $('previous').disabled=busy||workPage===0;$('nextPage').disabled=busy||!hasMoreWork;
 $('previousMembers').disabled=busy||!selected||memberPage===0;$('nextMembers').disabled=busy||!selected||!hasMoreMembers;}
function ok(response){if(response.error)throw Error('Request rejected');return response.data;}
async function checkMaster(expected){
 const u=ok(await db.auth.getUser())?.user;
 if(!isVerifiedMember(u)||(expected&&u.id!==expected))throw Error('Account unavailable');
 const role=ok(await db.from('kypyn_platform_admins').select('user_id').eq('user_id',u.id).maybeSingle());
 if(role?.user_id!==u.id)throw Error('Access denied');
 return u;
}
async function loadMembers(g,id){
 const w=selected;$('members').replaceChildren();$('memberSummary').textContent='';
 hasMoreMembers=false;if(!w){controls();return;}
 const rows=ok(await db.from('kypyn_workspace_memberships').select('user_id,role').eq('workspace_id',w).order('user_id').range(memberPage*PAGE,memberPage*PAGE+PAGE));
 if(!active(g,id)||selected!==w)return;
 hasMoreMembers=rows.length>PAGE;
 $('memberSummary').textContent=rows.length?'Page '+(memberPage+1)+' · Up to '+PAGE+' memberships':'No memberships on this page.';
 for(const row of rows.slice(0,PAGE)){
  const li=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('small');
  label.textContent=row.role==='workspace_admin'?'Workspace Admin':'Member';detail.textContent=row.user_id;li.append(label,detail);
  const change=document.createElement('button');change.type='button';change.textContent=row.role==='workspace_admin'?'Change to Member':'Make Workspace Admin';
  change.onclick=()=>{const role=row.role==='workspace_admin'?'member':'workspace_admin';if(confirm('Change this membership to '+(role==='member'?'Member':'Workspace Admin')+'?'))operate('Membership updated.',()=>db.from('kypyn_workspace_memberships').update({role}).eq('workspace_id',w).eq('user_id',row.user_id).select('user_id').single());};
  const remove=document.createElement('button');remove.type='button';remove.className='admin-danger';remove.textContent='Remove membership';
  remove.onclick=()=>{if(confirm('Remove this user from the selected workspace? Their account and other workspaces will remain.'))operate('Membership removed.',()=>db.from('kypyn_workspace_memberships').delete().eq('workspace_id',w).eq('user_id',row.user_id).select('user_id').single());};
  li.append(change,remove);$('members').append(li);
 }
 controls();
}
async function loadWorkspaces(g,id){
 const rows=ok(await db.from('kypyn_workspaces').select('id,name').order('name').order('id').range(workPage*PAGE,workPage*PAGE+PAGE));
 if(!active(g,id))return;
 hasMoreWork=rows.length>PAGE;workspaces=rows.slice(0,PAGE);const select=$('workspaceSelect');select.replaceChildren();
 for(const row of workspaces){const opt=document.createElement('option');opt.value=row.id;opt.textContent=row.name;select.append(opt);}
 const prior=selected;selected=workspaces.some(w=>w.id===selected)?selected:workspaces[0]?.id||null;
 if(prior!==selected)memberPage=0;
 if(selected)select.value=selected;
 $('renameName').value=workspaces.find(w=>w.id===selected)?.name||'';
 $('pageLabel').textContent=workspaces.length?'Workspace page '+(workPage+1):'No workspaces on this page.';
 await loadMembers(g,id);
}
async function verify(){
 fail('Checking your account and permissions…');
 const g=generation;
 try{if(!db)db=await getAuthClient();if(!db)throw Error('Access denied');
 const u=await checkMaster();if(g!==generation)return;
 userId=u.id;workPage=0;memberPage=0;busy=true;$('adminIdentity').textContent='Verified Master Admin · '+(u.email||'Kypyn account');
 await loadWorkspaces(g,u.id);if(!active(g,u.id))return;
 busy=false;controls();gate.hidden=true;panel.hidden=false;
 }catch{if(g===generation)fail('Master Admin access is required. Sign in with an authorised account or retry verification.');}
}
async function operate(message,action){
 if(busy||!userId)return;const g=generation,id=userId;busy=true;controls();status.textContent='Checking permission…';
 let written=false;
 try{
 await checkMaster(id);if(!active(g,id))return;
 ok(await action());written=true;if(!active(g,id))return;
 await loadWorkspaces(g,id);if(active(g,id))status.textContent=message;
 }catch{
 if(active(g,id)){
 try{await checkMaster(id);if(active(g,id))status.textContent=written?'Change saved, but refresh failed. Use Refresh access.':'Change not confirmed. Check the user UUID, duplicate membership, permissions and connection.';}
 catch{if(active(g,id))fail('Administrative access could not be verified.');}
 }
 }finally{if(active(g,id)){busy=false;controls();}}
}
async function browse(action){
 if(busy||!userId)return;const g=generation,id=userId;busy=true;controls();
 try{await checkMaster(id);if(!active(g,id))return;await action(g,id);}
 catch{if(active(g,id))fail('Administrative access or workspace lookup could not be verified.');}
 finally{if(active(g,id)){busy=false;controls();}}
}
$('createForm').onsubmit=e=>{e.preventDefault();const name=$('newName').value.trim();if(!name)return;operate('Workspace created.',()=>db.from('kypyn_workspaces').insert({name}).select('id').single());};
$('renameForm').onsubmit=e=>{e.preventDefault();const w=selected,name=$('renameName').value.trim();if(w&&name)operate('Workspace renamed.',()=>db.from('kypyn_workspaces').update({name}).eq('id',w).select('id').single());};
$('assignForm').onsubmit=e=>{e.preventDefault();const w=selected,user_id=$('memberId').value.trim(),role=$('memberRole').value;if(w&&user_id&&['member','workspace_admin'].includes(role))operate('Membership added.',()=>db.from('kypyn_workspace_memberships').insert({workspace_id:w,user_id,role}).select('user_id').single());};
$('workspaceSelect').onchange=()=>{selected=$('workspaceSelect').value;memberPage=0;$('renameName').value=workspaces.find(w=>w.id===selected)?.name||'';browse(loadMembers);};
$('previous').onclick=()=>{if(workPage>0)browse(async(g,id)=>{workPage--;await loadWorkspaces(g,id)});};
$('nextPage').onclick=()=>{if(hasMoreWork)browse(async(g,id)=>{workPage++;await loadWorkspaces(g,id)});};
$('previousMembers').onclick=()=>{if(memberPage>0)browse(async(g,id)=>{memberPage--;await loadMembers(g,id)});};
$('nextMembers').onclick=()=>{if(hasMoreMembers)browse(async(g,id)=>{memberPage++;await loadMembers(g,id)});};

// Directory and audit data are intentionally kept only in the current document.
function clearActivity(){for(const id of ['activityMetrics','activityComponents','activityViewports','activityTrend'])$(id)?.replaceChildren();if($('activityStatus'))$('activityStatus').textContent='';}
function clearAnalytics(){clearActivity();
 if($('analyticsMetrics'))$('analyticsMetrics').replaceChildren();
 if($('analyticsTrend'))$('analyticsTrend').replaceChildren();
 if($('analyticsStatus'))$('analyticsStatus').textContent='';
}
function clearDirectory(){clearRecovery();clearSystemHealth();clearRangeReport();clearAnalytics();
 if($('accountResults'))$('accountResults').replaceChildren();
 if($('accountSearchStatus'))$('accountSearchStatus').textContent='';
 if($('auditResults'))$('auditResults').replaceChildren();
 if($('auditStatus'))$('auditStatus').textContent='';
}
if($('accountSearchForm'))$('accountSearchForm').onsubmit=e=>{
 e.preventDefault();const lookup=$('accountLookup').value.trim();if(!lookup)return;
 $('accountResults').replaceChildren();$('accountSearchStatus').textContent='Checking account…';
 browse(async(g,id)=>{
  const rows=ok(await db.rpc('kypyn_admin_find_account',{p_lookup:lookup}));
  if(!active(g,id))return;
  if(!Array.isArray(rows))throw Error('Invalid result');
  $('accountSearchStatus').textContent=rows.length?rows.length+' matching account(s)':'No matching account.';
  for(const account of rows){
   const li=document.createElement('li'),name=document.createElement('strong'),detail=document.createElement('small');
   name.textContent=account.email||'Account without email';detail.textContent=account.user_id+' · '+(account.verified?'Email verified':'Not verified');li.append(name,detail);
   if(account.verified){const button=document.createElement('button');button.type='button';button.textContent='Use for membership';button.onclick=()=>{if(active(g,id)&&!busy){$('memberId').value=account.user_id;if(selected)$('memberId').focus();else $('workspaceSelect').focus();}};li.append(button);}
   $('accountResults').append(li);
  }
 });
};
const auditLabels={'kypyn_workspaces:insert':'Workspace created','kypyn_workspaces:update':'Workspace updated','kypyn_workspaces:delete':'Workspace removed','kypyn_workspace_memberships:insert':'Membership added','kypyn_workspace_memberships:update':'Membership changed','kypyn_workspace_memberships:delete':'Membership removed','kypyn_platform_admins:insert':'Master Admin granted','kypyn_platform_admins:update':'Master Admin updated','kypyn_platform_admins:delete':'Master Admin removed','system_incident:report':'System incident reported','system_incident:resolve':'System incident resolved','activity:purge_expired':'Expired activity cleanup','recovery:backup:passed':'Backup check passed (attested)','recovery:backup:failed':'Backup check failed (attested)','recovery:restore_drill:passed':'Restore drill passed (attested)','recovery:restore_drill:failed':'Restore drill failed (attested)'};
if($('loadAudit'))$('loadAudit').onclick=()=>{
 $('auditResults').replaceChildren();$('auditStatus').textContent='Checking audit history…';
 browse(async(g,id)=>{
  const rows=ok(await db.from('kypyn_admin_audit').select('id,occurred_at,actor_user_id,action,workspace_id,target_user_id,previous_role,new_role').order('id',{ascending:false}).range(0,49));
  if(!active(g,id))return;
  if(!Array.isArray(rows))throw Error('Invalid audit response');
  $('auditStatus').textContent=rows.length?'Latest '+rows.length+' recorded changes.':'No recorded changes yet.';
  for(const row of rows){
   const li=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('small'),refs=document.createElement('small');
   label.textContent=auditLabels[row.action]||row.action;
   detail.textContent=new Date(row.occurred_at).toLocaleString('en-AU')+' · Actor: '+(row.actor_user_id||'Trusted backend');
   refs.textContent=[row.workspace_id?'Workspace: '+row.workspace_id:'',row.target_user_id?'Target: '+row.target_user_id:'',row.previous_role||row.new_role?(row.previous_role||'None')+' → '+(row.new_role||'None'):''].filter(Boolean).join(' · ');
   li.append(label,detail,refs);$('auditResults').append(li);
  }
 });
};


const metricLabels=[['registered_accounts','Registered accounts'],['verified_accounts','Verified accounts'],['signed_in_24h','Signed in · last 24 hours'],['signed_in_7d','Signed in · last 7 days'],['signed_in_30d','Signed in · last 30 days'],['workspaces','Registered workspaces'],['memberships','Memberships'],['unique_workspace_members','Unique workspace members'],['workspace_admins','Workspace administrators'],['master_admins','Master administrators']];
if($('analyticsForm'))$('analyticsForm').onsubmit=e=>{
 e.preventDefault();const period=$('analyticsPeriod').value;
 clearAnalytics();$('analyticsStatus').textContent='Checking analytics access…';
 browse(async(g,id)=>{
 const m=ok(await db.rpc('kypyn_admin_metrics',{p_period:period}));
 if(!active(g,id))return;
 if(!m||m.period!==period||!Array.isArray(m.registration_trend)||metricLabels.some(([k])=>!Number.isSafeInteger(m[k])||m[k]<0))throw Error('Invalid analytics');
 for(const [key,label] of metricLabels){
 const item=document.createElement('div'),name=document.createElement('span'),value=document.createElement('strong');
 item.className='analytics-metric';name.textContent=label;value.textContent=m[key].toLocaleString('en-AU');item.append(name,value);$('analyticsMetrics').append(item);
 }
 const rows=m.registration_trend;
 const max=Math.max(1,...rows.map(r=>Number(r.count)||0));
 for(const row of rows){
 const li=document.createElement('li'),date=document.createElement('span'),meter=document.createElement('meter'),count=document.createElement('strong');
 date.textContent=row.start;meter.min=0;meter.max=max;meter.value=row.count;meter.setAttribute('aria-label','Registrations for period starting '+row.start);count.textContent=String(row.count);
 li.append(date,meter,count);$('analyticsTrend').append(li);
 }
 $('analyticsStatus').textContent='Updated '+new Date(m.as_of).toLocaleString('en-AU',{timeZone:'Australia/Sydney'})+' · Sydney time · Current period is incomplete.';
 });
};

if($('activityReportForm'))$('activityReportForm').onsubmit=e=>{
 e.preventDefault();const period=$('activityPeriod').value;clearActivity();$('activityStatus').textContent='Checking report access…';
 browse(async(g,id)=>{
 const m=ok(await db.rpc('kypyn_activity_report',{p_period:period}));if(!active(g,id))return;
 if(!m||m.period!==period||!['participants','user_days','component_days'].every(k=>Number.isSafeInteger(m[k])&&m[k]>=0)||!['components','viewports','trend'].every(k=>Array.isArray(m[k])))throw Error('Invalid activity report');
 for(const [k,label] of [['participants','Participating accounts'],['user_days','Account-days'],['component_days','Component-days']]){
 const item=document.createElement('div'),n=document.createElement('span'),v=document.createElement('strong');item.className='analytics-metric';n.textContent=label;v.textContent=String(m[k]);item.append(n,v);$('activityMetrics').append(item);}
 for(const [id,rows,key] of [['activityComponents',m.components,'label'],['activityViewports',m.viewports,'label'],['activityTrend',m.trend,'start']]){
 const max=Math.max(1,...rows.map(r=>r.count));for(const row of rows){const li=document.createElement('li'),label=document.createElement('span'),bar=document.createElement('meter'),count=document.createElement('strong');label.textContent=row[key];bar.min=0;bar.max=max;bar.value=row.count;bar.setAttribute('aria-label',row[key]);count.textContent=String(row.count);li.append(label,bar,count);$(id).append(li);}}
 $('activityStatus').textContent='Sydney dates '+m.start+' to '+m.end+' · opt-in accounts only; current period incomplete. No guest or raw page-hit counts.';
 });
};

let rangeReport=null;
function clearRangeReport(){rangeReport=null;for(const id of ['rangeMetrics','rangeCountries','rangeTrend','rangeComponents','rangeViewports'])$(id)?.replaceChildren();if($('rangeStatus'))$('rangeStatus').textContent='';if($('exportRange'))$('exportRange').disabled=true;}
function syncExport(){if($('exportRange'))$('exportRange').disabled=busy||!userId||!rangeReport;}
function rangeCountry(code){if(code==='Unknown')return code;try{return new Intl.DisplayNames(['en-AU'],{type:'region',fallback:'none'}).of(code)||code;}catch{return code;}}
function rangeRow(list,parts){const li=document.createElement('li');li.textContent=parts.join(' · ');$(list).append(li);}
function csvCell(value){let s=value===null||value===undefined?'':String(value);if(/^[\s]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
if($('rangeReportForm')){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const parts=Object.fromEntries(today.map(p=>[p.type,p.value]));const end=parts.year+'-'+parts.month+'-'+parts.day;
 const startDate=new Date(end+'T00:00:00Z');startDate.setUTCDate(startDate.getUTCDate()-29);
 $('rangeStart').value=startDate.toISOString().slice(0,10);$('rangeEnd').value=end;$('rangeStart').max=end;$('rangeEnd').max=end;
 for(const id of ['rangeStart','rangeEnd'])$(id).addEventListener('input',clearRangeReport);
 $('rangeReportForm').onsubmit=e=>{
 e.preventDefault();if(busy||!userId)return;const start=$('rangeStart').value,end=$('rangeEnd').value;
 clearRangeReport();const span=(Date.parse(end)-Date.parse(start))/86400000;
 if(!Number.isFinite(span)||span<0||span>365||end>$('rangeEnd').max){$('rangeStatus').textContent='Select a valid range of up to 366 days, ending today or earlier.';return;}
 $('rangeStatus').textContent='Loading aggregate report…';
 browse(async(g,id)=>{
 const m=ok(await db.rpc('kypyn_admin_range_report',{p_start:start,p_end:end}));if(!active(g,id))return;
 if(!m||m.start!==start||m.end!==end||!['countries','trend','components','viewports'].every(k=>Array.isArray(m[k])))throw Error('Invalid report');
 for(const [k,label] of [['registered','Registrations'],['verified','Currently verified'],['participants','Opted-in participants'],['user_days','Account-days']]){
 const item=document.createElement('div'),n=document.createElement('span'),v=document.createElement('strong');item.className='analytics-metric';n.textContent=label;v.textContent=m[k]===null?'N/A':String(m[k]);item.append(n,v);$('rangeMetrics').append(item);}
 for(const row of m.countries)rangeRow('rangeCountries',[rangeCountry(row.code),row.registered+' registered',row.verified+' verified']);
 for(const row of m.trend)rangeRow('rangeTrend',[row.date,row.registrations+' registrations',row.participants===null?'Activity unavailable':row.participants+' participants']);
 for(const [list,rows] of [['rangeComponents',m.components],['rangeViewports',m.viewports]])for(const row of rows)rangeRow(list,[row.label,row.count+' account-days']);
 $('rangeStatus').textContent='Sydney dates '+m.start+' to '+m.end+'. '+(m.activity_start?'Activity coverage: '+m.activity_start+' to '+m.activity_end+'.':'Activity unavailable for this range.')+' Country is self-reported, not visitor location.';
 rangeReport=m;
 });
 };
 $('exportRange').onclick=()=>{
 if(!rangeReport||busy||!userId)return;
 browse(async(g,id)=>{
 const m=rangeReport;if(!active(g,id)||!m)return;
 const rows=[['section','label','registered','verified','participants','account_days','notes'],['summary','Selected range',m.registered,m.verified,m.participants,m.user_days,m.start+' to '+m.end+' Australia/Sydney'],['coverage','Activity coverage','','','','',m.activity_start?m.activity_start+' to '+m.activity_end:'Not available']];
 for(const row of m.countries)rows.push(['country',row.code,row.registered,row.verified,'','','Self-reported account country']);
 for(const row of m.trend)rows.push(['daily',row.date,row.registrations,'',row.participants,'',row.participants===null?'Activity unavailable':'Opted-in only']);
 for(const [group,items] of [['component',m.components],['viewport',m.viewports]])for(const row of items)rows.push([group,row.label,'','','',row.count,'Opted-in only']);
 const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kypyn-report-'+m.start+'_'+m.end+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 };
}


function clearSystemHealth(){for(const id of ['healthMetrics','incidentList'])$(id)?.replaceChildren();if($('healthStatus'))$('healthStatus').textContent='';}
async function renderHealth(g,id){
 const started=performance.now(),m=ok(await db.rpc('kypyn_system_health'));const elapsed=Math.round(performance.now()-started);
 if(!active(g,id))return;
 if(!m||m.database_reachable!==true||!Array.isArray(m.incidents)||!['rls_protected_tables','rls_expected_tables','expired_activity_rows','open_incidents'].every(k=>Number.isSafeInteger(m[k])&&m[k]>=0))throw Error('Invalid health response');
 $('healthMetrics').replaceChildren();$('incidentList').replaceChildren();
 for(const [label,value] of [['Database response','Reachable'],['Round-trip time',elapsed+' ms'],['RLS enabled',m.rls_protected_tables+' / '+m.rls_expected_tables],['Open reported incidents',m.open_incidents],['Expired activity rows',m.expired_activity_rows]]){
 const item=document.createElement('div'),n=document.createElement('span'),v=document.createElement('strong');item.className='analytics-metric';n.textContent=label;v.textContent=String(value);item.append(n,v);$('healthMetrics').append(item);}
 for(const row of m.incidents){const li=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('small');label.textContent=row.category+' · '+(row.resolved_at?'Resolved':'Open');detail.textContent=new Date(row.reported_at).toLocaleString('en-AU',{timeZone:'Australia/Sydney'});li.append(label,detail);if(!row.resolved_at){const button=document.createElement('button');button.type='button';button.textContent='Mark resolved';button.onclick=()=>{if(confirm('Mark this reported incident as resolved?'))maintain('resolve',null,row.id);};li.append(button);}$('incidentList').append(li);}
 if(!m.incidents.length){const li=document.createElement('li');li.textContent='No reported incidents.';$('incidentList').append(li);}
 $('healthStatus').textContent='Checked '+new Date(m.checked_at).toLocaleString('en-AU',{timeZone:'Australia/Sydney'})+' Sydney time. This is a point-in-time check, not an uptime guarantee.';
}
function maintain(action,category=null,incident=null){if(busy||!userId)return;browse(async(g,id)=>{
 const r=ok(await db.rpc('kypyn_system_maintenance',{p_action:action,p_category:category,p_incident:incident}));if(!active(g,id))return;
 if(!r)throw Error('Maintenance not confirmed');
 await renderHealth(g,id);if(!active(g,id))return;
 $('healthStatus').textContent=(action==='purge_expired_activity'?'Expired rows removed: '+r.deleted:action==='report'?'Incident recorded.':'Incident marked resolved.')+' · Audit recorded.';
 });}
if($('refreshHealth'))$('refreshHealth').onclick=()=>{clearSystemHealth();$('healthStatus').textContent='Checking database…';browse(renderHealth);};
if($('incidentForm'))$('incidentForm').onsubmit=e=>{e.preventDefault();maintain('report',$('incidentCategory').value);};
if($('purgeExpired'))$('purgeExpired').onclick=()=>{if(confirm('Remove only optional activity records older than the 90-day reporting window?'))maintain('purge_expired_activity');};


function clearRecovery(){for(const id of ['recoveryRecords','recoveryMetrics'])$(id)?.replaceChildren();if($('recoveryStatus'))$('recoveryStatus').textContent='';}
async function renderRecovery(g,id){
 const m=ok(await db.rpc('kypyn_recovery_status'));if(!active(g,id))return;
 if(!m||m.provider_backup_status!=='unverified'||!Array.isArray(m.records))throw Error('Invalid recovery response');
 $('recoveryMetrics').replaceChildren();$('recoveryRecords').replaceChildren();
 for(const [label,value] of [['Provider backup inventory','Not verified'],['Activity retention window',m.analytics_retention_days+' days'],['Recorded checks',m.records.length]]){
 const item=document.createElement('div'),n=document.createElement('span'),v=document.createElement('strong');item.className='analytics-metric';n.textContent=label;v.textContent=String(value);item.append(n,v);$('recoveryMetrics').append(item);}
 for(const row of m.records){const li=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('small');label.textContent=(row.kind==='backup'?'Backup check':'Restore drill')+' · '+row.scope.replaceAll('_',' ')+' · '+row.outcome;detail.textContent='Performed '+row.performed_on+' · administrator attestation';li.append(label,detail);$('recoveryRecords').append(li);}
 if(!m.records.length){const li=document.createElement('li');li.textContent='No administrator checks recorded.';$('recoveryRecords').append(li);}
 $('recoveryStatus').textContent='Manual attestations only. No backup or restore is performed by this page.';
}
if($('refreshRecovery'))$('refreshRecovery').onclick=()=>{clearRecovery();$('recoveryStatus').textContent='Checking recovery register…';browse(renderRecovery);};
if($('recoveryForm'))$('recoveryForm').onsubmit=e=>{
 e.preventDefault();if(busy||!userId)return;const args={p_kind:$('recoveryKind').value,p_scope:$('recoveryScope').value,p_date:$('recoveryDate').value,p_outcome:$('recoveryOutcome').value};
 if(!args.p_date||!confirm('Record this completed external check or drill? This does not create a backup or restore data.'))return;
 browse(async(g,id)=>{const result=ok(await db.rpc('kypyn_record_recovery',args));if(!active(g,id))return;if(typeof result!=='string'||!result)throw Error('Record not confirmed');await renderRecovery(g,id);if(active(g,id))$('recoveryStatus').textContent='Administrator attestation recorded and audited. Provider backup inventory remains unverified.';});
};

$('retry').onclick=verify;$('refresh').onclick=verify;
try{
 if(new URLSearchParams(location.search).has('demo')){fail('Administrative tools are unavailable in demo mode.');}
 else{
 db=await getAuthClient();
 db.auth.onAuthStateChange((event,session)=>{
 if(!session){fail('Sign in with an authorised Master Admin account.');}
 else if(['SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)){fail('Rechecking administrative access…');setTimeout(verify,0);}
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)verify()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!busy)verify()});
 await verify();
 }
}catch{fail('Account verification unavailable. Please retry.');}
