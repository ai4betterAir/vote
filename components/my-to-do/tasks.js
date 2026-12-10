let editingTaskId = null;
let taskFilter='All tasks', chosenDate='', chosenCategory='';
let calendarMonth=new Date();calendarMonth.setDate(1);
const taskStage=t=>t.done?'done':t.stage==='doing'?'doing':'todo';
function localDay(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function dueSoon(t){const end=new Date();end.setDate(end.getDate()+2);return !t.done&&t.date&&t.date>=dateKey()&&t.date<=localDay(end)}
const dateKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function matchesTask(t){const q=el('#taskSearch').value.trim().toLowerCase(),day=dateKey();return [t.title,t.text,t.details,t.priority,t.category].join(' ').toLowerCase().includes(q)&&(!chosenDate||t.date===chosenDate)&&(!chosenCategory||t.category===chosenCategory)&&(taskFilter==='In Progress'&&taskStage(t)==='doing'||taskFilter==='Due Soon'&&dueSoon(t)||taskFilter==='Important'&&t.priority==='High'&&!t.done||taskFilter==='All tasks'||taskFilter==='Today'&&!t.done&&t.date===day||taskFilter==='Upcoming'&&!t.done&&t.date>day||taskFilter==='Overdue'&&!t.done&&t.date&&t.date<day||taskFilter==='Completed'&&t.done);}
function applyTaskFilter(f){taskFilter=f;chosenDate='';chosenCategory='';document.querySelectorAll('[data-task-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.taskFilter===f)));renderTasks();}
document.querySelectorAll('[data-task-filter]').forEach(b=>b.onclick=()=>applyTaskFilter(b.dataset.taskFilter));el('#taskSearch').oninput=renderTasks;el('#taskClear').onclick=()=>{el('#taskSearch').value='';applyTaskFilter('All tasks');};
const demo = new URLSearchParams(location.search).has('demo');
if (demo) {
  document.querySelectorAll('nav a').forEach(link=>link.search='?demo=1');
  if(el('#account'))el('#account').textContent='Dr Masrur Ahmed · Demo';
  if(el('#account'))el('#account').href='./';
}
el('#newTask').onclick=()=>{
  editingTaskId=null;
  el('form').reset();
  el('form h2').textContent='New task';
  el('form button').textContent='＋ Add task';
  el('#entry').focus();el('#entry').scrollIntoView({block:'nearest',behavior:'smooth'});
};
function renderTasks() {
  el('#open').replaceChildren();
  el('#completed').replaceChildren();
  try {
    const tasks = read().filter(item => item.task).sort((a,b)=>(a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99'));
    const done=tasks.filter(t=>t.done).length;
    [tasks.filter(t=>t.date===dateKey()&&!t.done).length,done,tasks.filter(dueSoon).length,tasks.filter(t=>taskStage(t)==='doing').length].forEach((v,i)=>el('#count'+i).textContent=v);
    el('#status').textContent = '';
    const shown=tasks.filter(matchesTask);const sort=el('#todoSort').value;if(sort==='name')shown.sort((a,b)=>(a.title||a.text||'').localeCompare(b.title||b.text||''));if(sort==='priority')shown.sort((a,b)=>['High','Medium','Low'].indexOf(a.priority||'Medium')-['High','Medium','Low'].indexOf(b.priority||'Medium'));renderTodoDashboard(tasks,shown);
    el('#empty').hidden = shown.some(task => !task.done);
    el('#emptyDone').hidden = shown.some(task => task.done);
    for (const task of shown) {
      const row = document.createElement('li');
      const title = document.createElement('p');
      const name = task.title?.trim() || task.text;
      title.textContent = name;
      const copy = document.createElement('div');
      copy.append(title);
      const tags=document.createElement('div');tags.className='task-tags';for(const t of [task.category||'Personal',task.priority||'Medium']){const badge=document.createElement('span');badge.textContent=t;badge.dataset.tag=t;tags.append(badge);}copy.append(tags);
      const details = task.details ?? (task.title && task.text !== name ? task.text : '');
      if (details) {
        const description = document.createElement('div');
        description.className = 'description';
        description.textContent = details;
        copy.append(description);
      }
      if (task.date) {
        const date = document.createElement('time');
        date.dateTime = task.time ? task.date + 'T' + task.time : task.date;
        date.textContent = 'Due ' + task.date + (task.time ? ' at ' + task.time : '');
        if (task.alarmAt) date.textContent += task.lead ? ' · Alarm ' + task.lead + ' min before' : ' · Alarm at due time';
        copy.append(date);
      }
      if (task.done) title.style.textDecoration = 'line-through';
      const toggle = document.createElement('button');
      toggle.textContent = task.done ? 'Reopen' : 'Complete';
      toggle.onclick = () => {
        if (save(items => {
          const current = items.find(item => item.task && item.id === task.id);
          if (current) {current.done = !current.done;current.stage=current.done?'done':'todo';if(current.done)current.completedAt=new Date().toISOString();else delete current.completedAt;}
        })) renderTasks();
      };
      const edit = document.createElement('button');
      edit.textContent = 'Edit';
      edit.onclick = () => {
        editingTaskId = task.id;
        el('form h2').textContent='Task details';
        el('#entry').value = name;el('#todoState').value=taskStage(task);
        el('#details').value = details || '';
        el('#due').value = task.date || '';
        el('#dueTime').value = task.time || '';
        el('#alarm').value = task.alarmAt ? String(task.lead || 0) : '';el('#priority').value=task.priority||'Medium';el('#category').value=task.category||'Personal';
        el('form button').textContent = 'Save changes';
        el('#entry').focus();
      };
      row.append(copy, edit, toggle);
      el(task.done ? '#completed' : '#open').append(row);
    }
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}
el('form').onsubmit = event => {
  event.preventDefault();
  const text = el('#entry').value.trim();
  const date = el('#due').value;
  const time = el('#dueTime').value;
  const alarm = el('#alarm').value;
  if ((time || alarm) && !date) return invalid('#due', 'Choose a due date.');
  if (alarm && !time) return invalid('#dueTime', 'Choose a time for the alarm.');
  const dueAt = date && time ? new Date(date + 'T' + time).getTime() : null;
  const lead = Number(alarm);
  const alarmAt = alarm === '' ? null : dueAt - lead * 60000;
  if (alarmAt !== null && !(alarmAt > Date.now())) return invalid('#dueTime', 'Choose a future reminder time.');
  if (alarmAt) enableSound();
  if (text && save(items => {
    const task = editingTaskId ? items.find(item => item.task && item.id === editingTaskId) : null;
    if (editingTaskId && !task) throw new Error('Task no longer exists');
    const record = task || {id:crypto.randomUUID(),task:true,done:false};
    Object.assign(record,{title:text,text,details:el('#details').value.trim(),date,time,lead,alarmAt,priority:el('#priority').value,category:el('#category').value,stage:el('#todoState').value,done:el('#todoState').value==='done'});if(record.done)record.completedAt=record.completedAt||new Date().toISOString();else delete record.completedAt;
    if (task) delete record.dismissed;
    else items.push(record);
  })) {
    editingTaskId = null;
    el('form button').textContent = '＋ Add task';
    event.target.reset();
    el('form h2').textContent='New task';
    renderTasks();
  }
};
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) renderTasks();
});
el('#todoNew').onclick=()=>el('#newTask').click();el('#todoSort').onchange=renderTasks;el('#todoPrev').onclick=()=>{calendarMonth.setMonth(calendarMonth.getMonth()-1);renderTasks()};el('#todoNext').onclick=()=>{calendarMonth.setMonth(calendarMonth.getMonth()+1);renderTasks()};el('#todoCalendarReset').onclick=()=>{chosenDate='';renderTasks()};renderTasks();

function invalid(selector, message) {
  const field = el(selector);
  field.setCustomValidity(message);
  field.reportValidity();
  field.setCustomValidity('');
}
let audio;
function enableSound() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) {
      audio ||= new Audio();
      audio.resume().catch(() => {});
    }
  } catch { /* Visual reminders also work without audio. */ }
}
function chime() {
  if (audio?.state !== 'running') return;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  tone.connect(gain);
  gain.connect(audio.destination);
  tone.frequency.setValueAtTime(660, now);
  tone.frequency.setValueAtTime(880, now + .18);
  gain.gain.setValueAtTime(.14, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .65);
  tone.start(now);
  tone.stop(now + .65);
  tone.onended = () => { tone.disconnect(); gain.disconnect(); };
}
function refreshReminders() {
  let due;
  try {
    due = read().filter(task => task.task && !task.done && task.alarmAt && task.alarmAt <= Date.now() && !task.dismissed);
  } catch { return; }
  const panel = el('#alerts');
  for (const row of Array.from(panel.children)) {
    if (!due.some(task => task.id === row.dataset.id)) row.remove();
  }
  for (const task of due) {
    if (Array.from(panel.children).some(row => row.dataset.id === task.id)) continue;
    const row = document.createElement('div');
    row.className = 'reminder';
    row.dataset.id = task.id;
    const label = document.createElement('strong');
    label.textContent = 'Reminder · ' + (task.title || task.text) + ' · Due ' + task.date + ' at ' + task.time;
    const dismiss = document.createElement('button');
    dismiss.textContent = 'Dismiss';
    dismiss.onclick = () => {
      if (save(items => {
        const current = items.find(item => item.id === task.id);
        if (current) current.dismissed = true;
      })) refreshReminders();
    };
    row.append(label, dismiss);
    panel.append(row);
    chime();
  }
}
setInterval(refreshReminders, 1000);
document.addEventListener('visibilitychange', refreshReminders);
window.addEventListener('focus', refreshReminders);
refreshReminders();

function renderTodoDashboard(tasks,shown){const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n};const btn=(txt,fn)=>{const n=node('button',txt);n.type='button';n.onclick=fn;return n};const board=el('#todoKanban');board.replaceChildren();for(const [stage,label] of [['todo','To Do'],['doing','Doing'],['done','Done']]){const group=shown.filter(t=>taskStage(t)===stage),col=node('section','','todo-column '+stage);col.append(node('h3',label+' ('+group.length+')'));for(const t of group){const card=node('article','','todo-card');card.append(node('strong',t.title||t.text||'Untitled'),node('small',[t.category||'Personal',t.date||'No due date',t.priority||'Medium'].join(' · ')));const select=node('select');select.setAttribute('aria-label','Change task status');for(const [v,l] of [['todo','To Do'],['doing','Doing'],['done','Done']])select.append(new Option(l,v));select.value=stage;select.onchange=()=>{if(save(items=>{const a=items.find(x=>x.task&&x.id===t.id);if(a){a.stage=select.value;a.done=a.stage==='done';if(a.done)a.completedAt=a.completedAt||new Date().toISOString();else delete a.completedAt}}))renderTasks()};card.append(select);col.append(card)}col.append(btn('＋ Add task',()=>{el('#newTask').click();el('#todoState').value=stage}));board.append(col)}
const cats=el('#todoCategories');cats.replaceChildren();for(const c of [...new Set(tasks.map(t=>t.category||'Personal'))]){const b=btn(c+' ('+tasks.filter(t=>(t.category||'Personal')===c).length+')',()=>{chosenCategory=chosenCategory===c?'':c;chosenDate='';taskFilter='All tasks';renderTasks()});b.setAttribute('aria-pressed',String(chosenCategory===c));cats.append(b)}
el('#todoListTitle').textContent=chosenDate?'Tasks · '+chosenDate:chosenCategory?chosenCategory+' tasks':taskFilter==='All tasks'?'My To-Do List':taskFilter;
const cal=el('#todoCalendar');cal.replaceChildren();el('#todoMonth').textContent=calendarMonth.toLocaleDateString(undefined,{month:'long',year:'numeric'});for(const day of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])cal.append(node('small',day));const first=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1),last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();for(let i=0;i<first.getDay();i++)cal.append(node('span'));for(let i=1;i<=last;i++){const d=localDay(new Date(first.getFullYear(),first.getMonth(),i)),count=tasks.filter(t=>!t.done&&t.date===d).length;const b=btn(String(i),()=>{chosenDate=chosenDate===d?'':d;chosenCategory='';taskFilter='All tasks';renderTasks()});if(count)b.classList.add('has-task');if(d===dateKey())b.classList.add('is-today');if(d===chosenDate)b.classList.add('is-selected');b.setAttribute('aria-label',d+' · '+count+' open tasks');cal.append(b)}
const reminders=el('#todoUpcoming');reminders.replaceChildren();const upcoming=tasks.filter(t=>!t.done&&t.alarmAt&&!t.dismissed).sort((a,b)=>a.alarmAt-b.alarmAt).slice(0,5);if(!upcoming.length)reminders.append(node('p','No active reminders.'));for(const t of upcoming){const row=node('div','','todo-reminder');row.append(node('strong',t.title||t.text),node('small',new Date(t.alarmAt).toLocaleString()));reminders.append(row)}const completed=tasks.filter(t=>t.done).length,pct=tasks.length?Math.round(100*completed/tasks.length):0;el('#todoPercent').textContent=pct+'%';el('#todoProgress').value=pct;el('#todoProgressText').textContent=completed+' of '+tasks.length+' tasks completed (all time).'}
