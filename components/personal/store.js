const key = 'seedlin.personal.v1';
const el = selector => document.querySelector(selector);
function read() {
  return JSON.parse(localStorage.getItem(key) || '[]');
}
function save(change) {
  try {
    const items = read();
    change(items);
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    el('#status').textContent = 'Could not save in this browser.';
    return false;
  }
}
