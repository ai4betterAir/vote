(()=>{"use strict";
// Optional activity collector is separately consent-gated and never blocks the mobile interface.
const mobileScriptUrl=document.currentScript?.src;
if(mobileScriptUrl&&!document.documentElement.hasAttribute('data-cloud-pilot')){const url=new URL("kypyn-activity.js?v=1",mobileScriptUrl);void import(url.href).catch(()=>{});}

const mq=matchMedia("(max-width:760px)");
function toggle(target,label,cls){const b=document.createElement("button");b.type="button";b.className="kypy-mobile-toggle "+cls;b.setAttribute("aria-expanded","false");if(!target.id)target.id="kypy-mobile-"+cls;b.setAttribute("aria-controls",target.id);b.textContent=label+" ▾";return b}
const header=document.querySelector("body > .topbar,body > .wb-nav,body > .navy-nav,body > .connect-top");
const nav=header?.querySelector(".main-nav,.nav,.surma-links,.pin-links,.connect-top-links")||header?.querySelector("nav");
if(header&&nav){const b=toggle(nav,"Menu","mobile-menu-toggle");header.classList.add("kypy-mobile-header");nav.classList.add("kypy-mobile-nav");header.append(b);const set=open=>{header.classList.toggle("mobile-nav-open",open);b.setAttribute("aria-expanded",String(open));if(!open)nav.querySelectorAll("details[open]").forEach(d=>d.open=false)};b.onclick=()=>set(b.getAttribute("aria-expanded")!=="true");document.addEventListener("keydown",e=>{if(e.key==="Escape"&&mq.matches&&b.getAttribute("aria-expanded")==="true"){set(false);b.focus()}});document.addEventListener("click",e=>{if(mq.matches&&!header.contains(e.target))set(false)});mq.addEventListener("change",()=>set(false))}
const side=document.querySelector(".layout > aside.sidebar,.wb-layout > .wb-sidebar,.event-layout > .sidebar,.pin-layout > .board-sidebar,.doc-reference-shell > .doc-navigation,.meeting-shell > .meeting-nav");
if(side){const b=toggle(side,"Workspace filters & navigation","mobile-sidebar-toggle");side.classList.add("kypy-mobile-sidebar");side.prepend(b);const set=open=>{side.classList.toggle("mobile-sidebar-open",open);b.setAttribute("aria-expanded",String(open))};b.onclick=()=>set(b.getAttribute("aria-expanded")!=="true");mq.addEventListener("change",()=>set(false))}
const chat=document.querySelector("#chatDashboard");if(chat){const tabs=document.createElement("nav");tabs.className="mobile-chat-tabs";tabs.setAttribute("aria-label","Chat panels");const controls=[];function select(k){chat.dataset.mobilePanel=k;controls.forEach(([id,b])=>b.setAttribute("aria-pressed",String(k===id)))}for(const [k,label,selector] of [["chats","Chats",".conversations"],["thread","Conversation",".conversation"],["members","Members",".members"]]){const p=chat.querySelector(selector);if(!p)continue;const b=document.createElement("button");b.type="button";b.textContent=label;p.id=p.id||"mobile-chat-"+k;b.setAttribute("aria-controls",p.id);b.onclick=()=>select(k);controls.push([k,b]);tabs.append(b)}chat.before(tabs);select("chats");chat.addEventListener("click",e=>{if(mq.matches&&e.target.closest(".chat-row"))select("thread")});document.getElementById("dialogForm")?.addEventListener("submit",()=>{if(mq.matches&&document.getElementById("dialogTitle")?.textContent==="New Chat")queueMicrotask(()=>{if(!document.getElementById("dialog")?.open)select("thread")})})}

/* Mobile app navigation, focus editors and keyboard-aware layout. */
const script=document.currentScript;
const root=new URL("../",script.src);
const url=new URL(location.href),rel=url.pathname.slice(root.pathname.length),surface=document.documentElement.dataset.surface||"";
const demo=url.searchParams.has("demo")||rel==="demo.html";
const iconPaths={home:'<path d="m3 10 9-7 9 7v11h-6v-8H9v8H3z"/>',workspace:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',chat:'<path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.9-5A9 9 0 1 1 21 11z"/>',profile:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="9" r="3"/><path d="M5 19c1-6 13-6 14 0"/>'};
function mobileIcon(k){const box=document.createElement("span");box.className="mobile-nav-icon";box.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+iconPaths[k]+'</svg>';return box}
const tools=[["personal","Pinboard","pins","#ed9e0b"],["whiteboard","WeavlyBoard","board","#079b85"],["my-to-do","My To-Do","tasks","#1968d4"],["workspace","Docs & Files","docs","#8247df"],["team-management","TeamMates","projects","#1968d4"],["event-management","EventMate","events","#073777"],["voting","Polls & Decisions","polls","#139b48"],["connect","Connect","meet","#8247df"],...(demo?[]:[["lockmate","LockMate","lockmate","#176b49"]])];
function route(real,sample){return new URL(demo?"demo.html#"+sample:real,root).href}
const primaryRoutes=[["dashboard.html","My Dashboard","home"],["calendar.html","My Calendar","calendar"],["cloud.html","Cloud Workspace","home"],...tools.map(([path,label,sample])=>["components/"+path+"/",label,sample])];
function canonicalPath(path){return path.replace(/index\.html$/,"").replace(/\/$/,"");}
function activeWorkspacePath(){const path=canonicalPath(rel);if(/^components\/archive(?:\/|$)/.test(path))return "components/workspace";if(/^components\/(meetings|chatmates)(?:\/|$)/.test(path))return "components/connect";if(/^components\/team-management\//.test(path))return "components/team-management";return path;}
function syncWorkspaceNavigation(){
 const current=activeWorkspacePath();
 for(const menu of document.querySelectorAll('[aria-label="Main navigation"] details > :is(.menu,.surma-menu,.wb-menu,.connect-dropdown)')){
  const links=[...menu.querySelectorAll("a[href]")];
  if(!links.some(a=>canonicalPath(new URL(a.href).pathname).endsWith("/components/personal")))continue;
  for(const [path,label,sample] of primaryRoutes){
   const target=canonicalPath(new URL(path,root).pathname);
   let a=links.find(a=>canonicalPath(new URL(a.href).pathname)===target);
   if(!a){a=document.createElement("a");a.href=route(path,sample);a.textContent=label;menu.append(a);}
   if(!demo&&canonicalPath(path)===current)a.setAttribute("aria-current","page");else if(!demo)a.removeAttribute("aria-current");
   if(demo){a.href=route(path,sample);a.dataset.demoRoute=sample;a.dataset.connectRoute=sample;}
  }
  const summary=menu.parentElement.querySelector("summary");
  if(summary){if(menu.querySelector('[aria-current="page"]'))summary.classList.add("kypyn-workspace-active");else summary.classList.remove("kypyn-workspace-active");}
 }
}

const authPage=!!document.body.dataset.authMode;
if(!authPage&&window.self===window.top){
const bar=document.createElement("nav");bar.className="kypy-bottom-nav";bar.setAttribute("aria-label","Mobile main navigation");const sheet=document.createElement("dialog");sheet.className="mobile-workspace-sheet";sheet.setAttribute("aria-labelledby","mobile-workspace-title");const heading=document.createElement("div");heading.className="mobile-sheet-heading";const h=document.createElement("h2");h.id="mobile-workspace-title";h.textContent="Your workspace";const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Close workspaces");close.onclick=()=>sheet.close();heading.append(h,close);const grid=document.createElement("div");grid.className="mobile-sheet-grid";for(const [path,name,key,color] of [["dashboard.html","My Dashboard","home","#176b49"],["cloud.html","Cloud Workspace","home","#176b49"],...tools]){const a=document.createElement("a");const dest=path.endsWith(".html")?path:"components/"+path+"/";a.href=route(dest,key);if(!demo&&canonicalPath(dest)===activeWorkspacePath())a.setAttribute("aria-current","page");a.style.setProperty("--tool-color",color);const mark=document.createElement("span");mark.className="mobile-sheet-dot";mark.setAttribute("aria-hidden","true");a.append(mark,document.createTextNode(name));grid.append(a)}sheet.id="kypyn-mobile-workspaces";sheet.append(heading,grid);if(!demo){const extra=document.createElement('div');extra.className='mobile-sheet-extra';for(const [file,label] of [['notifications.html','Notifications & reminders'],['collaboration.html','Collaboration'],['direct-chat.html','Private conversations']]){const a=document.createElement('a');a.href=new URL(file,root).href;a.textContent=label;if(rel===file)a.setAttribute('aria-current','page');extra.append(a)}sheet.append(extra);}document.body.append(sheet);let active="home";function syncActive(){const hash=location.hash.slice(1);active=rel==="demo.html"?(["calendar","chat","profile"].includes(hash)?hash:hash&&hash!=="home"?"workspace":"home"):(/^direct-(chat|attachments)\.html$/.test(rel)||(rel==='team-cloud.html'&&url.searchParams.get('view')==='chat')||/^components\/chatmates\//.test(rel)||(/^components\/(connect|meetings)\//.test(rel)&&url.searchParams.get("tab")==="chat"))?"chat":rel==="calendar.html"?"calendar":/^(profile|settings)\.html$/.test(rel)?"profile":rel.startsWith("components/")||["cloud.html","dashboard.html","team-cloud.html","collaboration.html","record-collaboration.html","record-access.html","notifications.html","reminder-inbox.html","activity-inbox.html"].includes(rel)?"workspace":"home";bar.querySelectorAll("[data-tab]").forEach(a=>{if(a.dataset.tab===active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")})}
for(const [key,name,href] of [["home","Home",route("index.html","home")],["workspace","Workspace",null],["calendar","Calendar",route("calendar.html","calendar")],["chat","Chat",route("components/connect/?tab=chat","chat")],["profile","Profile",route("profile.html","profile")]]){const a=document.createElement(href?"a":"button");if(href)a.href=href;else{a.type="button";a.setAttribute("aria-haspopup","dialog");a.setAttribute("aria-controls",sheet.id);a.setAttribute("aria-expanded","false");a.onclick=()=>{if(!sheet.open){sheet.showModal();a.setAttribute("aria-expanded","true")}};sheet.addEventListener("close",()=>a.setAttribute("aria-expanded","false"))}a.dataset.tab=key;a.append(mobileIcon(key),document.createTextNode(name));bar.append(a)}
document.body.append(bar);document.body.classList.add("has-mobile-bottom-nav");syncActive();window.addEventListener("hashchange",syncActive);sheet.addEventListener("click",e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()}});mq.addEventListener("change",()=>{if(!mq.matches&&sheet.open)sheet.close()});
}
const editor=document.querySelector(".doc-reference-shell .workspace")||document.querySelector(".wb-content");
let focusOpen=false,focusButton,priorFocus,scrollY=0;
function exitFocus(){if(!focusOpen)return;focusOpen=false;editor.classList.remove("mobile-editor-focused");document.body.classList.remove("mobile-editing");focusButton.setAttribute("aria-pressed","false");focusButton.textContent=editor.classList.contains("wb-content")?"Full-screen board":"Full-screen editor";window.scrollTo(0,scrollY);priorFocus?.focus({preventScroll:true})}
if(editor){const board=editor.classList.contains("wb-content");focusButton=document.createElement("button");focusButton.type="button";focusButton.className="mobile-focus-button";focusButton.textContent=board?"Full-screen board":"Full-screen editor";focusButton.setAttribute("aria-pressed","false");focusButton.onclick=()=>{if(focusOpen){exitFocus();return}if(!mq.matches)return;scrollY=window.scrollY;priorFocus=document.activeElement;focusOpen=true;editor.classList.add("mobile-editor-focused");document.body.classList.add("mobile-editing");focusButton.textContent="← Exit full screen";focusButton.setAttribute("aria-pressed","true");focusButton.focus({preventScroll:true})};editor.prepend(focusButton);
if(board){const full=document.getElementById("wbFull");full?.addEventListener("click",e=>{if(mq.matches){e.preventDefault();e.stopImmediatePropagation();focusButton.click()}},true);const quick=document.createElement("div");quick.className="mobile-board-quick";for(const [id,label] of [["undo","Undo"],["redo","Redo"],["save","Save"]]){const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>document.getElementById(id)?.click();quick.append(b)}editor.querySelector(".wb-toolbar")?.append(quick)}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&focusOpen&&!document.querySelector("dialog[open]"))exitFocus()});mq.addEventListener("change",()=>{if(!mq.matches)exitFocus()});
}
/* Keep editors and dialog fields visible when mobile keyboards resize the viewport. */
const vv=window.visualViewport;let largest=window.innerHeight;
function viewport(){if(!mq.matches){document.body.classList.remove("mobile-keyboard-open");return}const height=vv?.height||window.innerHeight,top=vv?.offsetTop||0;document.documentElement.style.setProperty("--mobile-viewport-height",Math.round(height)+"px");document.documentElement.style.setProperty("--mobile-viewport-top",Math.round(top)+"px");const editable=document.activeElement?.matches("textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color])");if(!editable)largest=Math.max(window.innerHeight,height);const keyboard=!!editable&&(Math.max(largest,window.innerHeight)-height>100);document.body.classList.toggle("mobile-keyboard-open",keyboard);if(keyboard&&!focusOpen){const a=document.activeElement,r=a.getBoundingClientRect();if(r.bottom>top+height-16||r.top<top+12)a.scrollIntoView({block:"nearest",behavior:"instant"})}}
vv?.addEventListener("resize",viewport);vv?.addEventListener("scroll",viewport);window.addEventListener("resize",viewport);window.addEventListener("orientationchange",()=>{largest=window.innerHeight;viewport()});document.addEventListener("focusin",()=>{viewport();setTimeout(viewport,300)});document.addEventListener("focusout",()=>setTimeout(viewport,120));viewport();


// Group workspace entry points without changing the original local-data routes.
function consolidateMenus(){
 for(const menu of document.querySelectorAll('[aria-label="Main navigation"] details > :is(.menu,.surma-menu,.wb-menu,.connect-dropdown)')){
  if(![...menu.querySelectorAll("a[href]")].some(a=>new URL(a.href,location.href).pathname.endsWith("/components/personal/")))continue;
  const links=[...menu.querySelectorAll("a[href]")];let seenDocs=false,seenConnect=false;
  for(const a of links){const u=new URL(a.href,location.href),match=u.pathname.match(/\/components\/([^/]+)\/?$/),key=match?.[1];if(!key)continue;
   if(["workspace","archive"].includes(key)){if(seenDocs){a.remove();continue}seenDocs=true;a.textContent="Docs & Files";a.href=route("components/workspace/","docs");a.dataset.demoRoute="docs";}
   if(["meetings","chatmates","connect"].includes(key)){if(seenConnect){a.remove();continue}seenConnect=true;a.textContent="Connect";a.href=route("components/connect/","meet");a.dataset.demoRoute="meet";}
  }
 }
}
consolidateMenus();
syncWorkspaceNavigation();
if(["workspace","archive"].includes(surface)){
 const content=document.querySelector(".doc-main-area,.layout>.content");
 if(content&&!content.querySelector(".kypy-docs-tabs")){const tabs=document.createElement("nav");tabs.className="kypy-docs-tabs";tabs.setAttribute("aria-label","Docs and files");for(const [key,label,path,sample] of [["workspace","Documents","components/workspace/","docs"],["archive","My Files","components/archive/","files"]]){const a=document.createElement("a");a.textContent=label;a.href=route(path,sample);if(key===surface)a.setAttribute("aria-current","page");tabs.append(a)}content.prepend(tabs)}
}

})();