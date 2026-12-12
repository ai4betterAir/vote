(() => {
  if (!new URLSearchParams(location.search).has('demo')) return;
  const page = document.currentScript.dataset.page;
  document.body.classList.add('sample-' + page);
  const bar = document.querySelector('.seed-nav');
  if (!bar) return;
  bar.querySelectorAll('a').forEach(link => { if (!link.href.endsWith('/index.html')) link.search = '?demo=1'; });
  const profile = document.createElement('section');
  profile.className = 'demo-profile';
  const normal = new URL(location.href);
  normal.searchParams.delete('demo');
  profile.innerHTML = '<strong>Alex Morgan</strong><span>Fictional demo account · Horizon Studio · changes saved in this demo tab</span><a>Open regular workspace ↗</a>';
  profile.querySelector('a').href = normal;
  bar.after(profile);
  const examples = {
    'team-projects': ['Campus App Revamp',[
      ['Project brief','Redesign and ship the next campus app. Review the new dashboard, set up continuous integration and finalise the release plan.'],
      ['General channel','The new UI components are ready for review. Add feedback here before the next team sync.'],
      ['Project tasks','Implement dashboard UI\nSet up GitHub Actions\nResolve login bug\nUpdate the README']]],
    eventmate: ['Badminton Session',[
      ['Session details','City Sports Community · Doubles\n18 January 2025, 4–6 pm\nRiverside Sports Centre · Court B'],
      ['Upcoming events','Social tennis · Sunday, 9 am\nBasketball friendly · Tuesday, 7 pm']]],
    polls: ['Community Preference Poll',[
      ['Poll question','Which community event should we organise next?']]],
    election: ['Practice committee ballot',[
      ['Ballot instructions','Select one candidate for each position. Your practice selections are saved only in this demo profile.']]]
  };
  if (!examples[page]) return;
  const [title, records] = examples[page];
  const box = document.createElement('section');
  box.className = 'demo-panel demo-' + page;
  profile.after(box);
  const heading = document.createElement('h2');
  heading.textContent = title;
  const componentIcon = document.createElement('img');
  const marks = {'team-projects':'team-management',eventmate:'event-management',polls:'voting',election:'election'};
  componentIcon.src = '../../assets/brand/' + marks[page] + '.svg';
  componentIcon.alt = '';
  componentIcon.width = componentIcon.height = 44;
  componentIcon.style.verticalAlign = 'middle';
  heading.prepend(componentIcon, ' ');
  box.append(heading);
  const form = document.createElement('form');
  box.append(form);
  const key = 'seedlin.masrur.' + page + '.v1';
  let values = {};
  try { values = JSON.parse(sessionStorage.getItem(key) || '{}') || {}; } catch {}
  function field(name, control, initial) {
    const label = document.createElement('label');
    label.append(name, control);
    control.name = name;
    control.value = values[name] ?? initial;
    form.append(label);
    return control;
  }
  function select(name,options) {
    const menu = document.createElement('select');
    options.forEach(option=>menu.add(new Option(option,option)));
    return field(name,menu,options[0]);
  }
  for (const [name,initial] of records) field(name,document.createElement('textarea'),initial);
  if (page === 'team-projects') select('Project status',['On track','In review','Completed']);
  if (page === 'eventmate') {
    select('My RSVP',['Going','Maybe','Unavailable']);
    const total = document.createElement('input'), people = document.createElement('input');
    total.type = people.type = 'number'; total.required = people.required = true;
    total.min = '0'; total.step = '0.01'; people.min = '1';
    field('Court cost ($)',total,24); field('Players',people,6);
    const cost = document.createElement('output'); form.append(cost);
    const calculate = () => { cost.textContent = people.valueAsNumber > 0 && total.validity.valid ? '$' + (total.valueAsNumber / people.valueAsNumber).toFixed(2) + ' per player' : ''; };
    calculate(); form.addEventListener('input',calculate);
  }
  if (page === 'polls') {
    const choices=['Community Picnic','Outdoor Movie Night','Volunteer Clean-Up'];
    const choice=select('My preference',['Choose an option',...choices]);
    const results=document.createElement('div'); results.className='example-results';form.append(results);
    function draw(){results.replaceChildren();choices.forEach((name,i)=>{const votes=[231,111,70][i]+Number(values['My preference']===name);const row=document.createElement('p');row.textContent=name+' · '+votes+' votes';const meter=document.createElement('progress');meter.max=412+Number(choices.includes(values['My preference']));meter.value=votes;row.append(meter);results.append(row);});}
    draw();form.addEventListener('demo-saved',draw);
  }
  if (page === 'election') for (const position of ['President','General Secretary','Vice President','Joint Secretary','Treasurer']) select(position,['Select a candidate','Candidate A','Candidate B','Candidate C']);
  const save=document.createElement('button');save.textContent='Save my changes';form.append(save);
  const status=document.createElement('output');status.setAttribute('aria-live','polite');form.append(status);
  form.addEventListener('submit',event=>{event.preventDefault();const next=Object.fromEntries(new FormData(form));try{sessionStorage.setItem(key,JSON.stringify(next));values=next;form.dispatchEvent(new Event('demo-saved'));status.textContent='Saved for Alex Morgan';}catch{status.textContent='This browser could not save your changes.'}});
})();