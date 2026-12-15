module.exports = [
  ['many', `document.querySelector('[data-act=empty]').click(); await new Promise(r=>setTimeout(r,200));
    for (let i=0;i<23;i++){ const p={id:uid(),name:'Project '+(i+1),role:ROLES[i%5],priority:PRIOS[i%4],color:PALETTE[i%PALETTE.length][1],archived:false,createdAt:Date.now()}; D.projects.push(p);
      for (let k=0;k<2;k++) D.activities.push({id:uid(),projectId:p.id,title:'Activity '+k,objective:'',status:'In Progress',pct:20*k+10,remarks:'',createdAt:Date.now(),updatedAt:Date.now()-i*2*86400e3}); }
    for (let i=0;i<14;i++) addCommitment({activityId:D.activities[i*2].id, deliverable:'Deliverable '+i});
    save(); renderCard(); showTab('projects');`, 900],
  ['shot:80-many-projects', '', 200],
  ['scroll', `$('dBody').scrollTop=600; return [$('dBody').scrollHeight, $('dBody').clientHeight]`, 300],
  ['shot:81-many-scrolled', '', 200],
  ['week', `showTab('week');`, 400],
  ['shot:82-many-week', '', 200],
];
