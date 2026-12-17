/* LockMate drafts are deliberately ephemeral: no accounts, telemetry, or storage. */
(function () {
  'use strict';
  const schema = 'kypyn.lockmate.windows.v1', maxRules = 30;
  const validPath = path => typeof path === 'string' && path.length <= 260 &&
    /^[a-z]:\\[^<>:"/|?*%\[\]\x00-\x1f]+\.exe$/i.test(path) &&
    !path.split('\\').slice(1).some(segment => !segment || segment === '.' || segment === '..' || /[ .]$/.test(segment));
  function normalize(obj) {
    if (!obj || obj.schema !== schema || !Array.isArray(obj.apps) || obj.apps.length > maxRules) throw Error('Unsupported or oversized LockMate policy.');
    const seen = new Set();
    return obj.apps.map(app => {
      if (!app || typeof app.name !== 'string' || !app.name.trim() || app.name.trim().length > 80 || !validPath(app.path)) throw Error('Each application must have a name and a valid absolute Windows .exe path.');
      const key = app.path.toLowerCase();
      if (seen.has(key)) throw Error('Duplicate executable paths are not allowed.');
      seen.add(key);
      return {name: app.name.trim(), path: app.path};
    });
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = {normalize, validPath, schema}; return; }
  const $ = id => document.getElementById(id);
  let apps = [];
  function feedback(message) { $('feedback').textContent = message; }
  function render() {
    $('rules').replaceChildren();
    for (const [index, app] of apps.entries()) {
      const row = document.createElement('tr'), info = document.createElement('td'), name = document.createElement('strong'), path = document.createElement('small'), actions = document.createElement('td'), btn = document.createElement('button');
      name.textContent = app.name; path.textContent = app.path; info.append(name, path);
      btn.type = 'button'; btn.className = 'lm-button lm-text'; btn.textContent = 'Remove'; btn.setAttribute('aria-label', 'Remove ' + app.name);
      btn.addEventListener('click', () => { apps.splice(index, 1); render(); feedback('Application removed from the draft.'); $('appName').focus(); });
      actions.append(btn); row.append(info, actions); $('rules').append(row);
    }
    $('ruleCount').textContent = apps.length + (apps.length === 1 ? ' app' : ' apps');
    $('empty').hidden = apps.length !== 0;
    $('export').disabled = $('clear').disabled = apps.length === 0;
  }
  $('ruleForm').addEventListener('submit', event => {
    event.preventDefault();
    try {
      apps = normalize({schema, apps: [...apps, {name: $('appName').value, path: $('appPath').value.trim()}]});
      event.target.reset(); render(); feedback('Added to draft. No device was changed.'); $('appName').focus();
    } catch (error) { feedback(error.message); }
  });
  $('clear').addEventListener('click', () => { if (confirm('Clear all draft restrictions?')) { apps = []; render(); feedback('Draft cleared.'); } });
  $('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({schema, apps}, null, 2)], {type:'application/json'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'LockMate-windows.json'; document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    feedback('Policy exported. No device was changed.');
  });
  $('import').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 65536) throw Error('Policy file exceeds 64 KB.');
      const next = normalize(JSON.parse(await file.text()));
      if (apps.length && !confirm('Replace this draft with the imported policy?')) return;
      apps = next; render(); feedback('Policy loaded locally. It is not enforced.');
    } catch (error) { feedback('Import failed: ' + error.message); }
    finally { event.target.value = ''; }
  });
  render();
})();
