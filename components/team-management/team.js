
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL("../../demo.html#projects",location.href).href);}else{
'use strict';
const el = id => document.getElementById(id);
let activeRepo;
let request;
function parseRepo(input) {
  const value = input.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\/$/, '');
  return /^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i.test(value) &&
    !['.', '..'].includes(value.split('/')[1]) ? value : null;
}
function showItems(target, items) {
  const list = el(target);
  list.replaceChildren();
  for (const item of items) {
    const link = document.createElement('a');
    link.href = 'https://github.com/' + activeRepo + '/issues/' + item.number;
    link.textContent = item.title;
    const row = document.createElement('li');
    row.append(link);
    list.append(row);
  }
}
async function render() {
  request?.abort();
  request = new AbortController();
  const signal = request.signal;
  const base = 'https://github.com/' + activeRepo;
  const channel = el('channel').value;
  const prefix = '[Team ' + channel + ']';
  const task = '[Team Task]';
  const filter = label => 'is:issue in:title "' + label + '"';
  const search = query => base + '/issues?q=' + encodeURIComponent(query);
  const draft = label => base + '/issues/new?title=' + encodeURIComponent(label + ' ');
  const share = new URL(location.href);
  share.search = new URLSearchParams({repo:activeRepo, channel}).toString();
  history.replaceState(null, '', share);
  el('project').hidden = false;
  el('heading').textContent = activeRepo;
  el('share').href = share;
  el('people').href = base + '/settings/access';
  el('threads').href = search(filter(prefix));
  el('post').href = draft(prefix);
  el('newTask').href = draft(task);
  el('openTasks').href = search(filter(task) + ' is:open');
  el('mine').href = search(filter(task) + ' is:open assignee:@me');
  el('done').href = search(filter(task) + ' is:closed');
  showItems('tasks', []);
  showItems('messages', []);
  el('status').textContent = 'Loading recent project activity…';
  try {
    const response = await fetch('https://api.github.com/repos/' + activeRepo + '/issues?state=all&sort=updated&per_page=100', {signal, credentials:'omit'});
    if (!response.ok) throw new Error();
    const issues = (await response.json()).filter(item => !item.pull_request);
    const recent = label => issues.filter(item => item.title.startsWith(label)).slice(0, 8);
    showItems('messages', recent(prefix));
    showItems('tasks', recent(task).filter(item => item.state === 'open'));
    el('status').textContent = 'Showing activity from the latest 100 updated items. Open a channel or task list for its full history.';
  } catch {
    if (!signal.aborted) el('status').textContent = 'The public activity preview is unavailable. Open the GitHub links above and sign in to view private project activity.';
  }
}
function connect(input) {
  const repo = parseRepo(input);
  el('error').textContent = repo ? '' : 'Enter a GitHub repository URL or owner/project.';
  if (!repo) return;
  activeRepo = repo;
  el('repo').value = repo;
  render();
}
el('connect').addEventListener('submit', event => {
  event.preventDefault();
  connect(el('repo').value);
});
el('channel').addEventListener('change', render);
const params = new URLSearchParams(location.search);
if ([...el('channel').options].some(option => option.value === params.get('channel'))) el('channel').value = params.get('channel');
if (params.has('repo')) connect(params.get('repo'));

}
