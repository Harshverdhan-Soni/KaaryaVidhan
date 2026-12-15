module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; save(); await openDrawer('projects');
    const old = overdueWeekItems(); resolveCommitment(old[0],'done'); resolveCommitment(old[1],'missed',{reason:'urgent'}); resolveCommitment(old[2],'partial',{reason:'blocked'}); resolveCommitment(old[3],'done');
    const cs = weekCommitments(thisWeek()); addCommitment({activityId: D.activities[3].id, deliverable:'Fix confirmed'});
    resolveCommitment(addCommitment({activityId: D.activities[10].id, deliverable:'NHCX demo'}), 'done');
    showTab('projects', {focusProj: D.projects[1].id}); return cs.length`, 600],
  ['star', `for (const i of [3,9,10,0,14,1]) document.querySelector('[data-act=a-focus][data-id="'+D.activities[i].id+'"]')?.click() || (D.activities[i].focus = true); save(); renderTab(); return D.activities.filter(a=>a.focus).map(a=>a.title)`, 500],
  ['shot:90-projects-active', '', 200],
  ['week', `showTab('week');`, 500],
  ['shot:91-week-active', '', 200],
  ['expand', `document.querySelector('[data-act=toggle-marked]').click(); $('dBody').scrollTop=9999;`, 400],
  ['shot:92-week-marked', `return [cur.first.a.title, cur.first.s.parts.map(p=>p.label)]`, 200],
  ['complete', `const a=D.activities.find(a=>a.focus); logProgress(a,{pct:100,status:'Completed',remark:'done'}); renderCard(); return [a.focus, D.activities.filter(a=>a.focus).length]`, 300],
];
