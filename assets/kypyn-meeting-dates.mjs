// Date-only recurrence; UTC arithmetic avoids daylight-saving day-length errors.
// Stored schedule times are floating local times, not provider event instants.
function dateValue(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'1900-01-01')return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?d:null;}
export function occursOn(details,day){
 const start=dateValue(details?.date),target=dateValue(day);if(!start||!target||target<start)return false;
 const repeat=details.repeat||'None',end=details.until?dateValue(details.until):null;
 if(repeat!=='None'&&details.until&&(!end||target>end))return false;
 const delta=(+target-+start)/86400000;
 switch(repeat){case 'Daily':return true;case 'Weekly':return delta%7===0;case 'Fortnightly':return delta%14===0;case 'Monthly':return target.getUTCDate()===start.getUTCDate();default:return delta===0;}
}
const escapeText=x=>String(x??'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');
const basic=d=>d.toISOString().replace(/[-:]/g,'').slice(0,15);
const timeOK=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const fold=line=>{const enc=new TextEncoder();let out=[],part='',size=0;for(const ch of line){const n=enc.encode(ch).length;if(size+n>75){out.push(part);part=' ';size=1;}part+=ch;size+=n;}out.push(part);return out.join('\r\n');};
export function meetingCalendar(records,day,now=new Date()){
 const d=dateValue(day);if(!d)throw Error('Invalid selected date');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kypyn//Private cloud schedule//EN','CALSCALE:GREGORIAN'];
 for(const r of records.filter(r=>occursOn(r.details,day))){const id=String(r.id||'');if(!/^[0-9a-f-]{36}$/i.test(id))continue;const t=r.details.time;
 lines.push('BEGIN:VEVENT','UID:'+id+'-'+day+'@kypyn.fyi','DTSTAMP:'+basic(now)+'Z','SUMMARY:'+escapeText(r.title));
 if(timeOK(t)){const start=new Date(day+'T'+t+':00Z'),minutes=Math.max(1,Math.min(1440,Math.floor(Number(r.details.duration)||60)));lines.push('DTSTART:'+basic(start),'DTEND:'+basic(new Date(+start+minutes*60000)));}
 else {lines.push('DTSTART;VALUE=DATE:'+basic(d).slice(0,8),'DTEND;VALUE=DATE:'+basic(new Date(+d+86400000)).slice(0,8));}
 lines.push('END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
}
