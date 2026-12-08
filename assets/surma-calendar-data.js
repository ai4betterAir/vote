import {dateKey} from './surma-dashboard-data.js';
const ordinal=s=>Date.parse(s+'T00:00:00Z')/86400000;
const valid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(ordinal(s))&&new Date(s+'T12:00:00').getDate()===Number(s.slice(8));
export function calendarEntries(tasks,meetings,events,date,completed=false){
 const key=dateKey(date),out=[];
 for(const t of tasks){if(t?.task===true&&t.date===key&&(completed||!t.done))out.push({kind:'Task',title:String(t.title||t.text||'Untitled task'),time:t.time||'',done:!!t.done,url:'components/my-to-do/'});}
 function matches(m,clamp){if(!valid(m.date)||key<m.date||(m.until&&key>m.until))return false;const delta=ordinal(key)-ordinal(m.date);switch(m.repeat){case'Daily':return delta>=0;case'Weekly':return delta%7===0;case'Fortnightly':return delta%14===0;case'Monthly':return date.getDate()===(clamp?Math.min(Number(m.date.slice(8)),new Date(date.getFullYear(),date.getMonth()+1,0).getDate()):Number(m.date.slice(8)));default:return delta===0;}}
 for(const m of meetings){if(m&&matches(m,false))out.push({kind:'Meeting',title:String(m.title||'Meeting'),time:m.time||'',url:'components/meetings/'});}
 for(const e of events){if(e&&matches(e,true))out.push({kind:'Event',title:String(e.name||'Event'),time:e.time||'',url:'components/event-management/'});}
 return out.sort((a,b)=>String(a.time||'00:00').localeCompare(String(b.time||'00:00')));
}
export function monthDays(date,monday=true){const first=new Date(date.getFullYear(),date.getMonth(),1,12),offset=(first.getDay()+(monday?6:0))%7;first.setDate(1-offset);return Array.from({length:42},(_,i)=>{const d=new Date(first);d.setDate(first.getDate()+i);return d;});}
