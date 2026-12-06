const key = (new URLSearchParams(location.search).has("demo") ? 'seedlin.masrur.personal.v1' : 'seedlin.personal.v1');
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

if (new URLSearchParams(location.search).has("demo") && localStorage.getItem(key) === null) {
  const notes = [
    ['Product Launch Ideas','Host a virtual launch event, create a short demo video and run a community poll.'],
    ['Q2 Roadmap','Finalise Q2 objectives, align with engineering and publish the timeline.'],
    ['Team Action Items','Schedule the weekly sync and assign owners.'],
    ['User Research Insights','Make features easier to find and improve onboarding.'],
    ['Community Voting','Draft poll questions and share the poll with members.'],
    ['Feature Backlog','Add note tags and search.'],
    ['Design Improvements','Review colour hierarchy and note readability.'],
    ['Launch Checklist','Confirm launch date and prepare the announcement.']
  ].map(([title,text],i)=>({id:'example-note-'+i,title,text,pinned:i===0,createdAt:i+1}));
  const agenda = [
    ['Morning Workout','Start the day with exercise.','08:00',true],
    ['Team Standup','Sync on progress and blockers.','09:00',false],
    ['Prepare Q2 Project Report','Compile results, analyse key metrics and summarise next steps for the leadership review.','10:00',false],
    ['Client Proposal Review','Review feedback and finalise updates.','11:30',false],
    ['Lunch Break','Take a break and recharge.','12:00',false],
    ['Update Project Timeline','Adjust milestones and deadlines.','13:00',false],
    ['Study: Data Analysis','Complete the data visualisation module.','15:00',false]
  ].map(([text,details,time,done],i)=>({id:'example-task-'+i,task:true,text,details,time,done,date:'2025-04-22'}));
  localStorage.setItem(key,JSON.stringify([...notes,...agenda]));
}
