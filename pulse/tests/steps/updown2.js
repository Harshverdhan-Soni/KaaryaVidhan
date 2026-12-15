const L = `[...document.querySelectorAll('#qList .q')]`;
module.exports = [
  ['seed', `seedFromReport(); D.flags.welcome=false; for (const c of overdueWeekItems()) resolveCommitment(c,'done'); for (const i of [0,2,3,10,14]) D.activities[i].focus=true; save(); renderCard(); await openDrawer('week'); return ${L}.length`, 900],
  ['a', `const rows=${L}; const b=rows[2].querySelector('[data-act=q-up]'); b.click(); await new Promise(r=>setTimeout(r,300)); return {n:${L}.length, q:D.queue, list:${L}.map(x=>act(x.dataset.q).title)}`, 300],
];
