window.addEventListener('hashchange', () => {
  if (location.hash === '#tasks') location.replace('../my-to-do/');
});
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) showNotes();
});
showNotes();
