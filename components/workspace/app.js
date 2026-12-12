const kypynDataStore=new URLSearchParams(location.search).has('demo')?sessionStorage:(window.kypynNativeStorage||localStorage);
const STORAGE_KEY = (new URLSearchParams(location.search).has("demo") ? "seedlin.masrur.documents.v1" : "seedlin.workspace.v1");

const now = () => new Date().toISOString();
const makeId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const starterPage = () => window.kypynNativeStorage ? {id:makeId(),title:'',content:'',pinned:false,createdAt:now(),updatedAt:now()} : ({
  id: makeId(),
  title: "Welcome to Kypyn",
  content: "This is your private patch of digital soil. Use it for meeting notes, early ideas, research, or the plans you are not ready to share yet.\n\nCreate another page with the + button. Everything saves automatically in this browser.",
  pinned: true,
  createdAt: now(),
  updatedAt: now(),
});

const defaultState = () => {
  const page = starterPage();
  if (new URLSearchParams(location.search).has("demo")) {
    const samples=[
      ["Website launch plan","Projects","Prepared by Alex Morgan · Horizon Studio · Demo\n\nObjective: Help new members find their first project within two minutes.\n\nMilestones\n1. Review the design with Sam.\n2. Test signup on mobile.\n3. Publish the welcome guide."],
      ["Meeting notes","Meetings","Sample project check-in\n\nPriya will confirm catering. Alex will share the volunteer roster. Sam will prepare the welcome slides.\n\nNext action: Review the accessibility checklist."],
      ["Volunteer handbook","Resources","Community day · Demo\n\nArrive 30 minutes early. Check in at the main entrance and collect your name tag. Jordan will brief the volunteers."]];
    const pages=samples.map(([title,folder,content],i)=>({id:makeId(),title,folder,content,pinned:i===0,createdAt:now(),updatedAt:now()}));
    return {pages,activeId:pages[0].id,theme:"light"};

  }
  return { pages: [page], activeId: page.id, theme: "light" };
};

function loadState() {
  try {
    const saved = JSON.parse(kypynDataStore.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.pages) && saved.pages.length) { for (const page of saved.pages) { if (/^Welcome to (?:SEEDLIN|SURMA|Usmate|InfyMates)$/i.test(page.title) && typeof page.content === "string" && page.content.startsWith("This is your private patch of digital soil.")) page.title = "Welcome to Kypyn"; } return saved; }
  } catch (_) {
    if(window.kypynNativeStorage)throw _;
    // A malformed local value should not prevent the app from opening.
  }
  return defaultState();
}

let state = loadState();
let docFilter="all", docFolder="";
const docDefaultFolders=["Projects","Meetings","Reports","Plans & Strategies","Resources","Archive"];
function ensureDocFolders(){if(!Array.isArray(state.folders))state.folders=[...docDefaultFolders];}ensureDocFolders();
let saveTimer;
let toastTimer;

const elements = Object.fromEntries([
  "pageList", "searchInput", "newPageButton", "titleInput", "contentInput",
  "wordCount", "updatedAt", "saveStatus", "pinButton", "deleteButton",
  "themeButton", "exportButton", "importInput", "toast", "sidebar",
  "openSidebar", "closeSidebar",
].map((id) => [id, document.getElementById(id)]));

function activePage() {
  return state.pages.find((page) => page.id === state.activeId) ?? state.pages[0];
}

function persist() {
  kypynDataStore.setItem(STORAGE_KEY, JSON.stringify(state));
  elements.saveStatus.textContent = window.kypynNativeStorage ? "Working copy · see cloud status" : "Saved locally";
}

function queueSave() {
  elements.saveStatus.textContent = "Saving…";
  clearTimeout(saveTimer);
  if(window.kypynNativeStorage)persist();else saveTimer = setTimeout(persist, 250);
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 2200);
}

function wordCount(text) {
  const words = text.trim().match(/\S+/g)?.length ?? 0;
  return `${words} ${words === 1 ? "word" : "words"}`;
}

function renderList() {
  const query = elements.searchInput.value.trim().toLowerCase();
  const pages = [...state.pages]
    .filter((page) => `${page.title} ${page.content}`.toLowerCase().includes(query) && (!docFolder || (page.folder||"")===docFolder) && (docFilter!=="starred"||page.pinned))
    .sort((a,b)=>document.getElementById("docSort")?.value==="title"?String(a.title||"").localeCompare(String(b.title||"")):(docFilter==="recent"?0:Number(b.pinned)-Number(a.pinned))||String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));

  elements.pageList.replaceChildren();
  renderDocExtras();
  if (!pages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "No documents to display. Create a new document or adjust your search or folder filter."; const create = document.createElement("button"); create.type = "button"; create.textContent = "＋ New Document"; create.addEventListener("click", () => document.getElementById("docNew").click()); empty.append(document.createElement("br"), create);
    elements.pageList.append(empty);
    return;
  }

  for (const page of pages) {
    const button = document.createElement("button");
    button.className = `page-item${page.id === state.activeId ? " active" : ""}`;
    button.dataset.id = page.id;
    const label = document.createElement("strong");
    label.textContent = page.title.trim() || "Untitled idea";
    button.append(label);
    if (page.pinned) {
      const pin = document.createElement("small");
      pin.textContent = "●";
      pin.title = "Pinned";
      button.append(pin);
    }
    elements.pageList.append(button);
  }
}

function renderEditor() {
  const page = activePage();
  state.activeId = page.id;
  elements.titleInput.value = page.title;
  elements.contentInput.value = page.content;
  elements.wordCount.textContent = wordCount(page.content);
  elements.updatedAt.textContent = `Updated ${new Date(page.updatedAt).toLocaleString()}`;
  elements.pinButton.textContent = page.pinned ? "Unpin" : "Pin";
  renderList();
}

function updateActivePage(patch) {
  const page = activePage();
  Object.assign(page, patch, { updatedAt: now() });
  elements.wordCount.textContent = wordCount(page.content);
  elements.updatedAt.textContent = `Updated ${new Date(page.updatedAt).toLocaleString()}`;
  renderList();
  queueSave();
}

function createPage() {
  const page = { id: makeId(), title: "", content: "", folder:docFolder, pinned: false, createdAt: now(), updatedAt: now() };
  state.pages.push(page);
  state.activeId = page.id;
  elements.searchInput.value = "";
  renderEditor();
  elements.titleInput.focus();
  queueSave();
}

function deletePage() {
  const page = activePage();
  if (state.pages.length === 1) {
    if(window.kypynNativeStorage&&!confirm("Clear this private cloud document? Export a backup first if needed."))return;
    page.title = "";
    page.content = "";
    page.pinned = false;
    page.updatedAt = now();
    renderEditor();
    queueSave();
    showToast("Page cleared");
    return;
  }
  if (!confirm(`Delete “${page.title || "Untitled document"}” from ${window.kypynNativeStorage?"the private cloud workspace":"this browser"}? Export a backup first if you need to keep it.`)) return;
  state.pages = state.pages.filter((item) => item.id !== page.id);
  state.activeId = state.pages[0].id;
  renderEditor();
  queueSave();
  showToast("Document deleted");
}

function exportWorkspace() {
  persist();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = `kypy-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
  showToast("Workspace exported");
}

async function importWorkspace(file) {
  if(window.kypynNativeStorage){showToast("Native cloud import is not enabled. Your existing documents were not changed.");elements.importInput.value="";return;}
  try {
    const candidate = JSON.parse(await file.text());
    if (!candidate || !Array.isArray(candidate.pages) || !candidate.pages.length) throw new Error("Invalid workspace");
    const validPages = candidate.pages.every((page) => typeof page.id === "string" && typeof page.title === "string" && typeof page.content === "string");
    if (!validPages) throw new Error("Invalid pages");
    state = {
      pages: candidate.pages,
      activeId: candidate.pages.some((page) => page.id === candidate.activeId) ? candidate.activeId : candidate.pages[0].id,
      theme: candidate.theme === "dark" ? "dark" : "light",
      folders:Array.isArray(candidate.folders)?candidate.folders.filter(x=>typeof x==="string"):undefined,
    };
    ensureDocFolders();
    applyTheme();
    renderEditor();
    persist();
    showToast("Workspace imported");
  } catch (_) {
    showToast("Select a valid Kypyn document backup in JSON format.");
  } finally {
    elements.importInput.value = "";
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
}

elements.newPageButton.addEventListener("click", createPage);
elements.titleInput.addEventListener("input", (event) => updateActivePage({ title: event.target.value }));
elements.contentInput.addEventListener("input", (event) => updateActivePage({ content: event.target.value }));
elements.searchInput.addEventListener("input", ()=>{document.querySelector('.doc-page-browser').open=true;renderList()});
document.getElementById('docSort').addEventListener('change',()=>{document.querySelector('.doc-page-browser').open=true;renderList();});
elements.pageList.addEventListener("click", (event) => {
  const item = event.target.closest(".page-item");
  if (!item) return;
  state.activeId = item.dataset.id;
  renderEditor();
  queueSave();
  elements.sidebar.classList.remove("open");
});
elements.pinButton.addEventListener("click", () => {
  updateActivePage({ pinned: !activePage().pinned });
  elements.pinButton.textContent = activePage().pinned ? "Unpin" : "Pin";
});
elements.deleteButton.addEventListener("click", deletePage);
elements.themeButton.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  applyTheme();
  queueSave();
});
elements.exportButton.addEventListener("click", exportWorkspace);
elements.importInput.addEventListener("change", (event) => event.target.files[0] && importWorkspace(event.target.files[0]));
elements.openSidebar.addEventListener("click", () => elements.sidebar.classList.add("open"));
elements.closeSidebar.addEventListener("click", () => elements.sidebar.classList.remove("open"));
if(!window.kypynNativeStorage)window.addEventListener("beforeunload", persist);

applyTheme();
renderEditor();

const templates={
'Report':'Executive summary\n\nBackground\n\nMethodology\n\nFindings\n\nRecommendations\n\nReferences',
'Meeting Notes':'Date and time:\nAttendees:\n\nAgenda\n\nDiscussion\n\nDecisions\n\nAction items and owners',
'Proposal':'Overview\n\nObjectives\n\nScope\n\nDeliverables\n\nTimeline\n\nBudget\n\nRisks',
'Lesson Plan':'Learning objectives\n\nMaterials\n\nIntroduction\n\nActivities\n\nAssessment\n\nReflection',
'Newsletter':'Edition and date\n\nMain story\n\nUpdates\n\nUpcoming events\n\nContact',
'Checklist':'☐ First task\n☐ Second task\n☐ Third task'
};
document.getElementById('quickNewDoc').onclick=createPage;
document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>{createPage();updateActivePage({title:b.dataset.template,content:templates[b.dataset.template]});renderEditor();showToast('Template created');});

function renderDocExtras(){ensureDocFolders();const $=id=>document.getElementById(id);const p=activePage();$('docCountAll').textContent=state.pages.length;$('docCountMine').textContent=state.pages.length;$('docCountStar').textContent=state.pages.filter(x=>x.pinned).length;$('docTabTitle').textContent=p.title||'Untitled document';const nav=$('docFolders');nav.replaceChildren();for(const [i,f] of state.folders.entries()){const b=document.createElement('button');b.type='button';b.className='doc-folder';b.setAttribute('aria-pressed',String(docFolder===f));const icon=document.createElement('span');icon.textContent='📁';icon.style.color=['#2889dc','#e3ac13','#35a663','#8555d6','#eb8b36','#8c9bab'][i%6];const name=document.createElement('span');name.textContent=f;const count=document.createElement('small');count.textContent=state.pages.filter(x=>x.folder===f).length+' items';b.append(icon,name,count);b.onclick=()=>{docFolder=docFolder===f?'':f;renderList()};nav.append(b)}const select=$('docMoveFolder');select.replaceChildren(new Option('Unfiled',''),...state.folders.map(f=>new Option(f,f)));select.value=p.folder||'';const rows=$('docRecentRows');rows.replaceChildren();for(const x of [...state.pages].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,6)){const tr=document.createElement('tr');const td=document.createElement('td'),b=document.createElement('button');b.type='button';b.textContent='▤  '+(x.title||'Untitled document');b.onclick=()=>{state.activeId=x.id;renderEditor();queueSave()};td.append(b);tr.append(td);for(const value of [x.folder||'Unfiled',x.updatedAt?new Date(x.updatedAt).toLocaleString():'—',x.pinned?'★':'☆']){const c=document.createElement('td');c.textContent=value;tr.append(c)}rows.append(tr)}}
document.querySelectorAll('[data-doc-filter]').forEach(b=>b.onclick=()=>{docFilter=b.dataset.docFilter;docFolder='';document.querySelectorAll('[data-doc-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.docFilter===docFilter)));renderList()});
document.getElementById('docNew').onclick=createPage;document.getElementById('docTabNew').onclick=createPage;
document.getElementById('docNewFolder').onclick=()=>{const f=prompt('Folder name')?.trim();if(!f)return;if(state.folders.includes(f)){showToast('Folder already exists');return}state.folders.push(f.slice(0,100));docFolder=f.slice(0,100);renderList();queueSave()};
document.getElementById('docMoveFolder').onchange=e=>updateActivePage({folder:e.target.value});
document.getElementById('docSave').onclick=()=>{persist();if(window.kypynNativeFlush){void window.kypynNativeFlush();showToast('Check cloud status for confirmation.');}else showToast('Saved in browser. Connected folder synchronisation follows your storage settings.')};
document.getElementById('docDownload').onclick=()=>{const p=activePage(),a=document.createElement('a'),url=URL.createObjectURL(new Blob([p.content],{type:'text/plain;charset=utf-8'}));a.href=url;a.download=(p.title||'Untitled document').replace(/[\\/:*?"<>|]/g,'_')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
document.getElementById('docShared').onclick=()=>{const b=document.querySelector('.kypy-share-trigger');if(b)b.click();else showToast('Sharing is unavailable. Check your account session and the sharing settings.')};
document.getElementById('docStorage').onclick=()=>{const b=document.querySelector('.kypy-storage-trigger');if(b)b.click();else showToast('Storage controls could not open. Reload Documents and try again. Keep a backup of your work.')};
document.getElementById('docFont').onchange=e=>elements.contentInput.style.fontFamily=e.target.value;
document.getElementById('docSize').onchange=e=>elements.contentInput.style.fontSize=e.target.value+'px';
document.querySelectorAll('[data-doc-edit]').forEach(b=>b.onclick=()=>{const t=elements.contentInput,k=b.dataset.docEdit;t.focus();if(k==='undo'||k==='redo'){document.execCommand(k);return}const a=t.selectionStart,z=t.selectionEnd,selected=t.value.slice(a,z),pair={heading:['## ',''],bold:['**','**'],italic:['*','*'],list:['- ','']}[k];t.setRangeText(pair[0]+selected+pair[1],a,z,'end');t.dispatchEvent(new Event('input',{bubbles:true}))});

if(window.kypynNativeStorage)window.kypynNativeEditorReady=true;
