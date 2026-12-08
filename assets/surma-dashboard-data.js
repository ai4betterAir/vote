export const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const day=s=>Date.parse(s+'T00:00:00Z')/86400000;
export function occurrences(records,now=new Date(),days=7){
 const list=[],first=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
 for(let i=0;i<days;i++){const d=new Date(first);d.setDate(first.getDate()+i);const date=dateKey(d);
 for(const m of records){if(!m||typeof m.title!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.date)||!/^\d{2}:\d{2}$/.test(m.time))continue;const delta=day(date)-day(m.date);if(!Number.isFinite(delta)||delta<0||(m.until&&date>m.until))continue;
 const match=m.repeat==='Daily'||m.repeat==='Weekly'&&delta%7===0||m.repeat==='Fortnightly'&&delta%14===0||m.repeat==='Monthly'&&d.getDate()===Number(m.date.slice(8))||(!['Daily','Weekly','Fortnightly','Monthly'].includes(m.repeat)&&delta===0);
 const start=new Date(date+'T'+m.time);if(!match||!Number.isFinite(start.getTime())||start.getTime()+Math.max(0,Number(m.duration)||0)*60000<now.getTime())continue;
 list.push({title:m.title,date,time:m.time,provider:({Teams:'Microsoft Teams',Meet:'Google Meet',Zoom:'Zoom',Other:'Other'})[m.provider]||'Other',repeat:m.repeat});
 }}
 return list.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
}
export function summarize(items,meetings,now=new Date()){const today=dateKey(now),tasks=items.filter(t=>t&&t.task===true),open=tasks.filter(t=>!t.done),overdue=open.filter(t=>typeof t.date==='string'&&t.date&&t.date<today),due=open.filter(t=>t.date===today),upcoming=occurrences(meetings,now);return {open:open.length,overdue:overdue.length,due:due.length,upcoming,taskList:open.slice().sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||String(a.time||'99').localeCompare(String(b.time||'99'))).slice(0,8).map(t=>({title:String(t.title||t.text||'Untitled task'),date:String(t.date||''),time:String(t.time||''),priority:String(t.priority||'Medium')}))};}
