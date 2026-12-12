const papers = new Map();
const noteColors = [
  ['green','Green','#63d44b'],['lime','Lime','#d8ef54'],['crimson','Crimson red','#bc123f'],
  ['blue','Sky blue','#84dcf4'],['orange','Amber orange','#ffb64e'],['purple','Violet','#ce8af4'],
  ['teal','Turquoise','#62e3d6'],['yellow','Golden yellow','#ffe16c']
];
const validColor = value => noteColors.some(([key]) => key === value);
let nextColorIndex = 0;
let preferredColor = null;
let activeFilter = 'all';
const tags = ['Work','Project','Meeting','Idea','Personal'];
const normalizeTag = value => tags.includes(value) ? value : '';
const localDay = value => { const d = new Date(value); return Number.isFinite(d.getTime()) ? d.toDateString() : ''; };
const isToday = paper => localDay(paper.order) === new Date().toDateString();
function matchesFilter(paper, filter) {
  if (filter === 'archived') return paper.archived;
  if (paper.archived) return false;
  if (filter === 'today') return isToday(paper);
  if (filter === 'important') return paper.pinned;
  if (filter.startsWith('tag:')) return paper.tag === filter.slice(4);
  return true;
}
function selectFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.filter===filter)));
  arrange();
}
function newNote() {
  el('#findNotes').value = '';
  activeFilter = 'all';
  const fresh = addPaper();
  selectFilter('all');
  fresh.focus();
  fresh.scrollIntoView({block:'nearest'});
}
const toolbarPalette = el('#toolbarPalette');
if (toolbarPalette) {
  for (const [key,label,hex] of noteColors) {
    const button=document.createElement('button'); button.type='button'; button.className='toolbar-swatch';
    button.style.setProperty('--swatch',hex);button.title='New note colour: '+label;button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed','false');
    button.onclick=()=>{ preferredColor=preferredColor===key?null:key; toolbarPalette.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button&&preferredColor===key))); };
    toolbarPalette.append(button);
  }
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>selectFilter(button.dataset.filter)));
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{
  const view=button.dataset.view;
  el('#board').classList.toggle('list-view',view==='list');
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  try{kypynDataStore.setItem(key+'.pinboard-view-v2',view)}catch{}
}));
try{if(kypynDataStore.getItem(key+'.pinboard-view-v2')==='list'){el('#board').classList.add('list-view');document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='list')));}}catch{}
document.getElementById('newNote')?.addEventListener('click', () => {
  newNote();
});
let openedId = null;
document.getElementById('findNotes').addEventListener('input', arrange);
document.getElementById('pinSort')?.addEventListener('change', arrange);
function arrange() {
  const query = el('#findNotes').value.trim().toLocaleLowerCase();
  const sort = document.getElementById('pinSort')?.value || 'newest';
  const newest = [...papers.values()].sort((a,b) => sort==='oldest' ? a.order-b.order : sort==='title' ? a.title.value.localeCompare(b.title.value) || b.order-a.order : sort==='pinned' ? Number(b.pinned)-Number(a.pinned) || b.order-a.order : b.order-a.order);
  for (const paper of newest) el('#board').append(paper.card);
  const visible = newest.filter(paper => matchesFilter(paper,activeFilter) && (!query || (paper.title.value + ' ' + paper.input.value).toLocaleLowerCase().includes(query)));
  const set = new Set(visible);
  for (const paper of newest) paper.card.hidden = !set.has(paper);
  el('#matchCount').textContent = query ? visible.length + (visible.length === 1 ? ' match' : ' matches') : '';
  document.querySelectorAll('[data-filter]').forEach(button => {
    const count=button.querySelector('output');
    if(count)count.textContent=String(newest.filter(p=>matchesFilter(p,button.dataset.filter)).length);
  });
  const empty=el('#emptyBoard');if(empty)empty.hidden=visible.length>0;
  const heading=el('#pin-view-title');if(heading)heading.textContent=activeFilter.startsWith('tag:')?activeFilter.slice(4):({all:'All Notes',today:'Today',important:'Important',archived:'Archived'}[activeFilter]||'All Notes');
  const count=el('#pin-visible-count');if(count)count.textContent=visible.length+' '+(visible.length===1?'note':'notes');
  el('#older').hidden=true;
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
  paper.color = validColor(item?.color) ? item.color : (!item && preferredColor ? preferredColor : noteColors[(item ? legacyOrder : nextColorIndex++) % noteColors.length][0]);
  paper.archived=!!item?.archived;
  paper.tag=normalizeTag(item?.tag);
  const meta=document.createElement('div');meta.className='note-meta';
  const tagSelect=document.createElement('select');tagSelect.className='note-tag';tagSelect.setAttribute('aria-label','Note tag');
  tagSelect.append(new Option('No tag',''));tags.forEach(tag=>tagSelect.append(new Option(tag,tag)));
  tagSelect.onchange=()=>{
    const next=normalizeTag(tagSelect.value);
    if(paper.saved!==undefined&&!save(items=>{const current=items.find(n=>n.id===id&&!n.task);if(!current)throw Error('Note unavailable');current.tag=next;})){tagSelect.value=paper.tag;return;}
    paper.tag=next;refresh();arrange();
  };
  const archive=document.createElement('button');archive.type='button';archive.className='archive-note';
  archive.onclick=()=>{
    if(paper.saved===undefined){status.textContent='Save this note before archiving.';return;}
    if(input.value!==paper.saved||title.value!==paper.savedTitle){status.textContent='Save changes before archiving.';return;}
    const next=!paper.archived;
    if(!save(items=>{const current=items.find(n=>n.id===id&&!n.task);if(!current)throw Error('Note unavailable');current.archived=next;}))return;
    paper.archived=next;refresh();arrange();
  };
  meta.append(tagSelect,archive);card.insertBefore(meta,card.querySelector('footer'));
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
  meta.before(palette);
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
    status.textContent = clean ? (window.kypynNativeStorage?'✓ In working copy':'✓ Saved') : 'Unsaved';
    commit.disabled = clean || !(input.value.trim() || title.value.trim());
    convert.disabled = !clean;
    convert.hidden = !clean;
    commit.hidden = clean;
    card.dataset.pinned = String(paper.pinned);
    card.dataset.color = paper.color;
    card.dataset.archived=String(paper.archived);tagSelect.value=paper.tag;archive.textContent=paper.archived?'Restore':'Archive';archive.disabled=paper.saved===undefined;convert.disabled=!clean||paper.archived;convert.hidden=!clean||paper.archived;
    for (const [key,swatch] of swatches) swatch.setAttribute('aria-pressed',String(key === paper.color));
  }
  paper.refresh = refresh;
  refresh();
  input.oninput = title.oninput = refresh;
  add.onclick = newNote;
  commit.onclick = () => {
    if (!(input.value.trim() || title.value.trim())) return;
    let conflict = false;
    if (!save(items => {
      const current = items.find(note => note.id === id);
      if (current?.task || current?.text !== paper.saved || (current?.title || '') !== paper.savedTitle) { conflict = true; return; }
      if (current) Object.assign(current, {text:input.value, title:title.value, color:paper.color, tag:paper.tag, archived:paper.archived});
      else items.push({id,title:title.value,text:input.value,task:false,done:false,date:'',pinned:paper.pinned,color:paper.color,tag:paper.tag,archived:paper.archived,createdAt:paper.order});
    })) return;
    if (conflict) { status.textContent = 'Changed elsewhere. Copy your draft into a new note.'; return; }
    paper.savedTitle = title.value;
    paper.saved = input.value;
    refresh();arrange();
  };
  remove.onclick = () => {
    if ((paper.saved !== undefined || input.value.trim() || title.value.trim()) && !confirm('Delete this note?')) return;
    if (paper.saved !== undefined && !save(items => {
      const index = items.findIndex(note => note.id === id && !note.task);
      if (index >= 0) items.splice(index,1);
    })) return;
    card.remove();
    papers.delete(id);
    if (!papers.size) newNote();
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
    })) { card.remove(); papers.delete(id); if(window.kypynNativeFlush){void window.kypynNativeFlush().then(ok=>{if(ok)location.assign('../my-to-do/cloud.html');});}else location.assign('../my-to-do/' + location.search); }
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
      paper.tag=normalizeTag(item.tag);paper.archived=!!item.archived;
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