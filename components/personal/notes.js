const papers = new Map();
const noteColors = [
  ['green','Forest green','#16804b'],['lime','Lime','#d8ef54'],['crimson','Crimson red','#bc123f'],
  ['blue','Royal blue','#245bd1'],['orange','Amber orange','#ffb64e'],['purple','Violet','#7650c0'],
  ['teal','Teal','#087878'],['yellow','Golden yellow','#ffe16c']
];
const validColor = value => noteColors.some(([key]) => key === value);
let nextColorIndex = 0;
document.getElementById('newNote')?.addEventListener('click', () => {
  el('#findNotes').value = ''; const fresh = addPaper(); arrange(); fresh.focus();
});
let openedId = null;
document.getElementById('findNotes').addEventListener('input', arrange);
function arrange() {
  const query = el('#findNotes').value.trim().toLocaleLowerCase();
  const newest = [...papers.values()].sort((a,b) => b.order - a.order);
  const visible = new Set(newest.filter(paper => paper.pinned));
  const opened = papers.get(openedId);
  if (opened) visible.add(opened);
  for (const paper of newest) {
    if (visible.size >= 6) break;
    visible.add(paper);
  }
  if (query) {
    visible.clear();
    for (const paper of newest) {
      const contents = paper.title.value + ' ' + paper.input.value;
      if (contents.toLocaleLowerCase().includes(query)) visible.add(paper);
    }
  }
  el('#matchCount').textContent = query ? visible.size + (visible.size === 1 ? ' match' : ' matches') : '';
  const list = el('#olderList');
  const drafts = el('#draftList');
  drafts.replaceChildren();
  list.replaceChildren();
  for (const paper of newest) {
    paper.card.hidden = !visible.has(paper);
    if (query || !paper.card.hidden) continue;
    const button = document.createElement('button');
    button.textContent = paper.title.value.trim() || paper.input.value.trim().split('\n')[0] || 'Untitled note';
    button.onclick = () => { openedId = paper.id; arrange(); paper.input.focus(); };
    const saved = paper.saved !== undefined && paper.input.value === paper.saved && paper.title.value === paper.savedTitle;
    (saved ? list : drafts).append(button);
  }
  el('#savedBox').hidden = !list.childElementCount;
  el('#draftBox').hidden = !drafts.childElementCount;
  el('#older').hidden = !list.childElementCount && !drafts.childElementCount;
}
function addPaper(item, legacyOrder = 0) {
  const id = item?.id || crypto.randomUUID();
  const card = document.createElement('article');
  card.className = 'paper';
  card.innerHTML = '<header><button type="button" aria-label="Add another note">+</button><input class="note-title" aria-label="Note title" placeholder="Rename…" title="Rename this note" maxlength="120"><button type="button" aria-label="Delete this note">×</button></header><textarea aria-label="Note text" placeholder="Write your note…"></textarea><footer><button type="button">Save</button><button type="button">Turn into a task</button><span role="status"></span></footer>';
  const [add, remove, commit, convert] = card.querySelectorAll('button');
  const input = card.querySelector('textarea');
  const status = card.querySelector('span');
  const title = card.querySelector('.note-title');
  title.value = item?.title || '';
  const paper = {card, input, title, saved:item?.text, savedTitle:title.value};
  paper.id = id;
  paper.order = item?.createdAt ?? (item ? legacyOrder : Date.now());
  paper.pinned = !!item?.pinned;
  paper.color = validColor(item?.color) ? item.color : noteColors[(item ? legacyOrder : nextColorIndex++) % noteColors.length][0];
  const palette = document.createElement('div');
  palette.className = 'note-palette';
  palette.setAttribute('role','group');
  palette.setAttribute('aria-label','Sticky note colour');
  const paletteLabel = document.createElement('span');
  paletteLabel.className = 'palette-label';
  paletteLabel.textContent = 'Colour';
  palette.append(paletteLabel);
  const swatches = noteColors.map(([key,label,hex]) => {
    const swatch = document.createElement('button');
    swatch.type = 'button'; swatch.className = 'note-swatch';
    swatch.style.setProperty('--swatch',hex);
    swatch.title = label; swatch.setAttribute('aria-label',label);
    swatch.onclick = () => {
      if (paper.color === key) return;
      if (paper.saved !== undefined && !save(items => {
        const current = items.find(note => note.id === id && !note.task);
        if (!current) throw Error('Note unavailable');
        current.color = key;
      })) return;
      paper.color = key; refresh();
    };
    palette.append(swatch); return [key,swatch];
  });
  card.insertBefore(palette,card.querySelector('footer'));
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
    const clean = input.value === paper.saved && title.value === paper.savedTitle;
    pin.setAttribute('aria-pressed', String(paper.pinned));
    pin.title = paper.pinned ? 'Unpin note' : 'Pin note';
    pin.setAttribute('aria-label', pin.title);
    status.textContent = clean ? '✓ Saved' : 'Unsaved';
    commit.disabled = clean || !(input.value.trim() || title.value.trim());
    convert.disabled = !clean;
    convert.hidden = !clean;
    commit.hidden = clean;
    card.dataset.pinned = String(paper.pinned);
    card.dataset.color = paper.color;
    for (const [key,swatch] of swatches) swatch.setAttribute('aria-pressed',String(key === paper.color));
  }
  paper.refresh = refresh;
  refresh();
  input.oninput = title.oninput = refresh;
  add.onclick = () => { el('#findNotes').value = ''; const fresh = addPaper(); arrange(); fresh.focus(); };
  commit.onclick = () => {
    if (!(input.value.trim() || title.value.trim())) return;
    let conflict = false;
    if (!save(items => {
      const current = items.find(note => note.id === id);
      if (current?.task || current?.text !== paper.saved || (current?.title || '') !== paper.savedTitle) { conflict = true; return; }
      if (current) Object.assign(current, {text:input.value, title:title.value, color:paper.color});
      else items.push({id,title:title.value,text:input.value,task:false,done:false,date:'',pinned:paper.pinned,color:paper.color,createdAt:paper.order});
    })) return;
    if (conflict) { status.textContent = 'Changed elsewhere. Copy your draft into a new note.'; return; }
    paper.savedTitle = title.value;
    paper.saved = input.value;
    refresh();
  };
  remove.onclick = () => {
    if ((paper.saved !== undefined || input.value.trim() || title.value.trim()) && !confirm('Delete this note?')) return;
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
      if (current) {
        current.task = true;
        if (!current.text.trim()) current.text = current.title;
      }
    })) { card.remove(); papers.delete(id); location.assign('../my-to-do/' + location.search); }
  };
  el('#board').append(card);
  if (!item) openedId = id;
  return input;
}
function showNotes() {
  try {
    const saved = new Map(read().filter(item => !item.task).map(item => [item.id,item]));
    for (const [id,paper] of papers) {
      if (paper.saved === undefined || paper.input.value !== paper.saved || paper.title.value !== paper.savedTitle) continue;
      if (!saved.has(id)) { paper.card.remove(); papers.delete(id); continue; }
      paper.saved = saved.get(id).text;
      paper.input.value = paper.saved;
      paper.savedTitle = saved.get(id).title || '';
      paper.title.value = paper.savedTitle;
      paper.refresh();
    }
    let legacyOrder = 0;
    for (const [id,item] of saved) {
      if (!papers.has(id)) addPaper(item, legacyOrder);
      const paper = papers.get(id);
      paper.pinned = !!item.pinned;
      if (validColor(item.color)) paper.color = item.color;
      paper.refresh();
      legacyOrder++;
    }
    nextColorIndex = Math.max(nextColorIndex, legacyOrder);
    if (!papers.size) addPaper();
    arrange();
    el('#status').textContent = '';
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}