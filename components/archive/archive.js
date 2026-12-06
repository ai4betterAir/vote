const list = document.querySelector('#files');
const form = document.querySelector('form');
const status = document.querySelector('[role=status]');
const dbRequest = indexedDB.open('seedlin.masrur.archive',1);
form.querySelector('button').disabled = true;
function error(){ status.textContent = 'This browser could not access the archive.'; }
dbRequest.onerror = error;
dbRequest.onupgradeneeded = () => {
  const store = dbRequest.result.createObjectStore('files',{autoIncrement:true});
  for (const [category,title] of [['CV','Example CV'],['Certificate','Example certificate']]) {
    store.add({category,file:new File(['Sample document for Dr Masrur Ahmed. Replace with your own file.'],title+'.txt',{type:'text/plain'})});
  }
};
dbRequest.onsuccess = () => {
  const db = dbRequest.result;
  form.querySelector('button').disabled = false;
  function render(){
    list.replaceChildren();
    const request = db.transaction('files').objectStore('files').openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const {category,file} = cursor.value, id=cursor.key;
      const row=document.createElement('li'), download=document.createElement('button'), remove=document.createElement('button');
      download.textContent='Download';remove.textContent='Remove';
      download.onclick=()=>{const url=URL.createObjectURL(file), link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
      remove.onclick=()=>{if(confirm('Remove '+file.name+' from this archive?')){const tx=db.transaction('files','readwrite');tx.objectStore('files').delete(id);tx.oncomplete=render;tx.onerror=error;}};
      row.append(category+' · '+file.name+' ',download,' ',remove);list.append(row);cursor.continue();
    };
  }
  form.onsubmit=e=>{e.preventDefault();const tx=db.transaction('files','readwrite');tx.objectStore('files').add({category:form.elements.category.value,file:form.elements.file.files[0]});tx.oncomplete=()=>{form.reset();render();status.textContent='File saved on this device.'};tx.onerror=error;};
  render();
};