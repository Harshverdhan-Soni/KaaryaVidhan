module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14,5,6]) D.activities[i].focus=true; const cs=[1,2,3,4,5,6].map(i=>addCommitment({activityId:D.activities[i].id, target:addDays(thisWeek(),4)})); cs.slice(1).forEach(c=>resolveCommitment(c,'done')); save(); renderCard(); const un=untouchedThisWeek(); return {un: un.map(c=>cTitle(c)), banner: (currentBanner()||{}).html}`, 900],
  ['open-projects', `await openDrawer('projects'); await new Promise(r=>setTimeout(r,500)); return dTab`, 600],
  ['click-show', `const b=currentBanner(); b.onGo(); await new Promise(r=>setTimeout(r,300)); const ids=untouchedThisWeek().map(c=>c.id); const el=document.querySelector('#dBody [data-cid="'+ids[0]+'"]'); const r=el.getBoundingClientRect(), br=document.getElementById('dBody').getBoundingClientRect(); return {tab:dTab, flashing: el.classList.contains('flash'), inView: r.top>=br.top-2 && r.bottom<=br.bottom+2, title: el.querySelector('.ct').textContent}`, 400],
  ['shot:show-flash', '', 100],
];
