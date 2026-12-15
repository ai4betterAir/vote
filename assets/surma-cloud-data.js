const s=v=>typeof v==='string'?v:'';
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(s(v))?v:'';
const time=v=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s(v))?v:'';
export function cleanDetails(kind,d={}){
 if(kind==='task')return {date:date(d.date),time:time(d.time),done:d.done===true,priority:['Low','Medium','High','Urgent'].includes(d.priority)?d.priority:'Medium'};
 if(kind==='meeting')return {date:date(d.date),time:time(d.time),duration:Math.min(1440,Math.max(1,Math.floor(Number(d.duration)||60))),repeat:['None','Daily','Weekly','Fortnightly','Monthly'].includes(d.repeat)?d.repeat:'None',until:date(d.until),provider:['Meet','Zoom','Teams','Other'].includes(d.provider)?d.provider:'Other'};
 return {};
}
export function validRecord(r){return ['note','task','document','meeting'].includes(r.kind)&&typeof r.title==='string'&&r.title.trim().length>0&&r.title.length<=200&&typeof r.body==='string'&&r.body.length<=200000;}
export function importCandidates(personal,documents,meetings){
 const out=[];let skipped=0;const seen=new Set();
 function add(kind,id,title,body,details){const r={kind,title:s(title).trim()||'Untitled '+kind,body:s(body),details:cleanDetails(kind,details),source_key:kind+':'+s(id)};
 if(!s(id)||r.source_key.length>250||seen.has(r.source_key)||!validRecord(r)){skipped++;return;}seen.add(r.source_key);out.push(r);}
 for(const x of personal){if(!x||typeof x!=='object'||x.pinboardDeletedAt){skipped++;continue;}if(x.task===true)add('task',x.id,x.title||x.text,x.details||'',x);else add('note',x.id,x.title||'Untitled note',x.text||'',{});}
 for(const x of documents){if(!x||typeof x!=='object'){skipped++;continue;}add('document',x.id,x.title,x.content,{});}
 for(const x of meetings){if(!x||typeof x!=='object'){skipped++;continue;}add('meeting',x.id,x.title,'',x);}
 return {out,skipped};
}
