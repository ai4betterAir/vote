let editingTaskId = null;
let taskFilter='All tasks';
const dateKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function matchesTask(t){const q=el('#taskSearch').value.trim().toLowerCase(),day=dateKey();return [t.title,t.text,t.details,t.priority,t.category].join(' ').toLowerCase().includes(q)&&(taskFilter==='All tasks'||taskFilter==='Today'&&!t.done&&t.date===day||taskFilter==='Upcoming'&&!t.done&&t.date>day||taskFilter==='Overdue'&&!t.done&&t.date&&t.date<day||taskFilter==='Completed'&&t.done);}
function applyTaskFilter(f){taskFilter=f;document.querySelectorAll('[data-task-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.taskFilter===f)));renderTasks();}
document.querySelectorAll('[data-task-filter]').forEach(b=>b.onclick=()=>applyTaskFilter(b.dataset.taskFilter));el('#taskSearch').oninput=renderTasks;el('#taskClear').onclick=()=>{el('#taskSearch').value='';applyTaskFilter('All tasks');};
const demo = new URLSearchParams(location.search).has('demo');
if (demo) {
  document.querySelectorAll('nav a').forEach(link=>link.search='?demo=1');
  el('#account').textContent='Dr Masrur Ahmed · Demo';
  el('#account').href='./';
}
el('#newTask').onclick=()=>{
  editingTaskId=null;
  el('form').reset();
  el('form h2').textContent='New task';
  el('form button').textContent='＋ Add task';
  el('#entry').focus();
};
function renderTasks() {
  el('#open').replaceChildren();
  el('#completed').replaceChildren();
  try {
    const tasks = read().filter(item => item.task).sort((a,b)=>(a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99'));
    const done=tasks.filter(t=>t.done).length;
    [tasks.length,done,tasks.length-done,tasks.filter(t=>t.alarmAt && !t.done && !t.dismissed).length].forEach((v,i)=>el('#count'+i).textContent=v);
    el('#status').textContent = '';
    const shown=tasks.filter(matchesTask);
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
          if (current) current.done = !current.done;
        })) renderTasks();
      };
      const edit = document.createElement('button');
      edit.textContent = 'Edit';
      edit.onclick = () => {
        editingTaskId = task.id;
        el('form h2').textContent='Task details';
        el('#entry').value = name;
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
    Object.assign(record,{title:text,text,details:el('#details').value.trim(),date,time,lead,alarmAt,priority:el('#priority').value,category:el('#category').value});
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
renderTasks();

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
