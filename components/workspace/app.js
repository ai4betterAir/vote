const STORAGE_KEY = (new URLSearchParams(location.search).has("demo") ? "seedlin.masrur.documents.v1" : "seedlin.workspace.v1");

const now = () => new Date().toISOString();
const makeId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const starterPage = () => ({
  id: makeId(),
  title: "Welcome to Kypy",
  content: "This is your private patch of digital soil. Use it for meeting notes, early ideas, research, or the plans you are not ready to share yet.\n\nCreate another page with the + button. Everything saves automatically in this browser.",
  pinned: true,
  createdAt: now(),
  updatedAt: now(),
});

const defaultState = () => {
  const page = starterPage();
  if (new URLSearchParams(location.search).has("demo")) {
    page.title = "2025 Community Engagement Report";
    page.content = "Prepared by Dr Masrur Ahmed · Demo document\n\nExecutive summary\nIn this example, community programmes reached 12,640 participants across 38 programmes, with 92% satisfaction. Participation grew 24% year on year.\n\nKey takeaways\nExpand volunteer training, review feedback with coordinators and agree next quarter’s programme schedule.";
  }
  return { pages: [page], activeId: page.id, theme: "light" };
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.pages) && saved.pages.length) { for (const page of saved.pages) { if (/^Welcome to (?:SEEDLIN|SURMA|Usmate|InfyMates)$/i.test(page.title) && typeof page.content === "string" && page.content.startsWith("This is your private patch of digital soil.")) page.title = "Welcome to Kypy"; } return saved; }
  } catch (_) {
    // A malformed local value should not prevent the app from opening.
  }
  return defaultState();
}

let state = loadState();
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  elements.saveStatus.textContent = "Saved locally";
}

function queueSave() {
  elements.saveStatus.textContent = "Saving…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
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
    .filter((page) => `${page.title} ${page.content}`.toLowerCase().includes(query))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  elements.pageList.replaceChildren();
  if (!pages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "No ideas found";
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
  const page = { id: makeId(), title: "", content: "", pinned: false, createdAt: now(), updatedAt: now() };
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
    page.title = "";
    page.content = "";
    page.pinned = false;
    page.updatedAt = now();
    renderEditor();
    queueSave();
    showToast("Page cleared");
    return;
  }
  if (!confirm(`Delete “${page.title || "Untitled idea"}”?`)) return;
  state.pages = state.pages.filter((item) => item.id !== page.id);
  state.activeId = state.pages[0].id;
  renderEditor();
  queueSave();
  showToast("Page deleted");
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
  try {
    const candidate = JSON.parse(await file.text());
    if (!candidate || !Array.isArray(candidate.pages) || !candidate.pages.length) throw new Error("Invalid workspace");
    const validPages = candidate.pages.every((page) => typeof page.id === "string" && typeof page.title === "string" && typeof page.content === "string");
    if (!validPages) throw new Error("Invalid pages");
    state = {
      pages: candidate.pages,
      activeId: candidate.pages.some((page) => page.id === candidate.activeId) ? candidate.activeId : candidate.pages[0].id,
      theme: candidate.theme === "dark" ? "dark" : "light",
    };
    applyTheme();
    renderEditor();
    persist();
    showToast("Workspace imported");
  } catch (_) {
    showToast("That file is not a valid Kypy export");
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
elements.searchInput.addEventListener("input", renderList);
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
window.addEventListener("beforeunload", persist);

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
