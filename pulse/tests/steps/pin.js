module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,3,9,10,14]) D.activities[i].focus=true; D.activities[9].status='On Hold'; save(); renderCard(); await openDrawer('week'); return cur.first.a.title`, 900],
  ['pick', `document.querySelector('[data-act=a-pin][data-id="'+D.activities[10].id+'"]').click(); await new Promise(r=>setTimeout(r,300)); return [cur.first.a.title, cur.pinned]`, 400],
  ['shot:96-work-on-this', '', 200],
  ['pick-hold', `document.querySelector('[data-act=a-pin][data-id="'+D.activities[9].id+'"]').click(); await new Promise(r=>setTimeout(r,200)); return [cur.first.a.title, cur.pinned]`, 300],
  ['unpin', `document.querySelector('[data-act=a-pin][data-id="'+D.activities[9].id+'"]').click(); await new Promise(r=>setTimeout(r,200)); return [cur.first.a.title, cur.pinned]`, 300],
  ['projects', `showTab('projects',{focusProj: D.projects[1].id});`, 500],
  ['shot:97-projects-workon', '', 200],
];
