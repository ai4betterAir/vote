const papers = new Map();
const images=window.kypynPinImages;
const recovery=window.kypynPinRecovery;
let locked=false, recoveryInitialized=false;
const AUTO_DELAY=1800;
const hasContent=paper=>!!(paper.input.value.trim()||paper.title.value.trim()||paper.image);
const hasDraft = paper => paper.card.isConnected && (paper.imageBusy || (paper.baseline
  ? paper.input.value !== paper.saved || paper.title.value !== paper.savedTitle || !images.same(paper.image,images.validRef(paper.baseline.pinImage))
  : hasContent(paper)));
const saveable=paper=>hasDraft(paper)&&hasContent(paper)&&!paper.imageBusy;
// Only compare the current record with the exact last-read/saved record.
// Never silently overwrite, delete or convert a newer note from another tab.
const sameRecord = (a,b) => a == null ? b == null : b != null && JSON.stringify(a) === JSON.stringify(b);
const conflictMessage = 'Changed elsewhere. Duplicate your draft or reload the saved note.';
function mutateRecord(paper, transform) {
  let next = null, changed = false, conflict = false;
  const ok = save(items => {
    const index = items.findIndex(note => note.id === paper.id);
    const current = index < 0 ? null : items[index];
    if (current?.task || !sameRecord(current,paper.baseline)) { conflict = true; return false; }
    next = transform(current);
    if (next === null) { if(index >= 0) items.splice(index,1); }
    else if (index >= 0) items[index] = next;
    else items.push(next);
    changed = true;
  });
  if (!ok || !changed) {
    if (conflict) { paper.conflicted = true; clearTimeout(paper.autoTimer); paper.status.textContent = conflictMessage; }
    else paper.status.textContent = 'Save could not be confirmed. Your draft remains open.';
    return false;
  }
  paper.baseline = next === null ? null : {...next};
  paper.conflicted = false;
  return true;
}
function checkpoint(paper) {
  clearTimeout(paper.autoTimer);
  if(locked||!paper.card.isConnected)return;
  if(!hasDraft(paper)){
    recovery.clear(paper);return;
  }
  // Persist the last complete attachment/text combination, not an in-progress binary upload.
  const meaningful=hasContent(paper)||!!paper.baseline;
  const kept=meaningful&&recovery.put(paper);
  if(!kept&&meaningful&&!paper.conflicted)paper.status.textContent='Draft open; recovery storage unavailable.';
  if(!paper.conflicted&&paper.recoveryHold&&kept)paper.status.textContent='Recovered draft — review and save.';
  if(!paper.conflicted&&!paper.recoveryHold&&recovery.auto&&saveable(paper)){
    if(kept)paper.status.textContent='Autosave pending…';
    paper.autoTimer=setTimeout(()=>{
      if(!locked&&paper.card.isConnected&&recovery.auto&&!paper.conflicted&&!paper.recoveryHold&&saveable(paper))
        paper.commit({automatic:true});
    },AUTO_DELAY);
  }
}
const autoLabel=document.createElement('label');
autoLabel.className='pin-autosave';
const autoCheck=document.createElement('input');
autoCheck.type='checkbox';autoCheck.checked=recovery.auto;autoCheck.setAttribute('aria-label','Automatic saving');
autoLabel.append(autoCheck,document.createTextNode(' Auto-save'));
el('#saveDrafts')?.after(autoLabel);
autoCheck.onchange=()=>{
  recovery.setAuto(autoCheck.checked);
  for(const paper of papers.values())paper.refresh();
};
const recoverButton=document.createElement('button');
recoverButton.type='button';recoverButton.className='pin-recover';recoverButton.hidden=true;
autoLabel.after(recoverButton);
function updateRecoveryButton(){
  const count=recovery.entries(false).length;
  recoverButton.hidden=!count;
  recoverButton.textContent='Recover drafts ('+count+')';
}
recoverButton.onclick=()=>{
  const entries=recovery.entries(false);
  if(!entries.length){updateRecoveryButton();return;}
  if(!confirm('Recover '+entries.length+' draft(s) from another browser tab as separate notes? Review and save them; existing saved notes will not be overwritten.'))return;
  restoreEntries(entries,true);selectFilter('all');updateRecoveryButton();
};
window.addEventListener('storage',updateRecoveryButton);
window.addEventListener('kypyn-pinboard-lock',()=>{
  locked=true;for(const paper of papers.values())clearTimeout(paper.autoTimer);
});
function warnDrafts(event) {
  if ([...papers.values()].some(hasDraft)) { event.preventDefault(); event.returnValue = ''; }
}
function updateDraftControls() {
  const drafts = [...papers.values()].filter(hasDraft);
  const button = el('#saveDrafts');
  if (button) {
    button.hidden = !drafts.length;
    button.textContent = 'Save drafts (' + drafts.length + ')';
    button.disabled = !drafts.some(saveable);
  }
  window.removeEventListener('beforeunload',warnDrafts);
  if (drafts.length) window.addEventListener('beforeunload',warnDrafts);
  updateRecoveryButton();
}
function saveDrafts() {
  let saved = 0, remaining = 0;
  for (const paper of papers.values()) {
    if (!hasDraft(paper)) continue;
    if (paper.commit()) saved++; else remaining++;
  }
  el('#status').textContent = remaining
    ? saved + ' saved; ' + remaining + ' draft(s) still need attention.'
    : saved ? (window.kypynNativeStorage ? 'Drafts queued for cloud sync.' : 'All drafts saved.') : '';
  updateDraftControls();
}
el('#saveDrafts')?.addEventListener('click',saveDrafts);
document.addEventListener('keydown',event=>{
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' &&
      event.target.closest?.('.paper') && [...papers.values()].some(hasDraft)) {
    event.preventDefault(); saveDrafts();
  }
});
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
  updateDraftControls();
}
function addPaper(item, legacyOrder = 0, draft = null, restoration = null) {
  const id = item?.id || restoration?.id || crypto.randomUUID();
  const card = document.createElement('article');
  card.className = 'paper';
  card.innerHTML = '<header><button type="button" aria-label="Add another note">+</button><input class="note-title" aria-label="Note title" placeholder="Rename…" title="Rename this note" maxlength="120"><button type="button" aria-label="Delete this note">×</button></header><textarea aria-label="Note text" placeholder="Write your note…"></textarea><footer><button type="button">Save</button><button type="button">Turn into a task</button><button type="button">Duplicate</button><span role="status"></span></footer>';
  const [add, remove, commit, convert, duplicate] = card.querySelectorAll('button');
  const input = card.querySelector('textarea');
  const status = card.querySelector('span');
  const title = card.querySelector('.note-title');
  title.value = item?.title || '';
  const paper = {card, input, title, status, baseline:item ? {...item} : null, saved:item?.text, savedTitle:title.value};
  paper.id = id;
  paper.recoveryHold=!!restoration;
  paper.recoverySource=restoration?.source||null;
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
    if(paper.baseline&&!mutateRecord(paper,current=>({...current,tag:next}))){tagSelect.value=paper.tag;return;}
    paper.tag=next;refresh();arrange();
  };
  const archive=document.createElement('button');archive.type='button';archive.className='archive-note';
  archive.onclick=()=>{
    if(paper.saved===undefined){status.textContent='Save this note before archiving.';return;}
    if(hasDraft(paper)){status.textContent='Save changes before archiving.';return;}
    const next=!paper.archived;
    if(!mutateRecord(paper,current=>({...current,archived:next})))return;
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
      if (paper.baseline && !mutateRecord(paper,current=>({...current,color:key}))) return;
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
    if (paper.baseline && !mutateRecord(paper,current=>({...current,pinned:next}))) return;
    paper.pinned = next;
    refresh();
    arrange();
  };
  papers.set(id, paper);
  input.value = item?.text || '';
  paper.image=images.validRef(item?.pinImage);
  paper.imageBusy=false;
  if (draft) {
    title.value = draft.title;
    input.value = draft.text;
    paper.tag = normalizeTag(draft.tag);
    if (validColor(draft.color)) paper.color = draft.color;
    paper.image=images.validRef(draft.image);
    if(restoration&&!restoration.copy){paper.order=draft.order;paper.pinned=!!draft.pinned;paper.archived=!!draft.archived;}
  }
  const imageControl=images.make(paper,input);
  paper.imageControl=imageControl;
  function refresh() {
    const clean = !!paper.baseline && input.value === paper.saved && title.value === paper.savedTitle && images.same(paper.image,images.validRef(paper.baseline.pinImage)) && !paper.imageBusy;
    pin.setAttribute('aria-pressed', String(paper.pinned));
    pin.title = paper.pinned ? 'Unpin note' : 'Pin note';
    pin.setAttribute('aria-label', pin.title);
    status.textContent = paper.conflicted ? conflictMessage : clean ? (window.kypynNativeStorage?'✓ In working copy':'✓ Saved on this device') : 'Unsaved';
    commit.disabled = clean || !hasContent(paper) || paper.imageBusy;
    convert.disabled = !clean;
    convert.hidden = !clean;
    commit.hidden = clean;
    duplicate.disabled = !hasContent(paper) || paper.imageBusy;
    card.dataset.pinned = String(paper.pinned);
    card.dataset.color = paper.color;
    card.dataset.archived=String(paper.archived);tagSelect.value=paper.tag;archive.textContent=paper.archived?'Restore':'Archive';archive.disabled=!paper.baseline||paper.imageBusy;convert.disabled=!clean||paper.archived||!!paper.image;convert.hidden=!clean||paper.archived;convert.title=paper.image?'Remove the image attachment before converting this note into a task.':'';
    for (const [key,swatch] of swatches) swatch.setAttribute('aria-pressed',String(key === paper.color));
    imageControl.render();
    checkpoint(paper);
    updateDraftControls();
  }
  paper.refresh = refresh;
  refresh();
  input.oninput = title.oninput = () => {paper.recoveryHold=false;refresh();};
  add.onclick = newNote;
  paper.commit = commit.onclick = (options) => {
    if (!saveable(paper)) return false;
    if (!mutateRecord(paper,current=>current
      ? {...current,text:input.value,title:title.value,color:paper.color,tag:paper.tag,archived:paper.archived,pinned:paper.pinned,pinImage:paper.image}
      : {id,title:title.value,text:input.value,task:false,done:false,date:'',pinned:paper.pinned,color:paper.color,tag:paper.tag,archived:paper.archived,createdAt:paper.order,pinImage:paper.image})) return false;
    paper.savedTitle = title.value;
    paper.saved = input.value;
    paper.recoveryHold=false;
    refresh();if(!options?.automatic)arrange();
    return true;
  };
  duplicate.onclick = () => {
    if (duplicate.disabled) return;
    const suffix = ' (copy)';
    const draft = {title:(title.value.trim() || 'Untitled note').slice(0,120-suffix.length)+suffix,
      text:input.value,tag:paper.tag,color:paper.color,image:paper.image};
    el('#findNotes').value = '';
    const copy = addPaper(undefined,0,draft);
    selectFilter('all');
    copy.focus();
    copy.scrollIntoView({block:'nearest'});
  };
  remove.onclick = () => {
    if (paper.imageBusy) {status.textContent='Wait until the image operation finishes.';return;}
    if ((paper.baseline || hasContent(paper)) && !confirm(paper.image?.kind==='cloud'?'Delete this note? Its uploaded image remains in Private Files.':'Delete this note?')) return;
    if (paper.baseline && !mutateRecord(paper,()=>null)) return;
    clearTimeout(paper.autoTimer);recovery.clear(paper);imageControl.dispose();card.remove();
    papers.delete(id);
    if (!papers.size) newNote();
    arrange();
  };
  convert.onclick = () => {
    if (convert.disabled) return;
    if (!mutateRecord(paper,current=>({...current,task:true,text:current.text.trim()?current.text:current.title}))) return;
    clearTimeout(paper.autoTimer);recovery.clear(paper);imageControl.dispose();card.remove();
    papers.delete(id);
    arrange();
    if(window.kypynNativeFlush){
      void window.kypynNativeFlush().then(ok=>{
        if(ok && ![...papers.values()].some(hasDraft)) location.assign('../my-to-do/cloud.html');
        else if(ok) el('#status').textContent='Task created. Save remaining drafts before opening My To-Do.';
      });
    } else if (![...papers.values()].some(hasDraft)) location.assign('../my-to-do/' + location.search);
    else el('#status').textContent='Task created. Save remaining drafts before opening My To-Do.';
  };
  el('#board').append(card);
  if (!item) openedId = id;
  refresh();
  return input;
}
function showNotes() {
  try {
    const saved = new Map(read().filter(item => !item.task).map(item => [item.id,item]));
    for (const [id,paper] of papers) {
      if (!paper.baseline) continue;
      const item = saved.get(id);
      if (hasDraft(paper)) {
        if (!sameRecord(item??null,paper.baseline)) { paper.conflicted=true; clearTimeout(paper.autoTimer); paper.status.textContent=conflictMessage; }
        continue;
      }
      if (!item) { clearTimeout(paper.autoTimer);recovery.clear(paper);paper.imageControl.dispose();paper.card.remove(); papers.delete(id); continue; }
      paper.baseline = {...item};
      paper.conflicted = false;
      paper.saved = item.text;
      paper.input.value = paper.saved;
      paper.savedTitle = item.title || '';
      paper.title.value = paper.savedTitle;
      paper.pinned = !!item.pinned;
      if (validColor(item.color)) paper.color = item.color;
      paper.tag=normalizeTag(item.tag);
      paper.archived=!!item.archived;
      paper.image=images.validRef(item.pinImage);
      paper.refresh();
    }
    let legacyOrder = 0;
    for (const [id,item] of saved) {
      if (!papers.has(id)) addPaper(item, legacyOrder);
      legacyOrder++;
    }
    nextColorIndex = Math.max(nextColorIndex, legacyOrder);
    if(!recoveryInitialized){recoveryInitialized=true;restoreEntries(recovery.entries(true),false);}
    if (!papers.size) addPaper();
    arrange();
    el('#status').textContent = '';
  } catch {
    el('#status').textContent = 'Browser storage is unavailable.';
  }
}
function restoreEntries(entries,otherTab){
  for(const source of entries){
    const {id,baseline,draft}=source.value;
    const existing=papers.get(id);
    const current=existing?.baseline||null;
    const sameContents=current&&current.title===draft.title&&current.text===draft.text&&
      images.same(images.validRef(current.pinImage),images.validRef(draft.image));
    if(!otherTab&&sameContents){recovery.discard(source);continue;}
    // Never apply an old checkpoint over a newer record; use a new, unsaved copy instead.
    const copy=otherTab||!sameRecord(current,baseline)||!!(existing&&hasDraft(existing));
    if(copy){
      const suffix=' (recovered)';
      addPaper(undefined,0,{...draft,title:(draft.title.trim()||'Untitled note').slice(0,120-suffix.length)+suffix},
        {id:crypto.randomUUID(),source,copy:true});
    }else{
      if(existing){clearTimeout(existing.autoTimer);existing.imageControl.dispose();existing.card.remove();papers.delete(id);}
      addPaper(current,0,draft,{id,source,copy:false});
    }
  }
}
