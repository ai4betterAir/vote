const papers = new Map();
const boardNameKey = 'seedlin.personal.board-name';
let openedId = null;
function boardName() {
  try { return localStorage.getItem(boardNameKey) || 'Pinboard'; }
  catch { return 'Pinboard'; }
}
document.getElementById('rename').onclick = () => {
  const name = prompt('Name your pinboard', boardName());
  if (!name?.trim()) return;
  try { localStorage.setItem(boardNameKey, name.trim()); render(); }
  catch { el('#status').textContent = 'Could not save the board name.'; }
};
function arrange() {
  const newest = [...papers.values()].sort((a,b) => b.order - a.order);
  const visible = new Set(newest.filter(paper => paper.pinned));
  const opened = papers.get(openedId);
  if (opened) visible.add(opened);
  for (const paper of newest) {
    if (visible.size >= 6) break;
    visible.add(paper);
  }
  const list = el('#olderList');
  list.replaceChildren();
  for (const paper of newest) {
    paper.card.hidden = !visible.has(paper);
    if (!paper.card.hidden) continue;
    const button = document.createElement('button');
    button.textContent = paper.input.value.trim().split('\n')[0] || 'Untitled note';
    button.onclick = () => { openedId = paper.id; arrange(); paper.input.focus(); };
    list.append(button);
  }
  el('#older').hidden = !list.childElementCount;
}
function addPaper(item, legacyOrder = 0) {
  const id = item?.id || crypto.randomUUID();
  const card = document.createElement('article');
  card.className = 'paper';
  card.innerHTML = '<header><button type="button" aria-label="Add another note">+</button><button type="button" aria-label="Delete this note">×</button></header><textarea aria-label="Note text" placeholder="Write your note…"></textarea><footer><button type="button">Save</button><button type="button">Turn into a task</button><span role="status"></span></footer>';
  const [add, remove, commit, convert] = card.querySelectorAll('button');
  const input = card.querySelector('textarea');
  const status = card.querySelector('span');
  const paper = {card, input, saved:item?.text};
  paper.id = id;
  paper.order = item?.createdAt ?? (item ? legacyOrder : Date.now());
  paper.pinned = !!item?.pinned;
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'pushpin';
  pin.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path class="pin-head" d="M8 3h8l-1 7 3 3v2H6v-2l3-3z"/><path d="M12 15v6"/></svg>';
  card.querySelector('header').insertBefore(pin, remove);
  pin.onclick = () => {
    const next = !paper.pinned;
    if (paper.saved !== undefined && !save(items => {
      const current = items.find(note => note.id === id && !note.task);
      if (!current) throw Error('Note unavailable');
      current.pinned = next;
    })) return;
    paper.pinned = next;
    refresh();
    arrange();
  };
  papers.set(id, paper);
  input.value = item?.text || '';
  function refresh() {
    const clean = input.value === paper.saved;
    pin.setAttribute('aria-pressed', String(paper.pinned));
    pin.title = paper.pinned ? 'Unpin note' : 'Pin note';
    pin.setAttribute('aria-label', pin.title);
    status.textContent = clean ? '✓ Saved' : 'Unsaved';
    commit.disabled = clean || !input.value.trim();
    convert.disabled = !clean;
  }
  paper.refresh = refresh;
  refresh();
  input.oninput = refresh;
  add.onclick = () => { const fresh = addPaper(); arrange(); fresh.focus(); };
  commit.onclick = () => {
    if (!input.value.trim()) return;
    let conflict = false;
    if (!save(items => {
      const current = items.find(note => note.id === id);
      if (current?.task || current?.text !== paper.saved) { conflict = true; return; }
      if (current) current.text = input.value;
      else items.push({id,text:input.value,task:false,done:false,date:'',pinned:paper.pinned,createdAt:paper.order});
    })) return;
    if (conflict) { status.textContent = 'Changed elsewhere. Copy your draft into a new note.'; return; }
    paper.saved = input.value;
    refresh();
  };
  remove.onclick = () => {
    if ((paper.saved !== undefined || input.value.trim()) && !confirm('Delete this note?')) return;
    if (paper.saved !== undefined && !save(items => {
      const index = items.findIndex(note => note.id === id && !note.task);
      if (index >= 0) items.splice(index,1);
    })) return;
    card.remove();
    papers.delete(id);
    if (!papers.size) addPaper().focus();
    arrange();
  };
  convert.onclick = () => {
    if (convert.disabled) return;
    if (save(items => {
      const current = items.find(note => note.id === id && !note.task);
      if (current) current.task = true;
    })) { card.remove(); papers.delete(id); location.hash = 'tasks'; }
  };
  el('#board').append(card);
  if (!item) openedId = id;
  return input;
}
function showNotes() {
  try {
    const saved = new Map(read().filter(item => !item.task).map(item => [item.id,item]));
    for (const [id,paper] of papers) {
      if (paper.saved === undefined || paper.input.value !== paper.saved) continue;
      if (!saved.has(id)) { paper.card.remove(); papers.delete(id); continue; }
      paper.saved = saved.get(id).text;
      paper.input.value = paper.saved;
      paper.refresh();
    }
    let legacyOrder = 0;
    for (const [id,item] of saved) {
      if (!papers.has(id)) addPaper(item, legacyOrder);
      const paper = papers.get(id);
      paper.pinned = !!item.pinned;
      paper.refresh();
      legacyOrder++;
    }
    if (!papers.size) addPaper();
    arrange();
    el('#status').textContent = '';
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}