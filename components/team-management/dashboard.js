if(new URLSearchParams(location.search).has('repo'))location.replace('repository.html'+location.search+location.hash);
const by=id=>document.getElementById(id);
const key='surma.masrur.team.dashboard.v1';
function read(k){try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}}
const previous=read('seedlin.masrur.team-projects.v1');
const data=read(key);
data.messages??={General:previous['General channel']?[previous['General channel']]:[],Planning:[],Updates:[],Blockers:[]};
data.tasks??=(previous['Project tasks']||'').split('\n').filter(Boolean).map(name=>({name,done:false}));
data.name??='My project';data.brief??=previous['Project brief']||'';by('projectName').textContent=data.name;by('brief').textContent=data.brief||'Add a description to organise your project.';
by('phase').value=data.phase||previous['Project status']||'On track';
function save(){try{localStorage.setItem(key,JSON.stringify(data));by('status').textContent='Saved on this device.'}catch{by('status').textContent='Could not save on this device.'}}
by('phase').onchange=e=>{data.phase=e.target.value;save()};
let active='General';
function row(parent){const div=document.createElement('div');div.className='row';parent.append(div);return div}
function metrics(){const total=data.tasks.length,done=data.tasks.filter(t=>t.done).length;by('projectDone').textContent=done;by('projectOpen').textContent=total-done;by('projectProgress').textContent=(total?Math.round(done*100/total):0)+'%';}
function render(){metrics();by('channel').textContent='# '+active;by('feed').replaceChildren();for(const text of data.messages[active]){const div=row(by('feed')),author=document.createElement('strong'),msg=document.createElement('p');author.textContent='Local message';msg.textContent=text;div.append(author,msg)}if(!data.messages[active].length)by('feed').textContent='No messages yet.';document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===active)));by('list').replaceChildren();for(const t of data.tasks.filter(t=>t.name.toLowerCase().includes(by('projectSearch').value.trim().toLowerCase()))){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=t.done;box.onchange=()=>{t.done=box.checked;save();metrics()};label.append(box,' '+t.name);row(by('list')).append(label)}}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{active=b.textContent;render()});
for(const [id,append] of [['compose',s=>data.messages[active].push(s)],['add',s=>data.tasks.push({name:s,done:false})]])by(id).onsubmit=e=>{e.preventDefault();const field=e.target.querySelector('input');if(!field.value.trim())return;append(field.value.trim());field.value='';save();render()};
by('editProject').onclick=()=>{const name=prompt('Project name',data.name);if(name===null||!name.trim())return;const brief=prompt('Project description',data.brief);if(brief===null)return;data.name=name.trim().slice(0,160);data.brief=brief.trim().slice(0,4000);by('projectName').textContent=data.name;by('brief').textContent=data.brief||'Add a description to organise your project.';save();};
by('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);by('status').textContent='Tool link copied. Locally saved project data is not shared.'}catch{by('status').textContent=location.href}};
render();
by('projectSearch').oninput=render;