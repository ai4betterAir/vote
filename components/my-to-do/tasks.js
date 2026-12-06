function renderTasks() {
  const list = el('ul');
  list.replaceChildren();
  try {
    const tasks = read().filter(item => item.task);
    el('#status').textContent = tasks.length ? '' : 'No tasks yet.';
    for (const task of tasks) {
      const row = document.createElement('li');
      const title = document.createElement('p');
      title.textContent = task.text + (task.date ? ' · Due ' + task.date : '');
      if (task.done) title.style.textDecoration = 'line-through';
      const toggle = document.createElement('button');
      toggle.textContent = task.done ? 'Reopen' : 'Complete';
      toggle.onclick = () => {
        if (save(items => {
          const current = items.find(item => item.task && item.id === task.id);
          if (current) current.done = !current.done;
        })) renderTasks();
      };
      row.append(title, toggle);
      list.append(row);
    }
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}
el('form').onsubmit = event => {
  event.preventDefault();
  const text = el('#entry').value.trim();
  if (text && save(items => items.push({id:crypto.randomUUID(), text, task:true, done:false, date:el('#due').value}))) {
    event.target.reset();
    renderTasks();
  }
};
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) renderTasks();
});
renderTasks();
