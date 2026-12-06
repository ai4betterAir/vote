function renderTasks() {
  el('#open').replaceChildren();
  el('#completed').replaceChildren();
  try {
    const tasks = read().filter(item => item.task);
    el('#status').textContent = '';
    el('#empty').hidden = tasks.some(task => !task.done);
    el('#emptyDone').hidden = tasks.some(task => task.done);
    for (const task of tasks) {
      const row = document.createElement('li');
      const title = document.createElement('p');
      const name = task.title?.trim() || task.text;
      title.textContent = name;
      const copy = document.createElement('div');
      copy.append(title);
      const details = task.details ?? (task.title && task.text !== name ? task.text : '');
      if (details) {
        const description = document.createElement('div');
        description.className = 'description';
        description.textContent = details;
        copy.append(description);
      }
      if (task.date) {
        const date = document.createElement('time');
        date.dateTime = task.date;
        date.textContent = 'Due ' + task.date;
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
      row.append(copy, toggle);
      el(task.done ? '#completed' : '#open').append(row);
    }
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}
el('form').onsubmit = event => {
  event.preventDefault();
  const text = el('#entry').value.trim();
  if (text && save(items => items.push({id:crypto.randomUUID(), text, details:el('#details').value.trim(), task:true, done:false, date:el('#due').value}))) {
    event.target.reset();
    renderTasks();
  }
};
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) renderTasks();
});
renderTasks();
