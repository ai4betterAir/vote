const papers = new Map();
function addPaper(item) {
  const id = item?.id || crypto.randomUUID();
  const card = document.createElement('article');
  card.className = 'paper';
  card.innerHTML = '<header><button type="button" aria-label="Add another note">+</button><button type="button" aria-label="Delete this note">×</button></header><textarea aria-label="Note text" placeholder="Write your note…"></textarea><footer><button type="button">Save</button><button type="button">Turn into a task</button><span role="status"></span></footer>';
  const [add, remove, commit, convert] = card.querySelectorAll('button');
  const input = card.querySelector('textarea');
  const status = card.querySelector('span');
  const paper = {card, input, saved:item?.text};
  papers.set(id, paper);
  input.value = item?.text || '';
  function refresh() {
    const clean = input.value === paper.saved;
    status.textContent = clean ? 'Saved' : 'Unsaved';
    commit.disabled = clean || !input.value.trim();
    convert.disabled = !clean;
  }
  paper.refresh = refresh;
  refresh();
  input.oninput = refresh;
  add.onclick = () => addPaper().focus();
  commit.onclick = () => {
    if (!input.value.trim()) return;
    let conflict = false;
    if (!save(items => {
      const current = items.find(note => note.id === id);
      if (current?.task || current?.text !== paper.saved) { conflict = true; return; }
      if (current) current.text = input.value;
      else items.push({id,text:input.value,task:false,done:false,date:''});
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
  };
  convert.onclick = () => {
    if (convert.disabled) return;
    if (save(items => {
      const current = items.find(note => note.id === id && !note.task);
      if (current) current.task = true;
    })) { card.remove(); papers.delete(id); location.hash = 'tasks'; }
  };
  el('#board').append(card);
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
    for (const [id,item] of saved) if (!papers.has(id)) addPaper(item);
    if (!papers.size) addPaper();
    el('#status').textContent = '';
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}