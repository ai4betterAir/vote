import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
const context=await browser.newContext();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const master='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222';
 let id=member,listeners=[],work=[],members=[],incidents=[],recovery=[];
 const user=()=>id?{id,email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12',is_anonymous:false,user_metadata:{role:'master_admin'}}:null;
 window.setAdminAccount=value=>{id=value==='master'?master:value==='member'?member:null;listeners.forEach(fn=>fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:user()}:null))};
 window.masterFixture=master;window.memberFixture=member;
 return {rpc:async(name,args)=>name==='kypyn_recovery_status'?({data:id===master?{provider_backup_status:'unverified',analytics_retention_days:90,records:recovery}:null,error:id===master?null:{message:'denied'}}):name==='kypyn_record_recovery'?(()=>{if(id!==master)return {data:null,error:{message:'denied'}};recovery.push({id:'record-1',kind:args.p_kind,scope:args.p_scope,performed_on:args.p_date,outcome:args.p_outcome});return {data:'record-1',error:null};})():name==='kypyn_system_health'?({data:id===master?{checked_at:'2026-12-12T00:00:00Z',database_reachable:true,rls_protected_tables:8,rls_expected_tables:8,expired_activity_rows:0,open_incidents:incidents.filter(i=>!i.resolved_at).length,incidents}:null,error:id===master?null:{message:'denied'}}):name==='kypyn_system_maintenance'?(()=>{if(id!==master)return {data:null,error:{message:'denied'}};if(args.p_action==='report'){incidents.push({id:'incident-1',category:args.p_category,reported_at:'2026-12-12T00:00:00Z',resolved_at:null});return {data:{incident_id:'incident-1'},error:null};}if(args.p_action==='resolve'){incidents[0].resolved_at='2026-12-12T00:01:00Z';return {data:{resolved:true},error:null};}return {data:{deleted:0},error:null};})():name==='kypyn_admin_range_report'?({data:id===master?{start:args.p_start,end:args.p_end,registered:2,verified:2,participants:null,user_days:null,activity_start:null,activity_end:null,countries:[{code:'AU',registered:2,verified:2}],components:[],viewports:[],trend:[{date:args.p_start,registrations:2,participants:null}]}:null,error:id===master?null:{message:'denied'}}):name==='kypyn_admin_metrics'?({data:id===master?{period:args.p_period,as_of:'2026-12-12T00:00:00Z',registered_accounts:2,verified_accounts:2,signed_in_24h:1,signed_in_7d:2,signed_in_30d:2,workspaces:0,memberships:0,unique_workspace_members:0,workspace_admins:0,master_admins:1,registration_trend:[{start:'2026-12-01',count:2}]}:null,error:id===master?null:{message:'denied'}}):({data:id===master&&args.p_lookup==='synthetic-member@example.invalid'?[{user_id:member,email:'synthetic-member@example.invalid',verified:true}]:[],error:null}),auth:{getUser:async()=>({data:{user:user()},error:null}),onAuthStateChange:fn=>{listeners.push(fn);return {data:{subscription:{unsubscribe(){}}}}}},from(table){
 let filters={},mode='select',payload,first=0,last=100;
 const run=()=>{if(table==='kypyn_platform_admins')return {data:id===master?[{user_id:master}]:[],error:null};if(id!==master)return {data:null,error:{message:'denied'}};
 const rows=table==='kypyn_workspaces'?work:table==='kypyn_admin_audit'?[{id:1,occurred_at:'2026-12-12T00:00:00Z',actor_user_id:master,action:'kypyn_workspaces:insert'}]:members;
 const matches=r=>Object.entries(filters).every(([k,v])=>r[k]===v);
 if(mode==='insert'){const row=table==='kypyn_workspaces'?{id:'33333333-3333-4333-8333-333333333333',...payload}:{...payload};rows.push(row);return {data:[row],error:null};}
 if(mode==='update'){const selected=rows.filter(matches);selected.forEach(r=>Object.assign(r,payload));return {data:selected,error:null};}
 if(mode==='delete'){const selected=rows.filter(matches);for(const row of selected)rows.splice(rows.indexOf(row),1);return {data:selected,error:null};}
 return {data:rows.filter(matches).slice(first,last+1),error:null}};
 const one=()=>{const result=run();return Promise.resolve({...result,data:result.data?.[0]||null})};
 const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},range(a,b){first=a;last=b;return q},insert(p){mode='insert';payload=p;return q},update(p){mode='update';payload=p;return q},delete(){mode='delete';return q},single:one,maybeSingle:one,then(resolve,reject){return Promise.resolve(run()).then(resolve,reject)}};return q;
 }};
}
`}));
try{
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8080/master-admin.html');
 await page.getByText('Master Admin access is required.',{exact:false}).waitFor();
 assert.equal(await page.locator('#adminContent').isVisible(),false);
 await page.evaluate(()=>setAdminAccount('master'));
 await page.locator('#adminContent').waitFor();
 await page.getByRole('button',{name:'Check recovery register'}).click();
 await page.locator('#recoveryMetrics').getByText('Not verified',{exact:true}).waitFor();
 await page.locator('#recoveryKind').selectOption('restore_drill');await page.locator('#recoveryDate').fill('2026-12-01');await page.locator('#recoveryOutcome').selectOption('passed');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Record completed check'}).click();
 await page.locator('#recoveryRecords').getByText('Restore drill · database · passed',{exact:true}).waitFor();
 await page.locator('#recoveryMetrics').getByText('Not verified',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Check system health'}).click();
 await page.locator('#healthMetrics').getByText('Reachable',{exact:true}).waitFor();
 assert.equal(await page.locator('#healthMetrics .analytics-metric').count(),5);
 await page.locator('#healthMetrics').getByText('8 / 8',{exact:true}).waitFor();
 await page.locator('#incidentCategory').selectOption('mobile');
 await page.getByRole('button',{name:'Record incident'}).click();
 await page.locator('#incidentList').getByText('mobile · Open',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Mark resolved'}).click();
 await page.locator('#incidentList').getByText('mobile · Resolved',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Clean expired activity'}).click();
 await page.locator('#healthStatus').getByText('Expired rows removed: 0',{exact:false}).waitFor();
 await page.locator('#analyticsPeriod').selectOption('monthly');
 await page.getByRole('button',{name:'Load analytics'}).click();
 await page.locator('#analyticsMetrics').getByText('Registered accounts',{exact:true}).waitFor();
 assert.equal(await page.locator('#analyticsMetrics .analytics-metric').count(),10);
 assert.equal(await page.locator('#analyticsTrend li').count(),1);
 await page.locator('#rangeStart').fill('2026-12-01');await page.locator('#rangeEnd').fill('2026-12-02');
 await page.getByRole('button',{name:'Load date-range report'}).click();
 await page.locator('#rangeCountries').getByText('Australia · 2 registered · 2 verified',{exact:true}).waitFor();
 await page.locator('#rangeTrend').getByText('2026-12-01 · 2 registrations · Activity unavailable',{exact:true}).waitFor();
 const downloadPromise=page.waitForEvent('download');await page.locator('#exportRange').click();const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'kypyn-report-2026-12-01_2026-12-02.csv');
 const stream=await download.createReadStream();let csv='';for await(const chunk of stream)csv+=chunk.toString('utf8');
 assert.ok(csv.includes('"country","AU","2","2"'));assert.ok(csv.includes('Activity unavailable'));assert.ok(!csv.includes('synthetic@example.invalid'));
 await page.locator('#rangeEnd').fill('2026-12-01');assert.equal(await page.locator('#exportRange').isDisabled(),true);
 await page.locator('#newName').fill('Synthetic Workspace');
 await page.getByRole('button',{name:'Create workspace',exact:true}).click();
 await page.getByText('Workspace created.',{exact:true}).waitFor();
 await page.locator('#renameName').fill('Renamed Workspace');
 await page.getByRole('button',{name:'Rename selected workspace'}).click();
 await page.getByText('Workspace renamed.',{exact:true}).waitFor();
 await page.locator('#accountLookup').fill('synthetic-member@example.invalid');
 await page.getByRole('button',{name:'Find account',exact:true}).click();
 await page.getByRole('button',{name:'Use for membership'}).click();
 assert.equal(await page.locator('#memberId').inputValue(),await page.evaluate(()=>memberFixture));
 await page.getByRole('button',{name:'Add membership'}).click();
 await page.getByText('Membership added.',{exact:true}).waitFor();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Make Workspace Admin'}).click();
 await page.getByText('Membership updated.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Remove membership'}).click();
 await page.getByText('Membership removed.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Refresh audit log'}).click();
 await page.locator('#auditResults').getByText('Workspace created',{exact:true}).waitFor();
 await page.evaluate(()=>setAdminAccount('member'));
 await page.locator('#adminContent').waitFor({state:'hidden'});
 assert.equal(await page.locator('#members li').count(),0);
 assert.equal(await page.locator('#auditResults li').count(),0);
 assert.equal(await page.locator('#analyticsMetrics .analytics-metric').count(),0);
 assert.equal(await page.locator('#accountResults li').count(),0);
 assert.equal(await page.locator('#healthMetrics .analytics-metric').count(),0);
 assert.equal(await page.locator('#incidentList li').count(),0);
 assert.equal(await page.locator('#recoveryRecords li').count(),0);
 assert.equal(await page.locator('#rangeCountries li').count(),0);
 assert.equal(await page.locator('#exportRange').isDisabled(),true);
 await page.goto('http://127.0.0.1:8080/master-admin.html?demo=1');
 await page.getByText('Administrative tools are unavailable in demo mode.',{exact:true}).waitFor();
 assert.equal(await page.locator('#adminContent').isVisible(),false);
 console.log('PASS direct-link denial, verified admin, workspace CRUD without delete, membership management, account switch and demo isolation');
}finally{await context.close();await browser.close();}
