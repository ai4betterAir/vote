const papers = new Map();
const images=window.kypynPinImages;
const recovery=window.kypynPinRecovery;
let locked=false, recoveryInitialized=false;
const AUTO_DELAY=1800;
// Batch structural updates; do not defer recovery journal writes or conflict checks.
let batchDepth=0,arrangePending=false,controlsPending=false;
function withBoardBatch(fn){
  batchDepth++;
  try{return fn();}finally{
    batchDepth--;
    if(!batchDepth){
      const needsArrange=arrangePending,needsControls=controlsPending;
      arrangePending=false;controlsPending=false;
      if(needsArrange)arrange();else if(needsControls)updateDraftControls();
    }
  }
}
const hasContent=paper=>!!(paper.input.value.trim()||paper.title.value.trim()||paper.image);
const hasDraft = paper => !paper.deleted && paper.card.isConnected && (paper.imageBusy || (paper.baseline
  ? paper.input.value !== paper.saved || paper.title.value !== paper.savedTitle || !images.same(paper.image,paper.savedImage)
  : hasContent(paper)));
const saveable=paper=>!paper.deleted&&hasDraft(paper)&&hasContent(paper)&&!paper.imageBusy;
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
  paper.savedImage=images.validRef(next?.pinImage);
  paper.conflicted = false;
  return true;
}
function checkpoint(paper) {
  clearTimeout(paper.autoTimer);
  if(locked||!paper.card.isConnected)return;
  if(!hasDraft(paper)){
    if(recoveryInitialized)recovery.clear(paper);return;
  }
  // Persist the last complete attachment/text combination, not an in-progress binary upload.
  const meaningful=hasContent(paper)||!!paper.baseline;
  const kept=meaningful&&recovery.put(paper);
  if(!kept&&meaningful&&!paper.conflicted)paper.status.textContent='Draft open; recovery storage unavailable.';
  if(!paper.conflicted&&paper.recoveryHold&&kept)paper.status.textContent='Recovered draft — review and save.';
  if(!paper.conflicted&&!paper.recoveryHold&&recovery.auto&&saveable(paper)){
    if(kept)announce(paper.status,'Autosave pending…');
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
  withBoardBatch(()=>{for(const paper of papers.values())paper.refresh();});
};
const recoverButton=document.createElement('button');
recoverButton.type='button';recoverButton.className='pin-recover';recoverButton.hidden=true;
autoLabel.after(recoverButton);
function updateRecoveryButton(){
  const count=recovery.entries(false).length;
  recoverButton.hidden=!count;
  announce(recoverButton,'Recover drafts ('+count+')');
}
recoverButton.onclick=()=>{
  const entries=recovery.entries(false);
  if(!entries.length){updateRecoveryButton();return;}
  if(!confirm('Recover '+entries.length+' draft(s) from another browser tab as separate notes? Review and save them; existing saved notes will not be overwritten.'))return;
  withBoardBatch(()=>{restoreEntries(entries,true);selectFilter('all');});updateRecoveryButton();
};
window.addEventListener('storage',event=>{if(recovery.isExternalDraftKey(event.key))updateRecoveryButton();});
window.addEventListener('kypyn-pinboard-lock',()=>{
  locked=true;for(const paper of papers.values())clearTimeout(paper.autoTimer);
});
function warnDrafts(event) {
  if ([...papers.values()].some(hasDraft)) { event.preventDefault(); event.returnValue = ''; }
}
function updateDraftControls() {
  if(batchDepth){controlsPending=true;return;}
  const drafts = [...papers.values()].filter(hasDraft);
  const button = el('#saveDrafts');
  if (button) {
    const hadFocus=document.activeElement===button;
    button.hidden = !drafts.length;
    announce(button,'Save drafts (' + drafts.length + ')');
    button.disabled = !drafts.some(saveable);
    if(hadFocus&&(button.disabled||button.hidden))el('#newNote')?.focus({preventScroll:true});
  }
  window.removeEventListener('beforeunload',warnDrafts);
  if (drafts.length) window.addEventListener('beforeunload',warnDrafts);
  updateMoveControls();
}
function draftRecord(paper,current){
  const content={text:paper.input.value,title:paper.title.value,color:paper.color,tag:paper.tag,
    archived:paper.archived,pinned:paper.pinned,pinImage:paper.image};
  return current?{...current,...content}:{id:paper.id,task:false,done:false,date:'',createdAt:paper.order,...content};
}
function markConflict(paper){paper.conflicted=true;clearTimeout(paper.autoTimer);announce(paper.status,conflictMessage);}
function finishCommit(paper,next){
  paper.baseline={...next};paper.savedImage=images.validRef(next.pinImage);
  paper.savedTitle=paper.title.value;paper.saved=paper.input.value;paper.conflicted=false;paper.recoveryHold=false;paper.refresh();
}
function saveDrafts() {
  const drafts=[...papers.values()].filter(hasDraft);
  const candidates=drafts.filter(saveable),prepared=[],conflicted=[];
  // One read/compare/write for the compatible drafts; a quota error leaves every draft open.
  const ok=candidates.length>0&&save(items=>{
    const index=new Map(),duplicates=new Set();
    items.forEach((item,i)=>{if(index.has(item.id))duplicates.add(item.id);else index.set(item.id,i);});
    for(const paper of candidates){
      const i=index.get(paper.id),current=i===undefined?null:items[i];
      if(duplicates.has(paper.id)||current?.task||!sameRecord(current,paper.baseline)){conflicted.push(paper);continue;}
      const next=draftRecord(paper,current);
      if(i===undefined)items.push(next);else items[i]=next;
      prepared.push({paper,next});
    }
    return prepared.length>0;
  });
  withBoardBatch(()=>{
    for(const paper of conflicted)markConflict(paper);
    if(ok)for(const {paper,next} of prepared)finishCommit(paper,next);
    else for(const {paper} of prepared)announce(paper.status,'Save could not be confirmed. Your draft remains open.');
    arrange();
  });
  const saved=ok?prepared.length:0,remaining=drafts.length-saved;
  el('#status').textContent=remaining
    ? saved+' saved; '+remaining+' draft(s) still need attention.'
    : saved?(window.kypynNativeStorage?'Drafts queued for cloud sync.':'All drafts saved.'):'';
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
const createTagValue='__new_category__';
const normalizeTag=value=>{
  if(typeof value!=='string')return '';
  const tag=value.normalize('NFKC').trim().replace(/\s+/g,' ');
  if(!tag||tag.length>32||tag===createTagValue||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(tag))return '';
  return tags.find(v=>v.toLocaleLowerCase()===tag.toLocaleLowerCase())||tag;
};
const categoryNames=()=>[...tags,...[...new Set([...papers.values()].filter(p=>!p.deleted).map(p=>p.tag).filter(t=>t&&!tags.includes(t)))].sort((a,b)=>a.localeCompare(b))];
const trashTime=x=>Number.isSafeInteger(x?.pinboardDeletedAt)&&x.pinboardDeletedAt>0?x.pinboardDeletedAt:null;
const rankOf=x=>Number.isSafeInteger(x?.pinRank)&&x.pinRank>=0?x.pinRank:null;
const filterSidebar=document.querySelector('.filter-list');
const categorySidebar=document.querySelector('[data-filter="tag:Work"]')?.parentElement;
function addFilter(parent,value,label){
  const button=document.createElement('button');button.type='button';button.dataset.filter=value;button.setAttribute('aria-pressed','false');
  const dot=document.createElement('i');dot.className='tag-dot';dot.style.setProperty('--dot','#16765e');dot.setAttribute('aria-hidden','true');
  const title=document.createElement('span');title.textContent=label;const count=document.createElement('output');count.textContent='0';button.append(dot,title,count);
  button.onclick=()=>selectFilter(value);parent?.append(button);return button;
}
const extraFilters=[['image','With image'],['untagged','No category'],['trash','Trash']];
const customButtons=new Map();
function syncCategories(){
  const names=categoryNames(),nameSet=new Set(names),custom=names.filter(t=>!tags.includes(t)),baseSig=JSON.stringify(names);
  for(const [cat,button] of customButtons)if(!custom.includes(cat)){button.remove();customButtons.delete(cat);}
  for(const cat of custom)if(!customButtons.has(cat))customButtons.set(cat,addFilter(categorySidebar,'tag:'+cat,cat));
  for(const paper of papers.values()){
    const menu=paper.tagSelect;if(!menu)continue;
    const extra=paper.tag&&!nameSet.has(paper.tag)?paper.tag:null,sig=baseSig+(extra?JSON.stringify(extra):'');
    if(menu.dataset.categories!==sig){
      const options=extra?[...names,extra]:names;
      menu.replaceChildren(new Option('No category',''),...options.map(t=>new Option(t,t)),new Option('＋ New category…',createTagValue));menu.dataset.categories=sig;
    }
    if(menu.value!==paper.tag)menu.value=paper.tag;
  }
  return nameSet;
}
const manualHint=document.createElement('p');manualHint.className='pin-manual-hint';manualHint.hidden=true;
el('#board')?.before(manualHint);
const manualMode=()=>el('#pinSort')?.value==='manual'&&activeFilter==='all'&&!el('#findNotes').value.trim();
const manualCompare=(a,b)=>{
  if(a.rank===null&&b.rank===null)return b.order-a.order||a.id.localeCompare(b.id);
  if(a.rank===null)return -1;if(b.rank===null)return 1;return a.rank-b.rank||b.order-a.order||a.id.localeCompare(b.id);
};
const manualList=()=>[...papers.values()].filter(p=>p.card.isConnected&&!p.deleted&&!p.archived&&p.baseline).sort(manualCompare);
function movable(){
  return manualMode()&&!locked&&![...papers.values()].some(p=>!p.deleted&&!p.archived&&hasDraft(p));
}
let previousManualMode=false;
function updateMoveControls(){
  const mode=manualMode(),can=mode&&movable(),list=mode?manualList():[];
  manualHint.hidden=el('#pinSort')?.value!=='manual';
  announce(manualHint,!mode?'To rearrange, use All Notes and clear search.':!can?'Save pending drafts before rearranging notes.':'Drag the handle or use the arrows to change note order.');
  if(!mode&&!previousManualMode)return;
  previousManualMode=mode;
  const positions=new Map(list.map((p,i)=>[p,i]));
  for(const p of papers.values()){
    if(!p.moveControls)continue;
    const index=positions.get(p)??-1,show=mode&&index>=0;
    p.moveControls.hidden=!show;p.dragHandle.disabled=!show||!can;
    p.earlier.disabled=!can||index<=0;p.later.disabled=!can||index<0||index>=list.length-1;
  }
}
function moveNote(source,target){
  if(!movable()||!source||!target||source===target)return false;
  const ordered=manualList(),from=ordered.indexOf(source),to=ordered.indexOf(target);
  if(from<0||to<0)return false;
  ordered.splice(from,1);ordered.splice(to,0,source);
  let stale=false;
  const success=save(items=>{
    const active=new Map();let count=0;
    items.forEach((x,i)=>{if(!x.task&&!x.archived&&!trashTime(x)){count++;active.set(x.id,i);}});
    if(count!==ordered.length||active.size!==count||ordered.some(p=>!sameRecord(items[active.get(p.id)],p.baseline))){stale=true;return false;}
    for(let i=0;i<ordered.length;i++){
      const index=active.get(ordered[i].id);items[index]={...items[index],pinRank:i};
    }
  });
  if(!success){el('#status').textContent=stale?'Note order changed elsewhere. Reload the latest notes before rearranging.':'Note order could not be saved.';return false;}
  withBoardBatch(()=>{ordered.forEach((p,i)=>{p.rank=i;p.baseline={...p.baseline,pinRank:i};p.refresh();});arrange();});el('#status').textContent=window.kypynNativeStorage?'Note order queued for cloud sync.':'Note order saved on this device.';return true;
}
let dragging=null,dropTarget=null,touch=null;
function targetAt(element){const card=element?.closest?.('.paper');return card?papers.get(card.dataset.noteId):null;}
function highlight(target){
  if(dropTarget)dropTarget.card.classList.remove('pin-drop-target');
  dropTarget=target&&target!==dragging&&manualList().includes(target)?target:null;
  if(dropTarget)dropTarget.card.classList.add('pin-drop-target');
}
function stopDrag(){highlight(null);if(dragging)dragging.card.classList.remove('pin-dragging');dragging=null;touch=null;}
window.addEventListener('blur',stopDrag);
function initMoveControls(paper,meta){
  const controls=document.createElement('div');controls.className='pin-move-controls';controls.hidden=true;
  const make=(label,content)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.title=label;b.textContent=content;return b;};
  const handle=make('Drag to rearrange note','⠿');handle.className='pin-drag-handle';handle.draggable=false;
  const earlier=make('Move note earlier','↑'),later=make('Move note later','↓');
  function step(offset,button){const list=manualList(),target=list[list.indexOf(paper)+offset];if(moveNote(paper,target)){(button.disabled?(offset<0?later:earlier):button).focus();}}
  earlier.onclick=()=>step(-1,earlier);later.onclick=()=>step(1,later);
  handle.addEventListener('dragstart',event=>event.preventDefault());
  handle.addEventListener('pointerdown',event=>{
    if(event.button!==0||handle.disabled||!movable()||!manualList().includes(paper))return;
    event.preventDefault();stopDrag();handle.focus({preventScroll:true});
    touch={id:event.pointerId,x:event.clientX,y:event.clientY,paper};handle.setPointerCapture?.(event.pointerId);
  });
  handle.addEventListener('pointermove',event=>{
    if(touch?.id!==event.pointerId||touch.paper!==paper)return;
    if(!dragging&&Math.hypot(event.clientX-touch.x,event.clientY-touch.y)>8){dragging=paper;paper.card.classList.add('pin-dragging');}
    if(dragging){event.preventDefault();highlight(targetAt(document.elementFromPoint(event.clientX,event.clientY)));}
  });
  handle.addEventListener('pointerup',event=>{
    if(touch?.id!==event.pointerId)return;
    const from=dragging,to=targetAt(document.elementFromPoint(event.clientX,event.clientY))||dropTarget;
    stopDrag();moveNote(from,to);
  });
  handle.addEventListener('pointercancel',stopDrag);handle.addEventListener('lostpointercapture',stopDrag);
  controls.append(handle,earlier,later);meta.after(controls);Object.assign(paper,{moveControls:controls,dragHandle:handle,earlier,later});
}

const localDay = value => { const d = new Date(value); return Number.isFinite(d.getTime()) ? d.toDateString() : ''; };
const isToday = paper => localDay(paper.order) === new Date().toDateString();
function matchesFilter(paper, filter) {
  if (filter === 'trash') return !!paper.deleted;
  if (paper.deleted) return false;
  if (filter === 'archived') return paper.archived;
  if (paper.archived) return false;
  if (filter === 'image') return !!paper.image;
  if (filter === 'untagged') return !paper.tag;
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
extraFilters.forEach(([value,label])=>addFilter(filterSidebar,value,label));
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
const clearSearch=document.createElement('button');clearSearch.type='button';clearSearch.className='pin-clear-search';clearSearch.textContent='×';clearSearch.setAttribute('aria-label','Clear note search');clearSearch.hidden=true;
el('#findNotes')?.after(clearSearch);clearSearch.onclick=()=>{el('#findNotes').value='';arrange();el('#findNotes').focus();};
document.getElementById('pinSort')?.addEventListener('change',()=>{
  try{kypynDataStore.setItem(key+'.pinboard-sort-v4',el('#pinSort').value);}catch{}
  arrange();
});
try{const savedSort=kypynDataStore.getItem(key+'.pinboard-sort-v4');if([...el('#pinSort').options].some(o=>o.value===savedSort))el('#pinSort').value=savedSort;}catch{}
const searchText=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase();

function focusBoardHeading(){const h=el('#pin-view-title');if(h&&!h.closest('[hidden],[inert]'))h.focus();}
function usableFocus(control){return control?.isConnected&&!control.disabled&&!control.closest('[hidden],[inert]')&&control.getClientRects().length>0;}
function announce(element,text){if(element&&element.textContent!==text)element.textContent=text;}
function arrange() {
  if(batchDepth){arrangePending=true;return;}
  const previous=document.activeElement, wasNote=previous?.closest('.paper'), wasFilter=previous?.matches('[data-filter]');
  const names=syncCategories();
  if(activeFilter.startsWith('tag:')&&!names.has(activeFilter.slice(4)))activeFilter='all';
  document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===activeFilter)));
  const query = searchText(el('#findNotes').value.trim()),terms=query.split(/\s+/).filter(Boolean);
  clearSearch.hidden=!query;
  const sort = document.getElementById('pinSort')?.value || 'newest';
  const newest = [...papers.values()].sort((a,b) => sort==='manual' ? manualCompare(a,b) : sort==='oldest' ? a.order-b.order : sort==='title' ? a.title.value.localeCompare(b.title.value) || b.order-a.order : sort==='pinned' ? Number(b.pinned)-Number(a.pinned) || b.order-a.order : b.order-a.order);
  const board=el('#board');
  let cursor=board.querySelector('.paper');
  for(const paper of newest){if(paper.card===cursor)cursor=cursor.nextElementSibling;else board.insertBefore(paper.card,cursor);}
  const visible=[],counts=new Map(),today=new Date().toDateString();
  const inc=name=>counts.set(name,(counts.get(name)||0)+1);
  for(const paper of newest){
    // Filter counters are independent of the search text, as before.
    if(paper.deleted)inc('trash');
    else if(paper.archived)inc('archived');
    else{inc('all');if(localDay(paper.order)===today)inc('today');if(paper.pinned)inc('important');if(paper.image)inc('image');inc(paper.tag?'tag:'+paper.tag:'untagged');}
    let show=matchesFilter(paper,activeFilter);
    if(show&&terms.length){
      const fields=[paper.title.value,paper.input.value,paper.tag,paper.color];
      if(!paper.searchFields||fields.some((v,i)=>v!==paper.searchFields[i])){
        paper.searchFields=fields;
        paper.searchIndex=searchText([...fields,noteColors.find(c=>c[0]===paper.color)?.[1]].join(' '));
      }
      show=terms.every(term=>paper.searchIndex.includes(term));
    }
    if(show)visible.push(paper);
    if(paper.card.hidden===show)paper.card.hidden=!show;
  }
  announce(el('#matchCount'),query ? visible.length + (visible.length === 1 ? ' match' : ' matches') : '');
  document.querySelectorAll('[data-filter]').forEach(button => {
    const count=button.querySelector('output');
    if(count){count.setAttribute('aria-live','off');announce(count,String(counts.get(button.dataset.filter)||0));}
  });
  const empty=el('#emptyBoard');if(empty){empty.hidden=visible.length>0;empty.querySelector('strong').textContent=activeFilter==='trash'?'Trash is empty':query?'No matching notes':'No notes to display';empty.querySelector('p').textContent=activeFilter==='trash'?'Saved notes moved to Trash can be restored here.':query?'Try another search or clear the current filter.':'Capture a new idea or choose another filter.';empty.querySelector('button').hidden=activeFilter==='trash';}
  const heading=el('#pin-view-title');if(heading)heading.textContent=activeFilter.startsWith('tag:')?activeFilter.slice(4):({all:'All Notes',today:'Today',important:'Important',archived:'Archived',image:'With image',untagged:'No category',trash:'Trash'}[activeFilter]||'All Notes');
  const count=el('#pin-visible-count');if(count)announce(count,visible.length+' '+(visible.length===1?'note':'notes'));
  el('#older').hidden=true;
  updateDraftControls();
  if(wasNote||wasFilter){if(usableFocus(previous)){if(document.activeElement!==previous)previous.focus({preventScroll:true});}else focusBoardHeading();}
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
  paper.id = id;card.dataset.noteId=id;
  paper.deleted=trashTime(item);paper.rank=rankOf(item);
  paper.recoveryHold=!!restoration;
  paper.recoverySource=restoration?.source||null;
  paper.order = item?.createdAt ?? (item ? legacyOrder : Date.now());
  paper.pinned = !!item?.pinned;
  paper.color = validColor(item?.color) ? item.color : (!item && preferredColor ? preferredColor : noteColors[(item ? legacyOrder : nextColorIndex++) % noteColors.length][0]);
  paper.archived=!!item?.archived;
  paper.tag=normalizeTag(item?.tag);
  const meta=document.createElement('div');meta.className='note-meta';
  const tagSelect=document.createElement('select');tagSelect.className='note-tag';tagSelect.setAttribute('aria-label','Note tag');
  paper.tagSelect=tagSelect;
  tagSelect.onchange=()=>{
    if(paper.deleted){tagSelect.value=paper.tag;return;}
    let next;
    if(tagSelect.value===createTagValue){
      const proposed=prompt('Name your new category (1–32 characters):','');
      if(proposed===null){tagSelect.value=paper.tag;return;}
      next=normalizeTag(proposed);
      if(!next){status.textContent='Enter a valid category name (1–32 characters).';tagSelect.value=paper.tag;return;}
      next=categoryNames().find(t=>t.toLocaleLowerCase()===next.toLocaleLowerCase())||next;
    }else next=normalizeTag(tagSelect.value);
    if(paper.baseline&&!mutateRecord(paper,current=>({...current,tag:next}))){tagSelect.value=paper.tag;return;}
    paper.tag=next;refresh();arrange();
  };
  const archive=document.createElement('button');archive.type='button';archive.className='archive-note';
  archive.onclick=()=>{
    if(paper.deleted){if(!mutateRecord(paper,current=>({...current,pinboardDeletedAt:null})))return;paper.deleted=null;refresh();arrange();el('#status').textContent='Note restored to its previous board.';return;}
    if(paper.saved===undefined){status.textContent='Save this note before archiving.';return;}
    if(hasDraft(paper)){status.textContent='Save changes before archiving.';return;}
    const next=!paper.archived;
    if(!mutateRecord(paper,current=>({...current,archived:next})))return;
    paper.archived=next;refresh();arrange();
  };
  meta.append(tagSelect,archive);card.insertBefore(meta,card.querySelector('footer'));initMoveControls(paper,meta);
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
      if (paper.deleted||paper.color === key) return;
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
  card.querySelector('header').insertBefore(pin, title);
  pin.onclick = () => {
    if(paper.deleted)return;
    const next = !paper.pinned;
    if (paper.baseline && !mutateRecord(paper,current=>({...current,pinned:next}))) return;
    paper.pinned = next;
    refresh();
    arrange();
  };
  papers.set(id, paper);
  input.value = item?.text || '';
  paper.savedImage=images.validRef(item?.pinImage);paper.image=paper.savedImage;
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
    const previous=document.activeElement, wasInCard=card.contains(previous);
    card.setAttribute('aria-label','Sticky note: '+(title.value.trim()||'Untitled'));
    const clean = !!paper.baseline && input.value === paper.saved && title.value === paper.savedTitle && images.same(paper.image,paper.savedImage) && !paper.imageBusy;
    pin.setAttribute('aria-pressed', String(paper.pinned));
    pin.title = paper.pinned ? 'Unpin note' : 'Pin note';
    pin.setAttribute('aria-label', pin.title);
    announce(status,paper.conflicted ? conflictMessage : clean ? (window.kypynNativeStorage?'✓ In working copy':'✓ Saved on this device') : recovery.auto&&!paper.recoveryHold&&saveable(paper)?'Autosave pending…':'Unsaved');
    title.readOnly=!!paper.deleted;input.readOnly=!!paper.deleted;pin.disabled=!!paper.deleted;tagSelect.disabled=!!paper.deleted;
    remove.setAttribute('aria-label',paper.deleted?'Delete note permanently':'Delete this note');remove.title=paper.deleted?'Delete permanently':'Move saved note to Trash';
    remove.textContent='×';
    if(paper.deleted)announce(status,'In Trash · restore or delete permanently');
    commit.disabled = !!paper.deleted || clean || !hasContent(paper) || paper.imageBusy;
    convert.disabled = !clean;
    convert.hidden = !clean;
    commit.hidden = clean||!!paper.deleted;
    duplicate.disabled = !!paper.deleted||!hasContent(paper) || paper.imageBusy;duplicate.hidden=!!paper.deleted;
    card.dataset.pinned = String(paper.pinned);
    card.dataset.color = paper.color;
    card.dataset.archived=String(paper.archived);card.dataset.deleted=String(!!paper.deleted);tagSelect.value=paper.tag;archive.textContent=paper.deleted?'Restore note':paper.archived?'Restore':'Archive';archive.disabled=!paper.baseline||paper.imageBusy;convert.disabled=!!paper.deleted||!clean||paper.archived||!!paper.image;convert.hidden=!!paper.deleted||!clean||paper.archived;convert.title=paper.image?'Remove the image attachment before converting this note into a task.':'';
    for (const [key,swatch] of swatches){swatch.setAttribute('aria-pressed',String(key === paper.color));swatch.disabled=!!paper.deleted;}
    imageControl.render();
    checkpoint(paper);
    updateDraftControls();
    if(wasInCard&&!usableFocus(previous)){if(usableFocus(title))title.focus({preventScroll:true});else focusBoardHeading();}
  }
  paper.refresh = refresh;
  input.oninput = title.oninput = () => {paper.recoveryHold=false;refresh();};
  add.onclick = newNote;
  paper.commit = commit.onclick = (options) => {
    if (!saveable(paper)) return false;
    if (!mutateRecord(paper,current=>draftRecord(paper,current))) return false;
    finishCommit(paper,paper.baseline);if(!options?.automatic)arrange();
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
    if(paper.baseline&&!paper.deleted){
      if(hasDraft(paper)){status.textContent='Save or duplicate your draft before moving this note to Trash.';return;}
      if(!confirm('Move this saved note to Trash? You can restore it later.'))return;
      const deleted=Date.now();if(!mutateRecord(paper,current=>({...current,pinboardDeletedAt:deleted})))return;
      paper.deleted=deleted;refresh();arrange();el('#status').textContent='Note moved to Trash.';return;
    }
    if(paper.deleted){
      if(!confirm('Permanently delete this note? This cannot be undone. '+(paper.image?.kind==='cloud'?'The uploaded image remains in Private Files.':'')))return;
      if(!mutateRecord(paper,()=>null))return;
    }else if(hasContent(paper)&&!confirm('Discard this unsaved draft? It will not appear in Trash.'))return;
    const hadFocus=card.contains(document.activeElement);
    clearTimeout(paper.autoTimer);recovery.clear(paper);imageControl.dispose();card.remove();
    papers.delete(id);
    if (!papers.size&&activeFilter!=='trash') newNote();
    else if(hadFocus)focusBoardHeading();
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
  withBoardBatch(()=>{
    const initialRecovery=!recoveryInitialized?recovery.entries(true):[];
    const saved = new Map(read().filter(item => item&&!item.task).map(item => [item.id,item]));
    for (const [id,paper] of papers) {
      if (!paper.baseline) continue;
      const item = saved.get(id);
      if (hasDraft(paper)) {
        if (!sameRecord(item??null,paper.baseline)) { paper.conflicted=true; clearTimeout(paper.autoTimer); paper.status.textContent=conflictMessage; }
        continue;
      }
      if (!item) { clearTimeout(paper.autoTimer);recovery.clear(paper);paper.imageControl.dispose();paper.card.remove(); papers.delete(id); continue; }
      if(!paper.conflicted&&sameRecord(item,paper.baseline))continue;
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
      paper.deleted=trashTime(item);paper.rank=rankOf(item);paper.savedImage=images.validRef(item.pinImage);paper.image=paper.savedImage;
      paper.refresh();
    }
    let legacyOrder = 0;
    for (const [id,item] of saved) {
      if (!papers.has(id)) addPaper(item, legacyOrder);
      legacyOrder++;
    }
    nextColorIndex = Math.max(nextColorIndex, legacyOrder);
    if(!recoveryInitialized){recoveryInitialized=true;restoreEntries(initialRecovery,false);}
    if (!papers.size) addPaper();
    arrange();
    el('#status').textContent = '';
  });
  updateRecoveryButton();
 }catch{
   el('#status').textContent='Browser storage is unavailable.';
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
    const copy=otherTab||!!trashTime(current)||!sameRecord(current,baseline)||!!(existing&&hasDraft(existing));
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
