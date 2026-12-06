const key = 'seedlin.personal.v1';
const el = selector => document.querySelector(selector);
const tasks = () => location.hash === '#tasks';
function read() {
  return JSON.parse(localStorage.getItem(key) || '[]');
}
function save(change) {
  try {
    const items = read();
    change(items);
    localStorage.setItem(key, JSON.stringify(items));
    if (tasks()) render();
    return true;
  } catch {
    el('#status').textContent = 'Could not save in this browser.';
    return false;
  }
}
function action(row, label, handler) {
  const button = document.createElement('button');
  button.textContent = label;
  button.onclick = handler;
  row.append(button);
}
function render() {
  const taskView = tasks();
  el('h1').textContent = taskView ? 'My To-Do' : 'Pinboard';
  document.title = el('h1').textContent + ' · SEEDLIN';
  for (const link of document.querySelectorAll('nav a[href^="#"]')) {
    if (link.hash === (taskView ? '#tasks' : '#notes')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  el('.find-notes').hidden = taskView;
  el('#intro').hidden = !taskView;
  el('#layout').hidden = taskView;
  el('#board').hidden = taskView;
  el('form').hidden = !taskView;
  el('ul').hidden = !taskView;
  el('#intro').textContent = taskView ? 'Saved in this browser on this device.' : 'Save a note to keep it on this device. Pin it to keep it on the board.';
  if (!taskView) {
    showNotes();
    return;
  }
  el('#label').textContent = taskView ? 'New task' : 'New note';
  el('#add').textContent = taskView ? 'Add task' : 'Pin note';
  el('#dateLabel').hidden = !taskView;
  el('ul').replaceChildren();
  try {
    const items = read().filter(item => item.task === taskView);
    el('#status').textContent = items.length ? '' : taskView ? 'No tasks yet.' : 'No notes yet.';
    for (const item of items) {
      const row = document.createElement('li');
      const title = document.createElement('p');
      title.textContent = item.text + (item.date ? ' · Due ' + item.date : '');
      if (item.done) title.style.textDecoration = 'line-through';
      row.append(title);
      action(row, taskView ? (item.done ? 'Reopen' : 'Complete') : 'Turn into a task', () => {
        if (save(all => {
          const current = all.find(other => other.id === item.id);
          if (!current) return;
          if (taskView) current.done = !current.done;
          else current.task = true;
        }) && !taskView) location.hash = 'tasks';
      });
      el('ul').append(row);
    }
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}
el('form').onsubmit = event => {
  event.preventDefault();
  const text = el('#entry').value.trim();
  if (text && save(all => all.push({id:crypto.randomUUID(),text,task:tasks(),done:false,date:tasks() ? el('#due').value : ''}))) event.target.reset();
};
window.addEventListener('hashchange', render);
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) render();
});
render();
