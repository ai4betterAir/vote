const kypynDataStore=new URLSearchParams(location.search).has('demo')?sessionStorage:(window.kypynNativeStorage||localStorage);
const key = (new URLSearchParams(location.search).has("demo") ? 'seedlin.masrur.personal.v1' : 'seedlin.personal.v1');
const el = selector => document.querySelector(selector);
function read() {
  return JSON.parse(kypynDataStore.getItem(key) || '[]');
}
function save(change) {
  try {
    const items = read();
    if (change(items) === false) return false;
    kypynDataStore.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    el('#status').textContent = 'Could not save in this browser.';
    return false;
  }
}

if (new URLSearchParams(location.search).has("demo") && kypynDataStore.getItem(key) === null) {
  const notes = [
    ['Launch checklist','Check the mobile homepage, review the signup flow and confirm the release date.'],
    ['Ideas for Saturday','Welcome desk, kids’ activity corner and a photo wall.'],
    ['Shopping list','Coffee beans, fruit, paper cups and reusable name tags.'],
    ['Design feedback','Keep the teal icons. Increase contrast on the project cards.'],
    ['Weekend plans','Visit the coastal trail after breakfast. Pack water and sunscreen.'],
    ['Team wins','All five sample usability sessions are complete!']
  ].map(([title,text],i)=>({id:'example-note-'+i,title,text,pinned:i<3,createdAt:Date.now()+i}));
  const agenda=[];
  kypynDataStore.setItem(key,JSON.stringify([...notes,...agenda]));
}
